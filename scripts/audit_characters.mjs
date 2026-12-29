/**
 * People check without a renderer: node scripts/audit_characters.mjs [part/parts]
 * Every kind of person and every pose: triangle budgets, feet that neither slide, sink nor float, clothes that stay
 * outside the skin and the layer below, hands that touch what they hold without going through it.
 * `1/2` and `2/2` run half of the cases each, so two terminals can share the work.
 */
import { load } from './audio/scene_probe.mjs';

const k = await load(`export * from './src/characters/bodyBuilder'; export * from './src/characters/archetypes'; export * from './src/characters/gait'; export * from './src/characters/ikSolver';
  export * from './src/humans/humanMesh'; export { HELD, paceOf, stridePeriod } from './src/humans/pose'; export { SOLE } from './src/humans/garments'; export * as THREE from 'three';`, /humans\/materials/);
const { ARCHETYPES: A, ARJUN: J, BONE, BONES, SKIN_INDEX } = k, V = k.THREE.Vector3, [part, parts] = (process.argv[2] ?? '1/1').split('/').map(Number), bad = [], rows = [], mm = (x) => (x * 1000).toFixed(1);

const CASES = [
  ['Father', A.Father, { action: 'stand' }], ['Father', A.Father, { action: 'walk', speed: 1.15 }], ['Father', A.Father, { action: 'anxious-pace' }], ['Father', A.Father, { action: 'bench-wait', seat: 0.44, cushion: 0.008 }],
  ['Nurse', A.Nurse, { action: 'clipboard-walk', speed: 1.32 }], ['Nurse', A.Nurse, { action: 'stand' }], ['Doctor', A.Doctor, { action: 'calm-walk', speed: 1.05 }], ['Doctor', A.Doctor, { action: 'conversation' }],
  ['Mother', A.Mother, { action: 'stand' }], ['Mother', A.Mother, { action: 'walk', speed: 0.9 }], ['Mother', A.Mother, { action: 'sit', seat: 0.44 }], ['Mother', A.Mother, { action: 'serene-rest', seat: 0.5 }],
  ['Youth', A.Youth, { action: 'stand' }], ['Youth', A.Youth, { action: 'walk', speed: 1.15 }], ['Senior', A.Senior, { action: 'chai-sip' }], ['Senior', A.Senior, { action: 'walk', speed: 1 }],
  ['Arjun 1', J.infancy, { action: 'crawl' }], ['Arjun 4', J['early-childhood'], { action: 'walk', speed: 0.52 }], ['Arjun 10', { ...J['school-years'], outfit: { ...J['school-years'].outfit, backpack: undefined } }, { action: 'study', seat: 0.405, desk: 0.69 }], ['Arjun 16', J.adolescence, { action: 'stand' }],
  ['Arjun 26', J['young-adulthood'], { action: 'study', seat: 0.475, desk: 0.745 }], ['Arjun 26 stamp', J['young-adulthood'], { action: 'study', tool: 'stamp', seat: 0.475, desk: 0.745 }], ['Arjun 41', J['family-life'], { action: 'conversation' }], ['Arjun 76', J['old-age'], { action: 'cane-walk', speed: 0.42 }],
  ['Arjun 76', J['old-age'], { action: 'cane-walk', speed: 0.62 }], ['Arjun 76', J['old-age'], { action: 'cane-walk', speed: 0.78 }],
].filter((_, i) => i % parts === part - 1);

const cloud = (P, N, use, cell = 0.03) => {
  const grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let v = 0; v < P.length / 3; v++) if (use(v)) { const q = key(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); (grid.get(q) ?? grid.set(q, []).get(q)).push(v); }
  /** Distance to the nearest surface point that faces the same way; negative means inside. `side` limits how far beside that point still counts. */
  return (x, y, z, nx, ny, nz, min = -2, side = 9) => {
    let best = null, near = cell * cell;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const v of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) {
      const o = v * 3; if (nx * N[o] + ny * N[o + 1] + nz * N[o + 2] < min) continue;
      const d = (P[o] - x) ** 2 + (P[o + 1] - y) ** 2 + (P[o + 2] - z) ** 2; if (d < near) { near = d; best = (x - P[o]) * N[o] + (y - P[o + 1]) * N[o + 1] + (z - P[o + 2]) * N[o + 2]; }
    }
    return best !== null && near - best * best > side * side ? null : best;
  };
};

for (const [name, role, given] of CASES) {
  const person = k.getPerson(role.who), held = k.heldBy(role.outfit, given), label = `${name} / ${given.action}`, wide = role.outfit.wrap || !['waist', 'hip'].includes(role.outfit.top.hem), sole = role.outfit.feet === 'bare' ? 0 : k.SOLE;
  const f = [0, 1, 2].map((lod) => k.buildFigure(person, role.outfit, lod, held)); f.forEach((x, lod) => { if (x.triangles.total > k.LOD_BUDGET[lod]) bad.push(`${label}: ${x.triangles.total} triangles at level ${lod}`); });
  const fig = f[0], base = { phase: 0.4, stoop: role.stoop, sole, armOut: wide ? 0.09 : 0.055, lap: role.outfit.wrap ? 0.012 : wide ? 0.006 : 0, ...given }, runners = k.buildRunners(person, fig.cloth, { ...base, time: 0 }, [0, 0, 0]);
  const walking = k.isWalking(given.action), T = walking ? (given.action === 'anxious-pace' ? 6.2 : k.stridePeriod(person, given.speed, given.action)) : 4, n = 14, out = { sink: 0, hover: 0, drift: 0, layer: 0, hand: 0, fist: -9, prop: 0, clasp: 9, seat: 9, layerAt: '' }, pins = new Map();
  const B = fig.body, dom = (v) => BONES[B.index[v * 4]];
  for (let i = 0; i < n; i++) {
    const time = 0.2 + (i / n) * T, input = { ...base, time }, pose = k.poseFigure(fig, input, runners), P = B.geo.getAttribute('position').array, N = B.geo.getAttribute('normal').array;
    if (walking) for (const s of ['L', 'R']) {
      const foot = pose.feet[s]; if (!foot.planted) continue;
      // The planted ball of the foot, in the street rather than in the walker's own axes.
      const m = k.travelAt(given.action, given.speed ?? 0.62, time), c = pose.joint[BONE['toe3-1.' + s]], cs = Math.cos(m.yaw), sn = Math.sin(m.yaw), w = [m.x + c.x * cs + c.z * sn, m.z - c.x * sn + c.z * cs], id = `${s}${foot.mark.x.toFixed(3)}${foot.mark.z.toFixed(3)}`;
      if (foot.pitch < 0) continue; const first = pins.get(id) ?? pins.set(id, w).get(id); out.drift = Math.max(out.drift, Math.hypot(w[0] - first[0], w[1] - first[1]));
    }
    // Ground: the lowest point of a planted foot, shoe included.
    const cloth = fig.cloth, shoes = cloth.parts.filter((p) => p.shell.name === 'shoes' || p.shell.name === 'sandals'); let low = 9;
    for (const p of shoes) for (let v = 1; v < p.posed.length; v += 3) low = Math.min(low, p.posed[v]);
    if (!shoes.length) for (let v = 0; v < P.length; v += 3) low = Math.min(low, P[v + 1]);
    if (given.action !== 'serene-rest') { out.sink = Math.max(out.sink, -sole - low); if (!walking || ['L', 'R'].some((s) => pose.feet[s].planted)) out.hover = Math.max(out.hover, low + sole); }
    // Every drawn layer against the drawn layers below it, where a point of that layer lies within 12.5 mm beside it. Turned-in edges and a tucked shirt tail are meant to be inside.
    const tuckedIn = role.outfit.top.hem === 'waist';
    const drawn = new Set(cloth.geo.index.array);
    cloth.parts.forEach((p, q) => {
      if (!/^(top|over|wrap|sash|strap|bottom)$/.test(p.shell.name)) return;
      for (const j of p.under) { const u = cloth.parts[j], near = cloud(u.posed, u.normal, (v) => drawn.has(v + u.first)); for (let v = 0; v < p.count; v++) { if (!drawn.has(v + p.first) || p.shell.garment.border[v] || (tuckedIn && p.shell.name === 'top' && u.shell.name === 'bottom')) continue; const o = v * 3, d = near(p.posed[o], p.posed[o + 1], p.posed[o + 2], p.normal[o], p.normal[o + 1], p.normal[o + 2], 0.3, 0.0125); if (d !== null && d < out.layer) { out.layer = d; out.layerAt = `${p.shell.name} in ${u.shell.name}, frame ${i}, at ${[0, 1, 2].map((a) => p.posed[o + a].toFixed(2))}`; } } }
    });
    // Hands against the clothes of the trunk and legs. An open hem has no inside, so its rim is left out.
    const sleeve = new Uint8Array(cloth.geo.getAttribute('position').count); for (const p of cloth.parts) for (let v = 0; v < p.count; v++) if (p.fold[v * 3 + 2] || p.shell.garment.border[v] || /shoes|sandals|socks|cord|lanyard/.test(p.shell.name)) sleeve[p.first + v] = 1;
    // A hand may lie under the loose end of a saree; the inner side of that end does not count.
    const loose = cloth.parts.filter((p) => /wrap|sash/.test(p.shell.name)), flap = (v) => loose.some((p) => v >= p.first && v < p.first + p.count);
    const CP = cloth.geo.getAttribute('position').array, CN = cloth.geo.getAttribute('normal').array, trunk = cloud(CP, CN, (v) => drawn.has(v) && !sleeve[v] && !(flap(v)), 0.02);
    for (let v = 0; v < P.length / 3; v++) if (/^(finger|wrist)/.test(dom(v))) { const o = v * 3, d = trunk(P[o], P[o + 1], P[o + 2], 0, 0, 0, -2, 0.012); if (d !== null && d < out.hand) { out.hand = d; out.handAt = `${dom(v)} frame ${i}`; } if (given.desk) out.seat = Math.min(out.seat, P[o + 1] - given.desk); }
    // Whatever is held against the skin of the hand.
    for (const [prop, at] of Object.entries(pose.props)) {
      const H = k.HELD, side = prop === 'clipboard' ? 'L' : 'R', inv = at.q.clone().invert(), p = new V(), half = prop === 'clipboard' ? new V(H.board.x, H.board.y, H.board.z) : null, r = prop === 'clipboard' ? 0 : H[prop].r, long = { glass: [-H.glass.half, H.glass.half], stamp: [-0.03, 0.02], cane: [-0.045, 0.03], pen: [0.012, 0.142] }[prop];
      let gap = 9; for (let v = 0; v < P.length / 3; v++) if (dom(v).endsWith('.' + side) && /^(finger|wrist)/.test(dom(v))) { p.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).sub(at.p).applyQuaternion(inv); gap = Math.min(gap, half ? k.boxDistance(p, half) : prop === 'cane' ? Math.hypot(p.y, p.x * Math.cos(0.6) - p.z * Math.sin(0.6), Math.max(0, Math.abs(p.x * Math.sin(0.6) + p.z * Math.cos(0.6)) - 0.04)) - r : Math.hypot(p.x, p.z, Math.max(0, long[0] - p.y, p.y - long[1])) - r); }
      out.prop = Math.min(out.prop, gap); out.held = prop; out.touch = Math.max(out.touch ?? -9, gap);
    }
    // A curled finger may touch the palm but never comes out at the back of the hand.
    for (const s of ['L', 'R']) {
      const w = pose.joint[BONE['wrist.' + s]], u = pose.joint[BONE['finger3-1.' + s]].clone().sub(w), len = u.length(), a = pose.joint[BONE['finger5-1.' + s]].clone().sub(pose.joint[BONE['finger2-1.' + s]]), back = u.clone().cross(a).multiplyScalar(s === 'L' ? 1 : -1).normalize(); u.divideScalar(len);
      for (const f of [2, 3, 4, 5]) for (const e of [pose.joint[BONE[`finger${f}-3.${s}`]], pose.tail[BONE[`finger${f}-3.${s}`]]]) { const d = e.clone().sub(w), t = d.dot(u) / len; if (t > 0.15 && t < 0.9) out.fist = Math.max(out.fist, d.dot(back)); }
    }
    if (given.action === 'anxious-pace' || given.action === 'bench-wait') { const right = cloud(P, N, (v) => /^(finger|wrist).*R$/.test(dom(v)), 0.02); for (let v = 0; v < P.length / 3; v++) if (/^(finger|wrist).*L$/.test(dom(v))) { const d = right(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], -N[v * 3], -N[v * 3 + 1], -N[v * 3 + 2], 0.2); if (d !== null) out.clasp = Math.min(out.clasp, d); } }
  }
  const need = (ok, what) => { if (!ok) bad.push(`${label}: ${what}`); };
  need(out.drift <= 0.005, `foot slides ${mm(out.drift)} mm`); need(out.sink < 0.002, `sinks ${mm(out.sink)} mm`); need(out.fist < -0.004, `fingertip ${mm(out.fist)} mm behind the middle of the palm`); need(out.hover < 0.004, `floats ${mm(out.hover)} mm`); need(out.layer > -0.002, `${out.layerAt}: ${mm(-out.layer)} mm`);
  need(out.hand > -0.002, `hand ${mm(-out.hand)} mm into the clothes (${out.handAt})`); need(out.prop > -0.002, `hand ${mm(-out.prop)} mm into the ${out.held}`); need(out.clasp > -0.002, `clasped hands overlap ${mm(-out.clasp)} mm`); if (given.desk) need(out.seat > -0.002, `hand ${mm(-out.seat)} mm into the desk`);
  rows.push(`${label.padEnd(26)} tris ${f.map((x) => x.triangles.total).join('/')}  drift ${mm(out.drift)}  sink ${mm(out.sink)}  float ${mm(out.hover)}  layers ${mm(out.layer)}  hand-cloth ${mm(out.hand)}${out.held ? `  ${out.held} ${mm(out.prop)}` : ''}${out.clasp < 9 ? `  clasp ${mm(out.clasp)}` : ''}${given.desk ? `  desk ${mm(out.seat)}` : ''}`);
}
// Heights agreed for the film, and how many heads tall each body is (adults 6.8 to 8.2, the oldest from 6.5).
const TALL = { Father: 1.76, Mother: 1.6, Nurse: 1.62, Doctor: 1.74, 'Arjun 26': 1.75, 'Arjun 41': 1.74, 'Arjun 76': 1.66 }, sizes = [];
for (const [id, role] of [['Father', A.Father], ['Mother', A.Mother], ['Nurse', A.Nurse], ['Doctor', A.Doctor], ['Arjun 26', J['young-adulthood']], ['Arjun 41', J['family-life']], ['Arjun 76', J['old-age']]]) {
  const person = k.getPerson(role.who), R = person.rest, tall = person.height * (role.scale ?? 1); let crown = -9, chin = 9;
  for (let v = 0; v < R.length / 3; v++) { const b = BONES[SKIN_INDEX[v * 4]]; if (b === 'head' || b === 'jaw') { crown = Math.max(crown, R[v * 3 + 1]); if (b === 'jaw') chin = Math.min(chin, R[v * 3 + 1]); } }
  const heads = person.height / (crown - chin); sizes.push(`${id} ${tall.toFixed(2)} m, ${heads.toFixed(1)} heads`);
  if (Math.abs(tall - TALL[id]) > 0.01) bad.push(`${id} is ${tall.toFixed(2)} m tall, not ${TALL[id]}`); if (heads < (id === 'Arjun 76' ? 6.5 : 6.8) || heads > 8.2) // He has lost 8 cm of height with age, his head has not shrunk.
    bad.push(`${id} is ${heads.toFixed(1)} heads tall`);
}
console.log(`Heights: ${sizes.join('; ')}`);
console.log(`Character audit, millimetres, 14 moments each (negative = overlap)\n${rows.join('\n')}`);
console.log(bad.length ? `FAILED (${bad.length})\n  ${bad.join('\n  ')}` : 'PASSED');
process.exitCode = bad.length ? 1 : 0;
