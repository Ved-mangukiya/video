/**
 * Writes AUDIO/scene_cues.json: what makes a sound in every scene, where it is and when.
 *
 * Nothing here is typed in by hand when the scene already knows it: people, birds, fans, clocks, curtains,
 * vehicles and the camera come from the running compositions (scene_probe.mjs), and step, cane, pen, blade
 * and gust times are solved from the same formulas that move them. Sounds with no visible action (birdsong,
 * far traffic, the next room) are placed by hand below and marked `"sync": "ambient"`.
 *
 * The tense hospital cues are designed in AUDIO/spatial_manifest.json; here they are moved onto the props of the
 * scene, and real footsteps replace the ones on the paper cue sheet.
 *
 *   node scripts/audio/build_cue_sheet.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { poseKit, probeComposition, ROOT } from './scene_probe.mjs';

const TAU = Math.PI * 2;
const { getPerson, stridePeriod, layout, traffic, heartPhase, LOOSE_PROPS } = await poseKit();
const round = (v, d = 3) => { const r = Math.round(v * 10 ** d) / 10 ** d; return r === 0 ? 0 : r; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
const seedOf = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const seeded = (name) => { let a = seedOf(name); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const at = (track, t) => {
  if (t <= track[0][0]) return track[0].slice(1);
  const n = track.findIndex((k) => k[0] >= t);
  if (n < 0) return track.at(-1).slice(1);
  const a = track[n - 1], b = track[n], u = (t - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * u);
};
/** Point given in an object's own frame (x right, y up, z forward) to world. */
const local = ([x, y, z], ry, [lx, ly, lz]) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), y + ly, z - lx * Math.sin(ry) + lz * Math.cos(ry)];

class Scene {
  constructor(probe, id, opts) {
    this.probe = probe; this.id = id; this.dur = probe.durationSec; this.opts = opts; this.cues = [];
    this.cam = probe.camera.filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
  }
  all(re) { return Object.entries(this.probe.objects).filter(([k, o]) => re.test(o.component)).map(([k, o]) => ({ key: k, ...o, p: o.track[0].slice(1) })); }
  one(re, key) { return this.all(re).find((o) => !key || o.key === key); }
  person(name) { const o = this.probe.objects[name]; if (!o) throw new Error(`${this.id}: no person ${name}`); return { key: name, ...o, p: o.track[0].slice(1) }; }
  /** Occlusion over time from the camera position. */
  over(fn) { const k = []; for (let t = 0; t <= this.dur + 1e-6; t += 0.5) k.push([round(t, 2), round(fn(at(this.cam, t), t), 2)]); return k; }
  add(cue) {
    const { id, prop, stem, kind, levelDb, position, hits, sync, ...rest } = cue;
    if (hits && !hits.length) return;
    const still = (p) => (typeof p[0] === 'number' ? [[0, ...p]] : p);
    const tidy = (o) => (Array.isArray(o) ? o.map(tidy) : typeof o === 'number' ? round(o, 4) : o);
    this.cues.push({
      id: `${this.id}/${id}`, prop, kind, sync: sync ?? 'ambient', levelDb: round(levelDb, 1), ...(stem ? { stem } : {}),
      ...(position ? { position: still(position).map((k) => k.map((v) => round(v))) } : {}), ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, tidy(v)])),
      ...(hits ? { hits: hits.map((h) => ({ t: round(h.t, 4), stem: h.stem, ...(h.db ? { db: round(h.db, 1) } : {}), ...(h.rate ? { rate: round(h.rate) } : {}), ...(h.at ? { at: h.at.map((v) => round(v)) } : {}), ...(h.tag ? { tag: h.tag } : {}) })) } : {}),
    });
  }
  /** Numbers the hits, picks a stem that differs from the previous one and varies pitch and level a little. */
  vary(name, times, stems, { rate = 0.05, db = 2 } = {}) {
    const r = seeded(`${this.id}/${name}`); let last = -1;
    return times.map((h) => {
      let n = Math.floor(r() * stems.length); if (n === last && stems.length > 1) n = (n + 1) % stems.length; last = n;
      const o = typeof h === 'number' ? { t: h } : h;
      return { ...o, stem: stems[n], rate: 1 + (r() - 0.5) * 2 * rate, db: (o.db ?? 0) + (r() - 0.5) * 2 * db };
    }).filter((h) => h.t >= 0 && h.t < this.dur - 0.05);
  }

  // --- things that move ---------------------------------------------------------------------------------
  /** One hit per heel strike: the left heel lands at cycle 0, the right at 0.5 (src/characters/gait.ts). */
  steps(name, stem, levelDb, { until = this.dur, ...more } = {}) {
    const o = this.person(name), { who, action, phase = 0 } = o.props, person = getPerson(who), speed = o.props.speed / (o.props.scale ?? 1), T = stridePeriod(person, speed, action), k = person.height / 1.75;
    const times = [];
    for (let n = Math.ceil(phase / Math.PI); ; n++) {
      const t = T * (n / 2 - phase / TAU);
      if (t > until) break;
      const left = n % 2 === 0;
      if (t >= 0) times.push({ t, tag: left ? 'L' : 'R', at: local(at(o.track, t), o.ry, [(left ? 1 : -1) * 0.052 * k, 0.02, (speed * T * 0.56) / 2]) });
    }
    this.add({ id: `${name}.steps`, prop: `${name}: footsteps (${o.props.feet})`, kind: 'hits', sync: 'footstep', who: name, levelDb, refDistM: 2, rolloff: 0.8, reverbSend: 1.1, lfeSend: 0.05, ...(until < this.dur ? { endSec: until } : {}), ...more, hits: this.vary(`${name}.steps`, times, 'ABCD'.split('').map((v) => `${stem}_${v}`)) });
    return { o, person };
  }
  /** Clothing: a soft brush between steps, or as the weight moves / the head turns when standing or sitting. */
  cloth(name, levelDb, y = 1.05, until = this.dur) {
    const o = this.person(name), { action, phase = 0 } = o.props, times = [];
    if (/walk/.test(action)) {
      const T = stridePeriod(getPerson(o.props.who), o.props.speed / (o.props.scale ?? 1), action);
      for (let n = 0; n < 60; n++) times.push({ t: T * (n / 2 + 0.31 - phase / TAU) - 0.21 });
    } else for (let n = 0; n < 40; n++) times.push({ t: (n - phase * 3.1) / 0.42 }); // a new gaze target every 1/0.42 s
    this.add({ id: `${name}.cloth`, prop: `${name}: clothing`, kind: 'hits', sync: /walk/.test(action) ? 'stride' : 'gaze', who: name, levelDb, refDistM: 1.6, rolloff: 1, hits: this.vary(`${name}.cloth`, times.filter((h) => h.t < until).map((h) => ({ ...h, at: local(at(o.track, Math.max(0, h.t)), o.ry, [0, y, 0.05]) })), 'ABCD'.split('').map((v) => `CLOTH_SHIFT_${v}`), { rate: 0.1, db: 2.5 }) });
  }
  creak(name, levelDb, stems = ['WOOD_CREAK_A', 'WOOD_CREAK_B', 'WOOD_CREAK_C'], every = 2) {
    const o = this.person(name), { phase = 0, seat = 0.46 } = o.props, times = [];
    for (let n = 0; n < 40; n++) if (n % every === 0) times.push({ t: (n - phase * 3.1) / 0.42 + 0.1, at: local(o.p, o.ry, [0, seat - 0.05, -0.05]) });
    this.add({ id: `${name}.seat`, prop: `${name}: seat creak`, kind: 'hits', sync: 'gaze', who: name, levelDb, refDistM: 1.6, rolloff: 1, hits: this.vary(`${name}.seat`, times, stems, { rate: 0.08, db: 2 }) });
  }
  /** Pen: the hand turns round at the peaks of sin(5.2 t + phase); a stroke starts at each. */
  writing(name, levelDb) {
    const o = this.person(name), { phase = 0, desk = 0.74 } = o.props, r = seeded(`${this.id}/${name}.pen`), times = [];
    const hand = local(o.p, o.ry, [-0.15, desk + 0.02, 0.42]);
    // The hand creeps along the line while it scribbles, so it turns where cos = -(0.05 × 0.13) / (0.005 × 5.2) (pose.ts).
    const turn = Math.acos(-0.25);
    for (let n = 0; n < 200; n++) { const t = (2 * Math.PI * Math.floor((n + 1) / 2) + (n % 2 ? -turn : turn) - phase) / 5.2; if (r() > 0.22) times.push({ t, at: hand }); }
    this.add({ id: `${name}.pen`, prop: `${name}: pen on paper`, kind: 'hits', sync: 'pen', who: name, levelDb, refDistM: 1.2, rolloff: 1, hits: this.vary(`${name}.pen`, times, 'ABCD'.split('').map((v) => `PENCIL_${v}`), { rate: 0.12, db: 3 }) });
    // The writing hand jumps back to the margin whenever 0.13 t wraps.
    this.add({ id: `${name}.paper`, prop: `${name}: hand back to the margin`, kind: 'hits', sync: 'margin', who: name, levelDb: levelDb + 2, refDistM: 1.2, rolloff: 1, hits: this.vary(`${name}.paper`, [1, 2].map((n) => ({ t: n / 0.13, at: hand })), ['PAPER_SLIDE_A', 'PAPER_SLIDE_B', 'PAPER_SLIDE_C']) });
  }
  clocks(levelDb, more = {}) {
    for (const c of this.all(/^WallClock$/)) {
      const sec = (f) => Math.floor(c.props.hour * 3600 + f / 30), hits = [];
      for (let f = 1; f < this.dur * 30; f++) if (sec(f) !== sec(f - 1)) hits.push({ t: f / 30, stem: sec(f) % 2 ? 'CLOCK_TICK' : 'CLOCK_TOCK' });
      this.add({ id: 'clock', prop: 'Wall clock', kind: 'hits', sync: 'clock', levelDb, position: c.p, refDistM: 1.5, rolloff: 0.8, hits, ...more });
    }
  }
  fans(levelDb) {
    for (const f of this.all(/^CeilingFan$/)) {
      const speed = f.props.speed ?? 2.6, third = TAU / 3, times = [];
      const bearing = (t) => { const c = at(this.cam, t); return Math.atan2(-(c[2] - f.p[2]), c[0] - f.p[0]); };
      const gap = (t) => { const g = (t * speed - bearing(t)) / third; return g - Math.round(g); };
      for (let t = 0, g = gap(0); t < this.dur; t += 0.002) { const n = gap(t + 0.002); if (g < 0 && n >= 0 && n - g < 0.5) times.push({ t: t + 0.001, b: bearing(t) }); g = n; }
      // The stem's rush peaks 0.31 s in, so it starts that much earlier.
      this.add({ id: 'fan.blades', prop: 'Ceiling fan: blade passing the camera side', kind: 'hits', sync: 'blade', leadSec: 0.31, levelDb, refDistM: 1.8, rolloff: 0.7, hits: this.vary('fan', times.map(({ t, b }) => ({ t: t - 0.31, at: [f.p[0] + 0.45 * Math.cos(b), f.p[1], f.p[2] - 0.45 * Math.sin(b)] })), ['FAN_BLADE_A', 'FAN_BLADE_B', 'FAN_BLADE_C'], { rate: 0.03, db: 1.2 }) });
      this.add({ id: 'fan.motor', prop: 'Ceiling fan: motor', kind: 'loop', sync: 'steady', stem: 'FAN_MOTOR', levelDb: levelDb - 9, position: f.p, refDistM: 1.8, rolloff: 0.7 });
    }
  }
  /** Curtains and washing lift at the peaks of the wind force used by the cloth simulation. */
  drapes(levelDb) {
    this.all(/^Curtain$/).forEach((c, i) => {
      const { phase = 0, wind = 1, height, washing } = c.props, gust = (t) => { const T = t + phase, y = -height * 0.6; return 0.5 + 0.38 * Math.sin(T * 0.83) + 0.27 * Math.sin(T * 1.91 + 1.1) + 0.16 * Math.sin(T * 4.3 + y * 3.1); };
      const lead = washing ? 0.3 : 0.8, hits = [], rings = [], name = `${washing ? 'washing' : 'curtain'}${i + 1}`;
      for (let t = 0.01; t < this.dur; t += 0.01) if (gust(t) > gust(t - 0.01) && gust(t) >= gust(t + 0.01) && gust(t) > 0.55) {
        hits.push({ t: t - lead, db: 9 * (gust(t) - 1.1), at: local(c.p, c.ry, [0, -height * 0.6, 0.1]) });
        if (gust(t) > 0.95) rings.push({ t: t - 0.05, at: c.p });
      }
      const stems = 'ABCD'.split('').map((v) => `${washing ? 'SHEET_FLAP' : 'CURTAIN_GUST'}_${v}`);
      this.add({ id: name, prop: washing ? 'Washing on the line' : 'Curtain', kind: 'hits', sync: 'gust', leadSec: lead, drape: c.key, levelDb: levelDb + 20 * Math.log10(wind / 2), refDistM: 1.6, rolloff: 0.8, hits: this.vary(name, hits, stems, { rate: 0.08, db: 1.5 }) });
      if (!washing) this.add({ id: `${name}.rings`, prop: 'Curtain rings', kind: 'hits', sync: 'gust', leadSec: 0.05, drape: c.key, levelDb: levelDb - 8, refDistM: 1.6, rolloff: 0.9, hits: this.vary(`${name}.rings`, rings, ['RING_CLINK_A', 'RING_CLINK_B', 'RING_CLINK_C'], { rate: 0.08 }) });
    });
  }
  trees(levelDb, more = {}, near = 26) {
    const mid = at(this.cam, this.dur / 2);
    this.all(/^Tree$/).forEach((o, i) => {
      if (Math.hypot(o.p[0] - mid[0], o.p[2] - mid[2]) > near) return;
      this.add({ id: `tree${i + 1}`, prop: 'Neem tree: leaves', kind: 'loop', sync: 'steady', stem: 'LEAVES', levelDb, position: [o.p[0], o.p[1] + 4.2, o.p[2]], rate: 0.94 + 0.03 * (i % 5), offsetSec: 1.7 * i, refDistM: 5, rolloff: 0.9, ...more });
    });
  }
  /** The nearest outdoor units of air-conditioners to a point [x, z]. */
  coolers(levelDb, count, [x, z], more = {}) {
    const far = (o) => Math.hypot(o.p[0] - x, o.p[2] - z), list = this.all(/^AirConditioner$/).sort((a, b) => far(a) - far(b)).slice(0, count);
    if (!list.length) console.warn(`${this.id}: no air-conditioners found on the house fronts, so they stay silent`);
    list.forEach((o, i) => this.loop(`ac${i + 1}`, 'Air-conditioner outdoor unit', 'AC_UNIT', levelDb, o.p, { rate: 1 - 0.03 * i, offsetSec: 1.3 * i, ...more }));
    return list;
  }
  /** Traffic on the move: engine and tyres travel with the vehicle, and each axle knocks on the speed breaker. */
  traffic(wet) {
    const sound = { auto: ['AUTO_RUN', 0, 0.45, -0.7], scooter: ['SCOOTER_RUN', -2, 0.35, -0.4], sedan: ['SEDAN_RUN', -5, 0.5, 1.2], ambassador: ['SEDAN_RUN', -4, 0.55, 1.3], coach: ['SEDAN_RUN', 1, 0.8, 4.2] }, low = { ambassador: 0.88, coach: 0.66 };
    for (const m of traffic.MOVERS) {
      const o = this.probe.objects[m.id];
      if (!o) { console.warn(`${this.id}: ${m.id} is not on the road`); continue; }
      const [stem, db, high, engineZ] = sound[m.kind], path = (dz, up) => { const k = []; for (let t = -0.5; t <= this.dur + 0.51; t += 0.25) { const p = traffic.moverAt(m, t); k.push([t, ...local([p.x, p.y, p.z], p.yaw, [0, up, dz])]); } return k; };
      const more = { mover: m.id, doppler: true, refDistM: 3, rolloff: 1, sync: 'traffic' };
      this.loop(`${m.id}.engine`, `${m.id}: engine`, stem, db, path(engineZ, high), { ...more, ...(low[m.kind] ? { rate: low[m.kind] } : {}), lfeSend: 0.2 });
      this.loop(`${m.id}.tyres`, `${m.id}: tyres on the ${wet ? 'wet ' : ''}road`, wet ? 'TYRE_WET' : 'TYRE_DRY', db + (wet ? -3 : -11), path(0, 0.1), { ...more, rate: { auto: 0.96, scooter: 1.08, sedan: 0.9, ambassador: 0.88, coach: 0.74 }[m.kind] });
      const size = layout.VEHICLE_SIZE[m.kind], hits = [];
      for (const [tag, dz] of [['front', size.front], ['rear', size.rear]]) for (let t = 0, was = 0; t < this.dur; t += 0.002) {
        const p = traffic.moverAt(m, t), [x, , z] = local([p.x, 0, p.z], p.yaw, [0, 0, dz]), h = layout.getBreakerHeight(x, z);
        if (h > 0 && was === 0) hits.push({ t, tag, at: [x, p.y + 0.2, z], db: tag === 'rear' ? 1 : 0 });
        was = h;
      }
      this.add({ id: `${m.id}.breaker`, prop: `${m.id}: axles over the speed breaker`, kind: 'hits', sync: 'breaker', mover: m.id, levelDb: { auto: 2, scooter: -2, sedan: 0, ambassador: 0, coach: 3 }[m.kind], refDistM: 3, rolloff: 0.9, lfeSend: 0.25, hits: this.vary(`${m.id}.breaker`, hits, V3('BUMP'), { rate: 0.05, db: 1 }) });
    }
  }
  /** Hand-placed one-shots without a visible action. */
  spots(id, prop, stems, levelDb, list, more = {}) {
    this.add({ id, prop, kind: 'hits', levelDb, refDistM: 4, rolloff: 0.7, ...more, hits: this.vary(id, list.map(([t, ...p]) => ({ t, at: p.length ? p : undefined })), stems, { rate: 0.03, db: 1.5 }) });
  }
  bed(id, prop, stem, levelDb, more = {}) { this.add({ id, prop, kind: 'bed', sync: 'steady', stem, levelDb, ...more }); }
  loop(id, prop, stem, levelDb, position, more = {}) { this.add({ id, prop, kind: 'loop', sync: 'steady', stem, levelDb, position, refDistM: 3, rolloff: 0.8, ...more }); }
  off(id, prop, note, cue) { this.add({ id, prop, enabled: false, note, ...cue }); }
  done() { return { composition: this.probe.composition, durationSec: this.dur, ...this.opts, listener: this.cam.map((k) => k.map((v) => round(v))), cues: this.cues }; }
}
const TUBES = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lifeInMotion/stages/hospitalFlicker.ts'), 'utf8').match(/TUBE_FIXTURES_Z = (\[[^\]]+\])/)[1]);
/** The gutter grates nearest the camera, from road.tsx. */
const GRATES = (() => { const m = fs.readFileSync(path.join(ROOT, 'src/surat/world/road.tsx'), 'utf8').match(/for \(const z of (\[[^\]]+\])\) h\.place\(\[s \* ([\d.]+)/); return JSON.parse(m[1]).filter((z) => z < 9 && z > -15).flatMap((z) => [[-m[2], z], [+m[2], z]]).slice(0, 4); })();
const V3 = (n) => ['A', 'B', 'C'].map((v) => `${n}_${v}`);

// --- scenes ---------------------------------------------------------------------------------------------------

const ENGINE = path.join(ROOT, 'scripts', 'spatial_audio_71.py'), MANIFEST = path.join(ROOT, 'AUDIO', 'spatial_manifest.json');
const tense = JSON.parse(execFileSync('python3', ['-I', ENGINE, '--manifest', MANIFEST, '--sequence', 'stage01_hospital_opening', '--print-cues'], { encoding: 'utf8' }));
/** Recordings and designed stems that beat the library file named on the cue sheet. */
const BETTER = { LOC_HS_005: 'MONITOR_BEEP', LOC_HS_006: 'MONITOR_BEEP', LOC_HS_010: 'TROLLEY_ROLL', LOC_HS_033: 'AMBULANCE_IDLE', FOL_DR_011: 'HINGE_CREAK' };

const hospital = (s) => {
  const inside = (c) => smooth((2.5 - c[2]) / 7); // 0 in the forecourt, 1 well past the entrance at z = -2
  const outer = s.over((c) => 0.05 + 0.75 * inside(c)), inner = s.over((c) => 0.7 * (1 - inside(c)));
  // Extras of the picture that are not on the cue sheet.
  s.bed('city', 'City beyond the gate', 'CITY_FAR', -20, { occlusion: outer, envelopeDb: s.over((c) => -18 * inside(c)) });
  s.trees(-17, { occlusion: outer }, 40);
  // Night: no birds. Water still falls from the porch edge into the puddles.
  // Only the porch edge: the drops off the name board fall 10 cm onto the porch roof, too little to hear. They stop being drawn once the camera is indoors.
  const porch = s.one(/^Drips$/), { from, seed } = porch.props, falls = [], shown = porch.still ?? s.dur;
  for (let i = 0; i < from.length; i += 4) { const [x, y, z, ground] = from.slice(i, i + 4), period = 0.9 + 2.2 * seed[i], fall = Math.sqrt((y - ground) / 4.9); if (y - ground > 1 && fall < period) for (let n = 0; n < s.dur; n++) { const t = (n - seed[i + 1]) * period + fall; if (t >= 0 && t < shown) falls.push({ t, at: [x, ground + 0.02, z] }); } }
  s.add({ id: 'porchdrips', prop: 'Porch dripping after rain', kind: 'hits', sync: 'drip', levelDb: -18, refDistM: 4, rolloff: 0.7, occlusion: outer, hits: s.vary('porchdrips', falls.sort((a, b) => a.t - b.t), 'ABCD'.split('').map((v) => `DROP_PAVER_${v}`), { rate: 0.12, db: 3 }) });
  const amb = s.one(/Ambulance/), part = (x, y, z) => local(amb.p, amb.ry, [x, y, z]);
  const closed = 'The ambulance doors and ramp stay shut in this shot. Enable when they move and set t to the moment rearDoorsOpenPhase / rampDeployPhase changes.';
  s.off('ambulance.latch', 'Ambulance: rear door latch', closed, { kind: 'hits', levelDb: -4, refDistM: 2.5, rolloff: 0.8, hits: [{ t: 1, stem: 'DOOR_LATCH', at: part(0, 1.05, -2.4) }] });
  s.off('ambulance.hinge', 'Ambulance: rear door hinges', closed, { kind: 'hits', levelDb: -8, refDistM: 2.5, rolloff: 0.8, hits: [{ t: 1.2, stem: 'HINGE_CREAK', at: part(-0.89, 1.3, -2.38) }, { t: 1.6, stem: 'HINGE_CREAK', at: part(0.89, 1.3, -2.38), rate: 1.06 }] });
  s.off('ambulance.ramp', 'Ambulance: ramp unfolding', closed, { kind: 'hits', levelDb: -4, refDistM: 2.5, rolloff: 0.8, hits: [{ t: 3, stem: 'RAMP_UNFOLD', at: part(0, 0.25, -3.1) }] });
  s.coolers(-17, 2, [0, 5], { occlusion: outer });
  s.cloth('Nurse', -15, 1.05, tense.silenceGate.startSec);
  s.cloth('WaitingFather', -15, 0.8);
  s.creak('WaitingFather', -16);
  s.all(/^DripStand$/).forEach((stand, i) => {
    const drops = []; for (let t = 0.6 + 0.5 * i; t < s.dur; t += 1.35 + 0.17 * i) drops.push([t, stand.p[0], stand.p[1] + 1.45, stand.p[2]]);
    s.spots(`drip${i + 1}`, 'Infusion drops', V3('DRIP'), -20, drops, { refDistM: 1.2, rolloff: 1, occlusion: inner });
  });
  s.clocks(-10, { occlusion: inner, refDistM: 3, rolloff: 0.7 });

  // The cue sheet, moved onto the props. A prop the scene does not have yet keeps the position from the manifest.
  const wing = s.all(/^(WardDoor|WingDoor)/).filter((d) => Math.abs(d.p[0]) <= 1 && d.p[2] < -20)[0];
  const prop = (re, name, place) => { const o = s.one(re); if (!o) console.warn(`${s.id}: no ${name} in the scene, using the manifest position`); return o && place(o.p); };
  const where = {
    distant_ecg_monitor_beep: prop(/(Patient|Vitals?|Ecg|ECG|Bedside)\w*Monitor|^Monitor/, 'patient monitor', (p) => [p[0], Math.max(p[1], 1.52), p[2]]),
    fluorescent_ballast_hum_crackle: [0, 2.95, TUBES[2]],
    gurney_wheel_rattle_brake: prop(/Gurney|Stretcher/, 'gurney', (p) => p),
    wing_door_hinge_creak: wing && [0, 1.4, wing.p[2]],
    ambulance_diesel_idle_occluded: part(0, 0.72, 2.05),
    hospital_sign_letter_arc: [1.25, 4.9, 4.72],
    subtle_post_silence_cue_hook: wing && [0, 1.2, wing.p[2] - 0.1],
  };
  const muffled = { // glass and distance follow the camera, not the clock
    ambulance_diesel_idle_occluded: s.over((c) => 0.18 + 0.7 * inside(c)),
    distant_siren_tail_behind_glass: s.over((c) => 0.3 + 0.55 * inside(c)),
    hospital_sign_letter_arc: s.over((c) => 0.8 * inside(c)),
  };
  // The monitor beeps when its trace peaks: every whole number of heartPhase.
  const beeps = (a, b) => { const out = []; for (let n = Math.ceil(heartPhase(a) - 1e-6); ; n++) { let lo = a, hi = b; if (heartPhase(b) <= n) return out; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (heartPhase(m) < n) lo = m; else hi = m; } out.push(hi); } };
  for (const { fallback, id, stem, hits, startSec, endSec, ...cue } of tense.cues) {
    const base = id.split('.')[0];
    if (base === 'corridor_footsteps_glazed_tile') {
      s.steps('Nurse', 'STEP_RUBBER_TILE', cue.levelDb, { id, refDistM: cue.refDistM, rolloff: cue.rolloff, occlusion: inner, reverbSend: cue.reverbSend, until: tense.silenceGate.startSec });
      continue;
    }
    const better = (n) => BETTER[n] ?? n, swapped = BETTER[stem ?? hits?.[0].stem];
    if (swapped) { delete cue.clipSec; delete cue.seamless; }
    s.add({ ...cue, id, startSec, endSec, ...(stem ? { stem: better(stem) } : {}), ...(hits ? { hits: base === 'distant_ecg_monitor_beep' ? beeps(startSec, endSec).map((t) => ({ t, stem: 'MONITOR_BEEP' })) : hits.map((h) => ({ ...h, stem: better(h.stem) })) } : {}), ...(base === 'distant_ecg_monitor_beep' ? { sync: 'monitor' } : {}),
      ...(cue.position && where[base] ? { position: where[base] } : {}), ...(muffled[base] ? { occlusion: muffled[base] } : {}), ...(cue.group === 'floor' ? { envelopeDb: s.over((c) => -12 * (1 - inside(c))) } : {}) });
  }
  s.opts.silenceGate = tense.silenceGate;
};

/** What every home interior shares: the room, the window and what is in it. */
const home = (s, { city = -21, tone = -25, fan = -11 } = {}) => {
  s.bed('room', 'Room tone', 'ROOM_TONE', tone);
  s.loop('window.city', 'City through the window', 'CITY_FAR', city, [0, 1.5, -5.5], { occlusion: [[0, 0.5]], refDistM: 5, rolloff: 0.5 });
  s.drapes(-9);
  s.fans(fan);
  s.clocks(-10);
  s.trees(-16, { occlusion: [[0, 0.35]] });
};
const outWindow = { occlusion: [[0, 0.4]], refDistM: 5, rolloff: 0.5 };

const stage02 = (s) => {
  home(s);
  const baby = s.one(/^Newborn$/), breaths = [];
  for (let n = 0; n < 8; n++) breaths.push({ t: (TAU * n - Math.PI / 2 - (baby.props.phase ?? 0)) / 2.6, at: [baby.p[0], baby.p[1] + 0.12, baby.p[2]] });
  s.add({ id: 'newborn.breath', prop: 'Sleeping newborn: breath', kind: 'hits', sync: 'breath', levelDb: -9, refDistM: 1.4, rolloff: 0.8, hits: s.vary('breath', breaths, V3('NEWBORN_BREATH'), { rate: 0.03 }) });
  s.cloth('Mother', -13);
  s.spots('birds', 'Morning sparrows outside', V3('SPARROW'), -10, [[0.5, 1.4, 1.6, -7], [3.1, -1.6, 2.2, -8], [5.7, 0.8, 1.9, -7.5]], outWindow);
  s.spots('bulbul', 'Bulbul in the neem', V3('BULBUL'), -11, [[1.9, 2.4, 1.8, -9], [6.4, 1.2, 1.4, -9.4]], outWindow);
};
const stage03 = (s) => {
  s.bed('city', 'Lane beyond the courtyard wall', 'CITY_FAR', -23, { occlusion: [[0, 0.3]] });
  s.steps('Protagonist_early-childhood', 'STEP_CHILD_SANDAL', -5);
  s.cloth('Protagonist_early-childhood', -14, 0.6);
  s.cloth('Mother', -14);
  s.drapes(-3);
  s.trees(-12);
  const birds = s.all(/^AmbientBird$/);
  birds.forEach((b, i) => { // coo when the head comes up: the peak of sin(1.9 t + phase)
    const t = [0, 1, 2, 3].map((n) => (Math.PI / 2 + TAU * n - (b.props.phase ?? 0)) / 1.9).filter((v) => v >= 0)[i];
    s.add({ id: `pigeon${i + 1}`, prop: 'Pigeon on the wall', kind: 'hits', sync: 'peck', bird: b.key, levelDb: -7, position: b.p, refDistM: 3, rolloff: 0.8, hits: s.vary(`pigeon${i}`, [t], [`PIGEON_COO_${'AB'[i % 2]}`]) });
  });
  s.spots('sparrows', 'Sparrows in the neem', V3('SPARROW'), -8, [[0.3, 2.2, 4.1, -9.4], [2.4, -5.0, 4.5, -10], [4.6, 2.6, 4.4, -9.2], [6.6, -4.6, 4.2, -10.2]]);
  s.spots('bulbul', 'Bulbul', V3('BULBUL'), -9, [[1.5, -5.4, 4.9, -10.5], [5.6, 1.7, 5.0, -9.8]]);
};
const stage04 = (s) => {
  s.bed('room', 'Classroom tone', 'ROOM_TONE', -25);
  s.loop('nextclass', 'Class next door, no words', 'MURMUR_CLASS', -14, [-6, 1.6, -3], { occlusion: [[0, 0.72]], refDistM: 4, rolloff: 0.6 });
  s.fans(-12); s.clocks(-12);
  ['Protagonist_school-years', 'Classmate_A', 'Classmate_B'].forEach((n, i) => { s.writing(n, i ? -16 : -12); s.creak(n, i ? -15 : -12, undefined, 3); });
  s.cloth('Protagonist_school-years', -14, 0.7);
  s.cloth('Teacher', -15);
  s.add({ id: 'bell', prop: 'School bell in the yard', kind: 'hits', sync: 'story', levelDb: -5, position: [9, 3, -9], refDistM: 6, rolloff: 0.6, occlusion: [[0, 0.4]], reverbSend: 1.6, hits: [{ t: 0.35, stem: 'SCHOOL_BELL' }] });
  s.spots('chalk', 'Chalk on the board of the room behind', ['CHALK_A', 'CHALK_B', 'CHALK_C', 'CHALK_D'], -9, [5.0, 5.42, 5.8, 6.35, 6.7, 7.12].map((t) => [t, 0.8, 1.5, -5.6]), { occlusion: [[0, 0.6]] });
  s.trees(-14, { occlusion: [[0, 0.3]] });
  s.spots('birds', 'Birds in the school yard', [...V3('SPARROW'), 'BULBUL_A'], -10, [[2.9, 8.2, 2.6, -3.2], [5.9, 9.2, 2.8, 1.4]], outWindow);
};
const stage05 = (s) => {
  home(s, { city: -18 });
  const n = 'Protagonist_adolescence', lap = s.one(/^Laptop$/).p;
  s.writing(n, -10); s.creak(n, -9); s.cloth(n, -13, 0.8);
  s.loop('laptop', 'Laptop fan', 'LOC_ED_021', -25, [lap[0], lap[1] + 0.02, lap[2]], { refDistM: 1, rolloff: 1 });
  s.spots('crows', 'Crows settling outside', V3('CROW'), -12, [[1.6, 3.4, 2.2, -11], [4.7, -2.4, 2.8, -13]], outWindow);
  s.spots('horn', 'Horn in the lane below', ['HORN_AUTO'], -15, [[6.1, 4, -3, -14]], { ...outWindow, occlusion: [[0, 0.6]] });
};
const stage06 = (s) => {
  home(s, { city: -16 });
  const n = 'Protagonist_young-adulthood', lap = s.one(/^Laptop$/).p;
  s.writing(n, -10); s.creak(n, -9); s.cloth(n, -13, 0.8);
  s.loop('laptop', 'Laptop fan', 'LOC_ED_021', -23, [lap[0], lap[1] + 0.02, lap[2]], { refDistM: 1, rolloff: 1 });
  s.loop('scooter', 'Scooter passing in the lane below', 'SCOOTER_RUN', -9, [[1.4, -16, -4, -13], [6.6, 18, -4, -15]], { startSec: 1.4, endSec: 6.6, doppler: true, occlusion: [[0, 0.6]], refDistM: 5, rolloff: 0.8, envelopeDb: [[1.4, -14], [2.6, 0], [5.2, 0], [6.6, -14]] });
  s.spots('horn', 'Horn on the main road', ['HORN_FAR'], -14, [[2.2, -9, -2, -20]], { ...outWindow, occlusion: [[0, 0.6]] });
};
const stage07 = (s) => {
  home(s, { city: -20 });
  s.add({ id: 'kitchen', prop: 'Kitchen behind the camera: cutlery', kind: 'hits', levelDb: -7, position: [3.4, 1, 5.4], refDistM: 3, rolloff: 0.7, occlusion: [[0, 0.35]], reverbSend: 1.3, hits: [{ t: 0.6, stem: 'KITCHEN_FAR' }, { t: 5.3, stem: 'KITCHEN_FAR', rate: 0.96, db: -3 }] });
  s.loop('pot', 'Pot simmering in the kitchen', 'KETTLE', -16, [3.6, 0.95, 5.8], { occlusion: [[0, 0.4]] });
  const cups = s.all(/^Tumbler$/);
  s.spots('tumblers', 'Steel tumblers on the table', V3('STEEL_TOUCH'), -7, [[1.45, ...cups[0].p], [3.9, ...cups[2].p], [6.5, ...cups[1].p]], { refDistM: 1.5, rolloff: 0.8 });
  ['Protagonist_family-life', 'Wife', 'Daughter'].forEach((n) => { s.creak(n, -12, undefined, 3); s.cloth(n, -13, 0.75); });
  s.spots('crows', 'Evening crows', V3('CROW'), -14, [[2.9, 5, 2.6, -14]], outWindow);
};
const stage08 = (s) => {
  home(s, { city: -24, tone: -27, fan: -12 });
  const n = 'Protagonist_old-age', { o, person } = s.steps(n, 'STEP_OLD_SANDAL', -2), { speed, phase = 0 } = o.props;
  // The stick is carried forward with the opposite foot and set down at 0.98 of the left foot's cycle (caneTipAt in src/characters/gait.ts).
  const { action } = o.props, T = stridePeriod(person, speed, action), k = person.height / 1.75, taps = [];
  for (let n = Math.floor(phase / TAU); ; n++) { const t = T * (n + 0.98 - phase / TAU); if (t > s.dur) break; if (t >= 0) taps.push({ t, at: local(at(o.track, t), o.ry, [-0.285 * k, 0.01, 0.3 * speed * T + 0.17 * k]) }); }
  s.add({ id: 'cane', prop: 'Cane tip on the floor', kind: 'hits', sync: 'cane', who: n, levelDb: -3, refDistM: 2, rolloff: 0.8, reverbSend: 1.2, hits: s.vary('cane', taps, V3('CANE_TAP'), { rate: 0.03, db: 1.5 }) });
  s.cloth(n, -12);
  const b = s.one(/^AmbientBird$/), coos = [0, 1, 2, 3, 4].map((i) => (Math.PI / 2 + TAU * i - (b.props.phase ?? 0)) / 1.9).filter((t) => t < s.dur - 2);
  s.add({ id: 'pigeon', prop: 'Pigeon on the sill', kind: 'hits', sync: 'peck', bird: b.key, levelDb: -8, position: b.p, refDistM: 2.5, rolloff: 0.8, hits: s.vary('pigeon', [coos[0], coos[1]], ['PIGEON_COO_A', 'PIGEON_COO_C']) });
  s.spots('crows', 'Crows going home', V3('CROW'), -17, [[2.6, 6, 3, -18], [5.6, -5, 3.4, -20]], outWindow);
};

const street = (s) => {
  // It rains when the scene draws rain; harder rain is louder.
  const falling = s.one(/^Rainfall$/), rain = !!falling, pour = rain ? 20 * Math.log10(falling.props.intensity / 0.65) : 0;
  const under = { reverbSend: 0.7 }, near = (p) => Math.hypot(p[0], p[2] + 5);
  // Every shop bay: `at` turns a point in the shop's own frame (z out of the door) into the street's.
  const bays = s.all(/^ShopRow$/).flatMap((row) => row.props.shops.map((shop, i) => {
    const bay = (row.props.width - 0.3) / row.props.shops.length, x0 = -row.props.width / 2 + 0.15 + bay * (i + 0.5);
    return { ...shop, bay, at: (x, y, z) => local(row.p, row.ry, [x0 + x, y, z]) };
  })).sort((a, b) => near(a.at(0, 0, 0)) - near(b.at(0, 0, 0)));
  s.bed('city', 'City traffic beyond the block', 'CITY_FAR', -19, under);
  s.trees(rain ? -16 : -12);
  const waiting = s.probe.objects.Parked_AutoWest, hero = { p: waiting.track[0].slice(1), ry: waiting.ry };
  s.loop('auto.idle', 'Auto-rickshaw waiting for its passenger: engine', 'AUTO_IDLE', -5, local(hero.p, hero.ry, [0, 0.45, -0.95]), { refDistM: 2.5, rolloff: 0.9, lfeSend: 0.2 });
  s.traffic(rain);
  s.spots('horns', 'Horns down the road', ['HORN_AUTO', 'HORN_FAR'], -9, [[2.1, -3, 1, -62], [7.9, 4, 1, 24]], { refDistM: 8, rolloff: 0.6, reverbSend: 1.4 });
  const sole = rain ? ['STEP_WET', 'STEP_WET'] : ['STEP_SHOE_PAVER', 'STEP_SANDAL_PAVER'];
  s.steps('NPC_WalkerWest', sole[0], rain ? 1 : 0, { refDistM: 3 });
  s.steps('NPC_WalkerEast', sole[1], rain ? 0 : -1, { refDistM: 3 });
  const people = s.all(/^Human$/);
  // Everyone else who walks is heard too; distance decides how much.
  people.filter((o) => /walk/.test(o.props.action) && !/NPC_Walker(West|East)$/.test(o.key)).forEach((o) => s.steps(o.key, rain ? 'STEP_WET' : o.props.feet === 'shoes' ? 'STEP_SHOE_PAVER' : 'STEP_SANDAL_PAVER', rain ? 0 : -1, { refDistM: 3 }));
  people.filter((o) => !/^Rider_/.test(o.key)).forEach((o) => s.cloth(o.key, /walk/.test(o.props.action) ? -12 : -14));
  // Tea stall: pan and tray where chaiStall.tsx puts them; the steam rises from the pan.
  const { x: teaX, z: teaZ } = layout.TEA_STALL, teaY = layout.getFootpathElevation(teaX, teaZ), pan = s.one(/^Steam$/).p, table = [teaX + 0.12, teaY + 0.88, teaZ + 0.32];
  s.loop('kettle', 'Tea boiling in the pan on the stall', 'KETTLE', -8, [pan[0], pan[1] - 0.1, pan[2]], { refDistM: 2.5, rolloff: 0.8 });
  const r = seeded(`${s.id}/glasses`), clinks = []; for (let t = 0.7 + r(); t < s.dur - 0.5; t += 1.1 + 2.2 * r()) clinks.push([t, table[0] + 0.3 * (r() - 0.5), table[1] + 0.05, table[2] + 0.4 * (r() - 0.5)]);
  s.spots('glasses', 'Chai glasses on the counter', [...V3('GLASS_CLINK'), 'GLASS_SET_A', 'GLASS_SET_B'], 2, clinks, { refDistM: 2.5, rolloff: 0.8 });
  const elder = s.person('NPC_ChaiElder'), sips = [];
  // The glass is back down when fract(t / 6.5 + 0.21 phase) reaches 0.36 + 1/6.
  for (let n = 0; n < 5; n++) sips.push({ t: 6.5 * (n + 0.36 + 1 / 6 - 0.21 * (elder.props.phase ?? 0)), at: local(elder.p, elder.ry, [-0.12, 1.05, 0.3]) });
  s.add({ id: 'sip', prop: 'NPC_ChaiElder: glass lowered to the saucer', kind: 'hits', sync: 'sip', who: 'NPC_ChaiElder', levelDb: 0, refDistM: 2, rolloff: 0.8, hits: s.vary('sip', sips, V3('GLASS_SET')) });
  const friend = s.person('NPC_ChaiFriend').p;
  s.loop('murmur', 'Talk at the chai stall, no words', 'MURMUR_STREET', -9, [(elder.p[0] + friend[0]) / 2, 1.5, (elder.p[2] + friend[2]) / 2], { refDistM: 3, rolloff: 0.8 });
  const talker = s.person('NPC_CartCustomer').p;
  s.loop('murmur.far', 'Talk at the vegetable cart, no words', 'MURMUR_STREET', -13, [talker[0], 1.5, talker[2]], { refDistM: 5, rolloff: 0.7, rate: 0.93, offsetSec: 4.1 });
  const units = s.coolers(-13, 3, [0, -5]);
  s.loop('transformer', 'Pole transformer', 'LOC_HS_035', -12, [layout.TRANSFORMER_YARD.x, 1.6, layout.TRANSFORMER_YARD.z], { refDistM: 2.5, rolloff: 0.9, rate: 0.8 });
  const cart = LOOSE_PROPS.find((p) => p.id === 'VegetableCart');
  s.spots('scale', 'Pan of the vegetable seller\u2019s scale', V3('STEEL_TOUCH'), -8, [[2.9, 0.02], [6.1, 0.48]].map(([t, x]) => [t, ...local([cart.x, layout.getFootpathElevation(cart.x, cart.z), cart.z], cart.yaw, [x, 1.27, 0.36])]), { refDistM: 2, rolloff: 0.8 });
  const shades = bays.filter((b) => b.awning).slice(0, 3), awning = shades[0].at(0, 2.3, 1.2);
  s.spots('awning', 'Shop awnings in the breeze', V3('AWNING_FLAP'), -2, [1.4, 3.6, 4.3, 7.2, 9.1].map((t, i) => [t, ...shades[i % shades.length].at(0, 2.3, 1.2)]), { refDistM: 3, rolloff: 0.8 });
  const crown = (n) => { const t = layout.TREES[n]; return [t.x, 4.4, t.z]; }, rail = (id, dz) => { const p = layout.HERO_PLOTS.find((q) => q.id === id); return [p.x - Math.sign(p.x) * 0.9, layout.PLINTH_Y + p.floorH + 1.1, p.z + dz]; };
  const wire = layout.WIRE_SPANS.find((w) => w.from.id === 'psc_0:hv2'), hang = (u) => layout.sampleCatenary(wire.from.worldPos, wire.to.worldPos, wire.sag, 20)[Math.round(u * 20)].toArray();
  if (!rain) {
    s.spots('sparrows', 'Sparrows in the neem trees', V3('SPARROW'), -4, [[0.4, ...crown(0)], [2.6, ...crown(1)], [5.1, ...crown(2)], [7.0, ...crown(1)], [9.7, ...crown(3)]]);
    s.spots('bulbul', 'Bulbul on a balcony', V3('BULBUL'), -1, [[3.7, ...rail('TapiChaiArcade', 1)], [8.6, ...rail('EastResidence', 0)]]);
    s.spots('crows', 'Crow on the cable', V3('CROW'), -10, [[1.5, ...hang(0.7)], [6.2, ...hang(0.65)]]);
    // The pigeons that are drawn: places and turns from src/surat/world/pigeons.tsx. Bird i turns round every 3.1 + 1.3 i seconds, and coos as it starts to.
    const perch = [...fs.readFileSync(path.join(ROOT, 'src/surat/world/pigeons.tsx'), 'utf8').matchAll(/\['(\w+)', (-?[\d.]+)\]/g)].map(([, id, along]) => { const p = layout.HERO_PLOTS.find((q) => q.id === id); return [p.x, layout.PLINTH_Y + p.floors * p.floorH + 0.97 + 0.15, p.z + +along]; });
    s.spots('pigeons', 'Pigeon on a parapet: coos as it turns round', V3('PIGEON_COO'), -9, [[1, 1], [2, 1], [0, 3]].map(([i, n]) => [n * (3.1 + 1.3 * i), ...perch[i]]), { refDistM: 3 });
  } else {
    s.bed('rain.road', 'Rain on the road and pavers', 'RAIN_ROAD', -11 + pour);
    shades.forEach((b, i) => s.loop(`rain.awning${i + 1}`, 'Rain on a shop awning', 'RAIN_ROOF', -7, b.at(0, 2.35, 0.8), { refDistM: 3, rolloff: 0.7, rate: 1 - 0.04 * i, offsetSec: 3.1 * i }));
    s.loop('rain.tarpaulin', 'Rain pattering on the tea stall tarpaulin', 'RAIN_CANVAS', -4 + pour, [teaX + 0.1, teaY + 2.15, teaZ], { refDistM: 3, rolloff: 0.8 });
    s.loop('rain.cart', 'Rain on the vegetable cart canopy', 'RAIN_CANVAS', -8, [cart.x, 2.3, cart.z], { refDistM: 3, rolloff: 0.8, rate: 1.06, offsetSec: 2.7 });
    // Each drop lands where and when rain.tsx lets it fall: 4.9 t² down to the ground below it.
    const { from, seed } = s.one(/^RoofDrips$/).props, ear = at(s.cam, s.dur * 0.7), edges = { tarpaulin: [], balcony: [] };
    for (let i = 0; i < from.length; i += 4) { const [x, y, z, ground] = from.slice(i, i + 4); edges[y < 2.5 ? 'tarpaulin' : 'balcony'].push({ x, z, ground, period: 0.9 + 2.2 * seed[i], shift: seed[i + 1], fall: Math.sqrt((y - ground) / 4.9), far: Math.hypot(x - ear[0], z - ear[2]) }); }
    edges.balcony = edges.balcony.sort((a, b) => a.far - b.far).slice(0, 24);
    for (const [name, list] of Object.entries(edges)) {
      const hits = list.flatMap((d) => { const out = []; for (let n = 0; n < s.dur; n++) { const t = (n - d.shift) * d.period + d.fall; if (d.fall < d.period && t >= 0) out.push({ t, at: [d.x, d.ground + 0.02, d.z] }); } return out; }).sort((a, b) => a.t - b.t);
      s.add({ id: `drips.${name}`, prop: name === 'tarpaulin' ? 'Drops off the tarpaulin edge' : 'Drops off the balconies', kind: 'hits', sync: 'drip', levelDb: name === 'tarpaulin' ? -6 : -3, refDistM: 2, rolloff: 0.9, hits: s.vary(`drips.${name}`, hits, 'ABCD'.split('').map((v) => `DROP_PAVER_${v}`), { rate: 0.12, db: 3 }) });
    }
    s.loop('rain.auto', 'Rain on the auto-rickshaw hood', 'RAIN_CANVAS', -7, local(hero.p, hero.ry, [0, 1.75, 0]), { refDistM: 2, rolloff: 0.9 });
    const car = s.one(/Sedan/); if (car) s.loop('rain.sedan', 'Rain on the parked car roof', 'RAIN_TIN', -8, [car.p[0], car.p[1] + 1.45, car.p[2]], { refDistM: 2, rolloff: 0.9 });
    if (units.length) s.loop('rain.ac', 'Rain on the air-conditioner casing', 'RAIN_TIN', -13, [units[0].p[0], units[0].p[1] + 0.3, units[0].p[2]], { refDistM: 2, rolloff: 0.9, rate: 1.08 });
    s.all(/^Tree$/).slice(0, 4).forEach((o, i) => s.loop(`rain.tree${i + 1}`, 'Rain in the neem canopy', 'RAIN_LEAVES', -10, [o.p[0], o.p[1] + 3.8, o.p[2]], { refDistM: 3.5, rolloff: 0.9, rate: 0.95 + 0.04 * i, offsetSec: 1.9 * i }));
    GRATES.forEach(([x, z], i) => s.loop(`gutter${i + 1}`, 'Water running into the gutter grate', 'GUTTER', -8, [x, 0.01, z], { refDistM: 2, rolloff: 0.9, rate: 1 - 0.05 * i, offsetSec: 2.3 * i }));
    s.spots('thunder', 'Distant thunder', V3('THUNDER'), 0, [[1.2, -60, 40, -180], [6.4, 90, 40, -160]], { refDistM: 60, rolloff: 1, lfeSend: 0.5 });
    s.off('umbrella', 'Rain on an umbrella', 'No umbrella exists in the scene yet. Enable and attach to the walker when one is added.', { kind: 'loop', stem: 'RAIN_CANVAS', levelDb: -8, position: s.person('NPC_WalkerEast').track.map(([t, x, y, z]) => [t, x, y + 1.9, z]), refDistM: 2, rolloff: 0.8 });
    s.all(/^AmbientBird$/).forEach((b, i) => { // one stroke per downbeat: sin(26 t + 6 phase) falling through zero
      const times = []; for (let n = 0; n < 60; n++) { const t = (Math.PI * (2 * n + 1) - 6 * (b.props.phase ?? 0)) / 26; times.push({ t: t - 0.03, at: at(b.track, t) }); }
      s.add({ id: `pigeon${i + 1}.wings`, prop: 'Pigeon flying over: wingbeats', kind: 'hits', sync: 'wing', leadSec: 0.03, bird: b.key, levelDb: -9, refDistM: 3, rolloff: 0.9, hits: s.vary(`wings${i}`, times, 'ABCD'.split('').map((v) => `WINGBEAT_${v}`)) });
    });
  }
};

// --- assemble -------------------------------------------------------------------------------------------------

const ROOM = {
  hospital: (({ tapsMs, gains, ...room }) => ({ profile: 'hospital_corridor_tense', ...room }))(JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).reverbProfiles.hospital_corridor_tense),
  home: { profile: 'home_room', rt60Sec: 0.42, sizeM: 4.2, dampHz: 4200, wet: 0.6, tail: 0.2 },
  yard: { profile: 'open_street', rt60Sec: 0.35, sizeM: 9, dampHz: 5200, wet: 0.7, tail: 0.1 },
  school: { profile: 'classroom', rt60Sec: 0.75, sizeM: 7, dampHz: 4600, wet: 0.7, tail: 0.26 },
  street: { profile: 'open_street', rt60Sec: 0.7, sizeM: 13, dampHz: 4200, wet: 0.8, tail: 0.12 },
};
const film = await probeComposition('ALifeInMotion-Landscape'), single = async (id) => (await probeComposition(id))[0];
const [hosp, old, land, port, wet] = [await single('Stage01-Hospital-Landscape'), await single('Stage08-OldAge-Landscape'), await single('SuratStreet3D-Landscape'), await single('SuratStreet3D-Portrait'), await single('SuratStreet3D-WetRain-Landscape')];
const plan = [
  ...[[hospital, 'hospital', -1], [stage02, 'home', -1], [stage03, 'yard', 0], [stage04, 'school', 0], [stage05, 'home', 0], [stage06, 'home', 0], [stage07, 'home', 0], [stage08, 'home', -1.5]].map(([make, room, trim], i) => [film[i].id, film[i], make, room, { filmTrimDb: trim, filmStartSec: film[i].fromSec }]),
  ['hospital', hosp, hospital, 'hospital', { targetLufs: -19 }],
  ['old-age', old, stage08, 'home', { targetLufs: -21 }],
  ['street', land, street, 'street', { targetLufs: -18 }],
  ['street-portrait', port, street, 'street', { targetLufs: -18 }],
  ['street-rain', wet, street, 'street', { targetLufs: -18 }],
];
const scenes = {};
for (const [id, probe, make, room, extra] of plan) { const s = new Scene(probe, id, { ...extra, reverb: ROOM[room] }); await make(s); scenes[id] = s.done(); }
const filmIds = film.map((f) => f.id);
const sheet = {
  schemaVersion: '1.0', generatedBy: 'scripts/audio/build_cue_sheet.mjs (do not edit by hand)',
  units: 'seconds, metres; levelDb is relative to a common reference loudness at refDistM; yaw 0 looks along -Z, positive to the right',
  mixes: {
    'a-life-in-motion': { compositions: ['ALifeInMotion-Landscape'], scenes: filmIds, crossfadeSec: 1, targetLufs: -15 },
    ...Object.fromEntries(plan.slice(8).map(([id, p]) => [id, { compositions: [p.composition, ...(id === 'hospital' ? ['Stage01-Hospital-Portrait'] : [])], scenes: [id], targetLufs: scenes[id].targetLufs }])),
  },
  scenes,
};
// One cue per line keeps diffs readable.
const line = (v) => JSON.stringify(v);
const text = `{\n${['schemaVersion', 'generatedBy', 'units'].map((k) => `  "${k}": ${line(sheet[k])},`).join('\n')}\n  "mixes": {\n${Object.entries(sheet.mixes).map(([k, v]) => `    "${k}": ${line(v)}`).join(',\n')}\n  },\n  "scenes": {\n${Object.entries(scenes).map(([k, { cues, ...head }]) => `    "${k}": {\n${Object.entries(head).map(([a, b]) => `      "${a}": ${line(b)},`).join('\n')}\n      "cues": [\n${cues.map((c) => `        ${line(c)}`).join(',\n')}\n      ]\n    }`).join(',\n')}\n  }\n}\n`;
JSON.parse(text);
fs.writeFileSync(path.join(ROOT, 'AUDIO', 'scene_cues.json'), text);
for (const [k, s] of Object.entries(scenes)) { const on = s.cues.filter((c) => c.enabled !== false); console.log(`${k.padEnd(22)} ${String(on.length).padStart(3)} cues, ${String(on.reduce((n, c) => n + (c.hits?.length ?? 1), 0)).padStart(4)} events, ${s.cues.length - on.length} disabled`); }
