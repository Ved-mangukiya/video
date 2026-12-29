/**
 * Checks the sound of the film without listening to it.
 *
 *   node scripts/audio/check_audio.mjs          cue sheet, stems, picture sync, engine, mixes, one repeat render
 *   node scripts/audio/check_audio.mjs --full   also renders every mix a second time and compares the files
 *   node scripts/audio/check_audio.mjs --stage1 only the hospital opening, rendered to a temporary folder; about two minutes
 *
 * Picture sync is measured, not recomputed: the project's own solvePose() is run frame by frame, and the foot,
 * cane hand and writing hand are watched for the moment they land, stop or turn.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import esbuild from 'esbuild';
import { LISTS, poseKit, probeComposition, ROOT } from './scene_probe.mjs';

const FULL = process.argv.includes('--full'), STAGE1 = process.argv.includes('--stage1');
const file = (...p) => path.join(ROOT, ...p), text = (p) => fs.readFileSync(file(p), 'utf8');
let failed = 0, passed = 0;
const check = (name, problems, detail = '') => {
  if (problems.length) { failed++; console.log(`FAIL  ${name}\n      ${problems.slice(0, 8).join('\n      ')}${problems.length > 8 ? `\n      … ${problems.length - 8} more` : ''}`); } else { passed++; console.log(`pass  ${name}${detail ? `  (${detail})` : ''}`); }
};
const python = (...args) => spawnSync('python3', ['-I', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

// --- 1. the sheet itself ----------------------------------------------------------------------------------------
const before = text('AUDIO/scene_cues.json');
execFileSync('node', [file('scripts/audio/build_cue_sheet.mjs')], { stdio: 'ignore' });
check('cue sheet matches the current scene code and is repeatable', text('AUDIO/scene_cues.json') === before ? [] : ['AUDIO/scene_cues.json changed when rebuilt: the scenes have moved on; render the mixes again']);
const sheet = JSON.parse(text('AUDIO/scene_cues.json')), HOSPITAL = ['01-birth-hospital', 'hospital'];
if (STAGE1) sheet.scenes = Object.fromEntries(HOSPITAL.map((id) => [id, sheet.scenes[id]]));
const cues = Object.entries(sheet.scenes).flatMap(([id, s]) => s.cues.map((c) => ({ c, s, scene: id })));
const live = cues.filter(({ c }) => c.enabled !== false);

const library = ['01_HUMAN', '02_THRILLER', '03_VEHICLES', '04_ENVIRONMENT', '05_WEATHER', '06_FOLEY', '07_LOCATIONS'].flatMap((d) => (fs.existsSync(file('AUDIO', d)) ? fs.readdirSync(file('AUDIO', d), { recursive: true }).map((f) => file('AUDIO', d, String(f))) : []));
const stemFile = (id) => [file('AUDIO/10_PROCESSED', `${id}.wav`), file('AUDIO/09_ORIGINAL_SYNTHESIS', `${id}.wav`), ...library.filter((f) => path.basename(f).startsWith(`${id}_`))].find((f) => fs.existsSync(f));
const stems = new Map();
{
  const bad = [];
  for (const id of new Set(cues.flatMap(({ c }) => (c.hits ?? [c]).map((h) => h.stem)))) {
    if (id.startsWith('synth:')) { if (!text('scripts/spatial_audio_71.py').includes(`"${id.slice(6)}"`)) bad.push(`${id}: no such recipe`); stems.set(id, { from: 'recipe' }); continue; }
    const f = stemFile(id);
    if (!f) { bad.push(`${id}: no file`); continue; }
    const b = fs.readFileSync(f), at = b.indexOf('data') + 8, pcm = new Int16Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + b.length - ((b.length - at) % 2)));
    let peak = 0, sum = 0; for (const v of pcm) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    const rms = 20 * Math.log10(Math.sqrt(sum / pcm.length) / 32768);
    if (b.readUInt32LE(24) !== 48000) bad.push(`${id}: ${b.readUInt32LE(24)} Hz`);
    if (peak >= 32767) bad.push(`${id}: clipped`);
    if (rms < -55) bad.push(`${id}: nearly silent (${rms.toFixed(1)} dBFS)`);
    stems.set(id, { sec: pcm.length / 48000, from: f.includes('10_PROCESSED') ? 'recording' : f.includes('09_ORIGINAL') ? 'designed' : 'library' });
  }
  const by = [...stems.values()].reduce((n, s) => ({ ...n, [s.from]: (n[s.from] ?? 0) + 1 }), {});
  check('every cue has a readable stem', bad, Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', '));
}
{
  const time = [], level = [], shape = [], seen = new Set();
  for (const { c, s } of cues) {
    if (seen.has(c.id)) shape.push(`${c.id}: duplicate id`); seen.add(c.id);
    for (const h of c.hits ?? []) {
      if (!(h.t > -0.5 && h.t < s.durationSec)) time.push(`${c.id}: hit at ${h.t} s of ${s.durationSec}`);
      if (!(h.rate === undefined || (h.rate > (c.kind === 'bus' ? 0.45 : 0.7) && h.rate < 1.4))) shape.push(`${c.id}: rate ${h.rate}`);
      if (!h.at && !c.position && c.kind !== 'bus') shape.push(`${c.id}: hit without a position`);
      if (Math.abs(h.db ?? 0) > 12) level.push(`${c.id}: hit trim ${h.db} dB`);
    }
    if ((c.startSec ?? 0) < 0 || (c.endSec ?? s.durationSec) > s.durationSec || (c.startSec ?? 0) >= (c.endSec ?? s.durationSec)) time.push(`${c.id}: ${c.startSec}..${c.endSec}`);
    if (!(c.levelDb >= -40 && c.levelDb <= 10)) level.push(`${c.id}: ${c.levelDb} dB`);
    if (![...(c.position ?? []), ...(c.hits ?? []).filter((h) => h.at).map((h) => [0, ...h.at])].every((k) => k.length === 4 && k.every((v) => Number.isFinite(v) && Math.abs(v) < 250))) shape.push(`${c.id}: bad position`);
    if ((c.occlusion ?? []).some(([, o]) => !(o >= 0 && o <= 1))) shape.push(`${c.id}: occlusion outside 0..1`);
    if (c.kind === 'bus' && !(c.bus?.length && c.bus.every((k) => k.length === 9 && k.every((v) => v >= 0 && v <= 12)))) shape.push(`${c.id}: bad speaker gains`);
    if (c.kind === 'loop' && !c.position) shape.push(`${c.id}: loop without a position`);
    if (c.enabled === false && !c.note) shape.push(`${c.id}: disabled without a note`);
  }
  check('cues fall inside their scene', time, `${live.length} live cues, ${live.reduce((n, { c }) => n + (c.hits?.length ?? 1), 0)} events`);
  check('levels are sane', level); check('ids, positions, rates and occlusion are valid', shape);
}

// --- 2. picture sync --------------------------------------------------------------------------------------------
const { getPerson, solvePose, footShape, THREE, bone, layout, traffic, heartPhase } = await poseKit();
const compositions = [...new Set(Object.values(sheet.scenes).map((s) => s.composition))];
const probes = {}; for (const id of compositions) probes[id] = await probeComposition(id, 1);
const probeOf = (scene) => probes[sheet.scenes[scene].composition].find((p) => p.id === scene) ?? probes[sheet.scenes[scene].composition][0];
const DT = 1 / 240, START = -0.1; // start just before the scene so an event on its first frame is seen
/** World position of a joint, from the scene's own root track and solvePose. */
const joint = (o, name, t) => {
  const p = o.props, action = p.action ?? 'stand';
  const pose = solvePose(getPerson(p.who), { action, time: t, phase: p.phase ?? 0, stoop: p.stoop ?? 0, speed: p.speed, seat: p.seat, desk: p.desk, look: Array.isArray(p.look) ? p.look : undefined });
  // Besides the joints: the back edge of a heel, which meets the ground first, and the tip of a walking stick.
  const j = name === 'cane' ? new THREE.Vector3(0, -0.85 * getPerson(p.who).height / 1.75, 0).applyQuaternion(pose.props.cane.q).add(pose.props.cane.p)
    : name.startsWith('heel') ? new THREE.Vector3(0, -footShape(getPerson(p.who)).ankleY, footShape(getPerson(p.who)).heel).applyQuaternion(pose.rot[bone(name.replace('heel', 'foot'))]).add(pose.joint[bone(name.replace('heel', 'foot'))]) : pose.joint[bone(name)];
  const tr = o.track, a = tr[0], b = tr.at(-1), u = tr.length > 1 ? (t - a[0]) / (b[0] - a[0]) : 0; // people walk in straight lines at constant speed
  const root = [1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * u), c = Math.cos(o.ry), s = Math.sin(o.ry);
  return [root[0] + j.x * c + j.z * s, root[1] + j.y, root[2] - j.x * s + j.z * c, j.x, j.y, j.z];
};
const forward = (o, a, b) => ((b[0] - a[0]) * Math.sin(o.ry) + (b[2] - a[2]) * Math.cos(o.ry)) / DT;
const nearest = (list, t) => list.reduce((m, v) => Math.min(m, Math.abs(v - t)), Infinity);
/** Every cue must have a visual event close by, and every visual event a cue. */
const pair = (id, heard, seen, tol, dur, out, both = true) => {
  let worst = 0;
  for (const t of heard) { const d = nearest(seen, t); worst = Math.max(worst, d); if (d > tol) out.push(`${id}: sound at ${t.toFixed(3)} s, nearest movement ${d === Infinity ? 'none' : `${(d * 1000).toFixed(0)} ms away`}`); }
  if (both) for (const t of seen) if (t > tol && t < dur - 0.09 && nearest(heard, t) > tol) out.push(`${id}: movement at ${t.toFixed(3)} s has no sound`);
  return worst;
};
const sync = (kind) => live.filter(({ c }) => c.sync === kind);
const report = (name, kind, tol, find, both = true) => {
  if (STAGE1 && !sync(kind).length) return;
  const out = []; let worst = 0, n = 0;
  for (const { c, s, scene } of sync(kind)) {
    const lead = c.leadSec ?? 0, heard = c.hits.map((h) => h.t + lead);
    for (const [part, seen] of Object.entries(find(c, probeOf(scene), s.durationSec))) {
      const mine = part === 'all' ? heard : c.hits.filter((h) => h.tag === part).map((h) => h.t + lead);
      const until = Math.min(s.durationSec, c.endSec ?? Infinity); // a cue may stop on purpose before the movement does
      worst = Math.max(worst, pair(`${c.id}${part === 'all' ? '' : ` ${part}`}`, mine, seen, tol, until, out, both)); n += mine.length;
    }
  }
  check(name, n ? out : ['nothing was compared'], `${n} events, worst ${(worst * 1000).toFixed(0)} ms, limit ${(tol * 1000).toFixed(0)} ms`);
};
const who = (c, p) => p.objects[c.who];

report('footsteps land when the heel stops moving forward', 'footstep', 0.034, (c, p, dur) => Object.fromEntries(['L', 'R'].map((side) => {
  const o = who(c, p), hits = [], v = (t) => forward(o, joint(o, `heel.${side}`, t), joint(o, `heel.${side}`, t + DT));
  for (let t = START, was = v(t - DT); t < dur; t += DT) { const now = v(t); if (was > 0.25 * o.props.speed && now <= 0.25 * o.props.speed) hits.push(t); was = now; }
  return [side, hits];
})));
report('cane taps land when the tip of the stick has slowed to a quarter of walking speed', 'cane', 0.034, (c, p, dur) => {
  const o = who(c, p), hits = [], v = (t) => forward(o, joint(o, 'cane', t), joint(o, 'cane', t + DT));
  const rest = 0.25 * o.props.speed;
  for (let t = START, was = v(t - DT); t < dur; t += DT) { const now = v(t); if (was > rest && now <= rest) hits.push(t); was = now; }
  return { all: hits };
});
report('pen strokes start where the writing hand turns', 'pen', 0.034, (c, p, dur) => {
  const o = who(c, p), hits = [], x = (t) => joint(o, 'wrist.R', t)[3];
  for (let t = DT; t < dur; t += DT) { const a = x(t) - x(t - DT), b = x(t + DT) - x(t); if (a * b <= 0 && Math.abs(a) < 0.005 && Math.abs(b) < 0.005) hits.push(t); }
  return { all: hits };
}, false);
report('paper slides when the hand jumps back to the margin', 'margin', 0.034, (c, p, dur) => {
  const o = who(c, p), hits = [], x = (t) => joint(o, 'wrist.R', t)[3];
  for (let t = DT; t < dur; t += DT) if (Math.abs(x(t) - x(t - DT)) > 0.02) hits.push(t);
  return { all: hits };
});
report('the chai glass touches down when the hand finishes lowering', 'sip', 0.12, (c, p, dur) => {
  const o = who(c, p), hits = [], y = (t) => joint(o, 'wrist.R', t)[1], v = (t) => (y(t + DT) - y(t)) / DT; let falling = false;
  for (let t = 0; t < dur; t += DT) { if (v(t) < -0.1) falling = true; else if (falling && v(t) > -0.01) { hits.push(t); falling = false; } }
  return { all: hits };
});
/** Formula constants copied into the cue builder must still be the ones in the source. */
const expression = (f, re) => { const m = text(f).match(re); if (!m) throw new Error(`${f} no longer contains ${re}`); return m[1]; };
report('head turns: clothing and seats answer a new gaze target', 'gaze', 0.11, (c, p, dur) => {
  const beat = new Function('time', 'phase', `return ${expression('src/humans/pose.ts', /const beat = (\(time \+ ahead\) \* [\d.]+ \+ phase \* [\d.]+)/).replace('+ ahead', '')}`), phase = who(c, p).props.phase ?? 0, hits = [];
  for (let t = START; t < dur; t += DT) if (Math.floor(beat(t, phase)) !== Math.floor(beat(t + DT, phase))) hits.push(t);
  return { all: [...hits, ...hits.map((t) => t + 0.1)] };
}, false);
report('curtains and washing sound at the peak of the wind force', 'gust', 0.05, (c, p, dur) => {
  const o = p.objects[c.drape], gust = new Function('T', 'x', 'y', `return ${expression('src/world/Curtain.tsx', /const gust = (.+?);/)}`), g = (t) => gust(t + (o.props.phase ?? 0), 0, -o.props.height * 0.6), hits = [];
  for (let t = 0; t < dur + 1; t += DT) if (g(t) > g(t - DT) && g(t) >= g(t + DT)) hits.push(t);
  return { all: hits };
}, false);
report('fan blades pass on the camera side', 'blade', 0.034, (c, p, dur) => {
  const f = Object.values(p.objects).find((o) => o.component === 'CeilingFan'), [, x, , z] = f.track[0], hits = [];
  const spin = new Function('time', 'speed', `return ${expression('src/lifeInMotion/physicsSystems.tsx', /<group rotation=\{\[0, (time \* speed), 0\]\}>/)}`);
  const off = (t) => { const k = p.camera[Math.min(p.camera.length - 1, Math.round(t * 30))]; return Math.min(...[0, 1, 2].map((i) => { const d = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, spin(t, f.props.speed ?? 2.6) + (i * Math.PI * 2) / 3, 0)); return d.angleTo(new THREE.Vector3(k[1] - x, 0, k[3] - z)); })); };
  for (let t = DT; t < dur; t += DT) if (off(t) < off(t - DT) && off(t) <= off(t + DT) && off(t) < 0.06) hits.push(t);
  return { all: hits };
}, false);
report('the clock ticks on the frame its second hand moves', 'clock', 0.001, (c, p, dur) => {
  const o = Object.values(p.objects).find((v) => v.component === 'WallClock'), sec = new Function('hour', 'time', `return Math.floor(${expression('src/world/Interior.tsx', /const sec = (hour \* 3600 \+ time)/)})`), hits = [];
  for (let f = 1; f < dur * 30; f++) if (sec(o.props.hour, f / 30) !== sec(o.props.hour, (f - 1) / 30)) hits.push(f / 30);
  return { all: hits };
});
report('the newborn breathes in as the blanket starts to rise', 'breath', 0.02, (c, p, dur) => {
  const o = Object.values(p.objects).find((v) => v.component === 'Newborn'), b = new Function('time', 'phase', `return ${expression('src/humans/Newborn.tsx', /const breath = (.+?);/)}`), g = (t) => b(t, o.props.phase ?? 0), hits = [];
  for (let t = 0; t < dur; t += DT) if (g(t) < g(t - DT) && g(t) <= g(t + DT)) hits.push(t);
  return { all: hits };
}, false);
const bird = (name) => new Function('time', 'phase', `return ${expression('src/lifeInMotion/physicsSystems.tsx', name)}`);
report('wings are heard on the downstroke', 'wing', 0.02, (c, p, dur) => {
  const b = bird(/const beat = (time \* 26 \+ phase \* 6);/), ph = p.objects[c.bird].props.phase ?? 0, v = (t) => Math.sin(b(t + DT, ph)) - Math.sin(b(t, ph)), hits = [];
  for (let t = 0; t < dur; t += DT) if (v(t) < v(t - DT) && v(t) <= v(t + DT)) hits.push(t);
  return { all: hits };
});
report('pigeons coo as the head comes up', 'peck', 0.02, (c, p, dur) => {
  const b = bird(/const peck = flying \? 0 : (0\.05 \* Math\.sin\(time \* 1\.9 \+ phase\));/), ph = p.objects[c.bird].props.phase ?? 0, hits = [];
  for (let t = 0; t < dur; t += DT) if (b(t, ph) > b(t - DT, ph) && b(t, ph) >= b(t + DT, ph)) hits.push(t);
  return { all: hits };
}, false);
report('the monitor beeps when its trace peaks', 'monitor', 0.017, (c, p, dur) => {
  const hits = []; for (let t = c.startSec - DT; t < Math.min(dur, c.endSec); t += DT) if (Math.floor(heartPhase(t) + 1e-9) !== Math.floor(heartPhase(t + DT) + 1e-9)) hits.push(t + DT);
  return { all: hits };
});
report('each axle knocks when its wheel meets the speed breaker', 'breaker', 0.017, (c, p, dur) => {
  // The wheel is found from the vehicle's place on screen, not from the traffic formula the cue was made with.
  const m = traffic.MOVERS.find((v) => v.id === c.mover), o = p.objects[c.mover], size = layout.VEHICLE_SIZE[m.kind], dir = Math.sign(m.to[1] - m.from[1]), k = o.track;
  const z = (t) => { const i = Math.max(1, k.findIndex((v) => v[0] >= t)), a = k[i - 1], b = k[i]; return a[3] + ((b[3] - a[3]) * (t - a[0])) / (b[0] - a[0]); };
  return Object.fromEntries([['front', size.front], ['rear', size.rear]].map(([tag, dz]) => { const hits = []; for (let t = 0, was = true; t < k.at(-1)[0]; t += DT) { const on = Math.abs(z(t) + dir * dz - layout.BREAKER_Z) < layout.BREAKER.half; if (on && !was) hits.push(t); was = on; } return [tag, hits]; }));
});
{
  // Drops: fall each one by the numbers in the shader and watch it reach the ground.
  const src = text('src/surat/world/rain.tsx'), out = []; let n = 0, worst = 0;
  const [, base, spread] = src.match(/period = ([\d.]+) \+ ([\d.]+) \* aSeed\.x, t = mod\( uTime \+ aSeed\.y \* period, period \)/), pull = +src.match(/aFrom\.y - ([\d.]+) \* t \* t/)[1];
  for (const { c, s, scene } of sync('drip')) {
    const { from, seed } = Object.values(probeOf(scene).objects).find((o) => o.props.from && o.props.seed).props;
    for (const h of c.hits) {
      let near = Infinity;
      for (let i = 0; i < from.length; i += 4) if (Math.hypot(from[i] - h.at[0], from[i + 2] - h.at[2]) < 0.002) { const period = +base + spread * seed[i], y = (t) => from[i + 1] - pull * ((t + seed[i + 1] * period) % period) ** 2; for (let t = Math.max(0, h.t - 0.05); t < h.t + 0.05; t += 0.001) if (y(t) > from[i + 3] && y(t + 0.001) <= from[i + 3]) near = Math.min(near, Math.abs(t - h.t)); }
      n++; if (near > 0.01) out.push(`${c.id}: no drop lands at ${h.t} s`); else worst = Math.max(worst, near);
    }
  }
  check('roof drips are heard when the drop reaches the ground', n ? out : ['nothing was compared'], `${n} drops, worst ${(worst * 1000).toFixed(0)} ms, limit 10 ms`);
}
{
  // Nothing in the picture may be silent by accident. A new kind of prop has to be added to one of these two lists.
  const QUIET = /^(group|MirrorSurface|Protagonist3D|Almirah|Picture|Table|Plant|Rug|SuratWindow|Books|DeskLamp|Chair|Bookcase|Meal|Tumbler|SuratRoadSign|EmergencyGurney|CommuterBike|CommuterScooter|ParkedSedan)$/; // vehicles that move are checked below
  const VOICE = { AirConditioner: /ac\d/, Tree: /tree\d/, Ambulance: /ambulance_diesel/, DripStand: /drip\d/, PatientMonitor: /ecg_monitor/, WingDoors: /wing_door/, WallClock: /clock/, Curtain: /curtain|washing/, CeilingFan: /fan\./, Newborn: /breath/, AmbientBird: /wings|pigeon|coo/, Laptop: /laptop/, ShopRow: /awning/, ChaiStall: /kettle/, Steam: /kettle/, AutoRickshawGJ05: /auto\.idle/, Rainfall: /rain\.road/, RoofDrips: /drips\./, Drips: /porchdrips/ };
  const out = [], kinds = new Set(); let moving = 0;
  for (const [id, s] of Object.entries(sheet.scenes)) {
    const p = probeOf(id), on = s.cues.filter((c) => c.enabled !== false), names = on.map((c) => c.id.split('/')[1]), cars = traffic.MOVERS.filter((m) => p.objects[m.id]);
    for (const [key, o] of Object.entries(p.objects)) {
      kinds.add(o.component);
      if (o.component === 'Human') { if (!/^Rider_/.test(key) && !on.some((c) => c.who === key)) out.push(`${id}: ${key} makes no sound`); } else if (VOICE[o.component]) { if (!names.some((n) => VOICE[o.component].test(n))) out.push(`${id}: ${o.component} makes no sound`); } else if (!QUIET.test(o.component)) out.push(`${id}: ${o.component} is new; give it a sound or list it as quiet`);
      const a = o.track[0], b = o.track.at(-1);
      if (Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) < 0.5) continue;
      moving++;
      const aboard = cars.some((m) => { const q = p.objects[m.id].track[0]; return Math.hypot(q[1] - a[1], q[3] - a[3]) < 0.6; });
      const who = o.component === 'Protagonist3D' ? `Protagonist_${o.props.age}` : key, person = o.component === 'Human' || o.component === 'Protagonist3D'; // Protagonist3D only wraps the person inside it
      if (!aboard && !on.some((c) => (person ? c.who === who && c.sync === 'footstep' : c.bird === key))) out.push(`${id}: ${key} moves without ${person ? 'footsteps' : 'a sound'}`);
    }
    for (const m of cars) for (const part of ['engine', 'tyres']) {
      const c = on.find((v) => v.id === `${id}/${m.id}.${part}`), seen = p.objects[m.id].track;
      if (!c) { out.push(`${id}: ${m.id} has no ${part}`); continue; }
      for (const [t, x, , z] of c.position) { const k = seen.find((v) => Math.abs(v[0] - t) < 0.02); if (k && Math.hypot(k[1] - x, k[3] - z) > Math.max(1.4, layout.VEHICLE_SIZE[m.kind].l / 2)) out.push(`${c.id}: ${Math.hypot(k[1] - x, k[3] - z).toFixed(1)} m from the vehicle at ${t} s`); }
    }
  }
  check('every prop, person and vehicle in the picture has a sound or is quiet on purpose', [...new Set(out)], `${kinds.size} kinds, ${moving} moving things`);
  const code = fs.readdirSync(file('src'), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => text(path.join('src', f))).join('\n'), lost = [];
  const known = new Set([...code.matchAll(/(?:const|function|class) ([A-Z]\w*)/g)].map((m) => m[1])); for (const n of ['AbsoluteFill', 'ThreeCanvas']) known.add(n);
  for (const [list, re] of Object.entries(LISTS)) if (list !== 'PAINT') for (const n of re.source.replace(/\|\.\*\(.+\)\.\*/, '').replace(/^\^\(?|\)?\$$/g, '').split('|')) if (/^\w+$/.test(n) && !known.has(n)) lost.push(`${list}: ${n} is no longer in src/`);
  check('the name lists of the scene probe still match the code', lost);
}
{
  // Sources sit on the things they belong to, and the listener is the camera.
  const out = [];
  for (const [id, s] of Object.entries(sheet.scenes)) {
    const p = probeOf(id);
    if (Math.abs(p.durationSec - s.durationSec) > 1e-6) out.push(`${id}: ${s.durationSec} s in the sheet, ${p.durationSec} s on screen`);
    for (const [t, ...at] of s.listener) { const k = p.camera.reduce((m, c) => (Math.abs(c[0] - t) < Math.abs(m[0] - t) ? c : m)); if (Math.hypot(k[1] - at[0], k[2] - at[1], k[3] - at[2]) > 0.02) out.push(`${id}: listener is not at the camera at ${t} s`); }
    for (const c of s.cues) if (c.who) for (const h of c.hits) {
      const o = p.objects[c.who], a = o.track[0], b = o.track.at(-1), u = o.track.length > 1 ? (h.t - a[0]) / (b[0] - a[0]) : 0;
      if (Math.hypot(a[1] + (b[1] - a[1]) * u - h.at[0], a[3] + (b[3] - a[3]) * u - h.at[2]) > 0.9) out.push(`${c.id}: ${h.t} s is not at the person`);
    }
  }
  check('listener follows the camera and sources follow their props', out);
}

// --- 3. the tense hospital opening ------------------------------------------------------------------------------------
const pyChecks = (label, ...args) => {
  const r = python(...args);
  for (const l of r.stdout.trim().split('\n').filter(Boolean)) { const [ok, ...rest] = l.split('|'); check(rest[0], ok === 'ok' ? [] : [rest[1] ?? 'failed'], rest[1]); }
  if (r.status) check(label, [r.stderr.trim().split('\n').at(-1)]);
};
{
  const manifest = JSON.parse(text('AUDIO/spatial_manifest.json')), seq = manifest.sequences.stage01_hospital_opening, ids = seq.sources.map((s) => s.id), out = [];
  const want = ['sub_tension_heartbeat_bed', 'oppenheimer_quiet_drone', 'hospital_hvac_vent_bed', 'distant_ecg_monitor_beep', 'fluorescent_ballast_hum_crackle', 'hospital_sign_letter_arc', 'night_cricket_chorus', 'slow_steps_into_hospital', 'corridor_footsteps_glazed_tile', 'gurney_wheel_rattle_brake', 'wing_door_hinge_creak', 'ambulance_diesel_idle_occluded', 'distant_siren_tail_behind_glass', 'portico_glazing_wind_resonance', 'oppenheimer_tension_swell', 'HELD_SILENCE_BEAT', 'subtle_post_silence_cue_hook'];
  if (manifest.schemaVersion !== '2.1' || manifest.voiceoverStatus !== 'DISABLED_AWAITING_CLIENT_SCRIPT') out.push('schema version or voiceover status is wrong');
  if (JSON.stringify(ids) !== JSON.stringify(want)) out.push(`manifest sources are ${ids.join(', ')}`);
  for (const f of ['AUDIO/spatial_manifest.json', 'AUDIO/scene_cues.json']) if (/LOC_HS_028/.test(text(f))) out.push(`${f} uses LOC_HS_028`);
  const tiredTube = JSON.parse(text('src/lifeInMotion/stages/hospitalFlicker.ts').match(/TUBE_FIXTURES_Z = (\[[^\]]+\])/)[1])[2];
  for (const scene of HOSPITAL) {
    const s = sheet.scenes[scene], has = new Map(s.cues.map((c) => [c.id.split('/')[1], c]));
    for (const id of want) if (!has.has(id)) out.push(`${scene}: no ${id}`);
    for (const [k, c] of has) if (/^gurney/.test(k) && c.enabled !== false) out.push(`${scene}: ${k} sounds, but the gurney is parked`);
    if (has.get('corridor_footsteps_glazed_tile').hits.at(-1).t >= seq.tensionAutomation.silenceGate.startSec) out.push(`${scene}: the nurse is heard in the silence`);
    if (s.cues.some((c) => /LOC_HS_035|ballast/.test(JSON.stringify([c.stem, c.hits])) && Math.abs(c.position[0][3] - tiredTube) > 0.01)) out.push(`${scene}: a tube hums that is not the flickering one`);
    if (has.get(want.at(-1))?.enabled !== false) out.push(`${scene}: the cue after the silence is not switched off`);
    if (s.cues.some((c) => c.enabled !== false && /NEWBORN|LOC_HS_029|VOICE|HUM_(?!FS)/.test(JSON.stringify([c.stem, c.hits])))) out.push(`${scene}: a voice is switched on`);
    if (JSON.stringify(s.silenceGate) !== JSON.stringify({ ...seq.tensionAutomation.silenceGate, floorDbfs: -42 })) out.push(`${scene}: silence gate differs from the manifest`);
  }
  check('all 17 hospital cues are in the manifest, the film and the hospital mix; the last one is off and nobody speaks', out);

  const bundle = await esbuild.build({ stdin: { contents: "export { computeTubeFlicker, getHospitalSignFlicker, SIGN_FLICKER } from './src/lifeInMotion/stages/hospitalFlicker'; export { hashU32, hashFloat01 } from './src/surat/world/deterministicRng';", resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' });
  const ts = await import(`data:text/javascript,${encodeURIComponent(bundle.outputFiles[0].text)}`);
  const py = JSON.parse(python(file('scripts/audio/check_tense.py'), '--flicker').stdout), far = []; let worst = 0, n = 0;
  [1, 2].forEach((k, row) => { for (let i = 0; i <= 3600; i++, n++) worst = Math.max(worst, Math.abs(ts.computeTubeFlicker(i / 300, k, 101) - py.flicker[row][i])); });
  if (worst > 1e-12) far.push(`brightness differs by ${worst}`);
  py.sign.forEach(([level, afterglow, arc, phase], i) => { const s = ts.getHospitalSignFlicker(i, 30); if (s.phase !== phase || Math.max(Math.abs(s.level - level), Math.abs(s.afterglow - afterglow), Math.abs(s.arc - arc)) > 1e-12) far.push(`name board letter on frame ${i}`); });
  py.u32.forEach((v, i) => { if (v !== ts.hashU32((i * 2654435761) % 2 ** 32)) far.push(`hashU32 of item ${i}`); });
  let at = 0; for (let i = -2; i < 60; i++) for (const salt of [0, 1, 101, 9999]) if (py.f01[at++] !== ts.hashFloat01(i, salt)) far.push(`hashFloat01(${i}, ${salt})`);
  check('Python and TypeScript flicker are the same', far, `${n} moments 1/300 s apart, largest difference ${worst}; ${py.u32.length + py.f01.length} hashes equal`);
}
if (STAGE1) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-check-'));
  try {
    const mix = python(file('scripts/audio/render_mixes.py'), 'hospital', '--jobs', '1', '--out', dir), alone = python(file('scripts/spatial_audio_71.py'), '--manifest', file('AUDIO/spatial_manifest.json'), '--sequence', 'stage01_hospital_opening', '--out-71', path.join(dir, 'manifest_71.wav'), '--downmix-stereo', path.join(dir, 'manifest_stereo.wav'));
    check('the hospital renders from the cue sheet and from the manifest', [mix, alone].filter((r) => r.status).map((r) => r.stderr.trim().split('\n').at(-1)), mix.stdout.trim().split('\n').at(-1).replace(/ +/g, ' '));
    const loud = [['manifest_71.wav', -24, -2], ['manifest_stereo.wav', -16, -1], ['renders/audio/hospital.wav', -19, -1], ['renders/audio/hospital_71.flac', -24, -2]].map(([f, lufs, top]) => {
      const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-nostdin', '-i', path.join(dir, f), '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, t = e.slice(e.indexOf('Summary:'));
      const got = +t.match(/I:\s+(-?[\d.]+) LUFS/)[1], tp = +t.match(/Peak:\s+(-?[\d.]+) dBFS/)[1];
      return { text: `${path.basename(f)} ${got} LUFS ${tp} dBTP`, ok: Math.abs(got - lufs) <= 0.6 && tp <= top };
    });
    check('hospital loudness and true peak are on target, measured by ffmpeg', loud.filter((l) => !l.ok).map((l) => l.text), loud.map((l) => l.text).join('; '));
    pyChecks('tense checks ran', file('scripts/audio/check_tense.py'), ...['manifest_71.wav', 'manifest_stereo.wav', 'renders/audio/hospital.wav', 'renders/audio/hospital_71.flac'].map((f) => path.join(dir, f)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(`\n${passed} passed, ${failed} failed (hospital opening only)`);
  process.exit(failed ? 1 : 0);
}
pyChecks('tense checks ran', file('scripts/audio/check_tense.py'), file('renders/audio/hospital.wav'), file('renders/audio/hospital_71.flac'), file('renders/audio/a-life-in-motion.wav'), file('renders/audio/a-life-in-motion_71.flac'));

// --- 4. the engine, the mixes and Remotion --------------------------------------------------------------------------
pyChecks('engine checks ran', file('scripts/audio/check_engine.py'), ...(FULL ? ['--full'] : []));
const mixes = Object.entries(sheet.mixes), sum = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
{
  const out = [], levels = JSON.parse(text('renders/audio/levels.json')), got = [];
  for (const [name, m] of mixes) {
    const f = file('public/audio', `${name}.m4a`), want = m.scenes.reduce((n, s) => n + sheet.scenes[s].durationSec, 0);
    if (!fs.existsSync(f)) { out.push(`${name}: not rendered`); continue; }
    const info = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-nostdin', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet,astats=metadata=0', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const tail = info.slice(info.indexOf('Summary:')), lufs = +tail.match(/I:\s+(-?[\d.]+) LUFS/)[1], tp = +tail.match(/Peak:\s+(-?[\d.]+) dBFS/)[1];
    const [, h, mi, s] = info.match(/Duration: (\d+):(\d+):([\d.]+)/), sec = +h * 3600 + +mi * 60 + +s;
    if (Math.abs(sec - want) > 0.05) out.push(`${name}: ${sec} s long, picture is ${want} s`);
    if (Math.abs(lufs - m.targetLufs) > 0.6) out.push(`${name}: ${lufs} LUFS, wanted ${m.targetLufs}`);
    if (tp > -1) out.push(`${name}: true peak ${tp} dBTP`);
    if (levels[name]?.['71'].truePeakDb > -2) out.push(`${name}: 7.1 true peak ${levels[name]['71'].truePeakDb} dBTP`);
    got.push(`${name} ${lufs}`);
  }
  if (sheet.mixes['a-life-in-motion'].targetLufs < -16 || sheet.mixes['a-life-in-motion'].targetLufs > -14) out.push('film target is outside -16..-14 LUFS');
  check('mixes match the picture length, loudness target and peak limit', out, `${got.join(', ')} LUFS`);
}
{
  const out = [], root = text('src/Root.tsx'), code = ['src/compositions/ALifeInMotion.tsx', 'src/compositions/SuratStreet3D.tsx'].map(text).join('\n'), known = text('src/audio/SceneAudio.tsx');
  for (const [name, m] of mixes) { if (!known.includes(`'${name}'`)) out.push(`${name}: missing from SceneMix`); if (!code.includes(name)) out.push(`${name}: no composition plays it`); for (const id of m.compositions) if (!root.includes(`id="${id}"`)) out.push(`${id}: not registered`); }
  check('every mix is played by a registered composition', out);
}
{
  const audio = /\.(wav|mp3|m4a|flac|ogg|aac|f32)$/, seen = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => audio.test(f));
  check('no audio file can reach Git', seen);
}
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-check-')), names = FULL ? mixes.map(([n]) => n) : ['old-age'], out = [];
  try {
    const r = python(file('scripts/audio/render_mixes.py'), ...names, '--out', dir);
    if (r.status) out.push(r.stderr.trim().split('\n').at(-1));
    else for (const n of names) for (const f of [`public/audio/${n}.m4a`, `renders/audio/${n}_71.flac`, `renders/audio/${n}.wav`]) if (sum(path.join(dir, f)) !== sum(file(f))) out.push(`${f} differs between two renders`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  check('a second render from scratch is byte-identical', out, names.join(', '));
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
