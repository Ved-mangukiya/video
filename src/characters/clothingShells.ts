import * as THREE from 'three';
import type { Outfit } from '../humans/Human';
import { ClothRunner, gridEdges, type Capsule } from '../humans/clothSim';
import { hemHeight, landmarks, limb, makeCord, makeJacket, makeReadyShoes, makeSandals, makeSash, makeShirt, makeStrip, makeTie, makeTop, makeTrousers, makeWrap, SOLE, type Garment, type P3, type TopOptions } from '../humans/garments';
import { BONE, quadNormals, triangulate, type Person } from '../humans/humanMesh';
import { LOOK_SIZES, lookNumbers, type ClothLook } from '../humans/materials';
import { isSeated, skin, solvePose, type PoseInput, type SolvedPose } from '../humans/pose';
import { simplify } from '../humans/simplify';
import { ZONE } from '../humans/readyClothes';
import { relax } from '../humans/surface';
import { isWalking, outlineOf, type FootShape } from './gait';
import { smooth } from './ikSolver';

/** One layer of clothing. Layers are listed from the skin outwards and each one is kept off the ones below it. */
export interface Shell { name: string; garment: Garment; look: ClothLook; simulate: boolean; /** Metres kept free above the layer below. */ gap: number }

const long = (t: TopOptions) => t.hem === 'thigh' || t.hem === 'knee' || t.hem === 'calf' || t.hem === 'ankle';
export const dress = (person: Person, o: Outfit, lod = 0): Shell[] => {
  const { waist, k } = landmarks(person), out: Shell[] = [], belt = o.top.hem === 'waist' && o.feet === 'shoes' && !o.wrap ? { beltY: waist + (0.012 - 0.032) * k } : {};
  const add = (name: string, garment: Garment, look: ClothLook, simulate = false, gap = 0.004) => out.push({ name, garment, look, simulate, gap });
  if (o.feet === 'shoes') add('shoes', makeReadyShoes(person, o.trainers ? 'sneakers' : 'dressShoes'), { color: '#2a211c', weave: 'leather', folds: 0.12, ...o.shoeLook, zones: { [ZONE.sock]: { color: o.trainers ? '#d9d6cd' : '#2b2a29', weave: 'wool', folds: 0.1 }, [ZONE.sole]: { color: o.trainers ? '#8d8a80' : '#15120f', weave: 'wool', folds: 0 } } });
  if (o.feet === 'sandals') add('sandals', makeSandals(person), { color: '#5b3b22', weave: 'leather', folds: 0.1, soleY: -0.012, ...o.shoeLook });
  if (o.bottom) add('bottom', makeTrousers(person, o.bottom, o.feet === 'shoes'), { ...o.bottom.look, ...belt });
  // A suit jacket or short white coat brings its own shirt front, tie and cuffs.
  if (o.jacket) { const { color, shirt, tie } = o.jacket; add('top', makeJacket(person), { color, weave: 'wool', folds: 0.45, zones: { [ZONE.shirt]: { color: shirt, weave: 'cotton', folds: 0.2 }, [ZONE.tie]: { color: tie ?? shirt, weave: tie ? 'silk' : 'cotton', folds: 0.1 }, [ZONE.button]: { color: o.jacket.button ?? '#1b1a19', weave: 'leather', folds: 0 } } }, false, 0.0045); }
  const trim = long(o.top) ? { placketEnd: waist + 0.12 * k, hemY: hemHeight(person, o.top.hem) } : {}, tucked = o.top.hem === 'waist';
  const make = o.top.collar === 'shirt' && person.gender === 'male' ? makeShirt : makeTop;
  if (tucked && !o.jacket) add('top', make(person, o.top), { ...o.top.look, ...trim }, false, 0.005);
  if (o.wrap) add('wrap', makeWrap(person, o.wrap.hem, o.wrap.flare), { ...o.wrap.look, hemY: 0.03 }, true);
  if (!tucked && !o.jacket) add('top', make(person, o.top), { ...o.top.look, ...trim }, long(o.top), 0.0045);
  if (o.tie) add('tie', makeTie(person), { color: o.tie, weave: 'silk', folds: 0.15 }, false, 0.003);
  // Without a coat over it the badge hangs on a cord that goes all the way around the neck.
  if (o.badge && !o.over && !o.jacket) add('cord', makeCord(person, [[0.004, -0.232], [0.01, -0.21], [0.028, -0.15], [0.046, -0.085], [0.06, -0.035], [0.068, 0, 'over'], [0.042, 0, true], [0, -0.004, true], [-0.042, 0, true], [-0.068, 0, 'over'], [-0.06, -0.035], [-0.046, -0.085], [-0.028, -0.15], [-0.01, -0.21], [-0.004, -0.232]], 0.0032, 0.024), { color: '#2f6f73', weave: 'cotton', folds: 0 }, false, 0.0035);
  if (o.badge && o.jacket) for (const s of [1, -1]) add('lanyard', makeStrip(person, [[s * 0.062, 0.012, 0.0055], [s * 0.06, -0.03, 0.0055], [s * 0.046, -0.085, 0.0055], [s * 0.028, -0.15, 0.0055], [s * 0.01, -0.21, 0.0055], [s * 0.003, -0.232, 0.0055]], 0.022), { color: '#2f6f73', folds: 0 }, false, 0.003);
  if (o.over) {
    add('over', makeTop(person, { ease: 0.021, ...o.over }), o.over.look, long(o.over), 0.009);
    // Notched lapels: collar leaf above, lapel below, laid on the front edge of the open coat.
    if (o.over.open) for (const s of [1, -1]) {
      add('lapel', makeStrip(person, [[s * 0.062, 0.002, 0.012], [s * 0.074, -0.012, 0.018], [s * 0.083, -0.035, 0.023], [s * 0.091, -0.06, 0.018]], 0.034, 0.002), o.over.look, false, 0.003);
      add('lapel', makeStrip(person, [[s * 0.096, -0.066, 0.031], [s * 0.099, -0.09, 0.033], [s * 0.094, -0.14, 0.024], [s * 0.086, -0.2, 0.014], [s * 0.08, -0.26, 0.004]], 0.034, 0.002), o.over.look, false, 0.003);
    }
  }
  if (o.stethoscope) {
    const tube: ClothLook = { color: '#23282b', weave: 'leather', folds: 0 };
    // One line all the way round: down the right side, behind the neck, down the left side.
    add('cord', makeCord(person, [[-0.078, -0.15], [-0.076, -0.11], [-0.078, -0.06], [-0.081, -0.022], [-0.076, 0, 'over'], [-0.045, -0.006, true], [0, -0.012, true], [0.045, -0.006, true], [0.076, 0, 'over'], [0.082, -0.022], [0.082, -0.06], [0.085, -0.12], [0.086, -0.18], [0.085, -0.2]], 0.0042, 0.032), tube, false, 0.002);
  }
  for (const s of o.sashes ?? []) add('sash', makeSash(person, s), s.look, true, 0.007);
  if (o.backpack) for (const side of [1, -1] as const) add('strap', makeSash(person, { style: 'strap', side, width: 0.045, offset: 0.02 }), { color: o.backpack, weave: 'denim', folds: 0.1 }, false, 0.009);
  if (o.satchel) add('strap', makeSash(person, { style: 'pallu', side: 1, width: 0.034, offset: 0.02, drop: 0 }), { color: o.satchel, weave: 'leather', folds: 0.1 }, false, 0.004);
  return out;
};

/** The body as rounded rods, moving with the pose: what loose cloth slides over. */
export const colliders = (p: Person, pose: SolvedPose, pad: number, skirt: boolean): Capsule[] => {
  const k = p.height / 1.75, j = (b: string) => pose.joint[BONE[b]];
  const cap = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, extra = pad): Capsule => ({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: ra * k + extra, rb: rb * k + extra });
  const back = new THREE.Vector3(0, -0.02, -0.028).multiplyScalar(k).applyQuaternion(pose.rot[BONE.root]), hip = (s: string) => j('upperleg01.' + s).clone().add(back).setX(j('upperleg01.' + s).x * 0.8);
  const out: Capsule[] = [cap(hip('L'), hip('R'), 0.098, 0.098)];
  for (const s of ['L', 'R']) out.push(cap(j('upperleg01.' + s), j('lowerleg01.' + s), 0.092, 0.066), cap(j('lowerleg01.' + s), j('foot.' + s), 0.062, 0.048));
  const spine = new THREE.Vector3(0, 0, -0.012 * k);
  out.push(cap(j('spine04').clone().add(spine), j('spine01').clone().add(spine), 0.108, 0.118));
  if (skirt) {
    // A skirt hangs around both legs together and does not fall into the space between them.
    const at = (s: string, t: number) => (t < 1 ? j('upperleg01.' + s).clone().lerp(j('lowerleg01.' + s), t) : j('lowerleg01.' + s).clone().lerp(j('foot.' + s), t - 1));
    for (const [t, r] of [[0.5, 0.07], [0.95, 0.06], [1.45, 0.045]]) out.push(cap(at('L', t), at('R', t), r, r));
  }
  for (const s of ['L', 'R'] as const) {
    // Hands and forearms push cloth aside instead of sinking into it.
    const wrist = j('wrist.' + s), knuckle = j('finger3-1.' + s), tip = pose.tail[BONE['finger3-2.' + s]];
    out.push(cap(j('lowerarm01.' + s), wrist, 0.034, 0.025, 0.004), cap(wrist, knuckle, 0.024, 0.03, 0.004), cap(knuckle, tip, 0.026, 0.02, 0.004));
    if (!skirt) out.push(cap(j('upperarm01.' + s), j('lowerarm01.' + s), 0.05, 0.042, 0.012));
  }
  return out;
};

interface Part { shell: Shell; first: number; count: number; posed: Float32Array; normal: Float32Array; under: number[]; fold: Float32Array; tris: Uint32Array }
export interface Wardrobe { parts: Part[]; geo: THREE.BufferGeometry; triangles: number; /** Profile of the footwear, for the walk. */ outline?: FootShape }

/** Steps from the nearest open edge, so the middle of a garment can be told from its rim. */
const rimDistance = (g: Garment) => {
  const d = new Uint8Array(g.near.length).fill(200); let front = Array.from(d.keys()).filter((v) => g.border[v]);
  front.forEach((v) => { d[v] = 0; });
  for (let s = 1; s < 6 && front.length; s++) { const next: number[] = []; for (const v of front) for (const n of g.near[v]) if (d[n] === 200) { d[n] = s; next.push(n); } front = next; }
  return d;
};
/** Nearest vertex of a cloud, found through a coarse grid. */
const nearestIn = (pos: Float32Array, use: (v: number) => boolean, cell: number) => {
  const grid = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let v = 0; v < pos.length / 3; v++) if (use(v)) { const q = key(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); const l = grid.get(q); if (l) l.push(v); else grid.set(q, [v]); }
  return (x: number, y: number, z: number) => {
    let best = -1, gap = cell * cell;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const v of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) { const d = (pos[v * 3] - x) ** 2 + (pos[v * 3 + 1] - y) ** 2 + (pos[v * 3 + 2] - z) ** 2; if (d < gap) { gap = d; best = v; } }
    return best;
  };
};

const foldsOf = (person: Person, g: Garment, hanging: boolean) => {
  // Folds gather at elbows, cuffs, knees and ankles. Third value marks sleeves.
  const J = (b: string): P3 => [person.heads[BONE[b] * 3], person.heads[BONE[b] * 3 + 1], person.heads[BONE[b] * 3 + 2]], count = g.rest.length / 3, fold = new Float32Array(count * 3);
  const { crotch, k } = landmarks(person), near = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2)), shoulderX = J('upperarm01.L')[0];
  for (let v = 0; v < count; v++) {
    const pos: P3 = [g.rest[v * 3], g.rest[v * 3 + 1], g.rest[v * 3 + 2]], s = pos[0] >= 0 ? 'L' : 'R';
    if (Math.abs(pos[0]) > shoulderX * 0.8 && pos[1] > crotch - 0.05) {
      const a = limb(pos, J('upperarm01.' + s), J('lowerarm01.' + s), J('wrist.' + s));
      fold[v * 3] = Math.min(1, Math.max(0, a.t * 5)) * Math.min(1, 0.12 + 0.85 * near(a.t, 1, 0.24) + 0.7 * near(a.t, 1.85, 0.14) + 0.35 * near(a.t, 0.2, 0.2));
      fold[v * 3 + 2] = a.t > 0.02 ? 1 : 0;
    } else if (pos[1] < crotch && !hanging) {
      const a = limb(pos, J('upperleg01.' + s), J('lowerleg01.' + s), J('foot.' + s));
      fold[v * 3 + 1] = Math.min(1, 0.1 + 0.8 * near(a.t, 1.02, 0.2) + 0.95 * near(a.t, 1.88, 0.17)) * Math.min(1, (crotch - pos[1]) / (0.06 * k));
    }
  }
  return fold;
};

/** Puts all layers into one mesh with at most `budget` triangles. */
export const buildWardrobe = (person: Person, shells: Shell[], budget: number): Wardrobe => {
  let first = 0;
  const parts: Part[] = shells.map((shell) => { const count = shell.garment.rest.length / 3, p: Part = { shell, first, count, posed: new Float32Array(count * 3), normal: new Float32Array(count * 3), under: [], fold: foldsOf(person, shell.garment, shell.simulate), tris: new Uint32Array() }; first += count; return p; });
  const solid = (p: Part) => { const h = p.shell.garment.hang, loose = new Uint8Array(p.count); if (h && p.shell.simulate) h.ids.forEach((v, i) => { if (i >= h.cols) loose[v] = 1; }); return loose; };
  const loose = parts.map(solid), find = parts.map((p) => nearestIn(p.shell.garment.rest, () => true, 0.055)), rim = parts.map((p) => rimDistance(p.shell.garment)), LAYER = new Set(['bottom', 'top', 'over', 'wrap']);
  parts.forEach((p, i) => { p.under = parts.flatMap((q, j) => (j < i && (LAYER.has(q.shell.name) || (p.shell.name === 'cord' && q.shell.name === 'lapel') || (p.shell.name === 'bottom' && q.shell.name === 'shoes')) ? [j] : [])); });
  parts.forEach((p, i) => {
    // Cloth that lies completely under another layer is left out: it cannot be seen and it cannot poke through.
    const g = p.shell.garment, r = g.rest, under = new Uint8Array(p.count);
    if (LAYER.has(p.shell.name)) for (let v = 0; v < p.count; v++) for (let j = i + 1; j < parts.length; j++) if (LAYER.has(parts[j].shell.name)) { const u = find[j](r[v * 3], r[v * 3 + 1], r[v * 3 + 2]); if (u >= 0 && rim[j][u] >= 3) under[v] = 1; }
    const keep: number[] = [];
    for (let q = 0; q < g.quads.length; q += 4) if (![0, 1, 2, 3].every((c) => under[g.quads[q + c]])) keep.push(g.quads[q], g.quads[q + 1], g.quads[q + 2], g.quads[q + 3]);
    p.tris = triangulate(keep);
  });
  const full = parts.reduce((s, p) => s + p.tris.length / 3, 0);
  // The fold at a hem or cuff is kept: without it only the turned-in edge would be left, drawn as a ragged taper.
  if (full > budget) for (const [i, p] of parts.entries()) p.tris = simplify({ pos: p.shell.garment.rest, tris: p.tris, target: Math.floor((p.tris.length / 3) * (budget / full)), weight: (v) => (rim[i][v] === (p.shell.name === 'bottom' ? 0 : 1) ? 14 : 1), even: (v) => (loose[i][v] ? 0.6 : 0.02) });
  const geo = new THREE.BufferGeometry(), index = new Uint32Array(parts.reduce((s, p) => s + p.tris.length, 0)), rest = new Float32Array(first * 3), restN = new Float32Array(first * 3), fold = new Float32Array(first * 3);
  let at = 0;
  for (const p of parts) { const g = p.shell.garment; for (const c of p.tris) index[at++] = c + p.first; rest.set(g.rest, p.first * 3); restN.set(quadNormals(g.rest, g.quads, new Float32Array(g.rest.length)), p.first * 3); fold.set(p.fold, p.first * 3); }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  for (const n of ['position', 'normal']) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(first * 3), 3));
  geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('aRestN', new THREE.BufferAttribute(restN, 3)); geo.setAttribute('aFold', new THREE.BufferAttribute(fold, 3));
  for (const [name, size] of Object.entries(LOOK_SIZES)) {
    const a = new Float32Array(first * size);
    for (const p of parts) { const n = lookNumbers(p.shell.look)[name as keyof typeof LOOK_SIZES]; for (let v = p.first; v < p.first + p.count; v++) a.set(n, v * size);
      const { zone, shade } = p.shell.garment, look = p.shell.look;
      if (zone && look.zones) for (const [z, part] of Object.entries(look.zones)) { const m = lookNumbers({ ...look, placket: false, ...part! })[name as keyof typeof LOOK_SIZES]; for (let v = 0; v < p.count; v++) if (zone[v] === +z) a.set(m, (v + p.first) * size); }
      if (shade && name === 'tint') for (let v = 0; v < p.count; v++) for (let c = 0; c < 3; c++) a[(v + p.first) * 3 + c] *= shade[v];
    }
    geo.setAttribute('a_' + name, new THREE.BufferAttribute(a, size));
  }
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.9);
  const shod = shells.find((s) => s.name === 'shoes' || s.name === 'sandals');
  return { parts, geo, triangles: index.length / 3, outline: shod && outlineOf(person, shod.garment, SOLE) };
};

/** How far forward the seat reaches under the thighs, and its height, for bodies and cloth resting on it. */
export const seatOf = (person: Person, input: PoseInput) => {
  if (!isSeated(input.action)) return null;
  const h = (b: string, a: number) => person.heads[BONE[b] * 3 + a], thigh = Math.hypot(h('upperleg01.L', 1) - h('lowerleg01.L', 1), h('upperleg01.L', 2) - h('lowerleg01.L', 2)), bed = input.action === 'serene-rest';
  return { top: (input.seat ?? 0.45) - (input.cushion ?? 0), front: h('upperleg01.L', 2) + thigh * (bed ? 2.2 : 0.8) };
};

export const buildRunners = (person: Person, w: Wardrobe, input: PoseInput, breeze: [number, number, number]) => w.parts.map(({ shell }) => {
  const h = shell.garment.hang, g = shell.garment;
  if (!h || !shell.simulate) return null;
  const n = h.ids.length, rest = new Float32Array(n * 3), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), free = new Float32Array(n);
  h.ids.forEach((v, i) => { rest.set(g.rest.subarray(v * 3, v * 3 + 3), i * 3); idx.set(g.index.subarray(v * 4, v * 4 + 4), i * 4); wgt.set(g.weight.subarray(v * 4, v * 4 + 4), i * 4); free[i] = i < h.cols ? 0 : 1; });
  let poseAt: SolvedPose | null = null, stamp = Number.NaN;
  const solve = (t: number) => { if (t !== stamp || !poseAt) { poseAt = solvePose(person, { ...input, outline: w.outline, time: t }); stamp = t; } return poseAt; };
  const seat = seatOf(person, input), forward = isWalking(input.action) ? -(input.speed ?? 0.8) : 0, under = w.parts.some((p) => p.shell.name === 'bottom') && h.loop;
  return new ClothRunner({
    rest, free, ...gridEdges(h.rows, h.cols, h.loop, h.loop ? 0.3 : 0.2, h.slits),
    targets: (t, out) => { skin(person, solve(t), rest, out, idx, wgt); },
    // Over trousers the legs are thicker; a loose end also has to clear the skirt or shirt below it.
    colliders: (t) => colliders(person, solve(t), h.loop ? (under ? 0.03 : 0.014) : 0.036, h.loop),
    wind: (t, x, y, z, out) => {
      const gust = 0.55 + 0.45 * Math.sin(t * 1.3 + x * 2.1) * Math.sin(t * 0.47 + 1.3) + 0.2 * Math.sin(t * 3.1 + y * 4 + z * 2);
      out[0] = breeze[0] * gust; out[1] = breeze[1] * gust; out[2] = breeze[2] * gust + forward;
    },
    drag: 2.6, shape: seat ? 14 : h.loop ? 1.6 : 0.8, floor: 0.012,
    blocks: seat ? [{ x: 0.42, top: seat.top + 0.002, bottom: seat.top - 0.05, front: seat.front, back: -0.4 }] : undefined,
  });
});

const CELL = 0.035, cellKey = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 128) * 65536 + (Math.floor(y / CELL) + 128) * 256 + Math.floor(z / CELL) + 128;
const gridOf = (x: Float32Array) => { const m = new Map<number, number[]>(); for (let v = 0; v < x.length / 3; v++) { const k = cellKey(x[v * 3], x[v * 3 + 1], x[v * 3 + 2]), l = m.get(k); if (l) l.push(v); else m.set(k, [v]); } return m; };

/** Poses every layer from the inside out and keeps each one clear of those below, then writes the merged mesh. */
export const poseWardrobe = (person: Person, w: Wardrobe, pose: SolvedPose, input: PoseInput, runners: Array<ClothRunner | null>, before: Array<ClothRunner | null> | null = null) => {
  const seat = seatOf(person, input), grids: Array<Map<number, number[]> | undefined> = [];
  w.parts.forEach((p, i) => {
    const g = p.shell.garment, x = p.posed, cord = p.shell.name === 'cord';
    skin(person, pose, g.rest, x, g.index, g.weight);
    if (!/^(sandals|shoes|socks|cord)$/.test(p.shell.name)) relax(x, g.near, 2, (v) => (g.border[v] ? 0 : 0.35));
    const run = runners[i];
    if (run && g.hang) {
      // While one action takes over from another, the cloth goes along from where the first one left it.
      const c = run.at(input.time), { cols, ids } = g.hang, s = input.settle, old = s && s.mix < 1 ? before?.[i]?.at(s.time) : null, m = old ? smooth(s!.mix) : 1;
      ids.forEach((v, n) => { if (n >= cols) for (let a = 0; a < 3; a++) x[v * 3 + a] = old ? old[n * 3 + a] + (c[n * 3 + a] - old[n * 3 + a]) * m : c[n * 3 + a]; });
    }
    // Cut edges of a waistcoat, coat, shawl or trouser leg run in one clean line.
    const trim = () => { for (let soft = 0; soft < 4; soft++) for (const w of [0.5, -0.51]) {
      const was = x.slice();
      for (let v = 0; v < p.count; v++) if (g.border[v]) { const nb = g.near[v].filter((n) => g.border[n]); if (nb.length === 2) for (let a = 0; a < 3; a++) x[v * 3 + a] += w * ((was[nb[0] * 3 + a] + was[nb[1] * 3 + a]) / 2 - was[v * 3 + a]); }
    } };
    if (p.under.length) for (let pass = 0; pass < (p.shell.name === 'bottom' ? 5 : cord ? 3 : p.shell.name === 'strap' ? 4 : 2); pass++) {
      const N = quadNormals(x, g.quads, p.normal), move = new Float32Array(x.length);
      for (let v = 0; v < p.count; v++) {
        const o = v * 3, X = x[o], Y = x[o + 1], Z = x[o + 2];
        let most = 0, ax = 0, ay = 0, az = 0;
        for (const j of p.under) {
          // Points of the layer below that face the same way; the other side of an arm or a leg does not count. The deepest
          // overlap right under this point decides, or the nearest point when nothing lies directly below.
          const q = w.parts[j];
          const U = q.posed, M = q.normal, grid = (grids[j] ??= gridOf(U)); let best = -1, near = CELL * CELL * 1.3, deep = -1, need = 0;
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = grid.get(cellKey(X + a * CELL, Y + b * CELL, Z + c * CELL)); if (l) for (const u of l) { const e = u * 3; if (!cord && M[e] * N[o] + M[e + 1] * N[o + 1] + M[e + 2] * N[o + 2] < 0.15) continue; const d = (U[e] - X) ** 2 + (U[e + 1] - Y) ** 2 + (U[e + 2] - Z) ** 2; if (d < near) { near = d; best = e; } const h = (X - U[e]) * M[e] + (Y - U[e + 1]) * M[e + 1] + (Z - U[e + 2]) * M[e + 2]; if (d - h * h < 1.6e-4 && h > -0.03 && p.shell.gap - h > need) { need = p.shell.gap - h; deep = e; } } }
          if (deep >= 0) best = deep;
          if (best < 0) continue;
          const d = p.shell.gap - ((X - U[best]) * M[best] + (Y - U[best + 1]) * M[best + 1] + (Z - U[best + 2]) * M[best + 2]);
          if (d > most) { most = d; ax = M[best] * d; ay = M[best + 1] * d; az = M[best + 2] * d; }
        }
        move[o] = ax; move[o + 1] = ay; move[o + 2] = az;
      }
      // Hems and straps take their neighbours along, so one deep point does not tear a notch into the edge.
      if (/^(bottom|lanyard|tie|over)$/.test(p.shell.name)) for (let soft = 0; soft < (/^(bottom|over)$/.test(p.shell.name) ? 3 : 6); soft++) {
        const was = move.slice();
        for (let v = 0; v < p.count; v++) { const nb = g.near[v]; let mx = 0, my = 0, mz = 0; for (const n of nb) { mx += was[n * 3]; my += was[n * 3 + 1]; mz += was[n * 3 + 2]; } const s = 0.85 / nb.length; if (Math.hypot(mx, my, mz) * s > Math.hypot(was[v * 3], was[v * 3 + 1], was[v * 3 + 2])) { move[v * 3] = mx * s; move[v * 3 + 1] = my * s; move[v * 3 + 2] = mz * s; } }
      }
      // A bag strap only lifts straight off the body, a whole row at a time, and evens out along its length.
      if (p.shell.name === 'strap' && p.count % 4 === 0) {
        const n = p.count / 4, face = Array.from({ length: n }, (_, r) => { const m = [0, 0, 0]; for (let q = Math.max(0, r - 2); q <= Math.min(n - 1, r + 2); q++) for (let v = q * 4; v < q * 4 + 4; v++) for (let a = 0; a < 3; a++) m[a] += N[v * 3 + a]; const l = Math.hypot(...m) || 1; return m.map((c) => c / l); });
        let rise = face.map((f, r) => Math.max(0, ...[0, 1, 2, 3].map((c) => { const o = (r * 4 + c) * 3; return move[o] * f[0] + move[o + 1] * f[1] + move[o + 2] * f[2]; })));
        for (let soft = 0; soft < 6; soft++) { const was = rise; rise = was.map((d, r) => Math.max(d, (was[Math.max(0, r - 1)] + was[Math.min(n - 1, r + 1)]) / 2)); }
        for (let r = 0; r < n; r++) for (let v = r * 4; v < r * 4 + 4; v++) for (let a = 0; a < 3; a++) move[v * 3 + a] = face[r][a] * rise[r];
      }
      // A cord moves ring by ring so it stays round.
      if (cord) for (let r = 0; r < p.count; r += 5) { let m = 0, at = r; for (let v = r; v < r + 5; v++) { const l = Math.hypot(move[v * 3], move[v * 3 + 1], move[v * 3 + 2]); if (l > m) { m = l; at = v; } } const s = [0, 1, 2].map((a) => move[at * 3 + a]); for (let v = r; v < r + 5; v++) for (let a = 0; a < 3; a++) move[v * 3 + a] = s[a]; }
      for (let c = 0; c < x.length; c++) x[c] += move[c];
      if (p.shell.name === 'bottom' ? pass === 1 : pass === 1 && /^(over|sash)$/.test(p.shell.name)) trim();
      if (cord) for (let soft = 0; soft < (pass < 2 ? 10 : 2); soft++) { const n = p.count / 5, c = Array.from({ length: n }, (_, r) => [0, 1, 2].map((a) => [0, 1, 2, 3, 4].reduce((t, e) => t + x[(r * 5 + e) * 3 + a], 0) / 5)); for (let r = 1; r < n - 1; r++) for (let e = 0; e < 5; e++) for (let a = 0; a < 3; a++) x[(r * 5 + e) * 3 + a] += (c[r - 1][a] + c[r + 1][a]) / 4 - c[r][a] / 2; }
    }
    if (seat && !/^(sandals|shoes|socks)$/.test(p.shell.name)) for (let v = 0; v < p.count; v++) if (x[v * 3 + 1] < seat.top + 0.001 && x[v * 3 + 1] > seat.top - 0.06 && x[v * 3 + 2] < seat.front) x[v * 3 + 1] = seat.top + 0.001;
    quadNormals(x, g.quads, p.normal);
  });
  const P = w.geo.getAttribute('position') as THREE.BufferAttribute, N = w.geo.getAttribute('normal') as THREE.BufferAttribute;
  for (const p of w.parts) { (P.array as Float32Array).set(p.posed, p.first * 3); (N.array as Float32Array).set(p.normal, p.first * 3); }
  P.needsUpdate = true; N.needsUpdate = true;
};
