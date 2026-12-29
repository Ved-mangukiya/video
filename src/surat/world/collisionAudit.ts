import { MOVERS, moverAt, settle } from './traffic';
import { BOLLARDS, DUSTBIN, getFootpathElevation, getGroundElevation, getKerbDistance, HERO_PLOTS, KIOSKS, LAMP_POLES, LANE_PARKED, PARKED, PLOTS, PSC_POLES, ROAD_SIGN, TEA_STALL, TRANSFORMER_YARD, TREES, VEHICLE_SIZE, FACING_YAW, type VehicleKind } from './worldLayout';

/**
 * Checks every frame of the street, not a chosen one: footprints as turned rectangles, how close they come, and
 * whether wheels and feet stand on the ground.
 */
export interface Box { id: string; group: 'moving' | 'parked' | 'person' | 'fixed' | 'prop' | 'wall'; x: number; z: number; w: number; d: number; yaw: number; y0?: number; y1?: number }
const corners = (b: Box) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => { const x = (i * b.w) / 2, z = (j * b.d) / 2; return [b.x + x * c + z * s, b.z - x * s + z * c]; }); };
/** Gap between two turned rectangles in metres; negative when they overlap. */
export const gap = (a: Box, b: Box): number => {
  const A = corners(a), B = corners(b);
  let sep = -Infinity;
  for (const y of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const ax = Math.cos(y), az = -Math.sin(y), pa = A.map((p) => p[0] * ax + p[1] * az), pb = B.map((p) => p[0] * ax + p[1] * az);
    sep = Math.max(sep, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
  }
  if (sep <= 0) return sep;
  let best = Infinity;
  const near = (P: number[][], Q: number[][]) => { for (const p of P) for (let i = 0; i < 4; i++) { const u = Q[i], v = Q[(i + 1) % 4], dx = v[0] - u[0], dz = v[1] - u[1], t = Math.min(1, Math.max(0, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(p[0] - u[0] - t * dx, p[1] - u[1] - t * dz)); } };
  near(A, B); near(B, A);
  return best;
};

const vehicle = (id: string, group: Box['group'], kind: VehicleKind, x: number, z: number, yaw: number): Box => ({ id, group, x, z, yaw, w: VEHICLE_SIZE[kind].w, d: VEHICLE_SIZE[kind].l });
export const FIXED: Box[] = [
  ...PARKED.map((v) => vehicle(v.id, 'parked', v.kind, v.x, v.z, v.yaw)), ...LANE_PARKED.map((v) => vehicle(v.id, 'parked', v.kind, v.x, v.z, v.yaw)),
  ...TREES.map((t, i): Box => ({ id: `Tree${i}`, group: 'fixed', x: t.x, z: t.z, w: 0.5, d: 0.5, yaw: 0 })),
  ...[...PSC_POLES, ...LAMP_POLES].map((p): Box => ({ id: p.id, group: 'fixed', x: p.x, z: p.z, w: 0.34, d: 0.34, yaw: 0 })),
  ...BOLLARDS.map(([x, z], i): Box => ({ id: `Bollard${i}`, group: 'fixed', x, z, w: 0.2, d: 0.2, yaw: 0 })),
  { id: 'Dustbin', group: 'fixed', x: DUSTBIN[0], z: DUSTBIN[1], w: 0.5, d: 0.88, yaw: 0 },
  ...[-0.65, 0.65].map((o): Box => ({ id: `RoadSignPost${o}`, group: 'fixed', x: ROAD_SIGN[0] + o, z: ROAD_SIGN[1], w: 0.14, d: 0.14, yaw: 0 })),
  { id: 'TransformerYard', group: 'fixed', x: TRANSFORMER_YARD.x, z: TRANSFORMER_YARD.z, w: TRANSFORMER_YARD.w, d: TRANSFORMER_YARD.d, yaw: 0 },
  { id: 'TeaStall', group: 'prop', x: TEA_STALL.x, z: TEA_STALL.z, w: 0.78, d: 1.7, yaw: 0 },
  ...[...HERO_PLOTS, ...PLOTS].map((p): Box => { const yaw = FACING_YAW[p.face], back = p.depth / 2; return { id: p.id, group: 'wall', x: p.x - Math.sin(yaw) * back, z: p.z - Math.cos(yaw) * back, w: p.width, d: p.depth, yaw }; }),
  { id: 'Kiosks', group: 'wall', x: (KIOSKS.x0 + KIOSKS.x1) / 2, z: (KIOSKS.z0 + KIOSKS.z1) / 2, w: KIOSKS.x1 - KIOSKS.x0, d: KIOSKS.z1 - KIOSKS.z0, yaw: 0 },
];

/** Smallest gap allowed between two kinds of things, in metres. */
const NEED: Partial<Record<string, number>> = { 'moving-moving': 0.45, 'moving-parked': 0.45, 'moving-fixed': 0.25, 'moving-prop': 0.25, 'moving-wall': 0.25, 'moving-person': 0.65, 'parked-parked': 0.05, 'parked-person': 0.02, 'fixed-parked': 0.02, 'parked-wall': 0.02, 'person-wall': 0, 'fixed-person': 0.02, 'person-prop': 0, 'person-person': 0.05, 'fixed-wall': -0.05, 'fixed-fixed': 0.02, 'fixed-prop': 0.02 };
export interface Finding { pair: string; gap: number; need: number; time: number }
/** `people` and `props` come from the running scene, so nothing is measured twice by hand. */
export const auditStreet = (o: { seconds: number; fps: number; dynamic?: (time: number) => Box[]; props?: Box[] }) => {
  const worst = new Map<string, Finding>(), grounding: Array<{ id: string; error: number }> = [], still = [...FIXED, ...(o.props ?? [])];
  const test = (a: Box, b: Box, time: number) => {
    const need = NEED[[a.group, b.group].sort().join('-')];
    if (need === undefined || Math.hypot(a.x - b.x, a.z - b.z) > (a.w + a.d + b.w + b.d) / 1.4 + 1) return;
    const g = gap(a, b), key = `${a.id} / ${b.id}`, was = worst.get(key);
    if (!was || g < was.gap) worst.set(key, { pair: key, gap: g, need, time });
  };
  still.forEach((a, i) => still.slice(i + 1).forEach((b) => test(a, b, 0)));
  const wheels = (id: string, kind: VehicleKind, x: number, z: number, yaw: number, p: { y: number; pitch: number; roll: number }, limit = 1) => {
    const v = VEHICLE_SIZE[kind], c = Math.cos(yaw), s = Math.sin(yaw), pads: Array<[number, number]> = [...(kind === 'auto' || !v.track ? [[0, v.front]] : [[-v.track, v.front], [v.track, v.front]]) as Array<[number, number]>, ...(v.track ? [[-v.track, v.rear], [v.track, v.rear]] : [[0, v.rear]]) as Array<[number, number]>];
    for (const [dx, dz] of pads) grounding.push({ id, error: limit * (p.y + dx * Math.sin(p.roll) - dz * Math.sin(p.pitch) - getGroundElevation(x + dx * c + dz * s, z - dx * s + dz * c)) });
  };
  for (const v of PARKED) wheels(v.id, v.kind, v.x, v.z, v.yaw, settle(v.kind, v.x, v.z, v.yaw));
  const frames = Math.round(o.seconds * o.fps);
  for (let f = 0; f <= frames; f++) {
    const time = f / o.fps, moving = MOVERS.map((m) => { const p = moverAt(m, time); wheels(m.id, m.kind, p.x, p.z, p.yaw, { ...p, pitch: p.pitch / 0.92 }); return vehicle(m.id, 'moving', m.kind, p.x, p.z, p.yaw); });
    const people = o.dynamic?.(time) ?? [], all = [...moving, ...people];
    all.forEach((a, i) => { still.forEach((b) => test(a, b, time)); all.slice(i + 1).forEach((b) => test(a, b, time)); });
    for (const m of moving) { const kerb = Math.min(...corners(m).map(([x, z]) => -getKerbDistance(x, z))), key = `${m.id} / kerb`, was = worst.get(key); if (Math.abs(m.x) < 60 && m.z < 47 && (!was || kerb < was.gap)) worst.set(key, { pair: key, gap: kerb, need: 0.25, time }); }
  }
  const all = [...worst.values()].sort((a, b) => a.gap - a.need - (b.gap - b.need));
  return { frames: frames + 1, failures: all.filter((x) => x.gap < x.need), closest: all.slice(0, 12), grounding: { worst: Math.max(...grounding.map((g) => Math.abs(g.error))), at: grounding.reduce((a, b) => (Math.abs(b.error) > Math.abs(a.error) ? b : a)).id, checks: grounding.length } };
};
export const footError = (x: number, y: number, z: number) => y - getFootpathElevation(x, z);
