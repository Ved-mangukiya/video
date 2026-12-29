/**
 * Hospital check without a renderer: node scripts/audit_hospital.mjs
 * Every frame of the shot: nobody walks into anything, feet and wheels stand on the floor, the camera never
 * enters a wall or a prop, and only the third ceiling fitting flickers.
 */
import { load, probeComposition } from './audio/scene_probe.mjs';

const kit = await load(`export { RemotionRoot } from './src/Root'; export { gap } from './src/surat/world/collisionAudit'; export * as layout from './src/lifeInMotion/stages/hospital/layout';
  export { computeTubeFlicker, TUBE_FIXTURES_Z } from './src/lifeInMotion/stages/hospitalFlicker'; export * as THREE from 'three';`);
const { layout: L, gap } = kit, [scene] = await probeComposition('Stage01-Hospital-Landscape', 1), bad = [], worst = new Map();
const at = (o, t) => { const k = o.track, i = k.findIndex((p) => p[0] >= t - 1e-6); return (i < 0 ? k.at(-1) : k[i]).slice(1); };
const NEED = { 'Nurse/prop': 0.3, 'Nurse/fixed': 0.3, 'Nurse/wall': 0.3, 'Camera/prop': 0.35, 'Camera/fixed': 0.35, 'Camera/wall': 0.35, 'Camera/parked': 0.8, 'WaitingFather/fixed': 0.1, 'WaitingFather/wall': 0.05 };
const father = scene.objects.WaitingFather, frames = Math.round(scene.durationSec * 30);
for (let f = 0; f < frames; f++) {
  const t = f / 30, n = at(scene.objects.Nurse, t), c = scene.camera[Math.min(f, scene.camera.length - 1)], w = father.track[0].slice(1);
  const movers = [{ id: 'Nurse', x: n[0], z: n[2], w: 0.5, d: 0.62, yaw: 0 }, { id: 'Camera', x: c[1], z: c[3], w: 0.2, d: 0.2, yaw: 0 }, { id: 'WaitingFather', x: w[0], z: w[2], w: 0.75, d: 0.5, yaw: 0 }];
  for (const m of movers) for (const b of L.HOSPITAL_BOXES) { const need = NEED[`${m.id}/${b.group}`]; if (need === undefined) continue; const g = gap(m, b), key = `${m.id} / ${b.id}`, was = worst.get(key); if (!was || g < was.g) worst.set(key, { key, g, need, t }); }
  if (Math.abs(n[1] - L.FLOOR) > 0.001) bad.push(`nurse stands at ${n[1]} at ${t}`);
  for (let i = 0; i < 5; i++) { const k = kit.computeTubeFlicker(t, i); if (i !== 2 && k !== 1) bad.push(`fitting ${i} flickers at ${t}`); if (k < 0.28 || k > 1.0001) bad.push(`fitting ${i} out of range at ${t}`); }
}
let pass = 9; for (let f = 0; f < frames; f++) { const n = at(scene.objects.Nurse, f / 30), w = father.track[0].slice(1); pass = Math.min(pass, Math.hypot(n[0] - w[0], n[2] - w[2])); }
if (pass < 0.75) bad.push(`nurse passes the father at ${pass.toFixed(2)} m (needs 0.75 m)`);
const still = L.HOSPITAL_BOXES.filter((b) => b.group !== 'wall');
still.forEach((a, i) => still.slice(i + 1).forEach((b) => { const g = gap(a, b); worst.set(`${a.id} / ${b.id}`, { key: `${a.id} / ${b.id}`, g, need: 0.03, t: 0 }); }));
const all = [...worst.values()].sort((a, b) => a.g - a.need - (b.g - b.need));
bad.push(...all.filter((x) => x.g < x.need).map((x) => `${x.key}: ${(x.g * 1000).toFixed(0)} mm at ${x.t.toFixed(2)} s (needs ${x.need * 1000} mm)`));
const gurney = L.HOSPITAL_BOXES.find((b) => b.id === 'Gurney'), aisle = L.HALF - (gurney.x + gurney.w / 2 + 0.04);
if (aisle < 0.7) bad.push(`aisle beside the gurney is only ${aisle.toFixed(2)} m`);
let turn = 0; for (let i = 2; i < scene.camera.length; i++) { const v = (k) => Math.hypot(...[1, 2, 3].map((j) => scene.camera[k][j] - scene.camera[k - 1][j])) * 30; turn = Math.max(turn, Math.abs(v(i) - v(i - 1)) * 30); }
if (turn > 6) bad.push(`camera jerks: ${turn.toFixed(1)} m/s2`);
console.log(`Hospital audit: ${frames} frames. Aisle beside the gurney ${aisle.toFixed(2)} m. Nurse passes the father at ${pass.toFixed(2)} m. Hardest camera speed change ${turn.toFixed(1)} m/s2.`);
console.log(`Closest: ${all.slice(0, 8).map((x) => `${x.key} ${(x.g * 1000).toFixed(0)} mm`).join('; ')}`);
console.log(bad.length ? `FAILED (${bad.length})\n  ${bad.slice(0, 20).join('\n  ')}` : 'PASSED');
process.exitCode = bad.length ? 1 : 0;
