import * as THREE from 'three';
import { BODY, BONE, SKIN_INDEX, SKIN_WEIGHT, type Person } from './humanMesh';
import { hash } from './pose';

export type HairStyle = 'short' | 'crop' | 'school' | 'receding' | 'bun' | 'ponytail' | 'braid' | 'baby';

/** Face midline and feature lines in MakeHuman UV space (u runs crown to chin, v runs ear to ear). */
export const FACE_V = 0.4818;

const curve = (pts: Array<[number, number]>) => (x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; }
  return pts[pts.length - 1][1];
};
const HAIRLINE = curve([[0, 0.764], [0.03, 0.766], [0.052, 0.776], [0.066, 0.792], [0.08, 0.801], [0.094, 0.816], [0.104, 0.85], [0.116, 0.852], [0.124, 0.826], [0.166, 0.83], [0.174, 0.884], [0.2, 0.906], [0.3, 0.914]]);
const RECEDED = curve([[0, 0.752], [0.02, 0.748], [0.045, 0.735], [0.066, 0.752], [0.082, 0.792], [0.094, 0.816], [0.104, 0.846], [0.116, 0.846], [0.124, 0.826], [0.166, 0.83], [0.174, 0.884], [0.2, 0.906], [0.3, 0.914]]);

/** > 0 inside the hair area; the value is the UV distance to the hairline. */
export const scalpField = (u: number, v: number, style: HairStyle): number => {
  if (u < 0.6 || u > 0.93 || v < 0.145 || v > 0.822) return -1;
  return (style === 'receding' ? RECEDED : HAIRLINE)(Math.abs(v - FACE_V)) - u;
};
export const browField = (u: number, v: number): number => {
  const o = Math.abs(v - FACE_V);
  if (o < 0.0125 || o > 0.051) return -1;
  const t = (o - 0.0125) / 0.0385;
  const mid = 0.8225 - 0.0062 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) + 0.0085 * Math.max(0, t - 0.62) / 0.38;
  const half = 0.0032 * (1 - 0.7 * t ** 1.4) * Math.min(1, 0.55 + t * 4);
  return 1 - Math.abs(u - mid) / half;
};
export const lipField = (u: number, v: number): number => {
  const o = Math.abs(v - FACE_V) / 0.0212;
  if (o > 1) return -1;
  const s = Math.sqrt(1 - o * o);
  const top = 0.9065 - 0.0105 * s * (1 - 0.16 * Math.exp(-((o / 0.14) ** 2))), bottom = 0.9075 + 0.0195 * s;
  return Math.min(u - top, bottom - u) / 0.004;
};
export const moustacheField = (u: number, v: number): number => {
  const o = Math.abs(v - FACE_V) / 0.0275;
  if (o > 1) return -1;
  return (1 - Math.abs(u - (0.8895 + 0.0095 * o * o)) / (0.0062 * (1 - 0.6 * o ** 2))) * Math.min(1, (1 - o) * 2);
};
export const beardField = (u: number, v: number): number => {
  const o = Math.abs(v - FACE_V);
  if (o > 0.108 || u < 0.85 || u > 0.985) return -1;
  const upper = o < 0.028 ? 0.884 : 0.905 - 0.55 * (o - 0.028);
  return Math.min(1, (u - upper) / 0.02) * Math.min(1, (0.112 - o) / 0.012);
};

export interface Strand { pts: THREE.Vector3[]; width: number; shade: number; normal: THREE.Vector3 }

export const headMap = (p: Person, centre: THREE.Vector3) => {
  const W = 40, H = 24;
  const r = new Float32Array(W * H).fill(0);
  const n = new Float32Array(W * H);
  const used = new Set(BODY.cornerVert);
  for (const v of used) {
    if (SKIN_INDEX[v * 4] !== BONE.head || SKIN_WEIGHT[v * 4] < 120) continue;
    const d = new THREE.Vector3().fromArray(p.rest, v * 3).sub(centre);
    const l = d.length(); d.divideScalar(l);
    const i = Math.min(W - 1, Math.floor(((Math.atan2(d.x, d.z) / Math.PI + 1) / 2) * W)), j = Math.min(H - 1, Math.floor((Math.acos(d.y) / Math.PI) * H));
    r[j * W + i] += l; n[j * W + i] += 1;
  }
  for (let i = 0; i < r.length; i++) if (n[i]) r[i] /= n[i];
  for (let pass = 0; pass < 14; pass++) {
    const c = r.slice();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (n[j * W + i]) continue;
      let s = 0, w = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = c[Math.min(H - 1, Math.max(0, j + b)) * W + ((i + a + W) % W)]; if (q) { s += q; w += 1; } }
      if (w) r[j * W + i] = s / w;
    }
  }
  return (d: THREE.Vector3) => {
    const x = ((Math.atan2(d.x, d.z) / Math.PI + 1) / 2) * W - 0.5, y = Math.min(H - 1.001, Math.max(0, (Math.acos(Math.min(1, Math.max(-1, d.y))) / Math.PI) * H - 0.5));
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const g = (a: number, b: number) => r[Math.min(H - 1, b) * W + ((a + W) % W)];
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
  };
};

/** Area-weighted, hash-driven sampling of skin points where `field` is positive. */
export const scatter = (p: Person, count: number, seed: number, field: (u: number, v: number) => number) => {
  const tris: Array<[number, number, number, number]> = [];
  let total = 0;
  const { quads, cornerVert, cornerUv } = BODY;
  const pos = (c: number) => new THREE.Vector3().fromArray(p.rest, cornerVert[c] * 3);
  for (let q = 0; q < quads.length; q += 4)
    for (const [a, b, c] of [[quads[q], quads[q + 1], quads[q + 2]], [quads[q], quads[q + 2], quads[q + 3]]]) {
      if (![a, b, c].some((x) => field(cornerUv[x * 2], cornerUv[x * 2 + 1]) > -0.6) || [a, b, c].some((x) => SKIN_INDEX[cornerVert[x] * 4] >= BONE['clavicle.L'] || SKIN_INDEX[cornerVert[x] * 4] < BONE.neck01)) continue;
      const A = pos(a);
      const area = pos(b).sub(A).cross(pos(c).sub(A)).length();
      if (area > 0) { total += area; tris.push([a, b, c, total]); }
    }
  const out: Array<{ p: THREE.Vector3; n: THREE.Vector3; f: number; id: number }> = [];
  let t = 0;
  for (let i = 0; i < count; i++) {
    const target = ((i + hash(i * 1.7 + seed)) / count) * total;
    while (t < tris.length - 1 && tris[t][3] < target) t++;
    const [a, b, c] = tris[t];
    let r1 = hash(i * 2.3 + seed + 5), r2 = hash(i * 3.1 + seed + 9);
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const uv = [0, 1].map((k) => cornerUv[a * 2 + k] * (1 - r1 - r2) + cornerUv[b * 2 + k] * r1 + cornerUv[c * 2 + k] * r2);
    const f = field(uv[0], uv[1]);
    if (f <= 0) continue;
    const A = pos(a), B = pos(b), C = pos(c);
    const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
    out.push({ p: A.multiplyScalar(1 - r1 - r2).addScaledVector(B, r1).addScaledVector(C, r2), n, f, id: i });
  }
  return out;
};

const ribbons = (strands: Strand[]): THREE.BufferGeometry => {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (const s of strands) {
    const base = pos.length / 3;
    s.pts.forEach((q, i) => {
      const next = s.pts[Math.min(s.pts.length - 1, i + 1)], prev = s.pts[Math.max(0, i - 1)];
      const dir = next.clone().sub(prev).normalize();
      const side = dir.clone().cross(s.normal).normalize();
      const t = i / (s.pts.length - 1);
      const w = s.width * (1 - 0.85 * t * t) * 0.5;
      const n = side.clone().cross(dir).normalize();
      if (n.dot(s.normal) < 0) n.negate();
      const shade = s.shade * (0.72 + 0.28 * Math.min(1, t * 2.4));
      for (const sgn of [-1, 1]) {
        pos.push(q.x + side.x * w * sgn, q.y + side.y * w * sgn, q.z + side.z * w * sgn);
        const m = n.clone().addScaledVector(side, sgn * 0.45).normalize();
        nor.push(m.x, m.y, m.z);
        col.push(shade, shade, shade);
      }
      if (i > 0) idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
};

export const bundle = (path: (t: number) => THREE.Vector3, radius: (t: number) => number, count: number, steps: number, twist: number, seed: number, width: number, out: Strand[]) => {
  const pts = Array.from({ length: steps + 1 }, (_, i) => path(i / steps));
  for (let s = 0; s < count; s++) {
    const a0 = hash(s * 1.9 + seed) * Math.PI * 2, rr = 0.82 + 0.2 * hash(s * 2.7 + seed);
    const line: THREE.Vector3[] = [];
    let normal = new THREE.Vector3(0, 0, -1);
    pts.forEach((c, i) => {
      const dir = pts[Math.min(steps, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      const e1 = dir.clone().cross(new THREE.Vector3(0.2, 0.1, 1)).normalize(), e2 = dir.clone().cross(e1);
      const a = a0 + twist * (i / steps);
      const off = e1.multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
      if (i === Math.floor(steps / 2)) normal = off.clone();
      line.push(c.clone().addScaledVector(off, radius(i / steps) * rr));
    });
    out.push({ pts: line, width, shade: 0.75 + 0.5 * hash(s * 5.3 + seed), normal });
  }
};

export interface HairSpec { style: HairStyle; moustache?: boolean; beard?: boolean; seed?: number; /** 1 = full head of fine strands; lower for people far from the camera. */ density?: number }

/** The head as hair sees it: centre, size, distance to the skin in any direction and the point tied hair runs to. */
export const headShape = (p: Person, spec: HairSpec) => {
  const skull = new THREE.Vector3().fromArray(p.heads, BONE.head * 3), size = p.height - skull.y, scale = size / 0.215;
  const centre = new THREE.Vector3(0, skull.y + size * 0.5, skull.z + size * 0.02), reach = headMap(p, centre);
  const knot = new THREE.Vector3(0, centre.y - 0.012 * scale + (spec.style === 'ponytail' ? 0.045 * scale : -0.02 * scale), centre.z - 0.125 * scale);
  return { centre, scale, reach, knot, knotDir: knot.clone().sub(centre).normalize(), tied: spec.style === 'bun' || spec.style === 'ponytail' || spec.style === 'braid' };
};

/** Grows the head hair as centre lines. `wanted` replaces the full head of fine strands by that many broad locks. */
export const growHair = (p: Person, spec: HairSpec, wanted?: number): Strand[] => {
  const seed = spec.seed ?? p.name.length * 3.7;
  const { centre, scale, reach, knot, knotDir, tied } = headShape(p, spec);
  const strands: Strand[] = [];
  const density = Math.min(1, Math.max(0.2, spec.density ?? 1)), broad = 1 / Math.sqrt(density);
  const count = wanted ?? Math.round((tied ? 15000 : spec.style === 'baby' ? 8000 : spec.style === 'crop' ? 26000 : 22000) * density);
  const roots = scatter(p, count, seed, (u, v) => scalpField(u, v, spec.style) / 0.02);

  // Neighbouring strands share a lock: they bend together and meet towards the tip.
  const lockAt = (d: THREE.Vector3, size: number) => { const a = Math.floor(d.x / size), b = Math.floor(d.y / size), c = Math.floor(d.z / size); return a * 13.7 + b * 71.3 + c * 37.9; };
  const lockSize = { short: 0.13, school: 0.12, crop: 0.09, receding: 0.13, baby: 0.16 }[spec.style as 'short'] ?? 0.12;

  for (const { p: root, n, f, id } of roots) {
    const h1 = hash(id * 4.7 + seed), h2 = hash(id * 6.1 + seed), h3 = hash(id * 8.9 + seed);
    const dir0 = root.clone().sub(centre).normalize();
    const pts: THREE.Vector3[] = [];
    if (tied) {
      const lock = lockAt(new THREE.Vector3(root.x * 26, root.y * 9, root.z * 9), 1), k1 = hash(lock + seed), stray = h3 > 0.975;
      const layer = (0.002 + 0.0055 * h1 + 0.003 * k1 + (stray ? 0.006 : 0)) * scale;
      const steps = 7;
      // Leave the parting first, then sweep back to the knot.
      const via = dir0.clone().add(new THREE.Vector3(Math.sign(root.x || 1) * 0.35 * Math.max(0, dir0.y), -0.1, -0.12)).normalize();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = dir0.clone().lerp(via, Math.min(1, t * 2)).lerp(knotDir, t * t * (3 - 2 * t)).normalize();
        const wave = stray ? Math.sin(t * 7 + h1 * 6) * 0.0035 * scale * t : Math.sin(t * 9 + k1 * 6.3) * 0.0007 * scale;
        pts.push(centre.clone().addScaledVector(a, reach(a) + layer * Math.min(1, t * 5) + 0.001 + wave));
      }
      strands.push({ pts, width: (stray ? 0.0009 : 0.0021 * broad) * scale, shade: 0.6 + 0.35 * h2 + 0.35 * k1, normal: dir0 });
      continue;
    }
    const top = Math.max(0, dir0.y);
    const longTop = { short: 0.056, school: 0.044, crop: 0.014, receding: 0.036, baby: 0.02 }[spec.style as 'short'] ?? 0.03;
    const sides = { short: 0.02, school: 0.018, crop: 0.009, receding: 0.021, baby: 0.016 }[spec.style as 'short'] ?? 0.018;
    const lock = lockAt(dir0.clone().add(new THREE.Vector3(h1 - 0.5, h2 - 0.5, h3 - 0.5).multiplyScalar(lockSize * 1.1)).addScaledVector(new THREE.Vector3(Math.sin(dir0.y * 9), Math.sin(dir0.z * 11), Math.sin(dir0.x * 10)), lockSize * 0.6), lockSize), k1 = hash(lock + seed), k2 = hash(lock * 1.7 + seed + 3), k3 = hash(lock * 2.3 + seed + 6), stray = h3 > 0.985 && spec.style !== 'crop';
    const len = (sides + (longTop - sides) * Math.min(1, Math.max(0, (top - 0.3) / 0.35))) * (0.72 + 0.26 * h1 + 0.26 * k1) * Math.min(1, 0.45 + f * 0.6) * (stray ? 1.25 : 1) * scale;
    const part = 0.024 * scale;
    const over = Math.sign(root.x - part || 1);
    const flow = new THREE.Vector3(over * 0.75 * top, -(1 - top) - 0.12, (spec.style === 'baby' ? 0.4 : root.z > centre.z + 0.035 ? 0.2 : -0.35) * (0.4 + top)).add(new THREE.Vector3(h1 - 0.5, h2 - 0.5, h3 - 0.5).multiplyScalar(stray ? 0.7 : 0.16)).add(new THREE.Vector3(k1 - 0.5, k2 - 0.5, k3 - 0.5).multiplyScalar((spec.style === 'baby' ? 0.75 : 0.5) * (0.3 + 0.7 * top)));
    const tangent = flow.addScaledVector(n, -flow.dot(n)).normalize();
    // Behind the ears and down the nape the hair lies flat and overlaps like thatch.
    const lift = (spec.style === 'crop' ? 0.6 : 0.1 + 0.3 * top) * (0.72 + 0.2 * h3 + 0.3 * k2) * (stray ? 1.9 : 1);
    const curl = (spec.style === 'baby' ? 0.5 : 0.16) * (k3 - 0.5), side = tangent.clone().cross(n);
    let cur = root.clone().addScaledVector(n, -0.0006);
    pts.push(cur.clone());
    const steps = spec.style === 'crop' ? 2 : 5;
    for (let i = 0; i < steps; i++) {
      const bend = lift * (1 - (i / steps) * 2.4);
      const step = tangent.clone().addScaledVector(n, bend).addScaledVector(side, curl * (i / steps) * 2).normalize();
      cur = cur.clone().addScaledVector(step, len / steps);
      const d = cur.clone().sub(centre), l = d.length();
      d.divideScalar(l);
      const floor = reach(d) + (0.0022 + 0.0028 * h1 * Math.min(1, i / 1.5)) * scale;
      if (l < floor && dir0.y > -0.5) cur = centre.clone().addScaledVector(d, floor);
      pts.push(cur.clone());
    }
    strands.push({ pts, width: (spec.style === 'baby' ? 0.0011 : stray ? 0.0009 : 0.00165) * (stray ? 1 : broad) * scale, shade: 0.58 + 0.38 * h2 + 0.34 * k2, normal: n });
  }

  if (wanted !== undefined) return strands;

  // Short, thin baby hairs soften the hairline instead of a hard wig edge.
  if (density > 0.5) for (const { p: root, n, f, id } of scatter(p, spec.style === 'receding' ? 5200 : 7000, seed + 101, (u, v) => { const d = scalpField(u, v, spec.style); return d < -0.5 ? -1 : (d + 0.011) / 0.011; })) {
    const h1 = hash(id * 3.9 + seed), h2 = hash(id * 7.3 + seed);
    if (f > 2.4 || h1 > f * 0.75) continue;
    const back = tied ? knotDir.clone().sub(root.clone().sub(centre).normalize()) : new THREE.Vector3(Math.sign(root.x) * 0.5, 0.35, -0.7);
    const t = back.add(new THREE.Vector3(h1 - 0.5, h2 - 0.5, hash(id * 5.1) - 0.5).multiplyScalar(0.7)); t.addScaledVector(n, -t.dot(n)).normalize().addScaledVector(n, 0.22).normalize();
    const L = (0.006 + 0.012 * h2) * scale, a = root.clone().addScaledVector(n, -0.0003);
    strands.push({ pts: [a, a.clone().addScaledVector(t, L * 0.5), a.clone().addScaledVector(t, L).addScaledVector(n, -L * 0.14)], width: 0.00075 * scale, shade: 0.8 + 0.4 * h1, normal: n });
  }

  if (spec.style === 'bun') {
    const c = knot.clone().addScaledVector(knotDir, 0.012 * scale);
    for (let ring = 0; ring < 3; ring++) bundle((t) => {
      const a = t * Math.PI * 2 + ring;
      const r = (0.024 - ring * 0.008) * scale;
      return c.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -ring * 0.009 * scale));
    }, () => 0.0135 * scale, Math.round(420 * density), 18, 2.5, seed + ring * 7, 0.0021 * broad * scale, strands);
  }
  if (spec.style === 'ponytail' || spec.style === 'braid') {
    const L = (spec.style === 'braid' ? 0.36 : 0.2) * scale;
    const spine = (t: number) => knot.clone().add(new THREE.Vector3(0, -L * t + 0.01 * scale * Math.sin(Math.min(1, t * 4) * Math.PI), (-0.03 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.55) - 0.012) * scale));
    if (spec.style === 'ponytail') bundle(spine, (t) => (0.019 * (1 - t * 0.75) + 0.004) * scale, Math.round(1000 * density), 9, 0.8, seed, 0.002 * broad * scale, strands);
    else for (let b = 0; b < 3; b++) bundle((t) => {
      const a = t * Math.PI * 9 + (b * Math.PI * 2) / 3;
      return spine(t).add(new THREE.Vector3(Math.sin(a) * 0.0115, 0, Math.sin(2 * a) * 0.006).multiplyScalar(scale * (1 - 0.35 * t)));
    }, (t) => 0.0098 * scale * (1 - 0.4 * t), Math.round(300 * density), 46, 0.6, seed + b * 11, 0.002 * broad * scale, strands);
  }
  return strands;
};

/** Eyebrows, moustache and beard as short centre lines; `share` thins them out for distant or low-detail heads. */
export const growFace = (p: Person, spec: HairSpec, share = 1, brows = true): Strand[] => {
  const seed = spec.seed ?? p.name.length * 3.7, { scale } = headShape(p, spec), density = Math.min(1, Math.max(0.2, spec.density ?? 1)) * share, broad = 1 / Math.sqrt(density);
  const facial: Strand[] = [];
  const small = (field: (u: number, v: number) => number, amount: number, length: number, width: number, flow: (q: THREE.Vector3) => THREE.Vector3, s: number, lift = 0.25) => {
    for (const { p: root, n, f, id } of scatter(p, amount, seed + s, field)) {
      const wild = new THREE.Vector3(hash(id * 3.3) - 0.5, hash(id * 5.7) - 0.5, hash(id * 7.9) - 0.5).multiplyScalar(0.5);
      const d = flow(root).add(wild);
      const t = d.addScaledVector(n, -d.dot(n)).normalize().addScaledVector(n, lift).normalize();
      const L = length * scale * (0.6 + 0.6 * hash(id * 9.1)) * Math.min(1, 0.5 + f);
      const a = root.clone().addScaledVector(n, -0.0003);
      facial.push({ pts: [a, a.clone().addScaledVector(t, L * 0.5), a.clone().addScaledVector(t, L).addScaledVector(n, -L * 0.12)], width: width * scale, shade: 0.8 + 0.4 * hash(id * 2.9), normal: n });
    }
  };
  const thin = p.years < 3 ? 0.3 : p.years < 13 ? 0.5 : p.gender === 'female' ? 0.7 : 1;
  if (brows) small(browField, Math.round(4600 * thin * density), 0.0075, 0.0005 * broad, (q) => new THREE.Vector3(Math.sign(q.x) * 1, 0.42 - 9 * Math.max(0, Math.abs(q.x) - 0.035), 0), 31, 0.18);
  if (spec.moustache) small(moustacheField, Math.round(16000 * density), 0.0095, 0.00085 * broad, (q) => new THREE.Vector3(Math.sign(q.x) * 0.55, -1, 0), 57, 0.4);
  if (spec.beard) small(beardField, Math.round(30000 * density), 0.013, 0.00088 * broad, (q) => new THREE.Vector3(q.x * 4, -1, 0.15), 71, 0.45);
  return facial;
};

/** Every strand is real geometry in rest space, rigid with the head bone: for plates closer than the 15,000-triangle figure is made for. */
export const buildHair = (p: Person, spec: HairSpec) => ({ hair: ribbons(growHair(p, spec)), brows: ribbons(growFace(p, spec)) });
