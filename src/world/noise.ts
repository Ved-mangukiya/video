/** Table-based value noise: same numbers on every machine and far cheaper than sin() hashing. */
const N = 256;
const table = new Float32Array(N * N);
let seed = 0x2f6e2b1;
for (let i = 0; i < table.length; i++) {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  table[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const cell = (x: number, y: number, s = 0): number => table[((x + s * 57) & 255) | (((y + s * 113) & 255) << 8)];

export const noise = (x: number, y: number, s = 0): number => {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const top = cell(i, j, s) * (1 - u) + cell(i + 1, j, s) * u;
  return top * (1 - v) + (cell(i, j + 1, s) * (1 - u) + cell(i + 1, j + 1, s) * u) * v;
};

/** Noise that repeats every `period` cells. */
export const tiled = (x: number, y: number, period: number, s = 0): number => {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const i0 = i % period, i1 = (i + 1) % period, j0 = j % period, j1 = (j + 1) % period;
  return (cell(i0, j0, s) * (1 - u) + cell(i1, j0, s) * u) * (1 - v) + (cell(i0, j1, s) * (1 - u) + cell(i1, j1, s) * u) * v;
};
