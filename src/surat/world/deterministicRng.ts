/**
 * Closed-form pseudo-random numbers. Every value depends only on (index, salt), never on call
 * order, so any render worker can draw any frame alone and get the same street.
 */
export function hashU32(seed: number): number {
  let x = seed >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** 0..1 */
export function hashFloat01(index: number, salt = 0): number {
  return hashU32(Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 17, 0x85ebca6b)) / 4294967296;
}

export function hashRange(index: number, salt: number, min: number, max: number): number {
  return min + (max - min) * hashFloat01(index, salt);
}

export function hashSign(index: number, salt: number): 1 | -1 {
  return hashFloat01(index, salt) < 0.5 ? -1 : 1;
}

export function hash2D(ix: number, iz: number, salt = 0): number {
  const h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 1442695041);
  return hashU32(h) / 4294967296;
}
