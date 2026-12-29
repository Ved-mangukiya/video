import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CORNER_RADIUS, CROSS_HALF_WIDTH, CROSS_REACH_X, CROSS_Z, FOOTPATH_INNER_X, getRoadElevation, ROAD_NORTH_Z, ROAD_SOUTH_Z } from './worldLayout';

/** Grid over xs × zs (zs running north, so decreasing) with heights from `height`; UVs are metres / tile. */
export const grid = (xs: number[], zs: number[], height: (x: number, z: number) => number, tile = 1) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = xs.length;
  for (const z of zs) for (const x of xs) { pos.push(x, height(x, z), z); uv.push(x / tile, -z / tile); }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return finish(pos, uv, idx);
};
const finish = (pos: number[], uv: number[], idx: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
export const steps = (a: number, b: number, size: number) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / size - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
/** Joins runs of steps, dropping doubled ends. */
export const runs = (...parts: number[][]) => parts.flat().filter((v, i, all) => i === 0 || Math.abs(v - all[i - 1]) > 1e-6);

/** A flat thing painted or laid on the road: follows its camber, `lift` above it. */
export const onRoad = (x: number, z: number, w: number, d: number, lift = 0.004, turn = 0, tile = 1) => {
  const g = grid(steps(-w / 2, w / 2, 0.35), steps(d / 2, -d / 2, 0.6), () => 0, tile), p = g.getAttribute('position') as THREE.BufferAttribute, c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < p.count; i++) { const X = x + p.getX(i) * c + p.getZ(i) * s, Z = z - p.getX(i) * s + p.getZ(i) * c; p.setXYZ(i, X, getRoadElevation(X, Z) + lift, Z); }
  g.computeVertexNormals();
  return g;
};
export const merged = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list, false); list.forEach((x) => x.dispose()); return g; };

export interface PathPoint { x: number; z: number; /** Points away from the road. */ nx: number; nz: number; s: number }
export type Corner = [sx: 1 | -1, sz: 1 | -1];
export const CORNERS: Corner[] = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
/** Kerb face of one corner of the crossing: along the main street, round the bend, out along the cross street. */
export const kerbPath = ([sx, sz]: Corner): PathPoint[] => {
  const out: PathPoint[] = [], end = sz > 0 ? ROAD_SOUTH_Z - CROSS_Z : CROSS_Z - ROAD_NORTH_Z, cx = FOOTPATH_INNER_X + CORNER_RADIUS, cz = CROSS_HALF_WIDTH + CORNER_RADIUS;
  let s = 0;
  const put = (a: number, b: number, na: number, nb: number) => {
    const p = { x: sx * a, z: CROSS_Z + sz * b, nx: sx * na, nz: sz * nb, s }, last = out[out.length - 1];
    if (last) { const l = Math.hypot(p.x - last.x, p.z - last.z); if (l < 1e-6) return; p.s = s += l; }
    out.push(p);
  };
  // Stones are 0.55 m where the camera goes, longer runs further off.
  const near = sz > 0 ? 54 : 26;
  for (const b of runs(steps(end, near, 2.2), steps(near, cz, 0.55))) put(FOOTPATH_INNER_X, b, 1, 0);
  for (const t of steps(0, Math.PI / 2, 0.122)) put(cx - CORNER_RADIUS * Math.cos(t), cz - CORNER_RADIUS * Math.sin(t), Math.cos(t), Math.sin(t));
  for (const a of runs(steps(cx, 20, 0.55), steps(20, CROSS_REACH_X, 2.2))) put(a, CROSS_HALF_WIDTH, 0, 1);
  return out;
};

/** One flat face per path step between two offsets from the kerb. `colour` may differ from stone to stone. */
export const sweep = ([sx, sz]: Corner, path: PathPoint[], a: { d: number; y: (x: number, z: number) => number }, b: { d: number; y: (x: number, z: number) => number }, o: { tile?: number; colour?: (i: number, p: PathPoint) => THREE.Color } = {}) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], col: number[] = [], joint: number[] = [], flip = sx * sz > 0;
  const at = (p: PathPoint, e: { d: number; y: (x: number, z: number) => number }) => { const x = p.x + p.nx * e.d, z = p.z + p.nz * e.d; return [x, e.y(x, z), z]; };
  for (let i = 0; i < path.length - 1; i++) {
    const k = pos.length / 3, quad = [at(path[i], a), at(path[i + 1], a), at(path[i], b), at(path[i + 1], b)], c = o.colour?.(i, path[i]);
    for (const q of quad) { pos.push(...q); uv.push(q[0] / (o.tile ?? 1), -q[2] / (o.tile ?? 1)); if (c) col.push(c.r, c.g, c.b); }
    // Metres from the nearer end of the stone: seams between stones sit at zero.
    const l = path[i + 1].s - path[i].s; joint.push(0, l, 0, l);
    idx.push(...(flip ? [k, k + 1, k + 2, k + 1, k + 3, k + 2] : [k, k + 2, k + 1, k + 1, k + 2, k + 3]));
  }
  const g = finish(pos, uv, idx);
  if (col.length) { g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('joint', new THREE.Float32BufferAttribute(joint, 1)); }
  return g;
};
