/**
 * Triangle reduction by quadric error (Garland and Heckbert). Every collapse moves a vertex onto a neighbour, so the
 * result is a subset of the original vertices: skin weights, texture coordinates and smooth normals stay valid as they are.
 */
export interface SimplifyInput {
  pos: ArrayLike<number>;
  /** Triangles as corner ids. Without `cornerVert` a corner is its own vertex. */
  tris: ArrayLike<number>;
  cornerVert?: ArrayLike<number>;
  cornerUv?: ArrayLike<number>;
  target: number;
  /** Per vertex: above 1 keeps more triangles there. */
  weight?: (v: number) => number;
  /** Per vertex: how strongly long edges are avoided, for cloth that will fold although it is smooth now. */
  even?: (v: number) => number;
  /** For hard surfaces: stops where the shape would move by more than this many metres, whatever `target` says. */
  limit?: number;
  /** How different two corners look, 0 to 1. Corners further apart than 0.05 are never joined. Default: distance in the texture. */
  cornerGap?: (a: number, b: number) => number;
}

/** Binary heap of [cost, a, b, stamp]. */
class Heap {
  private cost: number[] = [];
  private item: Array<[number, number, number]> = [];
  get size() { return this.cost.length; }
  get least() { return this.cost[0]; }
  push(c: number, it: [number, number, number]) {
    let i = this.cost.length;
    this.cost.push(c); this.item.push(it);
    while (i > 0) { const p = (i - 1) >> 1; if (this.cost[p] <= this.cost[i]) break; this.swap(i, p); i = p; }
  }
  pop(): [number, number, number] {
    const top = this.item[0], c = this.cost.pop()!, it = this.item.pop()!;
    if (this.cost.length) {
      this.cost[0] = c; this.item[0] = it;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < this.cost.length && this.cost[l] < this.cost[m]) m = l;
        if (r < this.cost.length && this.cost[r] < this.cost[m]) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) { const c = this.cost[a], i = this.item[a]; this.cost[a] = this.cost[b]; this.item[a] = this.item[b]; this.cost[b] = c; this.item[b] = i; }
}

export const simplify = ({ pos, tris, cornerVert, cornerUv, target, weight = () => 1, even = () => 0, limit, cornerGap }: SimplifyInput): Uint32Array => {
  const triCount = tris.length / 3;
  const corner = Int32Array.from(tris), vert = Int32Array.from(corner, (c) => (cornerVert ? cornerVert[c] : c));
  const alive = new Uint8Array(triCount).fill(1);
  const n = pos.length / 3, around: number[][] = [];
  for (let i = 0; i < vert.length; i++) (around[vert[i]] ??= []).push((i / 3) | 0);
  const P = (v: number, k: number) => pos[v * 3 + k];
  const Q = new Float64Array(n * 10), stamp = new Int32Array(n);
  const addPlane = (v: number, a: number, b: number, c: number, d: number, w: number) => {
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let i = 0; i < 10; i++) Q[v * 10 + i] += q[i] * w;
  };
  const normal = (a: number, b: number, c: number): [number, number, number, number] => {
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2);
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-12;
    return [x / l, y / l, z / l, l / 2];
  };
  const edges = new Map<number, number>(), key = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);
  for (let t = 0; t < triCount; t++) for (let k = 0; k < 3; k++) { const e = key(vert[t * 3 + k], vert[t * 3 + ((k + 1) % 3)]); edges.set(e, (edges.get(e) ?? 0) + 1); }
  const rim = new Uint8Array(n);
  for (let t = 0; t < triCount; t++) {
    const [a, b, c] = [vert[t * 3], vert[t * 3 + 1], vert[t * 3 + 2]], [x, y, z, area] = normal(a, b, c), d = -(x * P(a, 0) + y * P(a, 1) + z * P(a, 2));
    for (const v of [a, b, c]) addPlane(v, x, y, z, d, limit ? 1 : area * weight(v));
    for (let k = 0; k < 3; k++) {
      const i = vert[t * 3 + k], j = vert[t * 3 + ((k + 1) % 3)];
      if (edges.get(key(i, j)) !== 1) continue;
      // An open edge gets a plane standing on it, so hems and cuffs keep their line.
      rim[i] = rim[j] = 1;
      const ex = P(j, 0) - P(i, 0), ey = P(j, 1) - P(i, 1), ez = P(j, 2) - P(i, 2), l = Math.hypot(ex, ey, ez) || 1e-9;
      const px = (ey * z - ez * y) / l, py = (ez * x - ex * z) / l, pz = (ex * y - ey * x) / l, pd = -(px * P(i, 0) + py * P(i, 1) + pz * P(i, 2));
      const w = limit ? 1 : l * l * 3; addPlane(i, px, py, pz, pd, w); addPlane(j, px, py, pz, pd, w);
    }
  }
  const costOf = (a: number, b: number) => {
    const x = P(b, 0), y = P(b, 1), z = P(b, 2), q = (i: number) => Q[a * 10 + i] + Q[b * 10 + i], len2 = (x - P(a, 0)) ** 2 + (y - P(a, 1)) ** 2 + (z - P(a, 2)) ** 2;
    const e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    return Math.max(0, e) + (limit ? len2 * 2e-6 : len2 * len2 * (0.002 * weight(a) + even(a)));
  };
  const heap = new Heap(), ring = (v: number) => { const s = new Set<number>(); for (const t of around[v]) if (alive[t]) for (let k = 0; k < 3; k++) s.add(vert[t * 3 + k]); s.delete(v); return s; };
  const offer = (a: number, b: number) => { if (!rim[a] || (rim[b] && edges.get(key(a, b)) === 1)) heap.push(costOf(a, b), [a, b, stamp[a] + stamp[b]]); };
  for (let v = 0; v < n; v++) if (around[v]) for (const b of ring(v)) offer(v, b);

  /** Where each texture corner of `a` goes on `b`; undefined when that would cross a texture seam. */
  const moveCorners = (a: number, b: number): Map<number, number> | undefined => {
    const to = new Map<number, number>();
    if (!cornerVert) return to.set(a, b);
    const options = new Set<number>();
    for (const t of around[b]) if (alive[t]) for (let k = 0; k < 3; k++) if (vert[t * 3 + k] === b) options.add(corner[t * 3 + k]);
    for (const t of around[a]) if (alive[t]) for (let k = 0; k < 3; k++) {
      const c = corner[t * 3 + k];
      if (vert[t * 3 + k] !== a || to.has(c)) continue;
      let best = -1, gap = 0.05;
      for (const o of options) { const d = cornerGap ? cornerGap(c, o) : cornerUv ? Math.hypot(cornerUv[o * 2] - cornerUv[c * 2], cornerUv[o * 2 + 1] - cornerUv[c * 2 + 1]) : 0; if (d < gap) { gap = d; best = o; } }
      if (best < 0) return undefined;
      to.set(c, best);
    }
    return to;
  };

  let left = triCount;
  while (left > target && heap.size) {
    if (limit && heap.least > limit * limit) break;
    const [a, b, s] = heap.pop();
    if (!around[a] || !around[b] || s !== stamp[a] + stamp[b]) continue;
    const ra = ring(a), rb = ring(b);
    if (!ra.has(b)) continue;
    let shared = 0; for (const v of ra) if (rb.has(v)) shared++;
    if (shared > (edges.get(key(a, b)) === 1 ? 1 : 2)) continue;
    let ok = true;
    for (const t of around[a]) {
      if (!alive[t]) continue;
      const v = [vert[t * 3], vert[t * 3 + 1], vert[t * 3 + 2]];
      if (v.includes(b)) continue;
      const was = normal(v[0], v[1], v[2]), w = v.map((x) => (x === a ? b : x)), now = normal(w[0], w[1], w[2]);
      if (now[3] < (limit ? 2e-8 : 1e-10) || was[0] * now[0] + was[1] * now[1] + was[2] * now[2] < 0.35) { ok = false; break; }
    }
    const to = ok ? moveCorners(a, b) : undefined;
    if (!to) continue;
    for (const v of ra) if (rim[a] && edges.get(key(a, v)) === 1 && v !== b) edges.set(key(b, v), 1);
    for (const t of around[a]) {
      if (!alive[t]) continue;
      const i = t * 3;
      if (vert[i] === b || vert[i + 1] === b || vert[i + 2] === b) { alive[t] = 0; left--; continue; }
      for (let k = 0; k < 3; k++) if (vert[i + k] === a) { corner[i + k] = to.get(corner[i + k])!; vert[i + k] = b; }
      around[b].push(t);
    }
    around[b] = around[b].filter((t) => alive[t]);
    delete around[a];
    for (let i = 0; i < 10; i++) Q[b * 10 + i] += Q[a * 10 + i];
    stamp[b]++;
    for (const v of ring(b)) { offer(b, v); offer(v, b); }
  }
  const out = new Uint32Array(left * 3);
  for (let t = 0, o = 0; t < triCount; t++) if (alive[t]) for (let k = 0; k < 3; k++) out[o++] = corner[t * 3 + k];
  return out;
};

/** Keeps only the used entries: `ids[i]` is the original number of the new entry `i`. */
export const compact = (tris: Uint32Array): { ids: Uint32Array; index: Uint32Array } => {
  const at = new Map<number, number>(), ids: number[] = [];
  const index = tris.map((c) => { let i = at.get(c); if (i === undefined) { i = ids.length; at.set(c, i); ids.push(c); } return i; });
  return { ids: Uint32Array.from(ids), index };
};
