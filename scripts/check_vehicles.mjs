/**
 * Measures the five vehicles without a browser, in a few seconds: size, lowest point, broken geometry, draw calls,
 * and whether any fixed part passes through a tyre at full lock. Also checks that throwing the caches away leaves nothing behind.
 * Every wheel is checked on its own: it is there, it rests on the road, and its tread moves back as far as the vehicle drives forward.
 * Stands, stretcher ramp, triangle and draw-call budgets, the weight of the far versions, lamps that are switched on, and the
 * wheel sizes the street traffic uses are checked as well.
 *   node scripts/check_vehicles.mjs [--parts]     --parts names the box of each offending part (slower)
 */
import { load } from './audio/scene_probe.mjs';

const { V, auditVehicle, VEHICLE_SIZE, THREE } = await load(`export * as V from './src/surat/vehicles'; export { auditVehicle } from './src/surat/vehicles/shared/geometryAudit'; export { VEHICLE_SIZE } from './src/surat/world/worldLayout'; export * as THREE from 'three';`);
const G = globalThis.__probe, byPart = process.argv.includes('--parts');
/** Turns the elements a component returns into real three.js objects. */
const build = (el) => {
  const root = new THREE.Group();
  const visit = (n, parent, trail) => {
    if (n == null || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach((c, i) => visit(c, parent, trail + '/' + (c?.key ?? i)));
    if (!n.$el) return;
    const { type, props: p } = n;
    if (typeof type === 'function') { const op = G.path, oh = G.hook; G.path = trail + '>' + type.name; G.hook = 0; const r = type(p); G.path = op; G.hook = oh; return visit(r, parent, trail + '>' + type.name); }
    if (type === 'fragment' || typeof type === 'object') return visit(p.children, parent, trail);
    if (type !== 'group' && type !== 'mesh' && type !== 'primitive') return;
    const o = type === 'mesh' ? new THREE.Mesh(p.geometry ?? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)), p.material) : type === 'primitive' ? p.object : new THREE.Group();
    if (p.position) o.position.set(...(p.position.toArray?.() ?? p.position)); if (p.rotation) o.rotation.set(...p.rotation.slice(0, 3)); if (p.scale) typeof p.scale === 'number' ? o.scale.setScalar(p.scale) : o.scale.set(...p.scale);
    if (p.name) o.name = p.name; if (p.userData) o.userData = p.userData; if (p.visible === false) o.visible = false;
    parent.add(o); visit(p.children, o, trail + '/' + type);
  };
  visit(el, root, ''); return root;
};
/** Breaks merged meshes back into separate parts, each named by its box. */
const split = (root) => {
  const list = []; root.traverse((o) => { if (o.isMesh) { let w = o, inW = false; while (w) { if (w.name?.startsWith('Wheel_')) inW = true; w = w.parent; } if (!inW) list.push(o); } });
  for (const o of list) {
    const p = o.geometry.getAttribute('position'), ix = o.geometry.getIndex(), n = ix ? ix.count : p.count; if (!n) continue;
    const ids = new Map(), id = new Int32Array(p.count); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 2e4)).join(); if (!ids.has(k)) ids.set(k, i); id[i] = ids.get(k); }
    const up = Int32Array.from(id, (_, i) => i), f = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const at = (i) => id[ix ? ix.getX(i) : i];
    for (let i = 0; i < n; i += 3) { up[f(at(i))] = f(at(i + 1)); up[f(at(i + 1))] = f(at(i + 2)); }
    const sets = new Map(); for (let i = 0; i < n; i += 3) { const r = f(at(i)); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(at(i), at(i + 1), at(i + 2)); }
    for (const idx of sets.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', p); const b = new THREE.Box3(), v = new THREE.Vector3(); idx.forEach((i) => b.expandByPoint(v.fromBufferAttribute(p, i))); g.setIndex(idx); const m = new THREE.Mesh(g, o.material); m.name = `[${b.min.toArray().map((q) => q.toFixed(2)).join(' ')} .. ${b.max.toArray().map((q) => q.toFixed(2)).join(' ')}] ${o.name || o.userData.material}`; o.add(m); }
    o.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  }
  return root;
};

// Published length, width, height in metres; sources in src/surat/vehicles/DIMENSION_AUDIT.md.
const PLAN = { AutoRickshaw: [2.635, 1.3, 1.7], CommuterScooter: [1.833, 0.697, 1.156], CommuterBike: [2.0, 0.72, 1.052], CompactSedan: [3.995, 1.735, 1.515], Ambulance: [4.935, 1.975, 2.55] };
/** Most triangles and draw calls of the close-up version, as listed in DIMENSION_AUDIT.md. */
const BUDGET = { AutoRickshaw: [38000, 28], CommuterScooter: [27000, 22], CommuterBike: [35000, 26], CompactSedan: [55000, 32], Ambulance: [52000, 34] };
const WHEELS = { AutoRickshaw: 3, CommuterScooter: 2, CommuterBike: 2, CompactSedan: 4, Ambulance: 4 };
/** Published car widths leave out the mirrors. */
const CAR = new Set(['CompactSedan', 'Ambulance']);
let bad = 0;
const weight = {};
const fail = (what) => { bad += 1; console.log(`  FAIL ${what}`); };
for (const [name, plan] of Object.entries(PLAN)) for (const detail of ['hero', 'far']) {
  for (const steer of [0, -0.62, -0.35, 0.35, 0.62]) {
    G.memo = new Map(); G.path = ''; G.hook = 0;
    const root = build({ $el: true, type: V[name], props: { detail, steer, timeSeconds: 0, lean: 0, kickstandDeployed: false } }), a = auditVehicle(byPart ? split(root) : root);
    if (steer === 0) {
      (weight[name] ??= {})[detail] = a.triangles;
      const got = [a.size[2], CAR.has(name) ? a.shellWidth : a.size[0], a.size[1]];
      console.log(`${name} ${detail}: ${got.map((q, i) => `${q.toFixed(3)} (${((q / plan[i] - 1) * 100).toFixed(1)}%)`).join(' x ')} m, ${a.triangles} triangles, ${a.calls} draw calls, lowest ${(a.min[1] * 1000).toFixed(1)} mm`);
      if (!byPart && got.some((q, i) => Math.abs(q / plan[i] - 1) > 0.03)) fail('size is more than 3% off');
      if (a.badNumbers || a.slivers) fail(`${a.badNumbers} broken vertices, ${a.slivers} slivers`);
      if (Math.abs(a.min[1]) > 0.0015) fail('does not stand on the ground');
      if (!byPart && detail === 'hero' && (a.triangles > BUDGET[name][0] || a.calls > BUDGET[name][1])) fail(`over its budget of ${BUDGET[name][0]} triangles and ${BUDGET[name][1]} draw calls`);
    }
    if (a.wheelClash !== 'none') fail(`steer ${steer}: ${a.wheelClash}`);
  }
}
for (const [name, w] of Object.entries(weight)) { const drop = 1 - w.far / w.hero; console.log(`${name}: far version has ${(drop * 100).toFixed(1)}% fewer triangles`); if (drop < 0.7) fail('far version must drop at least 70%'); }

/** Lowest point of a posed vehicle, accessories included, in millimetres. */
const lowest = (name, props, only) => {
  G.memo = new Map(); G.path = ''; G.hook = 0;
  const root = build({ $el: true, type: V[name], props: { detail: 'hero', steer: 0, locale: 'en', timeSeconds: 0, showContactShadow: false, ...props } }), v = new THREE.Vector3(); let y = Infinity;
  root.updateWorldMatrix(true, true);
  root.traverseVisible((o) => { if (!o.isMesh) return; let w = o, hit = !only, out = false; while (w) { if (w.name === only) hit = true; if (w.userData.excludeFromBounds) out = true; w = w.parent; } if (!hit || out) return; const p = o.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) y = Math.min(y, v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y); });
  return y * 1000;
};
const rest = (what, mm) => { console.log(`${what}: lowest ${mm.toFixed(2)} mm`); if (!(Math.abs(mm) <= 1.5)) fail(`${what} is off the ground plane`); };
if (!byPart) {
  rest('Motorcycle on its side stand', lowest('CommuterBike', { kickstandDeployed: true }));
  rest('Scooter on its side stand', lowest('CommuterScooter', { kickstandDeployed: true }));
  rest('Scooter on its centre stand', lowest('CommuterScooter', { kickstandDeployed: false, centerStandDeployed: true }));
  rest('Ambulance ramp let down', lowest('Ambulance', { rampDeployPhase: 1 }, 'Stretcher_Ramp'));
  for (const name of Object.keys(PLAN)) for (const detail of ['hero', 'far']) {
    const pose = (props) => { G.memo = new Map(); G.path = ''; G.hook = 0; const r = build({ $el: true, type: V[name], props: { detail, lean: 0, kickstandDeployed: false, showContactShadow: false, ...props } }); r.updateWorldMatrix(true, true); return r; };
    /** The vertices of each wheel in vehicle space, wheel by wheel. */
    const wheels = (root) => { const out = []; root.traverse((w) => { if (!w.name?.startsWith('Wheel_')) return; const pts = []; w.traverse((o) => { if (o.isMesh) { const p = o.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); } }); out.push({ at: w.getWorldPosition(new THREE.Vector3()), pts }); }); return out; };
    const still = wheels(pose({ distanceMeters: 0 })), STEP = 0.02, rolled = wheels(pose({ distanceMeters: STEP }));
    if (still.length !== WHEELS[name]) fail(`${name} ${detail}: ${still.length} wheels instead of ${WHEELS[name]}`);
    still.forEach((w, i) => {
      let low = 0; w.pts.forEach((p, k) => { if (p.y < w.pts[low].y) low = k; });
      const mm = w.pts[low].y * 1000, slip = rolled[i].pts[low].z - w.pts[low].z + STEP;
      if (!(Math.abs(mm) <= 1.5)) fail(`${name} ${detail}: wheel ${i + 1} is ${mm.toFixed(1)} mm off the road`);
      if (!(Math.abs(slip) <= 0.001)) fail(`${name} ${detail}: wheel ${i + 1} slips ${(slip * 1000).toFixed(1)} mm in ${STEP * 1000} mm of driving`);
    });
    const street = VEHICLE_SIZE[{ AutoRickshaw: 'auto', CommuterScooter: 'scooter', CommuterBike: 'bike', CompactSedan: 'sedan' }[name]];
    if (street) for (const w of still) if (Math.abs(w.at.y - street.wheelR) > 0.002 || Math.min(Math.abs(w.at.z - street.front), Math.abs(w.at.z - street.rear)) > 0.005) fail(`${name}: the street's table (worldLayout.ts) has another wheel size or axle place`);
    // Lamp classes 4 = head and 0 = tail, see materials.ts. The sedan's tail lamps are cut from the body.
    const lit = new Set(); pose({ lights: { headlights: true } }).traverse((o) => { if (o.isMesh && o.userData.material === 'lamps') { const s = o.geometry.getAttribute('surf'); for (let i = 0; i < s.count; i++) lit.add(s.getX(i)); } else if (o.isMesh && o.userData.material === 'shellTail') lit.add(0); });
    if (!lit.has(4) || !lit.has(0)) fail(`${name} ${detail}: headlights switched on, but no ${lit.has(4) ? 'tail' : 'head'} lamp glows`);
  }
}
const before = V.vehicleCacheSize(); V.disposeAllVehicleCaches(); const after = V.vehicleCacheSize();
console.log(`Shared caches: ${JSON.stringify(before)} before clearing, ${JSON.stringify(after)} after`);
if (JSON.stringify(after).match(/[1-9]/)) fail('caches are not empty after clearing');
console.log(bad ? `${bad} problem(s)` : 'All vehicle checks passed');
process.exit(bad ? 1 : 0);
