import { hashFloat01 as h, hashRange as between } from '../../surat/world/deterministicRng';
import { noise } from '../../world/noise';

/** Where everything stands in the three test scenes. Plain numbers only, so scripts/check_acceptance.mjs can measure them. */
export interface Spot { x: number; y: number; z: number; yaw: number; size: number; radius: number }
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rolling = (x: number, z: number, scale: number, seed: number) => noise(x / scale + 40, z / scale + 40, seed) - 0.5;

// ---- Test 5: forest, 120 x 120 m -------------------------------------------------------------------
export const FOREST_HALF = 60;
/** Flat where the camera walks, rolling and slowly rising farther out. */
export const forestGround = (x: number, z: number) => { const r = Math.hypot(x, z), k = smooth(5, 16, r); return k * (rolling(x, z, 13, 3) * 2.2 + rolling(x, z, 4.2, 5) * 0.5) + rolling(x, z, 1.3, 7) * 0.09 + smooth(20, 60, r) * 2.6; };
export const HERO_TREE: Spot = { x: 0, y: 0, z: 0, yaw: 0.4, size: 1, radius: 0.62 };
/** The camera circles in front of the old tree at about this distance. */
const FOREST_RING = 5.3;
export const forestTrees = (() => {
  const trees: Spot[] = [], grid = 4.6, side = Math.floor((FOREST_HALF * 2) / grid);
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const n = i * side + j, x = -FOREST_HALF + (i + 0.5 + 0.72 * (h(n, 1) - 0.5)) * grid, z = -FOREST_HALF + (j + 0.5 + 0.72 * (h(n, 2) - 0.5)) * grid, r = Math.hypot(x, z);
    // Room for the hero and a glade towards the sun; the camera's side stays open behind it as well.
    if (r < 4.4 || (z > 0 && r < FOREST_RING + 2.6) || Math.max(Math.abs(x), Math.abs(z)) > FOREST_HALF - 0.6 || h(n, 3) < 0.12) continue;
    const size = between(n, 4, 0.72, 1.3);
    trees.push({ x, z, y: forestGround(x, z), yaw: h(n, 5) * 6.283, size, radius: 0.21 * size });
  }
  return trees;
})();
/** Fixed by the distance to the hero, so a tree never changes shape during the shot. */
export const treeLod = (t: Spot) => { const r = Math.hypot(t.x, t.z); return r < 13 ? 0 : r < 27 ? 1 : 2; };
const scatter = (count: number, salt: number, reach: number, clear: number, size: [number, number]): Spot[] => {
  const out: Spot[] = [];
  for (let n = 0; out.length < count && n < count * 4; n++) {
    const r = clear + (reach - clear) * h(n, salt) ** 0.8, a = h(n, salt + 1) * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (noise(x / 3 + 60, z / 3 + 60, salt) < 0.36) continue;
    out.push({ x, z, y: forestGround(x, z), yaw: h(n, salt + 2) * 6.283, size: between(n, salt + 3, ...size), radius: 0 });
  }
  return out;
};
export const forestFerns = scatter(720, 21, 24, 1.05, [0.55, 1.25]);
export const forestGrass = scatter(2200, 31, 22, 0.95, [0.6, 1.3]);
export const forestStones: Spot[] = Array.from({ length: 46 }, (_, n) => { const a = h(n, 41) * 6.283, r = 1.7 + 17 * h(n, 42), x = Math.cos(a) * r, z = Math.sin(a) * r, near = z > 0 && Math.abs(r - FOREST_RING) < 1.6, size = near ? 0.16 : between(n, 43, 0.2, 0.75); return { x, z, y: forestGround(x, z) - size * 0.25, yaw: h(n, 44) * 6.283, size, radius: size }; });

// ---- Test 6: stream between snow banks ------------------------------------------------------------
export const WATER_Y = -0.35, LEDGE_Z = -5.2, LEDGE_UP = 2.7;
export const streamMiddle = (z: number) => 0.55 * Math.sin(z * 0.23 + 0.4) * smooth(-4, 3, z), streamHalf = (z: number) => 1.75 + 0.35 * Math.sin(z * 0.41) + 0.7 * smooth(4, 20, z);
export const alpineGround = (x: number, z: number) => {
  const off = Math.abs(x - streamMiddle(z)) - streamHalf(z), bank = smooth(-0.75, 1.5, off + rolling(x, z, 1.1, 11) * 0.7), up = smooth(LEDGE_Z + 0.35, LEDGE_Z - 0.35, z + rolling(x, 2, 1.4, 13) * 0.5);
  const land = -0.95 + bank * 1.25 + smooth(1, 14, off) * 3.4 + bank * (rolling(x, z, 3.4, 15) * 0.8 + rolling(x, z, 0.9, 17) * 0.16) + rolling(x, z, 0.5, 19) * 0.12;
  // Above the fall the bed is a shallow lip, so the water has something to run over.
  return land + up * (LEDGE_UP + 0.35 * (1 - bank)) + smooth(-8, -60, z) * 7;
};
export const alpineStones: Spot[] = Array.from({ length: 58 }, (_, n) => {
  const z = between(n, 51, -4.6, 13), side = h(n, 52) < 0.5 ? -1 : 1, off = between(n, 53, -0.55, 0.9), x = streamMiddle(z) + side * (streamHalf(z) + off), size = between(n, 54, 0.14, 0.62);
  return { x, z, y: alpineGround(x, z) + size * 0.12, yaw: h(n, 55) * 6.283, size, radius: size };
});
/** One boulder in the stream takes the middle of the picture. */
export const HERO_STONE: Spot = { x: -0.25, y: -0.42, z: -0.4, yaw: 0.7, size: 0.92, radius: 0.92 };
export const alpinePines: Spot[] = Array.from({ length: 74 }, (_, n) => {
  const z = between(n, 61, -46, 3), side = h(n, 62) < 0.5 ? -1 : 1, x = streamMiddle(z) + side * (streamHalf(z) + 3.2 + 22 * h(n, 63) ** 1.3);
  return { x, z, y: alpineGround(x, z) - 0.15, yaw: h(n, 64) * 6.283, size: between(n, 65, 0.65, 1.35), radius: 0.2 };
});

// ---- Test 7: rock-cut hall ------------------------------------------------------------------------
export const HALL = { halfWidth: 3.6, height: 4.3, front: 9.5, back: -3.4 };
export const templePillars: Spot[] = [6.9, 4.3, 1.7, -0.9].flatMap((z) => [-1, 1].map((s) => ({ x: s * 1.95, y: 0, z, yaw: 0, size: 1, radius: 0.36 }))).concat([-1, 1].flatMap((s) => [5.6, 0.4].map((z) => ({ x: s * 3.42, y: 0, z, yaw: 0, size: 1, radius: 0.36 }))));
/** Small oil lamps: a ring on the floor before the shrine, more on the steps. */
export const templeLamps: Spot[] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283; return { x: Math.cos(a) * 0.62, y: 0.004, z: Math.sin(a) * 0.62, yaw: a, size: 1, radius: 0.05 }; })
  .concat([-1, 1].flatMap((s) => [0, 1, 2].map((k) => ({ x: s * (0.95 + 0.12 * k), y: 0.18 * (k + 1), z: -1.72 - 0.3 * k, yaw: s, size: 1, radius: 0.05 }))));
