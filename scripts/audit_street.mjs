/**
 * Street check without a renderer: node scripts/audit_street.mjs
 * Runs the real scene in Node, frame by frame, and fails when anything touches, floats or sinks,
 * when a material is out of its physical range, when a sign is missing in one language, or when cartoon shading is used.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { load, probeComposition } from './audio/scene_probe.mjs';

const kit = await load(`export { RemotionRoot } from './src/Root'; export { auditStreet, footError } from './src/surat/world/collisionAudit';
  export { auditMaterials } from './src/surat/world/materials'; export { LOOSE_PROPS, READY_PROPS } from './src/surat/StreetLife'; export { Heap } from './src/surat/streetKit'; export { getFootpathElevation } from './src/surat/world/worldLayout';
  export { SIGNS, signLines } from './src/surat/world/localizedSignage'; export * as THREE from 'three'; export { HERO_PLOTS, PLOTS } from './src/surat/world/worldLayout';`);
const { THREE } = kit;

/** Ground rectangle of a prop, taken from its own geometry. */
const props = kit.LOOSE_PROPS.map((p) => {
  const h = new kit.Heap(), box = new THREE.Box3();
  p.build(h);
  for (const g of Object.values(h.build())) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), mx = (box.min.x + box.max.x) / 2, mz = (box.min.z + box.max.z) / 2;
  return { id: p.id, group: 'prop', x: p.x + mx * c + mz * s, z: p.z - mx * s + mz * c, w: box.max.x - box.min.x, d: box.max.z - box.min.z, yaw: p.yaw, floor: box.min.y };
});
// Imported props carry their measured footprint; stacked ones stand on the lowest of the pile.
for (const p of kit.READY_PROPS) if (!p.up) props.push({ id: p.id, group: 'prop', x: p.x, z: p.z, w: p.w, d: p.d, yaw: p.yaw, floor: 0 });

const FPS = 30, [scene] = await probeComposition('SuratStreet3D-Landscape', 1), [rain] = await probeComposition('SuratStreet3D-WetRain-Landscape', 1);
const people = Object.entries(scene.objects).filter(([id, o]) => o.component === 'Human' && !/^Rider/.test(id));
/** Position of a recorded person at any time; holds the last place after the recording ends. */
const at = (track, t) => { let i = track.findIndex((k) => k[0] >= t - 1e-6); if (i < 0) i = track.length - 1; const b = track[i], a = track[Math.max(0, i - 1)], k = b[0] > a[0] ? Math.min(1, (t - a[0]) / (b[0] - a[0])) : 1; return [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k); };
const dynamic = (t) => people.map(([id, o]) => { const [x, , z] = at(o.track, t); return { id, group: 'person', x, z, w: 0.46, d: 0.3, yaw: o.ry }; });
// The film camera counts as a person standing in the road: nothing may brush the lens.
const lens = (film, id) => (t) => { const c = at(film.camera, t); return { id, group: 'person', x: c[0], z: c[2], w: 0.3, d: 0.3, yaw: 0 }; }, camera = lens(scene, 'Camera'), rainCamera = lens(rain, 'RainCamera');
const seconds = scene.durationSec - 1 / FPS;
const run = kit.auditStreet({ seconds, fps: FPS, dynamic: (t) => [...dynamic(t), camera(t)], props });
const wet = kit.auditStreet({ seconds: rain.durationSec - 1 / FPS, fps: FPS, dynamic: (t) => [rainCamera(t)], props });
/** A forward move must never back up, and never race. */
const moves = [[scene, 'street'], [rain, 'rain']].flatMap(([film, name]) => film.camera.slice(1).flatMap((k, i) => { const v = (film.camera[i][3] - k[3]) / (k[0] - film.camera[i][0]); return v < -0.02 || v > 2.6 ? [`  ${name} camera moves at ${v.toFixed(2)} m/s at ${k[0].toFixed(2)} s`] : []; })).slice(0, 4);
// Traffic repeats after 24 s, so one full loop covers every meeting between vehicles.
const loop = kit.auditStreet({ seconds: 24, fps: FPS, props });

let feet = 0, who = '';
for (const [id, o] of people) for (const [, x, y, z] of o.track) { const e = Math.abs(kit.footError(x, y, z)); if (e > feet) { feet = e; who = id; } }
/** People who come within 6 m of each other must differ in build, shirt or hair. */
const twins = people.flatMap(([a, p], i) => people.slice(i + 1).filter(([, q]) => p.props.who === q.props.who && p.props.look === q.props.look && p.track.some((k) => { const [x, , z] = at(q.track, k[0]); return Math.hypot(x - k[1], z - k[3]) < 6; })).map(([b]) => `${a} and ${b}`));
/** Buildings standing side by side must differ in height, wall and front. */
const plots = [...kit.HERO_PLOTS, ...kit.PLOTS], alike = plots.flatMap((a, i) => plots.slice(i + 1).filter((b) => {
  if (a.face !== b.face) return false;
  const along = a.face === 'E' || a.face === 'W', reach = Math.abs(along ? a.z - b.z : a.x - b.x) - (a.width + b.width) / 2, line = Math.abs(along ? a.x - b.x : a.z - b.z);
  return reach < 3 && line < 4 && (a.floors === b.floors || (a.wall === b.wall && a.tint === b.tint) || (a.bays === b.bays && a.balcony === b.balcony));
}).map((b) => `${a.id} / ${b.id}: ${[a.floors === b.floors && 'same height', a.wall === b.wall && a.tint === b.tint && 'same wall', a.bays === b.bays && a.balcony === b.balcony && 'same front'].filter(Boolean).join(', ')}`));
/** The film looks photographed: no cartoon shading and no drawn outlines anywhere. */
const cartoon = readdirSync('src', { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && /toonMaterial|OutlineEffect|OutlinePass|<Outlines?\b/i.test(readFileSync(`src/${f}`, 'utf8')));
const signs = Object.values(kit.SIGNS), untranslated = signs.filter((s) => { const [en] = kit.signLines(s, 'en'), [hi] = kit.signLines(s, 'hi'); return !en || !hi || !/[\u0900-\u0AFF]/.test(hi); }).map((s) => s.id);

const mm = (v) => `${(v * 1000).toFixed(1)} mm`, show = (f) => `  ${f.pair}: ${mm(f.gap)} (needs ${mm(f.need)}) at ${f.time.toFixed(2)} s`;
const bad = [
  ...new Map([...run.failures, ...wet.failures, ...loop.failures].map((f) => [f.pair, show(f)])).values(),
  ...moves,
  ...kit.auditMaterials().map((m) => `  material ${m}`), ...untranslated.map((s) => `  sign ${s} lacks a language`),
  ...(run.grounding.worst > 0.012 ? [`  wheel of ${run.grounding.at} is ${mm(run.grounding.worst)} off the ground`] : []),
  ...(loop.grounding.worst > 0.012 ? [`  wheel of ${loop.grounding.at} is ${mm(loop.grounding.worst)} off the ground (24 s loop)`] : []),
  ...(feet > 0.004 ? [`  feet of ${who} are ${mm(feet)} off the footpath`] : []),
  ...cartoon.map((f) => `  src/${f} uses cartoon shading or outlines`),
  ...twins.map((t) => `  ${t} look the same`), ...alike.map((t) => `  neighbours ${t}`),
  ...props.filter((p) => Math.abs(p.floor) > 0.012).map((p) => `  ${p.id} stands ${mm(p.floor)} off the footpath`),
];
console.log(`Street audit: ${run.frames} frames with ${people.length} people, ${loop.frames} frames of the traffic loop, ${wet.frames} frames of the rain film's camera, ${signs.length} signs`);
console.log(`Wheels: worst ${mm(Math.max(run.grounding.worst, loop.grounding.worst))} over ${run.grounding.checks + loop.grounding.checks} contacts. Feet: worst ${mm(feet)}.`);
console.log(`Closest pairs:\n${run.closest.map(show).join('\n')}`);
console.log(bad.length ? `FAILED (${bad.length})\n${bad.join('\n')}` : 'PASSED');
process.exitCode = bad.length ? 1 : 0;
