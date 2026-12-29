import { BONE, BONES, SKIN_INDEX, SKIN_WEIGHT, TIGHTS, type Person } from './humanMesh';
import type { Slit } from './clothSim';
import { fitReady, ZONE } from './readyClothes';
import { boundaryLoops, neighbours, relax } from './surface';

/** A garment in the rest pose. Posing, cloth physics and subdivision happen later. */
export interface Garment {
  rest: Float32Array;
  quads: Uint32Array;
  index: Uint8Array;
  weight: Uint8Array;
  near: number[][];
  border: Uint8Array;
  /** Hanging part: rows x cols of vertex ids, first row stitched to the garment. */
  hang?: { rows: number; cols: number; loop: boolean; ids: Uint32Array; slits?: Slit[] };
  /** Light and dark per point, and the part it belongs to, of a ready-made garment. */
  shade?: Float32Array; zone?: Uint8Array;
}

export type P3 = [number, number, number];
const ids = Array.from(new Set(TIGHTS)).sort((a, b) => a - b);
const J = (p: Person, b: string): P3 => [p.heads[BONE[b] * 3], p.heads[BONE[b] * 3 + 1], p.heads[BONE[b] * 3 + 2]];
const ARM = new Set(['upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist'].flatMap((b) => [BONE[b + '.L'], BONE[b + '.R']]));
const LEG = new Set(['upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe3-1'].flatMap((b) => [BONE[b + '.L'], BONE[b + '.R']]));

export const along = (p: P3, a: P3, b: P3) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / len2;
  const c: P3 = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
  return { t, c, r: Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) };
};

/** 0..1 upper segment, 1..2 lower segment, with the matching axis point and radius. */
export const limb = (p: P3, a: P3, b: P3, c: P3) => {
  const up = along(p, a, b), low = along(p, b, c);
  return low.t > 0 && (up.t > 1 || low.r < up.r) ? { ...low, t: 1 + low.t } : up;
};

interface Region { kind: 'torso' | 'arm' | 'leg'; side: 'L' | 'R'; t: number; c: P3; r: number }

const regionCache = new Map<Person, Map<number, Region>>();
export const regions = (p: Person): Map<number, Region> => {
  let map = regionCache.get(p);
  if (map) return map;
  map = new Map();
  const joints = (s: 'L' | 'R') => ({
    arm: [J(p, 'upperarm01.' + s), J(p, 'lowerarm01.' + s), J(p, 'wrist.' + s)] as [P3, P3, P3],
    leg: [J(p, 'upperleg01.' + s), J(p, 'lowerleg01.' + s), J(p, 'foot.' + s)] as [P3, P3, P3],
  });
  const side = { L: joints('L'), R: joints('R') };
  for (const v of ids) {
    const pos: P3 = [p.rest[v * 3], p.rest[v * 3 + 1], p.rest[v * 3 + 2]];
    const s = pos[0] >= 0 ? 'L' : 'R';
    let arm = 0, leg = 0;
    for (let j = 0; j < 4; j++) {
      const w = SKIN_WEIGHT[v * 4 + j];
      if (ARM.has(SKIN_INDEX[v * 4 + j])) arm += w;
      if (LEG.has(SKIN_INDEX[v * 4 + j])) leg += w;
    }
    const kind = arm > 127 ? 'arm' : leg > 127 ? 'leg' : 'torso';
    const l = kind === 'torso' ? { t: 0, c: [0, pos[1], 0] as P3, r: 0 } : limb(pos, ...side[s][kind]);
    map.set(v, { kind, side: s, ...l });
  }
  regionCache.set(p, map);
  return map;
};

/** Body landmarks used to cut cloth. */
export const landmarks = (p: Person) => {
  const reg = regions(p);
  let crotch = 9;
  for (const v of ids) if (Math.abs(p.rest[v * 3]) < 0.004 && reg.get(v)!.kind !== 'arm') crotch = Math.min(crotch, p.rest[v * 3 + 1]);
  const shoulder = J(p, 'upperarm01.L');
  const hip = J(p, 'upperleg01.L');
  const neck = J(p, 'neck01');
  return { crotch, shoulder, hip, neck, waist: hip[1] + (neck[1] - hip[1]) * 0.17, armpit: shoulder[1] - (neck[1] - hip[1]) * 0.17, k: p.height / 1.75 };
};

/** Furthest reach of the body in a horizontal direction near height y (what cloth hangs from). */
const support = (p: Person, y: number, band: number, dx: number, dz: number, cz: number) => {
  const reg = regions(p);
  let best = 0;
  for (const v of ids) {
    if (reg.get(v)!.kind === 'arm' || Math.abs(p.rest[v * 3 + 1] - y) > band) continue;
    best = Math.max(best, p.rest[v * 3] * dx + (p.rest[v * 3 + 2] - cz) * dz);
  }
  return best;
};

interface Draft { pos: number[]; quads: number[]; index: number[]; weight: number[]; shade?: Float32Array; zone?: Uint8Array }

const cut = (p: Person, keep: (c: P3, regs: Region[]) => boolean): { draft: Draft; source: number[] } => {
  const reg = regions(p);
  const remap = new Map<number, number>();
  const draft: Draft = { pos: [], quads: [], index: [], weight: [] };
  const source: number[] = [];
  for (let q = 0; q < TIGHTS.length; q += 4) {
    const f = [TIGHTS[q], TIGHTS[q + 1], TIGHTS[q + 2], TIGHTS[q + 3]];
    const c: P3 = [0, 0, 0];
    for (const v of f) for (let k = 0; k < 3; k++) c[k] += p.rest[v * 3 + k] / 4;
    if (!keep(c, f.map((v) => reg.get(v)!))) continue;
    for (const v of f) {
      if (!remap.has(v)) {
        remap.set(v, source.length);
        source.push(v);
        for (let k = 0; k < 3; k++) draft.pos.push(p.rest[v * 3 + k]);
        for (let k = 0; k < 4; k++) { draft.index.push(SKIN_INDEX[v * 4 + k]); draft.weight.push(SKIN_WEIGHT[v * 4 + k]); }
      }
      draft.quads.push(remap.get(v)!);
    }
  }
  return { draft, source };
};

const normalsOf = (pos: number[], quads: number[]): Float32Array => {
  const n = new Float32Array(pos.length);
  for (let q = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [quads[q] * 3, quads[q + 1] * 3, quads[q + 2] * 3, quads[q + 3] * 3];
    const u = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const w = [pos[d] - pos[b], pos[d + 1] - pos[b + 1], pos[d + 2] - pos[b + 2]];
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const i of [a, b, c, d]) for (let k = 0; k < 3; k++) n[i + k] += m[k];
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; }
  return n;
};

/** Turn a stair-stepped cut line into a clean tailored curve without shrinking the opening. */
const trueUp = (d: Draft, loop: number[], passes: number) => {
  const n = loop.length;
  for (let p = 0; p < passes; p++) for (const w of [0.5, -0.52]) {
    const old = loop.map((v) => [d.pos[v * 3], d.pos[v * 3 + 1], d.pos[v * 3 + 2]]);
    loop.forEach((v, i) => { for (let k = 0; k < 3; k++) d.pos[v * 3 + k] += w * ((old[(i + n - 1) % n][k] + old[(i + 1) % n][k]) / 2 - old[i][k]); });
  }
};

const finish = (d: Draft, hang?: Garment['hang']): Garment => {
  const count = d.pos.length / 3;
  const border = new Uint8Array(count);
  for (const loop of boundaryLoops(d.quads)) for (const v of loop) border[v] = 1;
  const spread = <T extends Float32Array | Uint8Array>(a: T | undefined, out: T, rest: number) => { if (!a) return undefined; out.fill(rest); out.set(a); return out; };
  return {
    shade: spread(d.shade, new Float32Array(count), 1), zone: spread(d.zone, new Uint8Array(count), ZONE.cloth),
    rest: Float32Array.from(d.pos), quads: Uint32Array.from(d.quads), index: Uint8Array.from(d.index), weight: Uint8Array.from(d.weight),
    near: neighbours(d.quads, count), border, hang,
  };
};

/** Offset outwards, then smooth away anatomy so the piece reads as cloth instead of body paint. */
const tailor = (d: Draft, ease: (i: number) => number, passes: number, hold: (i: number) => number) => {
  const n = normalsOf(d.pos, d.quads);
  const count = d.pos.length / 3;
  const near = neighbours(d.quads, count);
  const edge = new Uint8Array(count);
  for (const loop of boundaryLoops(d.quads)) for (const v of loop) edge[v] = 1;
  const pos = Float32Array.from(d.pos);
  relax(pos, near, passes, (v) => (edge[v] ? 0 : 0.5 * hold(v)));
  for (let v = 0; v < count; v++) {
    // Smoothing may sink below the body; push back out along the original normal.
    let depth = 0;
    for (let k = 0; k < 3; k++) depth += (pos[v * 3 + k] - d.pos[v * 3 + k]) * n[v * 3 + k];
    const push = ease(v) + Math.max(0, -depth);
    for (let k = 0; k < 3; k++) d.pos[v * 3 + k] = pos[v * 3 + k] + n[v * 3 + k] * push;
  }
};

const blendWeights = (d: Draft, entries: Array<[number, number]>) => {
  const top = entries.filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  for (let j = 0; j < 4; j++) { d.index.push(top[j]?.[0] ?? 0); d.weight.push(top[j] ? Math.round((255 * top[j][1]) / sum) : 0); }
};

/** Extrude an ordered open loop; `place` gives each new vertex from its column seed. */
const extrude = (d: Draft, loop: number[], rows: number, place: (col: number, row: number, prev: P3) => P3, weights: 'copy' | ((pos: P3, seed: number) => Array<[number, number]>), flip = false, skip?: (col: number, row: number) => boolean) => {
  const grid = [...loop];
  let last = loop;
  for (let r = 1; r <= rows; r++) {
    const next: number[] = [];
    loop.forEach((seed, c) => {
      const from = last[c];
      const pos = place(c, r, [d.pos[from * 3], d.pos[from * 3 + 1], d.pos[from * 3 + 2]]);
      next.push(d.pos.length / 3);
      d.pos.push(...pos);
      if (weights === 'copy') for (let j = 0; j < 4; j++) { d.index.push(d.index[seed * 4 + j]); d.weight.push(d.weight[seed * 4 + j]); }
      else blendWeights(d, weights(pos, seed));
    });
    for (let c = 0; c < loop.length; c++) {
      const e = (c + 1) % loop.length;
      if (skip?.(c, r)) continue;
      if (flip) d.quads.push(last[c], last[e], next[e], next[c]); else d.quads.push(last[e], last[c], next[c], next[e]);
    }
    grid.push(...next);
    last = next;
  }
  return { rows: rows + 1, cols: loop.length, loop: true, ids: Uint32Array.from(grid), slits: undefined as Slit[] | undefined };
};

export interface TopOptions {
  /** 0..1 above the elbow, 1..2 below it; negative for sleeveless. */
  sleeve: number;
  ease?: number;
  /** Hem height in metres, or a keyword. */
  hem: 'waist' | 'hip' | 'thigh' | 'knee' | 'calf' | 'ankle';
  flare?: number;
  collar?: 'shirt' | 'band' | 'none' | 'vneck';
  cuffWidth?: number;
  /** Side slits of a kurta or the back vent of a coat, in metres up from the hem. */
  slit?: number;
  /** Worn open in front, with lapels. */
  open?: boolean;
}

export const hemHeight = (p: Person, hem: TopOptions['hem']) => {
  const l = landmarks(p);
  const knee = J(p, 'lowerleg01.L')[1], ankle = J(p, 'foot.L')[1];
  return { waist: l.waist, hip: l.crotch + 0.02 * l.k, thigh: l.crotch - 0.12 * l.k, knee: knee + 0.02, calf: (knee + ankle) / 2, ankle: 0.035 * l.k }[hem];
};

const hipWeights = (p: Person) => {
  const { hip, k } = landmarks(p);
  return (pos: P3): Array<[number, number]> => {
    const s = Math.min(1, Math.max(0, (hip[1] + 0.02 * k - pos[1]) / (0.22 * k)));
    const leg = 0.72 * s * s * (3 - 2 * s);
    const left = Math.min(1, Math.max(0, 0.5 + pos[0] / (0.17 * k)));
    return [[BONE.root, 1 - leg], [BONE['upperleg01.L'], leg * left], [BONE['upperleg01.R'], leg * (1 - left)]];
  };
};

const skirtFrom = (p: Person, d: Draft, seam: number[], hemY: number, flare: number, ease: number, cutAt: Array<{ x: number; z: number; height: number }> = [], open?: (x: number, z: number) => boolean) => {
  const { k } = landmarks(p);
  const topY = seam.reduce((s, v) => s + d.pos[v * 3 + 1], 0) / seam.length;
  const cz = seam.reduce((s, v) => s + d.pos[v * 3 + 2], 0) / seam.length;
  const rows = Math.max(3, Math.round((topY - hemY) / (0.042 * Math.max(0.6, k))));
  // A slit doubles its column: the two copies lie together, are joined above it and free below.
  const loop: number[] = [], slits: Slit[] = [];
  const side = (v: number, q: { x: number; z: number }) => { const x = d.pos[v * 3], z = d.pos[v * 3 + 2] - cz; return (x * q.x + z * q.z) / (Math.hypot(x, z) || 1); };
  const at = cutAt.map((q) => ({ v: seam.reduce((a, b) => (side(b, q) > side(a, q) ? b : a)), row: Math.max(1, Math.round(rows * (1 - q.height / (topY - hemY)))) + 1 }));
  for (const v of seam) { loop.push(v); const c = at.find((q) => q.v === v); if (c) { slits.push({ col: loop.length - 1, row: c.row }); loop.push(v); } }
  const X = (v: number) => d.pos[v * 3], front = loop.map((v, c) => { const w = loop[(c + 1) % loop.length]; return !!open?.((X(v) + X(w)) / 2, d.pos[v * 3 + 2] - cz); });
  front.forEach((gone, c) => { if (gone) slits.push({ col: c, row: 0 }); });
  const grid = extrude(d, loop, rows, (c, r, prev) => {
    const y = topY + ((hemY - topY) * r) / rows;
    const x0 = d.pos[loop[c] * 3], z0 = d.pos[loop[c] * 3 + 2] - cz;
    const l = Math.hypot(x0, z0) || 1;
    const dx = x0 / l, dz = z0 / l;
    const before = Math.hypot(prev[0], prev[2] - cz);
    const radius = Math.max(before + (flare * k) / rows, support(p, y, 0.03 * k, dx, dz, cz) * 0.985 + ease);
    return [dx * radius, y, cz + dz * radius];
  }, hipWeights(p), false, (c, r) => front[c] || slits.some((s) => s.row > 0 && s.col === c && r >= s.row));
  grid.slits = slits;
  return grid;
};

/** How much lower a neckline sits in front than behind. */
export const neckSlope = (collar: TopOptions['collar']) => ({ vneck: 0.75, shirt: 0.6, band: 0.5, none: 0.42 })[collar ?? 'none'];
export const makeTop = (p: Person, o: TopOptions): Garment => {
  const { waist, neck, armpit, k } = landmarks(p);
  const ease = (o.ease ?? 0.011) * Math.sqrt(k);
  const slope = neckSlope(o.collar);
  const neckCut = neck[1] + (o.open ? -0.024 : o.collar === 'none' ? -0.004 : o.collar === 'vneck' ? 0.004 : 0.012) * k + slope * (neck[2] + 0.02 * k);
  const reg = regions(p);
  /** Half width of the opening of a coat worn unbuttoned: narrow at the collar and hem, widest at the chest. */
  const parting = (y: number) => (0.036 + 0.034 * Math.min(1, Math.max(0, (neck[1] - y) / (0.25 * k)))) * k;
  const { draft: d, source } = cut(p, (c, rs) => {
    const arms = rs.filter((r) => r.kind === 'arm');
    if (arms.length >= 2) return o.sleeve > 0 && arms.reduce((s, r) => s + r.t, 0) / arms.length < o.sleeve;
    if (o.open && c[2] > 0 && Math.abs(c[0]) < parting(c[1]) && c[1] > waist) return false;
    return c[1] > waist && c[1] + slope * c[2] < neckCut;
  });
  const sleeveR = (t: number) => (t < 1 ? 0.0545 - 0.0095 * t : 0.045 - 0.0085 * (t - 1)) * k * (p.gender === 'female' ? 0.92 : 1.04) * (p.years < 13 ? 1.02 : 1);
  tailor(d, (i) => {
    const r = reg.get(source[i])!;
    if (r.kind === 'arm' && o.sleeve < 0) return ease + 0.012 * k;
    if (r.kind === 'arm') return ease * 0.55 + Math.max(0, sleeveR(r.t) + (o.sleeve < 1 ? 0.008 * k : 0) - r.r) * Math.min(1, Math.max(0, r.t - 0.12) * 4) * (r.t > 1.85 ? 0.35 : 1);
    const low = Math.min(1, Math.max(0, (armpit - d.pos[i * 3 + 1]) / (armpit - waist)));
    // Tucked shirts blouse out above the belt and then narrow into it.
    const tuck = o.hem === 'waist' ? Math.min(1, Math.max(0, (d.pos[i * 3 + 1] - waist) / (0.075 * k))) : 1;
    return ease * (0.75 + 1.5 * low) * tuck + 0.0015;
  }, p.gender === 'female' ? (o.hem === 'waist' ? 26 : 60) : 9, (i) => (reg.get(source[i])!.kind === 'arm' ? 0.35 : 0.9));

  let hang: Garment['hang'];
  if (o.open) for (const loop of boundaryLoops(d.quads)) {
    // An unbuttoned coat has one long edge: up one side of the front, around the neck and down the other.
    const x = loop.reduce((s, v) => s + d.pos[v * 3], 0) / loop.length;
    if (Math.abs(x) > 0.05 * k) continue;
    const z0 = loop.reduce((s, v) => s + d.pos[v * 3 + 2], 0) / loop.length;
    const hem = loop.filter((v) => d.pos[v * 3 + 1] < waist + 0.045 * k);
    for (const v of loop) {
      const y = d.pos[v * 3 + 1], sgn = Math.sign(d.pos[v * 3] || 1);
      if (hem.includes(v)) d.pos[v * 3 + 1] = waist;
      else if (d.pos[v * 3 + 2] > z0 && y + slope * d.pos[v * 3 + 2] < neckCut - 0.03 * k) d.pos[v * 3] = sgn * parting(y);
      else d.pos[v * 3 + 1] = neckCut - 0.004 * k - slope * d.pos[v * 3 + 2];
    }
    // Walk the hem from one front edge around the back to the other.
    const start = loop.findIndex((v, i) => hem.includes(v) && !hem.includes(loop[(i + loop.length - 1) % loop.length]));
    const seam = loop.map((_, i) => loop[(start + i) % loop.length]).filter((v) => hem.includes(v));
    const half = Math.min(Math.abs(d.pos[seam[0] * 3]), Math.abs(d.pos[seam[seam.length - 1] * 3])) * 0.98;
    hang = skirtFrom(p, d, seam, hemHeight(p, o.hem), o.flare ?? 0.02, ease + 0.006, [{ x: 0, z: -1, height: o.slit ?? 0.22 * k }], (mx, z) => z > 0 && Math.abs(mx) < half);
  }
  for (const loop of boundaryLoops(d.quads)) {
    const y = loop.reduce((s, v) => s + d.pos[v * 3 + 1], 0) / loop.length;
    const x = loop.reduce((s, v) => s + d.pos[v * 3], 0) / loop.length;
    if (o.open && Math.abs(x) < 0.05 * k) continue;
    if (Math.abs(x) < 0.05 * k && y < armpit) {
      for (const v of loop) d.pos[v * 3 + 1] = waist - (o.hem === 'waist' ? 0.012 * k : 0);
      if (o.hem !== 'waist') hang = skirtFrom(p, d, loop, hemHeight(p, o.hem), o.flare ?? 0.02, ease + 0.006, o.slit ? [1, -1].map((x) => ({ x, z: 0, height: o.slit! })) : []);
      else extrude(d, loop, 1, (_c, _r, q) => [q[0] * 0.96, q[1] + 0.004, q[2] * 0.96], 'copy');
    } else if (Math.abs(x) < 0.05 * k) {
      // The cut runs along the cells of the body mesh, a step in, a step out. Even it out, so that the edge is one line.
      if (o.collar !== 'shirt' && o.collar !== 'band') for (let n = 0; n < 8; n++) for (const w of [0.5, -0.51]) {
        const was = loop.map((v) => d.pos.slice(v * 3, v * 3 + 3));
        loop.forEach((v, i) => { const l = was[(i + loop.length - 1) % loop.length], r = was[(i + 1) % loop.length]; for (let a = 0; a < 3; a++) d.pos[v * 3 + a] += w * ((l[a] + r[a]) / 2 - was[i][a]); });
      }
      for (const v of loop) d.pos[v * 3 + 1] = neckCut - 0.004 * k - slope * d.pos[v * 3 + 2];
      if (o.collar === 'shirt' || o.collar === 'band') {
        const c0: P3 = [0, 0, loop.reduce((s, v) => s + d.pos[v * 3 + 2], 0) / loop.length];
        const out = (q: P3, a: number, up: number): P3 => {
          const l = Math.hypot(q[0], q[2] - c0[2]) || 1;
          return [q[0] + (q[0] / l) * a, q[1] + up, q[2] + ((q[2] - c0[2]) / l) * a];
        };
        const stand: Array<[number, number]> = [[-0.003, 0.012], [-0.003, 0.011], [-0.001, 0.003]];
        const up = extrude(d, loop, stand.length, (_c, r, q) => out(q, stand[r - 1][0] * k, stand[r - 1][1] * k), 'copy');
        if (o.collar === 'shirt') {
          // Separate leaf folded over the stand, split at the front into two points.
          const top = Array.from(up.ids.subarray(up.ids.length - loop.length)).map((v) => {
            const id = d.pos.length / 3;
            d.pos.push(...out([d.pos[v * 3], d.pos[v * 3 + 1], d.pos[v * 3 + 2]], 0.0015 * k, 0.0015 * k));
            for (let j = 0; j < 4; j++) { d.index.push(d.index[v * 4 + j]); d.weight.push(d.weight[v * 4 + j]); }
            return id;
          });
          const leaf: Array<[number, number]> = [[0.005, -0.009], [0.006, -0.013], [0.007, -0.013]];
          const gap = (c: number) => { const a = top[c] * 3, b = top[(c + 1) % top.length] * 3; return d.pos[a + 2] > c0[2] && Math.min(Math.abs(d.pos[a]), Math.abs(d.pos[b])) < 0.006 * k; };
          extrude(d, top, leaf.length, (_c, r, q) => {
            const front = Math.min(1.6, Math.max(0, (q[2] - c0[2]) / (0.06 * k)) ** 2);
            const [a, fall] = leaf[r - 1];
            const p3 = out(q, a * k, fall * k * (1 + front * 0.75));
            return [p3[0] * (1 + 0.1 * front), p3[1], p3[2] + 0.002 * front * k];
          }, 'copy', true, gap);
        }
      } else extrude(d, loop, 1, (_c, _r, q) => [q[0] * 0.97, q[1] - 0.003, q[2] * 0.985], 'copy');
    } else {
      // Sleeve or armhole opening: turn the edge inwards so the cloth has visible thickness.
      trueUp(d, loop, 24);
      const m: P3 = [0, 0, 0];
      for (const v of loop) for (let a = 0; a < 3; a++) m[a] += d.pos[v * 3 + a] / loop.length;
      extrude(d, loop, 1, (_c, _r, q) => [q[0] + (m[0] - q[0]) * 0.09, q[1] + (m[1] - q[1]) * 0.09, q[2] + (m[2] - q[2]) * 0.09], 'copy');
    }
  }
  return finish(d, hang);
};

export interface TrouserOptions { length: 'short' | 'knee' | 'full'; fit?: number; ease?: number }

export const makeTrousers = (p: Person, o: TrouserOptions, shod = false): Garment => {
  const { waist, k } = landmarks(p);
  const reg = regions(p);
  // Over shoes the hem ends level, just above the collar of the shoe.
  const end = { short: 0.72, knee: 1.05, full: shod ? 1.875 : 1.965 }[o.length];
  const fit = o.fit ?? 1;
  const ease = (o.ease ?? 0.006) * Math.sqrt(k);
  const top = waist + 0.012 * k;
  const { draft: d, source } = cut(p, (c, rs) => {
    if (rs.some((r) => r.kind === 'arm') || c[1] > top) return false;
    const legs = rs.filter((r) => r.kind === 'leg');
    return legs.length === 0 || legs.reduce((s, r) => s + r.t, 0) / legs.length < end;
  });
  const legR = (t: number) => (t < 1 ? 0.09 - 0.018 * t : 0.072 - 0.01 * (t - 1)) * k * fit;
  tailor(d, (i) => {
    const r = reg.get(source[i])!;
    if (r.kind !== 'leg') return ease + 0.003 * k;
    return ease + Math.max(0, legR(r.t) - r.r) * Math.min(1, Math.max(0, r.t - 0.3) * 2.6);
  }, 8, (i) => (reg.get(source[i])!.kind === 'leg' ? 0.55 : 1));
  // Smoothing draws an open end together: give the lower leg its width back, so it falls straight to the hem.
  if (shod) source.forEach((v, i) => {
    const r = reg.get(v)!; if (r.kind !== 'leg' || r.t < 1.4) return;
    const x = d.pos[i * 3] - r.c[0], z = d.pos[i * 3 + 2] - r.c[2], h = Math.hypot(x, z), want = (legR(1.6) + ease) * Math.min(1, (r.t - 1.4) * 5);
    if (h < want) { d.pos[i * 3] += x * (want / h - 1); d.pos[i * 3 + 2] += z * (want / h - 1); }
  });
  for (const loop of boundaryLoops(d.quads)) {
    const x = loop.reduce((s, v) => s + d.pos[v * 3], 0) / loop.length;
    const m: P3 = [0, 0, 0];
    for (const v of loop) for (let a = 0; a < 3; a++) m[a] += d.pos[v * 3 + a] / loop.length;
    if (Math.abs(x) < 0.03) for (const v of loop) d.pos[v * 3 + 1] = top;
    else for (const v of loop) d.pos[v * 3 + 1] = m[1];
    // The waistband folds in. A leg ends in one plain row that hangs straight down: a turned-in edge would show through in ragged strips.
    if (Math.abs(x) < 0.03) { extrude(d, loop, 1, (_c, _r, q) => [q[0] + (m[0] - q[0]) * 0.07, q[1], q[2] + (m[2] - q[2]) * 0.07], 'copy'); continue; }
    // Long trousers break over the instep and reach lower at the heel.
    const reach = o.length !== 'full' ? () => 0.01 : shod ? () => 0.012 : (z: number) => 0.0145 - 0.0125 * z;
    extrude(d, loop, 1, (_c, _r, q) => { const f = Math.min(1, Math.max(-1, (q[2] - m[2]) / (0.05 * k))); return [q[0] + (q[0] - m[0]) * 0.02, q[1] - reach(f) * k, q[2] + (q[2] - m[2]) * 0.02]; }, 'copy');
  }
  // Cloth hangs from the shin: a turning foot pushes the hem, it does not drag it along.
  for (let i = 0; i < d.index.length; i++) { const b = BONES[d.index[i]]; if (/^(foot|toe)/.test(b)) d.index[i] = BONE['lowerleg02.' + b.slice(-1)]; }
  return finish(d);
};

/** Floor-length wrap (saree lower drape, petticoat) hanging from the waist. */
export const makeWrap = (p: Person, hem: TopOptions['hem'] = 'ankle', flare = 0.05): Garment => {
  const { waist, k } = landmarks(p);
  const { draft: d } = cut(p, (c, rs) => !rs.some((r) => r.kind === 'arm') && c[1] > waist - 0.05 * k && c[1] < waist + 0.035 * k);
  tailor(d, () => 0.007 * k, 3, () => 0.6);
  let hang: Garment['hang'];
  for (const loop of boundaryLoops(d.quads)) {
    const y = loop.reduce((s, v) => s + d.pos[v * 3 + 1], 0) / loop.length;
    for (const v of loop) d.pos[v * 3 + 1] = y;
    if (y < waist) hang = skirtFrom(p, d, loop, hemHeight(p, hem), flare, 0.012 * k);
    else extrude(d, loop, 1, (_c, _r, q) => [q[0] * 0.96, q[1], q[2] * 0.96], 'copy');
  }
  return finish(d, hang);
};

export const rayBody = (p: Person, o: P3, dir: P3, arms: boolean): { t: number; v: number } => {
  const reg = regions(p);
  let best = 0, vert = -1;
  for (let q = 0; q < TIGHTS.length; q += 4) {
    if (!arms && reg.get(TIGHTS[q])!.kind === 'arm' && reg.get(TIGHTS[q])!.t > 0.2) continue;
    for (const [ia, ib, ic] of [[0, 1, 2], [0, 2, 3]]) {
      const a = TIGHTS[q + ia] * 3, b = TIGHTS[q + ib] * 3, c = TIGHTS[q + ic] * 3;
      const r = p.rest;
      const e1 = [r[b] - r[a], r[b + 1] - r[a + 1], r[b + 2] - r[a + 2]], e2 = [r[c] - r[a], r[c + 1] - r[a + 1], r[c + 2] - r[a + 2]];
      const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - r[a], o[1] - r[a + 1], o[2] - r[a + 2]];
      const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
      if (u < 0 || u > 1) continue;
      const w = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = (dir[0] * w[0] + dir[1] * w[1] + dir[2] * w[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * w[0] + e2[1] * w[1] + e2[2] * w[2]) / det;
      if (t > best) { best = t; vert = TIGHTS[q]; }
    }
  }
  return { t: best, v: vert };
};

export interface SashOptions {
  /** 'pallu' crosses from the right hip over the left shoulder; 'shoulder' lies straight over one shoulder; 'strap' is a bag strap. */
  style: 'pallu' | 'shoulder' | 'strap';
  side?: 1 | -1;
  width?: number;
  drop?: number;
  offset?: number;
}

/** A strip of cloth laid over the torso by ray casting, with a free tail that hangs behind. */
export const makeSash = (p: Person, o: SashOptions): Garment => {
  const { waist, shoulder, neck, k } = landmarks(p);
  const side = o.side ?? 1;
  const cols = o.style === 'strap' ? 4 : 9;
  const width = (o.width ?? 0.2) * k;
  const lift = (o.offset ?? 0.022) * Math.sqrt(k);
  const d: Draft = { pos: [], quads: [], index: [], weight: [] };
  const shoulderPt: P3 = [side * (shoulder[0] * (o.style === 'pallu' ? 0.5 : o.style === 'shoulder' ? 0.46 : 0.6)), neck[1], neck[2]];
  const hipPt: P3 = o.style === 'pallu' ? [-side * 0.12 * k, waist - 0.02 * k, neck[2]] : [shoulderPt[0], waist, neck[2]];
  const e1: P3 = [shoulderPt[0] - hipPt[0], shoulderPt[1] - hipPt[1], 0];
  const len = Math.hypot(e1[0], e1[1]); e1[0] /= len; e1[1] /= len;
  const across: P3 = [e1[1], -e1[0], 0];
  const centre: P3 = [(shoulderPt[0] + hipPt[0]) / 2, (shoulderPt[1] + hipPt[1]) / 2, neck[2] + 0.005];
  const from = o.style === 'pallu' ? Math.PI * 0.97 : o.style === 'strap' ? Math.PI * 0.68 : Math.PI * 0.9, to = o.style === 'strap' ? -Math.PI * 0.6 : -0.42;
  const steps = o.style === 'strap' ? 30 : 20;
  // Cast every ray first, then let the cloth bridge hollows the way a taut drape does.
  const casts = Array.from({ length: (steps + 1) * cols }, () => ({ t: 0, v: -1 }));
  const rayAt = (r: number, c: number) => {
    const a = from + ((to - from) * r) / steps;
    const dir: P3 = [e1[0] * Math.cos(a), e1[1] * Math.cos(a), Math.sin(a)];
    const spread = o.style === 'strap' ? 1 : 1 - (o.style === 'pallu' ? 0.6 : 0.5) * Math.exp(-((a / 0.6) ** 2));
    const w = (c / (cols - 1) - 0.5) * width * spread;
    const armhole = o.style === 'strap' ? side * 0.05 * k * Math.max(0, a / 2) ** 2 : 0;
    const org: P3 = [centre[0] + armhole + across[0] * w, centre[1] + across[1] * w, centre[2]];
    return { org, dir };
  };
  for (let r = 0; r <= steps; r++) for (let c = 0; c < cols; c++) { const { org, dir } = rayAt(r, c); casts[r * cols + c] = rayBody(p, org, dir, false); }
  // A strap is stiff across its width and pulled tight along its length.
  if (o.style === 'strap') {
    const row = Array.from({ length: steps + 1 }, (_, r) => { let t = 0, v = -1; for (let c = 0; c < cols; c++) { const x = casts[r * cols + c]; if (x.t > t) { t = x.t; v = x.v; } } return { t, v }; });
    for (let pass = 0; pass < 10; pass++) { const old = row.map((x) => x.t); for (let r = 1; r < steps; r++) row[r].t = Math.max(old[r], (old[r - 1] + old[r + 1]) / 2); }
    for (let pass = 0; pass < 4; pass++) { const old = row.map((x) => x.t); for (let r = 1; r < steps; r++) row[r].t = Math.max(old[r] - 0.002, (old[r - 1] + old[r] * 2 + old[r + 1]) / 4); }
    casts.forEach((x, i) => { const q = row[Math.floor(i / cols)]; x.t = Math.max(x.t, q.t - 0.006 * k); x.v = q.v; });
  }
  if (o.style !== 'strap') for (let pass = 0; pass < 14; pass++) {
    const old = casts.map((x) => x.t);
    for (let r = 1; r < steps; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const across2 = c > 0 && c < cols - 1 ? (old[i - 1] + old[i + 1]) / 2 : 0;
      casts[i].t = Math.max(old[i], (old[i - cols] + old[i + cols]) / 2, across2);
    }
  }
  for (let r = 0; r <= steps; r++) {
    const a = from + ((to - from) * r) / steps;
    const dir: P3 = [e1[0] * Math.cos(a), e1[1] * Math.cos(a), Math.sin(a)];
    // The cloth is bunched on the shoulder and spreads out lower down.
    const spread = o.style === 'strap' ? 1 : 1 - (o.style === 'pallu' ? 0.6 : 0.5) * Math.exp(-((a / 0.6) ** 2));
    for (let c = 0; c < cols; c++) {
      const w = (c / (cols - 1) - 0.5) * width * spread;
      const armhole = o.style === 'strap' ? side * 0.05 * k * Math.max(0, a / 2) ** 2 : 0;
      const org: P3 = [centre[0] + armhole + across[0] * w, centre[1] + across[1] * w, centre[2]];
      const hit = casts[r * cols + c];
      const t = Math.max(hit.t, 0.03 * k) + lift + (o.style === 'strap' ? 0 : 0.004 * Math.cos(c * Math.PI) * k);
      d.pos.push(org[0] + dir[0] * t, org[1] + dir[1] * t, org[2] + dir[2] * t);
      const v = hit.v < 0 ? ids[0] : hit.v;
      if (hit.v < 0) blendWeights(d, [[BONE.spine02, 1]]);
      else for (let j = 0; j < 4; j++) { d.index.push(SKIN_INDEX[v * 4 + j]); d.weight.push(SKIN_WEIGHT[v * 4 + j]); }
    }
  }
  const smoothNear = (rows: number) => Array.from({ length: rows * cols }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols, n: number[] = [];
    if (r > 0) n.push(i - cols); if (r < rows - 1) n.push(i + cols);
    if (c > 0) n.push(i - 1); if (c < cols - 1) n.push(i + 1);
    return n;
  });
  const pos = Float32Array.from(d.pos);
  relax(pos, smoothNear(steps + 1), o.style === 'strap' ? 2 : 3, () => 0.4);
  // The front end of a pallu is tucked into the waistband.
  if (o.style === 'pallu') for (let i = 0; i < pos.length / 3; i++) if (i < cols * 8) pos[i * 3 + 1] = Math.max(pos[i * 3 + 1], waist - 0.03 * k);
  d.pos = Array.from(pos);
  // The tucked end stays at the waist when a leg lifts.
  for (let i = 0; i < d.index.length; i++) if (/^(upper|lower)leg/.test(BONES[d.index[i]])) d.index[i] = BONE.root;
  if (o.style === 'strap') {
    // A strap rides on the collar bone and the chest: a moving arm does not drag single stretches of it along.
    let rowsOf = Array.from({ length: steps + 1 }, (_, r) => { const m = new Map<number, number>(); for (let i = r * cols * 4; i < (r + 1) * cols * 4; i++) { const b = BONES[d.index[i]], to = /^(upperarm|lowerarm|shoulder)/.test(b) ? BONE['clavicle.' + b.slice(-1)] : d.index[i]; m.set(to, (m.get(to) ?? 0) + d.weight[i] / (cols * 255)); } return m; });
    for (let pass = 0; pass < 4; pass++) rowsOf = rowsOf.map((_, r) => { const m = new Map<number, number>(); for (const [q, w] of [[r - 1, 0.25], [r, 0.5], [r + 1, 0.25]]) for (const [b, x] of rowsOf[Math.min(steps, Math.max(0, q))]) m.set(b, (m.get(b) ?? 0) + x * w); return m; });
    d.index = []; d.weight = [];
    for (const m of rowsOf) { const best = Array.from(m).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((s, x) => s + x[1], 0); for (let c = 0; c < cols; c++) blendWeights(d, best.map(([b, w]) => [b, w / sum])); }
  }
  let rows = steps + 1;
  let hang: Garment['hang'];
  const drop = (o.drop ?? 0.75) * k;
  if (drop > 0 && o.style !== 'strap') {
    const first = rows - 1;
    const extra = Math.round(drop / (0.045 * Math.max(0.6, k)));
    for (let r = 1; r <= extra; r++) {
      for (let c = 0; c < cols; c++) {
        const b = (first * cols + c) * 3;
        d.pos.push(d.pos[b] + (c / (cols - 1) - 0.5) * 0.05 * k * (r / extra), d.pos[b + 1] - (drop * r) / extra, d.pos[b + 2] - 0.012 * k - 0.03 * k * Math.min(1, r / 4));
        const pelvis = Math.min(0.9, r / extra);
        blendWeights(d, [[BONE.spine02, 1 - pelvis], [BONE.root, pelvis]]);
      }
    }
    rows += extra;
    hang = { rows: extra + 1, cols, loop: false, ids: Uint32Array.from({ length: (extra + 1) * cols }, (_, i) => first * cols + i) };
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const i = r * cols + c; d.quads.push(i, i + cols, i + cols + 1, i + 1); }
  // Face the cloth outwards whichever shoulder it lies on, or it shadows itself.
  const n = normalsOf(d.pos, d.quads);
  let outward = 0;
  for (let i = 0; i < (steps + 1) * cols; i++) outward += (d.pos[i * 3 + 2] - centre[2]) * n[i * 3 + 2] + (d.pos[i * 3 + 1] - centre[1]) * n[i * 3 + 1];
  if (outward < 0) for (let q = 0; q < d.quads.length; q += 4) { const t = d.quads[q + 1]; d.quads[q + 1] = d.quads[q + 3]; d.quads[q + 3] = t; }
  return finish(d, hang);
};

/** Neck tie following the shirt front. */
export const makeTie = (p: Person): Garment => {
  const { waist, neck, k } = landmarks(p);
  const d: Draft = { pos: [], quads: [], index: [], weight: [] };
  const rows = 14, cols = 3;
  const top = neck[1] - 0.015 * k;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const y = top + (waist + 0.05 * k - top) * t;
    const half = (r === 0 ? 0.017 : r === 1 ? 0.011 : r === rows - 1 ? 0.004 : 0.012 + 0.018 * t) * k;
    const hit = rayBody(p, [0, y, neck[2]], [0, 0, 1], false);
    for (let c = 0; c < cols; c++) {
      d.pos.push((c - 1) * half, y, neck[2] + hit.t + (0.02 + (r === 0 ? 0.008 : 0) + (c === 1 ? 0.003 : 0)) * Math.sqrt(k));
      if (hit.v < 0) blendWeights(d, [[BONE.spine01, 1]]);
      else for (let j = 0; j < 4; j++) { d.index.push(SKIN_INDEX[hit.v * 4 + j]); d.weight.push(SKIN_WEIGHT[hit.v * 4 + j]); }
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const i = r * cols + c; d.quads.push(i, i + cols, i + cols + 1, i + 1); }
  return finish(d);
};

/** Drops faces and the points nobody uses any more. */
const only = (d: Draft, keep: (vs: number[]) => boolean): Draft => {
  const at = new Map<number, number>(), out: Draft = { pos: [], quads: [], index: [], weight: [] }, from: number[] = [];
  for (let q = 0; q < d.quads.length; q += 4) {
    const f = d.quads.slice(q, q + 4); if (!keep(f)) continue;
    for (const v of f) { if (!at.has(v)) { at.set(v, from.length); from.push(v); out.pos.push(d.pos[v * 3], d.pos[v * 3 + 1], d.pos[v * 3 + 2]); for (let j = 0; j < 4; j++) { out.index.push(d.index[v * 4 + j]); out.weight.push(d.weight[v * 4 + j]); } } out.quads.push(at.get(v)!); }
  }
  if (d.shade) out.shade = Float32Array.from(from, (v) => d.shade![v]);
  if (d.zone) out.zone = Uint8Array.from(from, (v) => d.zone![v]);
  return out;
};
const armAt = (p: Person) => {
  const joints = { L: [J(p, 'upperarm01.L'), J(p, 'lowerarm01.L'), J(p, 'wrist.L')], R: [J(p, 'upperarm01.R'), J(p, 'lowerarm01.R'), J(p, 'wrist.R')] } as const, x = Math.abs(joints.L[0][0]);
  return (q: P3) => (Math.abs(q[0]) < x * 0.9 ? 0 : limb(q, ...joints[q[0] >= 0 ? 'L' : 'R']).t);
};
/** Buttoned shirt with a real collar, from MakeHuman: sleeves cut to length, worn out or tucked in. */
export const makeShirt = (p: Person, o: TopOptions): Garment => {
  const { waist, k } = landmarks(p), t = armAt(p), tucked = o.hem === 'waist', ends = o.sleeve < 1.88;
  let d: Draft = fitReady(p, 'shirt', (_x, y) => (tucked ? 0.25 + 0.75 * Math.min(1, Math.max(0, (y - waist) / (0.09 * k))) : 1));
  const P = (v: number): P3 => [d.pos[v * 3], d.pos[v * 3 + 1], d.pos[v * 3 + 2]], cut = new Set<number>();
  if (ends || tucked) {
    const long = Float32Array.from({ length: d.pos.length / 3 }, (_, v) => t(P(v)));
    d = only(d, (f) => (!ends || f.reduce((s, v) => s + long[v], 0) / f.length < o.sleeve) && (!tucked || f.some((v) => P(v)[1] > waist - 0.012 * k)));
  }
  for (const loop of boundaryLoops(d.quads)) {
    const c: P3 = [0, 0, 0]; for (const v of loop) for (let a = 0; a < 3; a++) c[a] += d.pos[v * 3 + a] / loop.length;
    if (tucked && Math.abs(c[0]) < 0.05 * k && c[1] < waist + 0.05 * k) { for (const v of loop) d.pos[v * 3 + 1] = waist - 0.012 * k; continue; }
    if (!ends || Math.abs(c[0]) < 0.12 * k) continue;
    // Shortened sleeve: straighten the cut, widen a short sleeve a little, turn the edge in.
    trueUp(d, loop, 24); const wide = o.sleeve < 1 ? 1.07 : 1;
    for (const v of loop) { for (let a = 0; a < 3; a++) d.pos[v * 3 + a] = c[a] + (d.pos[v * 3 + a] - c[a]) * wide; cut.add(v); }
    extrude(d, loop, 1, (_c, _r, q) => [q[0] + (c[0] - q[0]) * 0.09, q[1] + (c[1] - q[1]) * 0.09, q[2] + (c[2] - q[2]) * 0.09], 'copy');
  }
  return finish(d);
};
/** Tailored jacket with lapels, over its own shirt front, cuffs and tie. */
export const makeJacket = (p: Person): Garment => finish(fitReady(p, 'jacket'));

/** Leather shoes or trainers with socks; heel and toe follow the foot, the sock the shin. */
export const makeReadyShoes = (p: Person, kind: 'dressShoes' | 'sneakers'): Garment => {
  const d: Draft = fitReady(p, kind), reg = regions(p), n = d.pos.length / 3, legs = ids.filter((v) => { const r = reg.get(v)!; return r.kind === 'leg' && r.t > 1.5; }), ankle = J(p, 'foot.L')[1];
  let low = 9; for (let v = 0; v < n; v++) low = Math.min(low, d.pos[v * 3 + 1]);
  for (let v = 0; v < n; v++) {
    const x = d.pos[v * 3], y = d.pos[v * 3 + 1], z = d.pos[v * 3 + 2]; let best = legs[0], near = 9;
    for (const u of legs) { const e = (p.rest[u * 3] - x) ** 2 + (p.rest[u * 3 + 1] - y) ** 2 + (p.rest[u * 3 + 2] - z) ** 2; if (e < near) { near = e; best = u; } }
    for (let j = 0; j < 4; j++) { d.index[v * 4 + j] = SKIN_INDEX[best * 4 + j]; d.weight[v * 4 + j] = SKIN_WEIGHT[best * 4 + j]; }
    // The lowest point of the sole stands on the ground.
    if (y < ankle) d.pos[v * 3 + 1] = -SOLE + ((y - low) / (ankle - low)) * (ankle + SOLE);
  }
  // The scanned trainers are soft and dented. In plain leather those dents read as crushed paper, so the upper is smoothed without shrinking it.
  if (kind === 'sneakers') {
    const pos = Float32Array.from(d.pos), near = neighbours(d.quads, n), edge = new Uint8Array(n);
    for (const loop of boundaryLoops(d.quads)) for (const v of loop) edge[v] = 1;
    const upper = (v: number) => (!edge[v] && (d.zone?.[v] ?? ZONE.cloth) === ZONE.cloth && pos[v * 3 + 1] > 0.012 ? 1 : 0);
    for (let i = 0; i < 26; i++) { relax(pos, near, 1, (v) => 0.6 * upper(v)); relax(pos, near, 1, (v) => -0.62 * upper(v)); }
    d.pos = Array.from(pos);
    // The light and dark of the photograph belongs to its laces, which are too fine for this mesh.
    if (d.shade) d.shade = d.shade.map((c, v) => (upper(v) ? 0.96 : c));
  }
  return finish(d);
};

/** Soles sit below y = 0 and the figure is lifted by this much. */
export const SOLE = 0.016;
/** Points over the chest and back, laid on the clothes by ray casting: for ribbons, cords and lapels. */
const onChest = (p: Person, x: number, y: number, lift: number, back = false) => {
  const { neck } = landmarks(p), hit = rayBody(p, [x, y, neck[2]], [0, 0, back ? -1 : 1], false);
  return { at: [x, y, neck[2] + (back ? -1 : 1) * (Math.max(hit.t, 0.02) + lift)] as P3, v: hit.v };
};
const bindTo = (d: Draft, v: number) => { if (v < 0) blendWeights(d, [[BONE.spine01, 1]]); else for (let j = 0; j < 4; j++) { d.index.push(SKIN_INDEX[v * 4 + j]); d.weight.push(SKIN_WEIGHT[v * 4 + j]); } };

/** Flat strip through points given as [x, y, half width]; negative y offsets are measured from the neck joint, in body scale. */
export const makeStrip = (p: Person, path: Array<[number, number, number]>, lift: number, thick = 0.0016): Garment => {
  const { neck, k } = landmarks(p), d: Draft = { pos: [], quads: [], index: [], weight: [] };
  path.forEach(([x, y, w], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    [[-w, 0], [0, thick], [w, 0]].forEach(([e, up]) => { const c = onChest(p, (x + nx * e) * k, neck[1] + (y + ny * e) * k, lift * Math.sqrt(k) + up); d.pos.push(...c.at); bindTo(d, c.v); });
  });
  for (let r = 0; r < path.length - 1; r++) for (let c = 0; c < 2; c++) { const i = r * 3 + c; d.quads.push(i, i + 1, i + 4, i + 3); }
  const n = normalsOf(d.pos, d.quads);
  let front = 0; for (let i = 2; i < n.length; i += 3) front += n[i];
  if (front < 0) for (let q = 0; q < d.quads.length; q += 4) { const t = d.quads[q + 1]; d.quads[q + 1] = d.quads[q + 3]; d.quads[q + 3] = t; }
  return finish(d);
};

/** Round cord around the neck and down the chest, such as a stethoscope: path of [x, y, over] with over = 1 behind the neck. */
export const makeCord = (p: Person, path: Array<[number, number, (boolean | 'over')?]>, radius: number, lift: number, sides = 5): Garment => {
  const { neck, k } = landmarks(p), d: Draft = { pos: [], quads: [], index: [], weight: [] };
  const deep = lift * Math.sqrt(k) + radius;
  const keys = path.map(([x, y, behind]) => {
    if (behind !== 'over') return onChest(p, x * k, neck[1] + y * k, deep, behind);
    // Lying on top of the shoulder, between the front and the back.
    const from = neck[1] - 0.1 * k, hit = rayBody(p, [x * k, from, neck[2]], [0, 1, 0], false);
    return { at: [x * k, from + hit.t + deep * 0.8, neck[2]] as P3, v: hit.v };
  });
  // A smooth line through the given points.
  const spots = keys.flatMap((b, i) => {
    if (i === keys.length - 1) return [b];
    const a = keys[Math.max(0, i - 1)].at, c = keys[i + 1], e = keys[Math.min(keys.length - 1, i + 2)].at;
    return [0, 1, 2, 3].map((n) => { const t = n / 4; return { at: [0, 1, 2].map((q) => 0.5 * (2 * b.at[q] + (c.at[q] - a[q]) * t + (2 * a[q] - 5 * b.at[q] + 4 * c.at[q] - e[q]) * t * t + (3 * b.at[q] - a[q] - 3 * c.at[q] + e[q]) * t * t * t)) as P3, v: t < 0.5 ? b.v : c.v }; });
  });
  spots.forEach(({ at, v }, i) => {
    const a = spots[Math.max(0, i - 1)].at, b = spots[Math.min(spots.length - 1, i + 1)].at, dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...dir) || 1;
    const u = dir.map((x) => x / l), up = Math.abs(u[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1], e = [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]], el = Math.hypot(...e) || 1, e1 = e.map((x) => x / el), e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    for (let s = 0; s < sides; s++) { const t = (s / sides) * Math.PI * 2; for (let c = 0; c < 3; c++) d.pos.push(at[c] + (e1[c] * Math.cos(t) + e2[c] * Math.sin(t)) * radius); bindTo(d, v); }
    if (i > 0) for (let s = 0; s < sides; s++) { const o = (i - 1) * sides, n = (s + 1) % sides; d.quads.push(o + s, o + n, o + sides + n, o + sides + s); }
  });
  return finish(d);
};

/** Leather sandal: a sole that bends with the toes and two straps over the foot. */
export const makeSandals = (p: Person): Garment => {
  const { k } = landmarks(p), d: Draft = { pos: [], quads: [], index: [], weight: [] };
  for (const s of ['L', 'R'] as const) {
    const f = J(p, 'foot.' + s), toe = J(p, 'toe3-1.' + s), yaw = Math.atan2(toe[0] - f[0], toe[2] - f[2]), cs = Math.cos(yaw), sn = Math.sin(yaw), foot = BONE['foot.' + s], tip = BONE['toe3-1.' + s];
    const verts = Array.from(new Set(ids)).filter((v) => { const b = SKIN_INDEX[v * 4]; return b === foot || b === tip; }).map((v) => { const x = p.rest[v * 3] - f[0], z = p.rest[v * 3 + 2] - f[2]; return [x * cs - z * sn, p.rest[v * 3 + 1], x * sn + z * cs]; });
    const low = verts.filter((q) => q[1] < 0.035 * k), z0 = Math.min(...low.map((q) => q[2])) - 0.006 * k, z1 = Math.max(...low.map((q) => q[2])) + 0.007 * k, ball = Math.hypot(toe[0] - f[0], toe[2] - f[2]);
    const put = (x: number, y: number, z: number) => { d.pos.push(f[0] + x * cs + z * sn, y, f[2] - x * sn + z * cs); const t = Math.min(1, Math.max(0, (z - ball + 0.012 * k) / (0.024 * k))); blendWeights(d, [[foot, 1 - t], [tip, t]]); return d.pos.length / 3 - 1; };
    const rows = 11, ring: number[][] = [];
    for (let r = 0; r <= rows; r++) {
      const z = z0 + ((z1 - z0) * r) / rows, near = low.filter((q) => Math.abs(q[2] - z) < 0.022 * k), end = Math.min(1, Math.sqrt(Math.max(0, 1 - ((r / rows) * 2 - 1) ** 6)) + 0.35);
      const lo = Math.min(...near.map((q) => q[0])), hi = Math.max(...near.map((q) => q[0])), m = (lo + hi) / 2, h = ((hi - lo) / 2 + 0.005 * k) * end;
      ring.push([put(m - h, 0.001, z), put(m, 0.0015, z), put(m + h, 0.001, z), put(m + h, -SOLE, z), put(m, -SOLE, z), put(m - h, -SOLE, z)]);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < 6; c++) { const e = (c + 1) % 6; d.quads.push(ring[r][c], ring[r + 1][c], ring[r + 1][e], ring[r][e]); }
    for (const [r, a] of [[0, 1], [rows, 0]]) { const q = ring[r]; d.quads.push(...(a ? [q[0], q[1], q[4], q[5]] : [q[5], q[4], q[1], q[0]]), ...(a ? [q[1], q[2], q[3], q[4]] : [q[4], q[3], q[2], q[1]])); }
    // Straps follow the top of the foot.
    for (const [z, wide] of [[ball - 0.028 * k, 0.036 * k], [ball * 0.36, 0.022 * k]]) {
      const band: number[][] = [0, 1].map((e) => {
        const at = z + (e - 0.5) * wide, near = verts.filter((q) => Math.abs(q[2] - at) < 0.014 * k), lo = Math.min(...near.map((q) => q[0])), hi = Math.max(...near.map((q) => q[0])), m = (lo + hi) / 2, h = (hi - lo) / 2;
        return Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI * (i / 8), x = m - Math.cos(a) * (h + 0.004 * k), top = Math.max(0, ...near.filter((q) => Math.abs(q[0] - x) < 0.012 * k).map((q) => q[1]));
          return put(x, i === 0 || i === 8 ? -0.004 : Math.max(top + 0.0025 * k, 0.012 * k), at);
        });
      });
      for (let i = 0; i < 8; i++) d.quads.push(band[0][i], band[1][i], band[1][i + 1], band[0][i + 1]);
    }
  }
  return finish(d);
};
