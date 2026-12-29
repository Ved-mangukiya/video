import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { V3 } from '../types';

export type Pt = readonly [number, number];

/** Distant versions are built by the same code with fewer segments and no fasteners. */
let Q = 1;
export const withQuality = <T,>(q: number, build: () => T): T => { const old = Q; Q = q; try { return build(); } finally { Q = old; } };
export const isFar = () => Q < 0.4;
export const few = (n: number, least: number) => Math.max(Math.min(n, least), Math.round(n * Q));

// ───────────────────────── small solid parts ─────────────────────────

const V = (p: Readonly<V3>) => new THREE.Vector3(p[0], p[1], p[2]);

/** Moves a part into place: rotate (XYZ euler), then translate. */
export const at = (g: THREE.BufferGeometry, p: V3, r: V3 = [0, 0, 0], s: V3 | number = 1): THREE.BufferGeometry => {
  const k = typeof s === 'number' ? new THREE.Vector3(s, s, s) : V(s);
  return g.applyMatrix4(new THREE.Matrix4().compose(V(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), k));
};
/** Mirrored copy across the centre line, with faces turned back outwards. */
export const mirrored = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const m = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  flipTriangles(m);
  return m;
};
export const both = (g: THREE.BufferGeometry): THREE.BufferGeometry[] => [g, mirrored(g)];

/** Smooth tube through points; three's frames are rotation-minimising, so bends do not twist. */
export const tube = (pts: V3[], r: number, o: { seg?: number; ring?: number; closed?: boolean; straight?: boolean } = {}): THREE.BufferGeometry => {
  const { closed = false, straight = false } = o, seg = few(o.seg ?? pts.length * 6, isFar() ? Math.max(3, Math.ceil(pts.length / 3)) : Math.min(pts.length, 20)), ring = few(o.ring ?? 10, isFar() ? 4 : 6);
  const v = pts.map(V);
  const curve = straight ? v.slice(1).reduce((c, p, i) => { c.add(new THREE.LineCurve3(v[i], p)); return c; }, new THREE.CurvePath<THREE.Vector3>()) : new THREE.CatmullRomCurve3(v, closed, 'centripetal');
  const g = new THREE.TubeGeometry(curve as THREE.Curve<THREE.Vector3>, seg, r, ring, closed);
  if (closed) return g;
  const caps = [0, 1].map((e) => {
    const p = curve.getPoint(e)!, d = curve.getTangent(e)!.multiplyScalar(e ? 1 : -1);
    return new THREE.CircleGeometry(r, ring).applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()), new THREE.Vector3(1, 1, 1)));
  });
  return join([g, ...caps]);
};
export const bar = (a: V3, b: V3, r: number, ring = 10, r2 = r): THREE.BufferGeometry => {
  const A = V(a), B = V(b), d = B.clone().sub(A);
  return new THREE.CylinderGeometry(r2, r, d.length(), few(ring, isFar() ? 4 : 6)).applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
};
/** Lathe about +Y; poles are kept off the axis so no normal collapses to zero. */
export const lathe = (profile: Pt[], seg = 32, start = 0, length = Math.PI * 2): THREE.BufferGeometry =>
  new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(Math.max(0.0015, x), y)), few(seg, isFar() ? 8 : 16), start, length);
/** Cuboid with one strip along every edge; the normals run on from face to face, so a small edge still looks round. 44 triangles. */
const chamfered = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => {
  const q = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4), half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  // Three vertices at each corner, one for every face that meets there.
  const id = (sx: number, sy: number, sz: number, axis: number) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + axis;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let axis = 0; axis < 3; axis++) {
    const s = [sx, sy, sz];
    s.forEach((e, a) => { pos.push(e * (half[a] - (a === axis ? 0 : q))); nor.push(a === axis ? e : 0); });
    uv.push(...[0, 1, 2].filter((a) => a !== axis).map((a) => (s[a] + 1) / 2));
  }
  const tri = (a: number, b: number, c: number) => {
    // Wound so that the face looks away from the middle.
    const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), A = P(a), n = P(b).sub(A).cross(P(c).sub(A));
    index.push(a, ...(n.dot(A.add(P(b)).add(P(c))) > 0 ? [b, c] : [c, b]));
  };
  const quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [0, 1, 2].filter((a) => a !== axis), at = (e: number, su: number, sv: number, own: number) => { const s = [0, 0, 0]; s[axis] = e; s[u] = su; s[v] = sv; return id(s[0], s[1], s[2], own); };
    for (const e of [-1, 1]) quad(at(e, -1, -1, axis), at(e, 1, -1, axis), at(e, 1, 1, axis), at(e, -1, 1, axis));
    // The four long edges that run along this axis join the two other faces.
    for (const su of [-1, 1]) for (const sv of [-1, 1]) quad(at(-1, su, sv, u), at(1, su, sv, u), at(1, su, sv, v), at(-1, su, sv, v));
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(id(sx, sy, sz, 0), id(sx, sy, sz, 1), id(sx, sy, sz, 2));
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(index);
};
/** Rounded cuboid, lightly tessellated. */
export const pad = (w: number, h: number, d: number, r = 0.01, fine = 2): THREE.BufferGeometry => {
  if (isFar()) return new THREE.BoxGeometry(w, h, d);
  const n = few(fine, 1);
  if (Q < 0.9 && n === 1 && r <= 0.013) return chamfered(w, h, d, r);
  const q = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4), k = 2 * n + 1;
  const g = new THREE.BoxGeometry(w, h, d, k, k, k), p = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const half = [w / 2, h / 2, d / 2], c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const raw = [p.getX(i), p.getY(i), p.getZ(i)].map((x, a) => {
      const s = Math.round((x / half[a]) * k), abs = Math.abs(s), sg = Math.sign(s);
      // Even split into corner fans and flats, whatever the size.
      return abs <= 1 ? sg * (half[a] - q) * (abs === 1 ? 1 : 0) : sg * (half[a] - q + q * Math.tan(((abs - 1) / (k - 1)) * (Math.PI / 4)));
    });
    c.set(...(raw.map((x, a) => THREE.MathUtils.clamp(x, -(half[a] - q), half[a] - q)) as V3));
    v.set(...(raw as V3)).sub(c);
    const l = v.length();
    if (l > 1e-9) v.divideScalar(l); else v.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    p.setXYZ(i, c.x + v.x * q, c.y + v.y * q, c.z + v.z * q); nor.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
};
/** Extruded outline with a small bevel; the outline lies in XY and is centred on z. */
export const plateOf = (shape: THREE.Shape, depth: number, bevel = 0.003, curve = 16, bevelSeg = 2): THREE.BufferGeometry => {
  if (isFar()) return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -depth / 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: Q < 0.9 ? 1 : bevelSeg, curveSegments: few(curve, 3) });
  g.translate(0, 0, -depth / 2 + bevel);
  return g;
};
export const outline = (pts: Pt[], round = 0): THREE.Shape => {
  const s = new THREE.Shape(), n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const q = Math.min(round, la * 0.45, lb * 0.45);
    const from: Pt = [p[0] + ((a[0] - p[0]) / la) * q, p[1] + ((a[1] - p[1]) / la) * q], to: Pt = [p[0] + ((b[0] - p[0]) / lb) * q, p[1] + ((b[1] - p[1]) / lb) * q];
    if (i) s.lineTo(...from); else s.moveTo(...from);
    if (q > 0) s.quadraticCurveTo(...p, ...to);
  });
  s.closePath();
  return s;
};
export const rounded = (w: number, h: number, r: number) => outline([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r);
export const frameOf = (w: number, h: number, r: number, rim: number, depth: number, bevel = 0.004): THREE.BufferGeometry => {
  const s = rounded(w, h, r);
  s.holes.push(rounded(w - rim * 2, h - rim * 2, Math.max(0.004, r - rim)));
  return plateOf(s, depth, bevel, 12);
};
/** Flanged hex bolt heads at many places, standing out along `n`. */
export const bolts = (places: V3[], n: V3, r = 0.006, h = 0.006): THREE.BufferGeometry[] => {
  if (isFar()) return [];
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(n).normalize());
  return places.map((p) => new THREE.CylinderGeometry(r * 0.94, r, h, 6).applyMatrix4(new THREE.Matrix4().compose(V(p), q, new THREE.Vector3(1, 1, 1))));
};
/** Coil spring standing on y = 0. `tight` > 1 closes the coils towards the bottom. */
export const spring = (coil: number, wire: number, length: number, turns: number, tight = 1, seg = 18, ring = 6): THREE.BufferGeometry => {
  if (isFar()) return new THREE.CylinderGeometry(coil, coil, length, 6).translate(0, length / 2, 0);
  const pts: V3[] = [];
  const n = Math.round(turns * 10);
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2; pts.push([Math.cos(a) * coil, Math.pow(t, tight) * length, Math.sin(a) * coil]); }
  return tube(pts, wire, { seg: Math.round(turns * seg), ring });
};
/** Spring-and-damper unit between two eyes. */
export const coilover = (a: V3, b: V3, o: { coil?: number; wire?: number; turns?: number; tight?: number } = {}): { spring: THREE.BufferGeometry; body: THREE.BufferGeometry[]; rod: THREE.BufferGeometry } => {
  const { coil = 0.024, wire = 0.0048, turns = 8, tight = 1 } = o;
  const A = V(a), B = V(b), d = B.clone().sub(A), L = d.length();
  const m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
  const put = (g: THREE.BufferGeometry) => g.applyMatrix4(m);
  return {
    spring: put(spring(coil, wire, L * 0.62, turns, tight).translate(0, L * 0.26, 0)),
    rod: put(new THREE.CylinderGeometry(coil * 0.32, coil * 0.32, L * 0.5, 8).translate(0, L * 0.7, 0)),
    body: isFar() ? [] : [
      new THREE.CylinderGeometry(coil * 0.62, coil * 0.62, L * 0.5, 10).translate(0, L * 0.27, 0),
      new THREE.CylinderGeometry(coil * 1.25, coil * 1.25, 0.008, 12).translate(0, L * 0.25, 0),
      new THREE.CylinderGeometry(coil * 1.25, coil * 1.25, 0.008, 12).translate(0, L * 0.89, 0),
      ...[0, L].map((y) => new THREE.TorusGeometry(coil * 0.52, coil * 0.24, 5, 9).rotateY(Math.PI / 2).translate(0, y, 0)),
    ].map(put),
  };
};
/** Bank of pressed louvres: hooded slats over a dark recess. */
export const louvres = (count: number, w: number, pitch: number, depth = 0.012): THREE.BufferGeometry[] =>
  Array.from({ length: isFar() ? 0 : count }, (_, i) => at(plateOf(outline([[0, 0], [depth, pitch * 0.12], [depth * 0.9, pitch * 0.34], [0, pitch * 0.72]]), w, 0, 1, 1), [0, (i - count / 2) * pitch, 0], [0, -Math.PI / 2, 0]));

// ───────────────────────── merging by material ─────────────────────────

const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.getIndex()) g.setIndex(Array.from({ length: n }, (_, i) => i));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  g.clearGroups();
  return g;
};
export const join = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const out = mergeGeometries(gs.map(plain), false);
  if (!out) throw new Error('vehicle parts could not be merged');
  return out;
};

/** Joins lofted panels, keeping the extra surface coordinate their windows are drawn from. */
export const joinShells = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(gs, false)!;

/** Collects parts per material so each rigid assembly costs one draw call per material. */
export class Kit<M extends string> {
  private readonly parts = new Map<M, THREE.BufferGeometry[]>();
  add(material: M, ...gs: Array<THREE.BufferGeometry | THREE.BufferGeometry[]>): this {
    const list = this.parts.get(material) ?? [];
    list.push(...gs.flat());
    this.parts.set(material, list);
    return this;
  }
  /** Adds the parts and their mirror images. */
  pair(material: M, ...gs: Array<THREE.BufferGeometry | THREE.BufferGeometry[]>): this {
    return this.add(material, gs.flat().flatMap(both));
  }
  /** Takes over every part of another kit, optionally moved into place first. */
  absorb(other: Kit<M>, place?: THREE.Matrix4): this {
    other.parts.forEach((gs, m) => this.add(m, place ? gs.map((g) => g.applyMatrix4(place)) : gs));
    return this;
  }
  build(): Array<[M, THREE.BufferGeometry]> {
    return [...this.parts].filter(([, gs]) => gs.length > 0).map(([m, gs]) => [m, join(gs)]);
  }
}

// ───────────────────────── lofted bodies ─────────────────────────

export interface LoftStation { z: number; points: ReadonlyArray<Pt> }
export interface Arch { z: number; y: number; r: number }
export interface LoftOptions {
  /** Samples between neighbouring profile points. */
  ring?: number;
  /** Samples between neighbouring stations. */
  along?: number;
  /** Profile points that stay sharp. */
  crease?: number[];
  /** Outer sill point; the profile below it is the floor. Needed for arches. */
  sill?: number;
  /** Arches cut the flank from the sill up to this profile point. */
  shoulder?: number;
  arches?: Arch[];
  /** Two profile points whose signed distance (metres round the ring) is stored for window shaping. */
  marks?: [number, number];
  caps?: boolean;
  archSteps?: number;
}
export interface Loft {
  geometry: THREE.BufferGeometry;
  /** Half width of the outer flank at a height. */
  sideX: (z: number, y: number) => number;
  /** Point on the +X half at a fractional profile index. */
  point: (z: number, k: number) => THREE.Vector3;
}

/** Monotone cubic through (x, y) pairs: no overshoot, so panels never ripple between stations. */
const monotone = (xs: number[], ys: number[]) => {
  const n = xs.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
    const a = xs[i] - xs[i - 1], b = xs[i + 1] - xs[i];
    m[i] = (3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
  }
  return (x: number) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = THREE.MathUtils.clamp((x - xs[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    return ys[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + ys[i + 1] * (-2 * t3 + 3 * t2) + m[i + 1] * h * (t3 - t2);
  };
};

/**
 * Body panel lofted from half profiles (x >= 0, bottom centre to top centre), mirrored across the
 * centre line. uv = (profile index, z). Wheel arches are true circular openings in the mesh.
 */
export const loft = (input: LoftStation[], o: LoftOptions = {}): Loft => {
  const st = [...input].sort((a, b) => a.z - b.z);
  const { crease = [], sill = 0, shoulder = 0, arches = [], marks, caps = true } = o;
  const ring = few(o.ring ?? 5, 2), along = few(o.along ?? 4, 1), archSteps = few(o.archSteps ?? 28, 12);
  const K = st[0].points.length;
  const zs = st.map((s) => s.z);
  const track = Array.from({ length: K }, (_, k) => [0, 1].map((c) => monotone(zs, st.map((s) => s.points[k][c]))));
  const sharp = new Set([0, K - 1, ...crease]);
  const profile = (z: number): Pt[] => track.map(([x, y]) => [x(z), y(z)]);
  const curve = (P: Pt[], k: number): Pt => {
    const i = Math.min(K - 2, Math.max(0, Math.floor(k))), t = k - i;
    const p1 = P[i], p2 = P[i + 1];
    const open = (j: number) => sharp.has(j) && !(j === 0 && P[0][0] < 1e-6) && !(j === K - 1 && P[K - 1][0] < 1e-6);
    // At the centre line the ghost point is the mirror image, so the crown is smooth across it.
    const p0: Pt = i === 0 ? [-P[1][0], P[1][1]] : P[i - 1], p3: Pt = i === K - 2 ? [-P[K - 2][0], P[K - 2][1]] : P[i + 2];
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1e-9, La = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1e-9, Lb = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) || 1e-9;
    const tan = (sharpEnd: boolean, a: Pt, b: Pt, c: Pt, la: number, lb: number, end: number): Pt => sharpEnd
      ? [(end ? c[0] - b[0] : b[0] - a[0]), (end ? c[1] - b[1] : b[1] - a[1])]
      : [0, 1].map((q) => (((b[q] - a[q]) / la) * lb + ((c[q] - b[q]) / lb) * la) / (la + lb) * L) as unknown as Pt;
    const m1 = open(i) ? ([p2[0] - p1[0], p2[1] - p1[1]] as Pt) : tan(false, p0, p1, p2, La, L, 0);
    const m2 = open(i + 1) ? ([p2[0] - p1[0], p2[1] - p1[1]] as Pt) : tan(false, p1, p2, p3, L, Lb, 1);
    const t2 = t * t, t3 = t2 * t;
    return [0, 1].map((q) => p1[q] * (2 * t3 - 3 * t2 + 1) + m1[q] * (t3 - 2 * t2 + t) + p2[q] * (3 * t2 - 2 * t3) + m2[q] * (t3 - t2)) as unknown as Pt;
  };

  // Stations along the body, with extra columns so each arch edge is a clean circle.
  const cols: number[] = [];
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < along; j++) cols.push(zs[i] + ((zs[i + 1] - zs[i]) * j) / along);
  cols.push(zs[zs.length - 1]);
  for (const a of arches) {
    for (let i = cols.length - 1; i >= 0; i--) if (Math.abs(cols[i] - a.z) < a.r + 0.004) cols.splice(i, 1);
    for (let i = 0; i <= archSteps; i++) cols.push(a.z - Math.cos((i / archSteps) * Math.PI) * a.r * 0.99999);
    cols.push(a.z - a.r - 1e-5, a.z + a.r + 1e-5);
  }
  cols.sort((a, b) => a - b);

  // Ring samples; a crease starts a new strip so its normals are not shared.
  const strips: number[][] = [];
  let cur: number[] = [];
  for (let k = 0; k < K - 1; k++) {
    for (let j = 0; j < ring; j++) cur.push(k + j / ring);
    if (crease.includes(k + 1) || (sill > 0 && k + 1 === sill)) { cur.push(k + 1); strips.push(cur); cur = []; }
  }
  cur.push(K - 1); strips.push(cur);

  const pos: number[] = [], uv: number[] = [], mark: number[] = [], idx: number[] = [];
  const M = strips.reduce((n, s) => n + s.length, 0);
  const ends: number[][] = [];
  cols.forEach((z, ci) => {
    const P = profile(z);
    let cut = -Infinity;
    for (const a of arches) { const d = Math.abs(z - a.z); if (d < a.r) cut = Math.max(cut, a.y + Math.sqrt(a.r * a.r - d * d)); }
    let from = sill;
    if (cut > P[sill]?.[1]) {
      let lo = sill, hi = shoulder;
      for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (curve(P, mid)[1] < cut) lo = mid; else hi = mid; }
      from = hi;
    }
    const arc = (() => {
      if (!marks) return null;
      const n = (K - 1) * 6, s = [0];
      let q = curve(P, 0);
      for (let i = 1; i <= n; i++) { const w = curve(P, (i / n) * (K - 1)); s.push(s[i - 1] + Math.hypot(w[0] - q[0], w[1] - q[1])); q = w; }
      const f = (k: number) => { const x = (k / (K - 1)) * n, i = Math.min(n - 1, Math.floor(x)); return s[i] + (s[i + 1] - s[i]) * (x - i); };
      const a = f(marks[0]), b = f(marks[1]);
      return (k: number): Pt => [f(k) - a, f(k) - b];
    })();
    const edge: number[] = [];
    for (const side of [1, -1]) for (const strip of strips) for (const k0 of strip) {
      let k = k0, p: Pt;
      if (from > sill) {
        if (k0 <= sill) { const rim = curve(P, from); p = [rim[0] * (k0 / sill), cut]; if (k0 === sill && strip[0] === k0) k = from; } else k = k0 < shoulder ? from + ((k0 - sill) / (shoulder - sill)) * (shoulder - from) : k0;
        p = k0 < sill || (k0 === sill && strip[0] !== k0) ? [curve(P, from)[0] * (k0 / sill), cut] : curve(P, k);
      } else p = curve(P, k);
      edge.push(pos.length / 3);
      pos.push(Math.max(0, p[0]) * side, p[1], z); uv.push(k, z);
      const w = arc ? arc(k) : [0, 0];
      mark.push(w[0], w[1]);
    }
    if (ci === 0 || ci === cols.length - 1) ends.push(edge);
  });
  const W = M * 2;
  for (let c = 0; c < cols.length - 1; c++) for (let sd = 0; sd < 2; sd++) {
    let s0 = sd * M;
    for (const strip of strips) {
      for (let j = 0; j < strip.length - 1; j++) {
        const a = c * W + s0 + j, b = a + 1, d = a + W, e = d + 1;
        if (sd === 0) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
      }
      s0 += strip.length;
    }
  }
  const g = new THREE.BufferGeometry();
  if (caps) ends.forEach((edge, e) => {
    // Flat end between the two halves, on its own vertices.
    const base = pos.length / 3;
    for (const v of edge) { pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); uv.push(uv[v * 2], uv[v * 2 + 1]); mark.push(mark[v * 2], mark[v * 2 + 1]); }
    for (let j = 0; j < M - 1; j++) { const a = base + j, b = a + 1, c = base + M + j, d = c + 1; if (e === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  });
  // Drop slivers left where profile points meet.
  const tri: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); C.fromArray(pos, idx[i + 2] * 3);
    if (B.sub(A).cross(C.sub(A)).length() > 2e-8) tri.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2));
  g.setIndex(tri);
  ensureOutwardWinding(g, caps);
  g.computeVertexNormals();
  // The two halves meet on the centre line: remove the sideways lean there so no seam shows.
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < nor.count; i++) if (Math.abs(pos[i * 3]) < 1e-5) { const l = Math.hypot(nor.getY(i), nor.getZ(i)) || 1; nor.setXYZ(i, 0, nor.getY(i) / l, nor.getZ(i) / l); }

  const point = (z: number, k: number) => { const p = curve(profile(z), k); return new THREE.Vector3(p[0], p[1], z); };
  const sideX = (z: number, y: number) => {
    const P = profile(z);
    let best = 0, gap = Infinity;
    for (let i = sill * 8; i <= (K - 1) * 8; i++) { const p = curve(P, i / 8), d = Math.abs(p[1] - y); if (d < gap - 1e-4 || (d < gap + 0.004 && p[0] > best)) { gap = Math.min(gap, d); best = p[0]; } }
    return best;
  };
  return { geometry: g, sideX, point };
};

/** Half of a rounded cross-section, bottom centre to top centre. */
export const sect = (cy: number, w: number, down: number, up: number, power = 2.6, n = 8): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = -Math.PI / 2 + (i / n) * Math.PI, c = Math.cos(a), q = Math.sin(a), e = 2 / power;
  return [i === 0 || i === n ? 0 : w * Math.pow(c, e), cy + Math.sign(q) * Math.pow(Math.abs(q), e) * (q < 0 ? down : up)] as Pt;
});
/** Loft built upwards: station z is height and each profile point is (x, forward). */
export const upright = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  flipTriangles(g);
  return g;
};
/** Faces of a mesh whose three corners satisfy a test, optionally pushed along the normal and turned inside out. */
export const part = (g: THREE.BufferGeometry, keep: (p: THREE.Vector3, uv: THREE.Vector2) => boolean, push = 0, inside = false): THREE.BufferGeometry => {
  const attr = (k: string) => g.getAttribute(k) as THREE.BufferAttribute;
  const p = attr('position'), n = attr('normal'), u = attr('uv'), m = attr('mark') as THREE.BufferAttribute | undefined, ix = g.getIndex()!;
  const ok = Array.from({ length: p.count }, (_, i) => keep(new THREE.Vector3().fromBufferAttribute(p, i), new THREE.Vector2().fromBufferAttribute(u, i)));
  const map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], uv: number[] = [], mk: number[] = [], idx: number[] = [];
  const s = inside ? -1 : 1;
  const get = (i: number) => {
    let k = map.get(i);
    if (k === undefined) {
      k = pos.length / 3; map.set(i, k);
      pos.push(p.getX(i) + n.getX(i) * push, p.getY(i) + n.getY(i) * push, p.getZ(i) + n.getZ(i) * push);
      nor.push(n.getX(i) * s, n.getY(i) * s, n.getZ(i) * s); uv.push(u.getX(i), u.getY(i)); if (m) mk.push(m.getX(i), m.getY(i));
    }
    return k;
  };
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    if (ok[a] && ok[b] && ok[c]) { if (inside) idx.push(get(a), get(c), get(b)); else idx.push(get(a), get(b), get(c)); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (m) out.setAttribute('mark', new THREE.Float32BufferAttribute(mk, 2));
  out.setIndex(idx);
  return out;
};

/** Dark barrel behind a wheel opening with an inner wall, so no daylight shows through the body. */
export const wheelWell = (a: Arch, outerX: number, depth: number, bottom: number): THREE.BufferGeometry[] => {
  const a0 = Math.asin(THREE.MathUtils.clamp((bottom - a.y) / a.r, -0.98, 0.2)), n = few(28, 10), r = a.r + 0.004;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) { const t = a0 + ((Math.PI - 2 * a0) * i) / n; for (const x of [outerX, outerX - depth]) pos.push(x, a.y + Math.sin(t) * r, a.z + Math.cos(t) * r); }
  for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const barrel = new THREE.BufferGeometry();
  barrel.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); barrel.setIndex(idx); barrel.computeVertexNormals();
  // Normals must face the wheel, whichever side of the car this is.
  const q = barrel.getAttribute('normal') as THREE.BufferAttribute;
  if (q.getY(n) > 0) flipTriangles(barrel);
  // Inner wall stops at the body underside instead of hanging below it.
  const arc = new THREE.Shape(); arc.absarc(0, 0, r, a0, Math.PI - a0, false); arc.closePath();
  const wall = new THREE.ShapeGeometry(arc, few(24, 10));
  wall.rotateY(outerX > 0 ? Math.PI / 2 : -Math.PI / 2).translate(outerX - depth, a.y, a.z);
  return [barrel, wall];
};
/** Rolled lip following an arch on the outer flank. */
export const archLip = (a: Arch, side: (z: number, y: number) => number, bottom: number, r = 0.007, proud = 0.002): THREE.BufferGeometry => {
  const a0 = Math.asin(THREE.MathUtils.clamp((bottom - a.y) / a.r, -0.98, 0.2)), pts: V3[] = [];
  for (let i = 0; i <= 26; i++) { const t = a0 + ((Math.PI - 2 * a0) * i) / 26, y = a.y + Math.sin(t) * a.r, z = a.z + Math.cos(t) * a.r; pts.push([side(z, y) + proud, y, z]); }
  return tube(pts, r, { seg: 48, ring: 6 });
};
/** Curved guard over a wheel: real thickness, side skirts and a rolled edge. Angles: 0 forward, PI/2 up. */
export const mudguard = (r: number, half: number, a0: number, a1: number, o: { skirt?: number; thick?: number; seg?: number } = {}): THREE.BufferGeometry => {
  const { skirt = 0.03, thick = 0.004 } = o, seg = few(o.seg ?? 32, 8), m = few(12, 4);
  const sec: Pt[] = [];
  for (let j = 0; j <= m; j++) { const u = (j / m) * 2 - 1; sec.push([half * Math.sign(u) * Math.pow(Math.abs(u), 0.86), -skirt * Math.pow(Math.abs(u), 4)]); }
  const loop = [...sec.map(([x, y]) => [x, y + thick] as Pt), ...[...sec].reverse().map(([x, y]) => [x * 0.965, y] as Pt)];
  const pos: number[] = [], idx: number[] = [], N = loop.length;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = a0 + (a1 - a0) * t, e = Math.min(1, Math.min(t, 1 - t) * 10), k = 0.82 + 0.18 * Math.sqrt(1 - (1 - e) ** 2);
    for (const [x, y] of loop) { const q = r + y; pos.push(x * k, Math.sin(a) * q, Math.cos(a) * q); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < N; j++) { const p = i * N + j, q = i * N + ((j + 1) % N); idx.push(p, q, p + N, q, q + N, p + N); }
  for (const [o0, f] of [[0, 1], [seg * N, 0]]) for (let j = 1; j < N - 1; j++) if (f) idx.push(o0, o0 + j + 1, o0 + j); else idx.push(o0, o0 + j, o0 + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  ensureOutwardWinding(g, true);
  return splitNormalsByCreaseAngle(g, 50);
};

// ───────────────────────── normals and winding ─────────────────────────

export function splitNormalsByCreaseAngle(input: THREE.BufferGeometry, creaseAngleDeg = 38): THREE.BufferGeometry {
  const geo = input.index ? input.toNonIndexed() : input.clone();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const count = pos.count, tris = Math.floor(count / 3), cosT = Math.cos(THREE.MathUtils.degToRad(creaseAngleDeg));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const face = Array.from({ length: tris }, (_, t) => {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    return n.lengthSq() > 1e-20 ? n.normalize() : new THREE.Vector3(0, 1, 0);
  });
  const buckets = new Map<string, number[]>();
  const keys = Array.from({ length: count }, (_, i) => `${Math.round(pos.getX(i) * 1e4)}_${Math.round(pos.getY(i) * 1e4)}_${Math.round(pos.getZ(i) * 1e4)}`);
  keys.forEach((k, i) => { const l = buckets.get(k); if (l) l.push(i); else buckets.set(k, [i]); });
  const out = new Float32Array(count * 3), acc = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const ref = face[Math.floor(i / 3)];
    acc.set(0, 0, 0);
    for (const j of buckets.get(keys[i])!) { const f = face[Math.floor(j / 3)]; if (ref.dot(f) >= cosT) acc.add(f); }
    if (acc.lengthSq() > 1e-16) acc.normalize(); else acc.copy(ref);
    acc.toArray(out, i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geo;
}
export const signedVolume = (g: THREE.BufferGeometry): number => {
  const p = g.getAttribute('position'), ix = g.getIndex(), n = ix ? ix.count : p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, ix ? ix.getX(i) : i); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2); v += a.dot(b.cross(c)) / 6; }
  return v;
};
export function ensureOutwardWinding(geo: THREE.BufferGeometry, closed: boolean): void {
  if (closed) { if (signedVolume(geo) < 0) flipTriangles(geo); return; }
  geo.computeBoundingBox();
  const cen = geo.boundingBox!.getCenter(new THREE.Vector3()), p = geo.getAttribute('position'), ix = geo.getIndex(), n = ix ? ix.count : p.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  let score = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, ix ? ix.getX(i) : i); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2);
    m.copy(a).add(b).add(c).divideScalar(3).sub(cen);
    score += m.dot(b.clone().sub(a).cross(c.clone().sub(a)));
  }
  if (score < 0) flipTriangles(geo);
}
export function flipTriangles(geo: THREE.BufferGeometry): void {
  let idx = geo.getIndex();
  if (!idx) { geo.setIndex(Array.from({ length: geo.getAttribute('position').count }, (_, i) => i)); idx = geo.getIndex()!; }
  const a = idx.array as Uint32Array;
  for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  // After a mirror or a flip the stored normals must agree with the new faces.
  const p = geo.getAttribute('position') as THREE.BufferAttribute, n = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!n) return;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  let agree = 0;
  for (let i = 0; i < a.length; i += 3) { A.fromBufferAttribute(p, a[i]); B.fromBufferAttribute(p, a[i + 1]).sub(A); C.fromBufferAttribute(p, a[i + 2]).sub(A); agree += Math.sign(B.cross(C).dot(N.fromBufferAttribute(n, a[i]))); }
  if (agree < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}
