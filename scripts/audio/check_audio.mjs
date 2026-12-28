/**
 * Checks the sound of the film without listening to it.
 *
 *   node scripts/audio/check_audio.mjs          cue sheet, stems, picture sync, engine, mixes, one repeat render
 *   node scripts/audio/check_audio.mjs --full   also renders every mix a second time and compares the files
 *
 * Picture sync is measured, not recomputed: the project's own solvePose() is run frame by frame, and the foot,
 * cane hand and writing hand are watched for the moment they land, stop or turn.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { poseKit, probeComposition, ROOT } from './scene_probe.mjs';

const FULL = process.argv.includes('--full');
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
const sheet = JSON.parse(text('AUDIO/scene_cues.json'));
const cues = Object.entries(sheet.scenes).flatMap(([id, s]) => s.cues.map((c) => ({ c, s, scene: id })));
const live = cues.filter(({ c }) => c.enabled !== false);

const library = ['01_HUMAN', '02_THRILLER', '03_VEHICLES', '04_ENVIRONMENT', '05_WEATHER', '06_FOLEY', '07_LOCATIONS'].flatMap((d) => (fs.existsSync(file('AUDIO', d)) ? fs.readdirSync(file('AUDIO', d), { recursive: true }).map((f) => file('AUDIO', d, String(f))) : []));
const stemFile = (id) => [file('AUDIO/10_PROCESSED', `${id}.wav`), file('AUDIO/09_ORIGINAL_SYNTHESIS', `${id}.wav`), ...library.filter((f) => path.basename(f).startsWith(`${id}_`))].find((f) => fs.existsSync(f));
const stems = new Map();
{
  const bad = [];
  for (const id of new Set(cues.flatMap(({ c }) => (c.hits ?? [c]).map((h) => h.stem)))) {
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
      if (!(h.rate === undefined || (h.rate > 0.7 && h.rate < 1.4))) shape.push(`${c.id}: rate ${h.rate}`);
      if (!h.at && !c.position) shape.push(`${c.id}: hit without a position`);
      if (Math.abs(h.db ?? 0) > 12) level.push(`${c.id}: hit trim ${h.db} dB`);
    }
    if ((c.startSec ?? 0) < 0 || (c.endSec ?? s.durationSec) > s.durationSec || (c.startSec ?? 0) >= (c.endSec ?? s.durationSec)) time.push(`${c.id}: ${c.startSec}..${c.endSec}`);
    if (!(c.levelDb >= -40 && c.levelDb <= 10)) level.push(`${c.id}: ${c.levelDb} dB`);
    if (![...(c.position ?? []), ...(c.hits ?? []).filter((h) => h.at).map((h) => [0, ...h.at])].every((k) => k.length === 4 && k.every((v) => Number.isFinite(v) && Math.abs(v) < 250))) shape.push(`${c.id}: bad position`);
    if ((c.occlusion ?? []).some(([, o]) => !(o >= 0 && o <= 1))) shape.push(`${c.id}: occlusion outside 0..1`);
    if (c.kind === 'loop' && !c.position) shape.push(`${c.id}: loop without a position`);
    if (c.enabled === false && !c.note) shape.push(`${c.id}: disabled without a note`);
  }
  check('cues fall inside their scene', time, `${live.length} live cues, ${live.reduce((n, { c }) => n + (c.hits?.length ?? 1), 0)} events`);
  check('levels are sane', level); check('ids, positions, rates and occlusion are valid', shape);
}

// --- 2. picture sync --------------------------------------------------------------------------------------------
const { getPerson, solvePose, THREE, bone } = await poseKit();
const compositions = [...new Set(Object.values(sheet.scenes).map((s) => s.composition))];
const probes = {}; for (const id of compositions) probes[id] = await probeComposition(id, 1);
const probeOf = (scene) => probes[sheet.scenes[scene].composition].find((p) => p.id === scene) ?? probes[sheet.scenes[scene].composition][0];
const DT = 1 / 240, START = -0.1; // start just before the scene so an event on its first frame is seen
/** World position of a joint, from the scene's own root track and solvePose. */
const joint = (o, name, t) => {
  const p = o.props, action = p.action ?? 'stand';
  const pose = solvePose(getPerson(p.who), { action, time: t, phase: p.phase ?? 0, stoop: p.stoop ?? 0, speed: p.speed, seat: p.seat, desk: p.desk, look: p.look });
  const j = pose.joint[bone(name)];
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
  const out = []; let worst = 0, n = 0;
  for (const { c, s, scene } of sync(kind)) {
    const lead = c.leadSec ?? 0, heard = c.hits.map((h) => h.t + lead);
    for (const [part, seen] of Object.entries(find(c, probeOf(scene), s.durationSec))) {
      const mine = part === 'all' ? heard : c.hits.filter((h) => h.tag === part).map((h) => h.t + lead);
      worst = Math.max(worst, pair(`${c.id}${part === 'all' ? '' : ` ${part}`}`, mine, seen, tol, s.durationSec, out, both)); n += mine.length;
    }
  }
  check(name, n ? out : ['nothing was compared'], `${n} events, worst ${(worst * 1000).toFixed(0)} ms, limit ${(tol * 1000).toFixed(0)} ms`);
};
const who = (c, p) => p.objects[c.who];

report('footsteps land when the foot stops moving forward', 'footstep', 0.034, (c, p, dur) => Object.fromEntries(['L', 'R'].map((side) => {
  const o = who(c, p), hits = [], v = (t) => forward(o, joint(o, `toe3-1.${side}`, t), joint(o, `toe3-1.${side}`, t + DT));
  for (let t = START, was = v(t - DT); t < dur; t += DT) { const now = v(t); if (was > 0.25 * o.props.speed && now <= 0.25 * o.props.speed) hits.push(t); was = now; }
  return [side, hits];
})));
report('cane taps land when the cane hand has slowed to a quarter of walking speed', 'cane', 0.034, (c, p, dur) => {
  const o = who(c, p), hits = [], v = (t) => forward(o, joint(o, 'wrist.R', t), joint(o, 'wrist.R', t + DT));
  const rest = 0.25 * o.props.speed;
  for (let t = START, was = v(t - DT); t < dur; t += DT) { const now = v(t); if (was > rest && now <= rest) hits.push(t); was = now; }
  return { all: hits };
});
report('pen strokes start where the writing hand turns', 'pen', 0.05, (c, p, dur) => {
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
  const beat = new Function('time', 'phase', `return ${expression('src/humans/pose.ts', /const beat = (time \* [\d.]+ \+ phase \* [\d.]+);/)}`), phase = who(c, p).props.phase ?? 0, hits = [];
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

// --- 3. the engine, the mixes and Remotion --------------------------------------------------------------------------
{
  const r = python(file('scripts/audio/check_engine.py'), ...(FULL ? ['--full'] : []));
  for (const l of r.stdout.trim().split('\n').filter(Boolean)) { const [ok, ...rest] = l.split('|'); check(rest[0], ok === 'ok' ? [] : [rest[1] ?? 'failed'], rest[1]); }
  if (r.status) check('engine checks ran', [r.stderr.trim().split('\n').at(-1)]);
}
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
