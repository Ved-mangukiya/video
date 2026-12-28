/** Small quad-mesh toolkit: subdivision, boundary loops and smoothing. */
export interface Subdivision {
  quads: Uint32Array;
  count: number;
  apply: (src: Float32Array, stride?: number) => Float32Array;
}

/** One Catmull-Clark step expressed as fixed stencils, reusable for any pose of the same mesh. */
export const subdivide = (quads: ArrayLike<number>, vertexCount: number): Subdivision => {
  const faceCount = quads.length / 4;
  const edgeId = new Map<number, number>();
  const edgeVerts: number[] = [];
  const edgeFaces: number[][] = [];
  const faceEdges = new Uint32Array(quads.length);
  for (let f = 0; f < faceCount; f++)
    for (let c = 0; c < 4; c++) {
      const a = quads[f * 4 + c], b = quads[f * 4 + ((c + 1) % 4)];
      const key = Math.min(a, b) * vertexCount + Math.max(a, b);
      let id = edgeId.get(key);
      if (id === undefined) {
        id = edgeFaces.length;
        edgeId.set(key, id);
        edgeVerts.push(a, b);
        edgeFaces.push([]);
      }
      edgeFaces[id].push(f);
      faceEdges[f * 4 + c] = id;
    }
  const edgeCount = edgeFaces.length;
  const vFaces: number[][] = Array.from({ length: vertexCount }, () => []);
  const vEdges: number[][] = Array.from({ length: vertexCount }, () => []);
  for (let f = 0; f < faceCount; f++) for (let c = 0; c < 4; c++) vFaces[quads[f * 4 + c]].push(f);
  for (let e = 0; e < edgeCount; e++) { vEdges[edgeVerts[e * 2]].push(e); vEdges[edgeVerts[e * 2 + 1]].push(e); }
  const count = vertexCount + edgeCount + faceCount;
  const out = new Uint32Array(faceCount * 16);
  for (let f = 0; f < faceCount; f++)
    for (let c = 0; c < 4; c++)
      out.set([quads[f * 4 + c], vertexCount + faceEdges[f * 4 + c], vertexCount + edgeCount + f, vertexCount + faceEdges[f * 4 + ((c + 3) % 4)]], (f * 4 + c) * 4);

  const apply = (src: Float32Array, s = 3): Float32Array => {
    const dst = new Float32Array(count * s);
    const F = (vertexCount + edgeCount) * s, E = vertexCount * s;
    for (let f = 0; f < faceCount; f++)
      for (let k = 0; k < s; k++)
        dst[F + f * s + k] = (src[quads[f * 4] * s + k] + src[quads[f * 4 + 1] * s + k] + src[quads[f * 4 + 2] * s + k] + src[quads[f * 4 + 3] * s + k]) / 4;
    for (let e = 0; e < edgeCount; e++) {
      const a = edgeVerts[e * 2] * s, b = edgeVerts[e * 2 + 1] * s, fs = edgeFaces[e];
      for (let k = 0; k < s; k++) {
        const mid = (src[a + k] + src[b + k]) / 2;
        dst[E + e * s + k] = fs.length === 2 ? mid / 2 + (dst[F + fs[0] * s + k] + dst[F + fs[1] * s + k]) / 4 : mid;
      }
    }
    for (let v = 0; v < vertexCount; v++) {
      const border = vEdges[v].filter((e) => edgeFaces[e].length !== 2);
      const n = vFaces[v].length;
      for (let k = 0; k < s; k++) {
        const p = src[v * s + k];
        if (n === 0) { dst[v * s + k] = p; continue; }
        if (border.length >= 2) {
          let sum = 0;
          for (const e of border.slice(0, 2)) sum += src[(edgeVerts[e * 2] === v ? edgeVerts[e * 2 + 1] : edgeVerts[e * 2]) * s + k];
          dst[v * s + k] = p * 0.75 + sum * 0.125;
          continue;
        }
        let fa = 0, ea = 0;
        for (const f of vFaces[v]) fa += dst[F + f * s + k];
        for (const e of vEdges[v]) ea += (src[edgeVerts[e * 2] * s + k] + src[edgeVerts[e * 2 + 1] * s + k]) / 2;
        dst[v * s + k] = (fa / n + (2 * ea) / vEdges[v].length + (n - 3) * p) / n;
      }
    }
    return dst;
  };
  return { quads: out, count, apply };
};

/** Ordered open-edge loops, following face winding. */
export const boundaryLoops = (quads: ArrayLike<number>): number[][] => {
  const next = new Map<number, number>();
  const seen = new Set<string>();
  for (let i = 0; i < quads.length; i += 4) for (let c = 0; c < 4; c++) seen.add(quads[i + c] + '>' + quads[i + ((c + 1) % 4)]);
  for (const key of seen) {
    const [a, b] = key.split('>');
    if (!seen.has(b + '>' + a)) next.set(Number(a), Number(b));
  }
  const loops: number[][] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: number[] = [];
    let v: number | undefined = start;
    while (v !== undefined && next.has(v)) { loop.push(v); const n: number = next.get(v)!; next.delete(v); v = n; }
    loops.push(loop);
  }
  return loops;
};

export const neighbours = (quads: ArrayLike<number>, count: number): number[][] => {
  const sets: Set<number>[] = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < quads.length; i += 4)
    for (let c = 0; c < 4; c++) { const a = quads[i + c], b = quads[i + ((c + 1) % 4)]; sets[a].add(b); sets[b].add(a); }
  return sets.map((s) => [...s]);
};

export const relax = (pos: Float32Array, near: number[][], passes: number, amount: (v: number) => number): void => {
  const tmp = new Float32Array(pos.length);
  for (let p = 0; p < passes; p++) {
    tmp.set(pos);
    for (let v = 0; v < near.length; v++) {
      const w = near[v].length ? amount(v) : 0;
      if (!w) continue;
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (const n of near[v]) s += tmp[n * 3 + k];
        pos[v * 3 + k] = tmp[v * 3 + k] + (s / near[v].length - tmp[v * 3 + k]) * w;
      }
    }
  }
};
