import * as THREE from 'three';
import type { ShopKind } from '../streetKit';
import { hashFloat01, hashRange } from './deterministicRng';

/**
 * Measurements of the Surat street, in metres. +X east, +Y up, -Z north (the way the film camera looks).
 * The scene, the traffic and the collision check all read these numbers.
 */

// ---- Cross-section -------------------------------------------------------------------------------
export const ROAD_HALF_WIDTH_M = 4.7;
export const ROAD_CROWN_HEIGHT_M = 0.065;
export const ROAD_GUTTER_INVERT_Y = 0;
export const FOOTPATH_INNER_X = 4.55;
export const CURB_WIDTH_M = 0.2;
export const CURB_TOP_Y = 0.165;
export const FOOTPATH_OUTER_X = 8.6;
export const FOOTPATH_CROSS_SLOPE = 0.015;
/** Shop floors and house plinths, just above the footpath where it meets the wall. */
export const PLINTH_Y = 0.24;
/** How far a shop room runs back behind the building line. */
export const SHOP_DEPTH = 2.3;

// ---- Plan ----------------------------------------------------------------------------------------
export const ROAD_SOUTH_Z = 48;
export const ROAD_NORTH_Z = -145;
export const CROSS_Z = -32;
export const CROSS_HALF_WIDTH = 4.2;
export const CROSS_REACH_X = 68;
export const CORNER_RADIUS = 4.5;
export const BREAKER_Z = -13.5;
export const MEDIANS: Array<[number, number]> = [[-15.2, -22.6], [-41.4, -96]];

export interface Lane { id: string; side: -1 | 1; z0: number; z1: number; depth: number }
export const LANES: Lane[] = [
  { id: 'lane_west_pol', side: -1, z0: -17.2, z1: -13.8, depth: 42 },
  { id: 'lane_east_gali', side: 1, z0: -22.4, z1: -18.6, depth: 46 },
];
export const LANE_Y = 0.08;

export interface Pothole { x: number; z: number; rx: number; rz: number; depth: number; seed: number }
export const POTHOLES: Pothole[] = [
  { x: -3.25, z: 1.6, rx: 0.36, rz: 0.44, depth: 0.038, seed: 1 },
  { x: -3.2, z: -12.2, rx: 0.3, rz: 0.36, depth: 0.03, seed: 2 },
  { x: 3.3, z: -5.6, rx: 0.42, rz: 0.34, depth: 0.044, seed: 3 },
  { x: 3.25, z: -23.6, rx: 0.33, rz: 0.47, depth: 0.04, seed: 4 },
];

export const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function getPotholeDepthAt(x: number, z: number): number {
  let sum = 0;
  for (const p of POTHOLES) {
    const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz;
    if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) continue;
    const a = Math.atan2(dz, dx), r = Math.hypot(dx, dz) * (1 + 0.12 * Math.sin(a * 3 + p.seed) + 0.07 * Math.sin(a * 5 + p.seed * 2.3));
    sum += p.depth * (1 - smooth(0.42, 1, r));
  }
  return sum;
}

/** -1..1 across the cross street; beyond that you are off it. */
export const getCrossRoadNormalizedOffset = (z: number) => (z - CROSS_Z) / CROSS_HALF_WIDTH;
/** 1 on the cross street, 0 elsewhere. Its own crown is zero at the edges, so the join is smooth. */
export const getIntersectionBlend = (_x: number, z: number) => (Math.abs(getCrossRoadNormalizedOffset(z)) <= 1 ? 1 : 0);

/** The one height function for asphalt, paint, patches, puddles, tyres and gutter litter. */
export function getRoadElevation(x: number, z: number): number {
  const nx = Math.min(1, Math.abs(x) / ROAD_HALF_WIDTH_M);
  const nz = Math.min(1, Math.abs(getCrossRoadNormalizedOffset(z)));
  const main = (1 - nx * nx) * ROAD_CROWN_HEIGHT_M * smooth(ROAD_SOUTH_Z, ROAD_SOUTH_Z - 4, z), cross = (1 - nz * nz) * ROAD_CROWN_HEIGHT_M;
  return Math.max(main, cross * getIntersectionBlend(x, z)) - getPotholeDepthAt(x, z);
}

export function getRoadNormal(x: number, z: number): THREE.Vector3 {
  const e = 0.05;
  return new THREE.Vector3(getRoadElevation(x - e, z) - getRoadElevation(x + e, z), 2 * e, getRoadElevation(x, z - e) - getRoadElevation(x, z + e)).normalize();
}

/** Painted hump of the speed breaker, above the road. */
export const BREAKER = { height: 0.05, half: 0.24, reach: 4.1 } as const;
export const getBreakerHeight = (x: number, z: number) => {
  const d = (z - BREAKER_Z) / BREAKER.half;
  return Math.abs(d) < 1 && Math.abs(x) < BREAKER.reach ? BREAKER.height * Math.sqrt(1 - d * d) : 0;
};

/** Metres from the kerb face into the footpath (negative on the road), following the rounded corners. */
export function getKerbDistance(x: number, z: number): number {
  const ax = Math.abs(x), dz = Math.abs(z - CROSS_Z), cx = FOOTPATH_INNER_X + CORNER_RADIUS, cz = CROSS_HALF_WIDTH + CORNER_RADIUS;
  if (dz >= cz) return ax - FOOTPATH_INNER_X;
  if (ax >= cx) return dz - CROSS_HALF_WIDTH;
  return CORNER_RADIUS - Math.hypot(cx - ax, cz - dz);
}

/** 0 on the normal footpath, 1 in the dropped mouth of a side lane. */
export const getLaneDrop = (x: number, z: number) => {
  for (const l of LANES) if (Math.sign(x) === l.side && Math.abs(x) < 10) return Math.min(smooth(l.z0 - 0.9, l.z0, z), 1 - smooth(l.z1, l.z1 + 0.9, z));
  return 0;
};

/** Top of the pavers: 1.5 % fall to the kerb, dropped at the lane mouths. */
export function getFootpathElevation(x: number, z: number): number {
  const d = Math.min(4.05, Math.max(0, getKerbDistance(x, z) - CURB_WIDTH_M));
  const flat = CURB_TOP_Y + FOOTPATH_CROSS_SLOPE * d, k = getLaneDrop(x, z);
  return flat * (1 - k) + (0.03 + ((LANE_Y - 0.03) * d) / 4.05) * k;
}
export const getGroundElevation = (x: number, z: number) => (getKerbDistance(x, z) > 0 ? getFootpathElevation(x, z) : getRoadElevation(x, z) + getBreakerHeight(x, z));

// ---- Buildings -----------------------------------------------------------------------------------
export type WallPreset = 'plaster-sage' | 'plaster-sandstone' | 'plaster-cream' | 'plaster-ochre' | 'raw-concrete';
export type Facing = 'N' | 'S' | 'E' | 'W';
/** Turns local +Z (out of the front) to the way the front looks. */
export const FACING_YAW: Record<Facing, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

export interface Plot {
  id: string;
  /** Middle of the front wall on the ground. */
  x: number; z: number;
  face: Facing;
  width: number; depth: number;
  floors: number; floorH: number;
  wall: WallPreset; tint: string;
  /** Trades along the ground floor; none means a house front. */
  shops?: ShopKind[];
  /** Close to the camera: has its own detailed model. */
  hero?: boolean;
  balcony: 'grill' | 'cage' | 'glass' | 'none';
  bays: number;
  seed: number;
}

type Row = [id: string, along: number, width: number, floors: number, wall: WallPreset, balcony: Plot['balcony'], shops?: ShopKind[]];
const TINTS = ['#ffffff', '#efe6d6', '#e3e6df', '#f1dfcf', '#dfe3e6', '#f4ead2'];
/** Lays fronts next to each other along one building line. `along` is where each front is centred. */
const row = (face: Facing, line: number, rows: Row[], o: { depth?: number; setback?: number; salt: number }): Plot[] => rows.map(([id, along, width, floors, wall, balcony, shops], i) => {
  const back = (o.setback ?? 1) * hashRange(i, o.salt, 0, 1) * 0.9, vertical = face === 'E' || face === 'W', out = face === 'E' || face === 'S' ? -1 : 1;
  return {
    id, face, width, floors, wall, balcony, shops, x: vertical ? line + out * back : along, z: vertical ? along : line + out * back,
    depth: o.depth ?? 8.4, floorH: 3.05 + 0.3 * hashFloat01(i, o.salt + 1), tint: TINTS[Math.floor(hashFloat01(i, o.salt + 2) * TINTS.length)],
    bays: Math.max(2, Math.round(width / (2.9 + 0.7 * hashFloat01(i, o.salt + 3)))), seed: o.salt * 100 + i,
  };
});

const L = FOOTPATH_OUTER_X, CROSS_N = CROSS_Z - CROSS_HALF_WIDTH - 3.2, CROSS_S = CROSS_Z + CROSS_HALF_WIDTH + 3.2;
export const HERO_PLOTS: Plot[] = [
  { id: 'KshetrapalHeritage', x: -L, z: 1.2, face: 'E', width: 11.4, depth: 8, floors: 3, floorH: 3.5, wall: 'plaster-cream', tint: '#ffffff', hero: true, balcony: 'grill', bays: 3, seed: 1 },
  { id: 'TapiChaiArcade', x: -L, z: -9.15, face: 'E', width: 9.3, depth: 8, floors: 4, floorH: 3.35, wall: 'plaster-ochre', tint: '#ffffff', hero: true, balcony: 'cage', bays: 3, seed: 3, shops: ['chai', 'cloth'] },
  { id: 'WestModern', x: -L, z: -20.9, face: 'E', width: 7.4, depth: 8.4, floors: 5, floorH: 3.25, wall: 'plaster-sage', tint: '#ffffff', hero: true, balcony: 'grill', bays: 2, seed: 1, shops: ['kirana', 'books'] },
  { id: 'EastBoutique', x: L, z: 1.5, face: 'W', width: 13.2, depth: 8.4, floors: 4, floorH: 3.25, wall: 'raw-concrete', tint: '#e6d6bf', hero: true, balcony: 'grill', bays: 4, seed: 4, shops: ['sweets', 'medical', 'hardware'] },
  { id: 'EastResidence', x: L, z: -11.85, face: 'W', width: 13.5, depth: 8.4, floors: 3, floorH: 3.25, wall: 'plaster-sandstone', tint: '#ffffff', hero: true, balcony: 'glass', bays: 4, seed: 2, shops: ['cloth', 'footwear', 'tailor'] },
];
export const PLOTS: Plot[] = [
  // Main street beyond the crossing.
  ...row('E', -L, [
    ['WestMid', -46.1, 13.4, 4, 'plaster-sandstone', 'glass', ['footwear', 'sweets', 'hardware']],
    ['WestFar', -59.6, 13.2, 5, 'raw-concrete', 'grill', ['books', 'kirana', 'medical']],
    ['WestEnd1', -72.4, 12, 3, 'plaster-cream', 'cage', ['tailor', 'cloth', 'kirana']],
    ['WestEnd2', -86, 14.8, 6, 'plaster-sage', 'grill'],
  ], { salt: 11 }),
  ...row('W', L, [
    ['EastMid', -46.9, 15, 5, 'plaster-cream', 'grill', ['kirana', 'cloth', 'books', 'medical']],
    ['EastFar', -62.2, 15.4, 4, 'plaster-ochre', 'cage', ['hardware', 'sweets', 'tailor', 'footwear']],
    ['EastEnd1', -76.4, 12.6, 6, 'raw-concrete', 'grill', ['books', 'medical', 'cloth']],
    ['EastEnd2', -90, 14, 4, 'plaster-sandstone', 'glass'],
  ], { salt: 12 }),
  // Behind the camera.
  ...row('E', -L, [
    ['WestBack1', 13.7, 13.2, 4, 'plaster-ochre', 'grill', ['medical', 'tailor', 'sweets']],
    ['WestBack2', 26.4, 11.8, 3, 'plaster-sage', 'cage', ['hardware', 'books', 'kirana']],
    ['WestBack3', 39.4, 13.8, 5, 'plaster-sandstone', 'glass', ['cloth', 'footwear', 'kirana']],
  ], { salt: 13 }),
  ...row('W', L, [
    ['EastBack1', 14.8, 13.2, 3, 'plaster-cream', 'cage', ['kirana', 'books', 'footwear']],
    ['EastBack2', 27.5, 11.9, 5, 'plaster-sandstone', 'glass', ['cloth', 'sweets', 'tailor']],
    ['EastBack3', 40.2, 13.2, 4, 'raw-concrete', 'grill', ['medical', 'hardware', 'kirana']],
  ], { salt: 14 }),
  // The street ends at a T-junction behind the camera.
  ...row('N', 57.4, [
    ['South1', -23.5, 15, 5, 'plaster-cream', 'grill', ['cloth', 'books', 'kirana', 'medical']],
    ['South2', -8.6, 14.6, 4, 'plaster-sage', 'glass', ['sweets', 'footwear', 'hardware']],
    ['South3', 6.1, 14.4, 6, 'plaster-ochre', 'grill', ['tailor', 'kirana', 'cloth']],
    ['South4', 21.2, 15.4, 4, 'raw-concrete', 'cage', ['medical', 'books', 'sweets', 'footwear']],
  ], { salt: 15 }),
  // Cross street, both arms.
  ...row('S', CROSS_N, [
    ['CrossNW1', -25.8, 16, 4, 'plaster-cream', 'grill', ['cloth', 'kirana', 'tailor']],
    ['CrossNW2', -41.2, 14.4, 5, 'raw-concrete', 'cage', ['books', 'hardware', 'sweets']],
    ['CrossNW3', -57, 16.6, 3, 'plaster-ochre', 'grill', ['kirana', 'footwear', 'medical']],
    ['CrossNE1', 25.6, 15.8, 3, 'plaster-sage', 'glass', ['medical', 'sweets', 'cloth']],
    ['CrossNE2', 41.4, 15.2, 5, 'plaster-sandstone', 'grill', ['hardware', 'tailor', 'kirana']],
    ['CrossNE3', 57.2, 15.8, 4, 'plaster-cream', 'cage', ['footwear', 'books', 'cloth']],
  ], { salt: 16 }),
  ...row('N', CROSS_S, [
    ['CrossSW1', -23.4, 12.2, 4, 'plaster-ochre', 'grill', ['sweets', 'cloth', 'books']],
    ['CrossSW2', -36, 12.6, 3, 'plaster-sandstone', 'cage', ['tailor', 'medical', 'kirana']],
    ['CrossSW3', -48.4, 11.6, 5, 'plaster-sage', 'grill', ['hardware', 'footwear', 'cloth']],
    ['CrossSW4', -61.4, 13.4, 4, 'raw-concrete', 'glass', ['books', 'kirana', 'sweets']],
  ], { salt: 17, depth: 7.3, setback: 0 }),
  ...row('N', CROSS_S, [['CrossSE1', 62.4, 14.4, 5, 'plaster-cream', 'grill', ['cloth', 'medical', 'tailor']]], { salt: 18, depth: 12, setback: 0 }),
  // Pol: tight houses along the south side, and the house that closes it.
  ...row('N', -13.8, [
    ['Pol1', -22, 10.6, 3, 'plaster-cream', 'grill'], ['Pol2', -31.6, 8.4, 2, 'plaster-sandstone', 'cage'], ['Pol3', -41.4, 10.8, 3, 'plaster-ochre', 'grill'],
  ], { salt: 19, setback: 0.35 }),
  ...row('E', -50.6, [['PolEnd', -12.6, 9, 4, 'plaster-sandstone', 'grill']], { salt: 20, setback: 0 }),
  // Gali: trade buildings; past x = 32 the line steps forward and hides the far end.
  ...row('N', -18.6, [
    ['Gali1', 23.6, 13, 3, 'raw-concrete', 'none', ['cloth', 'hardware', 'cloth']], ['Gali2', 37, 13.4, 4, 'plaster-ochre', 'cage', ['tailor', 'cloth', 'books']], ['Gali3', 49, 10.2, 3, 'plaster-sage', 'grill', ['hardware', 'kirana']],
  ], { salt: 21, setback: 0.4 }),
  ...row('W', 54.8, [['GaliEnd', -17.6, 13, 5, 'plaster-cream', 'grill']], { salt: 22, setback: 0 }),
];
/** One-storey lock-up shops between the gali and the cross street. */
export const KIOSKS = { x0: 13.6, x1: 54, z0: -24.6, z1: -22.5, height: 3.1 } as const;
export const TRANSFORMER_YARD = { x: 10.9, z: -23.5, w: 4.1, d: 2.1 } as const;

// ---- Trees, poles and wires ----------------------------------------------------------------------
export interface TreeSpot { x: number; z: number; seed: number; scale: number; yaw: number; species: 'neem' | 'gulmohar'; leafy?: number }
export const TREES: TreeSpot[] = [
  { x: -5.45, z: 3.2, seed: 2, scale: 1.08, yaw: 0.4, species: 'neem' },
  { x: 5.45, z: -2.2, seed: 1, scale: 1.12, yaw: 1.3, species: 'neem' },
  { x: -5.45, z: -18.7, seed: 3, scale: 1.12, yaw: 2.1, species: 'neem' },
  { x: 5.45, z: -16.6, seed: 2, scale: 1.04, yaw: 3.8, species: 'gulmohar' },
  { x: -5.45, z: -43.4, seed: 3, scale: 1.06, yaw: 0.9, species: 'gulmohar', leafy: 0.6 },
  { x: 5.45, z: -47.5, seed: 1, scale: 1.1, yaw: 2.7, species: 'neem', leafy: 0.6 },
  { x: -5.45, z: 14.6, seed: 1, scale: 1.02, yaw: 1.9, species: 'neem', leafy: 0.6 },
  { x: 5.45, z: 17.2, seed: 3, scale: 1.1, yaw: 5.1, species: 'gulmohar', leafy: 0.6 },
  { x: -29.5, z: -38.6, seed: 2, scale: 0.9, yaw: 4.4, species: 'neem', leafy: 0.5 },
  { x: 31, z: -25.4, seed: 1, scale: 0.92, yaw: 0.2, species: 'neem', leafy: 0.5 },
];

export interface Pole { id: string; x: number; z: number; /** Direction the wires run. */ yaw: number }
export const PSC_POLES: Pole[] = [
  { id: 'psc_s2', x: -4.98, z: 38.6, yaw: 0 }, { id: 'psc_s1', x: -4.98, z: 17.8, yaw: 0 }, { id: 'psc_0', x: -4.98, z: -4.2, yaw: 0 },
  { id: 'psc_1', x: -4.98, z: -22.2, yaw: 0 }, { id: 'psc_2', x: -4.98, z: -41.2, yaw: 0 }, { id: 'psc_3', x: -4.98, z: -62, yaw: 0 }, { id: 'psc_4', x: -4.98, z: -83, yaw: 0 },
];
export const LAMP_POLES: Array<{ id: string; x: number; z: number; arm: 1 | -1 }> = [
  { id: 'lamp_e0', x: 4.98, z: 30, arm: -1 }, { id: 'lamp_e1', x: 4.98, z: 9.4, arm: -1 }, { id: 'lamp_e2', x: 4.98, z: -14.9, arm: -1 },
  { id: 'lamp_e3', x: 4.98, z: -41.6, arm: -1 }, { id: 'lamp_e4', x: 4.98, z: -64, arm: -1 }, { id: 'lamp_w1', x: -4.98, z: -52, arm: 1 },
];
export const LAMP_HEIGHT = 7.2, PSC_HEIGHT = 8.4, HV_ARM_Y = 7.45, LV_ARM_Y = 6.25, INSULATOR_H = 0.13;
export const HV_OFFSETS = [-0.7, 0, 0.7], LV_OFFSETS = [-0.45, -0.15, 0.15, 0.45];

export interface WireAnchor { id: string; poleId: string; kind: 'hv-pin' | 'lv-shackle' | 'streetlight-drop' | 'building-bracket'; worldPos: THREE.Vector3 }
/** Every wire starts and ends on one of these: the groove of an insulator or a bracket on a wall. */
export const WIRE_ANCHORS: WireAnchor[] = [
  ...PSC_POLES.flatMap((p) => {
    const y = getFootpathElevation(p.x, p.z);
    return [
      ...HV_OFFSETS.map((o, i): WireAnchor => ({ id: `${p.id}:hv${i}`, poleId: p.id, kind: 'hv-pin', worldPos: new THREE.Vector3(p.x + o, y + HV_ARM_Y + 0.05 + INSULATOR_H, p.z) })),
      ...LV_OFFSETS.map((o, i): WireAnchor => ({ id: `${p.id}:lv${i}`, poleId: p.id, kind: 'lv-shackle', worldPos: new THREE.Vector3(p.x + o, y + LV_ARM_Y + 0.05 + INSULATOR_H * 0.7, p.z) })),
    ];
  }),
  // Brackets on house walls (service drops) and on the transformer's own frame.
  ...([[-8.6, 5.35, -1.6], [-8.6, 5.55, -8.2], [8.6, 5.7, -1.4], [8.6, 5.5, -9.2], [-8.6, 5.6, -19.2], [8.6, 5.2, -17.6], [-8.6, 5.4, 11.4], [8.6, 5.6, 14.2]] as const)
    .map(([side, y, z], i): WireAnchor => { // Fronts stand up to 0.9 m behind the building line, so the wall itself says where the bracket goes.
      const x = [...HERO_PLOTS, ...PLOTS].find((p) => p.face === (side < 0 ? 'E' : 'W') && Math.abs(p.x) < 12 && Math.abs(p.z - z) < p.width / 2)!.x;
      return { id: `wall${i}`, poleId: 'wall', kind: 'building-bracket', worldPos: new THREE.Vector3(x - Math.sign(x) * 0.16, y + PLINTH_Y, z) };
    }),
  ...HV_OFFSETS.map((o, i): WireAnchor => ({ id: `yard:hv${i}`, poleId: 'yard', kind: 'hv-pin', worldPos: new THREE.Vector3(9.5, 6.75 + 0.05 + INSULATOR_H + PLINTH_Y, TRANSFORMER_YARD.z + o) })),
];
const anchor = (id: string) => { const a = WIRE_ANCHORS.find((w) => w.id === id); if (!a) throw new Error(`No wire anchor ${id}`); return a; };

export interface WireSpan { from: WireAnchor; to: WireAnchor; sag: number; radius: number }
export const WIRE_SPANS: WireSpan[] = (() => {
  const out: WireSpan[] = [], len = (a: WireAnchor, b: WireAnchor) => Math.hypot(a.worldPos.x - b.worldPos.x, a.worldPos.z - b.worldPos.z);
  const span = (a: string, b: string, ratio: number, radius: number) => { const from = anchor(a), to = anchor(b); out.push({ from, to, sag: ratio * len(from, to), radius }); };
  for (let i = 1; i < PSC_POLES.length; i++) {
    const a = PSC_POLES[i - 1].id, b = PSC_POLES[i].id;
    HV_OFFSETS.forEach((_, k) => span(`${a}:hv${k}`, `${b}:hv${k}`, 0.022 + 0.004 * hashFloat01(i, k), 0.0115));
    LV_OFFSETS.forEach((_, k) => span(`${a}:lv${k}`, `${b}:lv${k}`, 0.026 + 0.006 * hashFloat01(i, k + 9), 0.0125));
  }
  ([['psc_0', 0, 3], ['psc_0', 1, 3], ['psc_0', 2, 3], ['psc_0', 3, 0], ['psc_1', 4, 3], ['psc_1', 5, 3], ['psc_s1', 6, 3], ['psc_s1', 7, 3]] as const).forEach(([p, w, k], i) => span(`${p}:lv${k}`, `wall${w}`, 0.04 + 0.012 * hashFloat01(i, 31), 0.009));
  HV_OFFSETS.forEach((_, k) => span(`psc_1:hv${k}`, `yard:hv${k}`, 0.026, 0.0115));
  return out;
})();

/** Points along a hanging wire: a true catenary, exact at both ends. */
export function sampleCatenary(p0: THREE.Vector3, p1: THREE.Vector3, sagM: number, segments = 24): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [], span = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const a = Math.max(span * 0.5, (span * span) / (8 * Math.max(0.05, sagM))), coshHalf = Math.cosh(span / (2 * a));
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, at = new THREE.Vector3().lerpVectors(p0, p1, t), u = (t - 0.5) * span;
    at.y -= sagM * ((coshHalf - Math.cosh(u / a)) / Math.max(1e-7, coshHalf - 1));
    pts.push(at);
  }
  return pts;
}

// ---- Things standing in the street ---------------------------------------------------------------
export type VehicleKind = 'auto' | 'scooter' | 'bike' | 'sedan' | 'hatchback' | 'boxyHatch' | 'compactHatch' | 'saloon' | 'ambassador' | 'coach' | 'cargo' | 'autoGreen' | 'covered';
/** Overall length, width with mirrors, height, wheelbase and half track, for footprints and wheel contact. */
export const VEHICLE_SIZE: Record<VehicleKind, { l: number; w: number; h: number; front: number; rear: number; track: number; wheelR: number }> = {
  auto: { l: 2.635, w: 1.34, h: 1.7, front: 1, rear: -1, track: 0.58, wheelR: 0.21 },
  scooter: { l: 1.833, w: 0.74, h: 1.2, front: 0.63, rear: -0.63, track: 0, wheelR: 0.217 },
  bike: { l: 2.0, w: 0.76, h: 1.1, front: 0.618, rear: -0.618, track: 0, wheelR: 0.308 },
  sedan: { l: 3.995, w: 1.86, h: 1.515, front: 1.225, rear: -1.225, track: 0.74, wheelR: 0.31 },
  // Ready-made models (config/imported_models.json): true sizes, axles measured on the mesh.
  hatchback: { l: 3.85, w: 1.95, h: 1.5, front: 1.093, rear: -1.301, track: 0.74, wheelR: 0.31 },
  boxyHatch: { l: 3.5, w: 1.68, h: 1.4, front: 1.036, rear: -1.078, track: 0.68, wheelR: 0.29 },
  compactHatch: { l: 3.6, w: 1.86, h: 1.48, front: 1.066, rear: -1.21, track: 0.7, wheelR: 0.285 },
  saloon: { l: 4.3, w: 1.88, h: 1.47, front: 1.324, rear: -1.187, track: 0.76, wheelR: 0.315 },
  ambassador: { l: 4.3, w: 1.8, h: 1.6, front: 1.41, rear: -1.127, track: 0.7, wheelR: 0.33 },
  coach: { l: 8.6, w: 2.75, h: 3.35, front: 2.2, rear: -1.84, track: 1.0, wheelR: 0.48 },
  cargo: { l: 3.05, w: 1.5, h: 1.85, front: 1.15, rear: -0.85, track: 0.6, wheelR: 0.22 },
  autoGreen: { l: 2.65, w: 1.32, h: 1.76, front: 1.05, rear: -0.95, track: 0.55, wheelR: 0.21 },
  covered: { l: 4.38, w: 1.79, h: 1.41, front: 1.3, rear: -1.3, track: 0.7, wheelR: 0.3 },
};
export interface Parked { id: string; kind: VehicleKind; x: number; z: number; yaw: number; body?: string; plate?: string; far?: boolean }
export const PARKED: Parked[] = [
  { id: 'AutoWest', kind: 'auto', x: -3.8, z: 4.7, yaw: Math.PI + 0.02, plate: 'AX 4821' },
  { id: 'ScooterWest', kind: 'scooter', x: -3.72, z: -7.9, yaw: 0.62, body: '#5F666C' },
  { id: 'BikeWest1', kind: 'bike', x: -3.74, z: -9.4, yaw: 0.58 },
  { id: 'BikeWest2', kind: 'bike', x: -3.7, z: -10.95, yaw: 0.63, body: '#23262b', plate: 'BK 7316', far: true },
  { id: 'ScooterEast', kind: 'scooter', x: 3.74, z: -9.0, yaw: -2.55, body: '#75413B', plate: 'SC 5528' },
  { id: 'BikeEast', kind: 'bike', x: 3.74, z: -10.5, yaw: -2.52, body: '#2b4a70', plate: 'BK 1140' },
  { id: 'SedanEast', kind: 'sedan', x: 3.55, z: -18.2, yaw: 0, body: '#868c92', plate: 'CK 2086' },
  { id: 'SedanWest', kind: 'sedan', x: -3.6, z: -19.6, yaw: Math.PI, body: '#7d1a1c', plate: 'CD 3390' },
  { id: 'AutoEast', kind: 'auto', x: 3.82, z: -44.6, yaw: -0.04, plate: 'AX 2675', far: true },
  { id: 'CargoEast', kind: 'auto', x: 3.74, z: -49.4, yaw: 0.02, plate: 'AX 9134', far: true },
  { id: 'SedanEastFar', kind: 'sedan', x: 3.6, z: -55.2, yaw: 0.01, body: '#3d4f5c', plate: 'CE 5047', far: true },
  { id: 'SedanWestFar', kind: 'sedan', x: -3.62, z: -54.6, yaw: Math.PI, body: '#dcd8cb', plate: 'AB 1928', far: true },
  { id: 'AutoWestFar', kind: 'auto', x: -3.82, z: -47, yaw: Math.PI + 0.03, plate: 'AX 6308', far: true },
  { id: 'ScooterWestFar', kind: 'scooter', x: -3.72, z: -50, yaw: 0.55, body: '#c9c4b4', plate: 'SC 8204', far: true },
  { id: 'SedanBack', kind: 'sedan', x: 3.6, z: 14.4, yaw: 0, body: '#d9d8d2', plate: 'CB 6112' },
  { id: 'ScooterBack', kind: 'scooter', x: -3.72, z: 20.6, yaw: 0.5, body: '#38506a', plate: 'SC 2207', far: true },
];
/** Scooters tucked against walls in the lanes, off the road. */
export const LANE_PARKED: Parked[] = [
  { id: 'PolScooter', kind: 'scooter', x: -13.4, z: -14.35, yaw: -Math.PI / 2 + 0.06, body: '#7b2f2a', plate: 'SC 4419', far: true },
  { id: 'PolBike', kind: 'bike', x: -24, z: -14.4, yaw: Math.PI / 2, body: '#2a2d30', plate: 'BK 9035', far: true },
  { id: 'GaliBike', kind: 'bike', x: 19.4, z: -19.3, yaw: Math.PI / 2 + 0.05, body: '#6a1f1c', plate: 'BK 5570', far: true },
];
export const BOLLARDS: Array<[number, number]> = [[-6.4, -26.4], [-5.5, -25.0], [6.4, -26.4], [5.5, -25.0], [-6.4, -37.6], [6.4, -37.6]];
export const DUSTBIN: [number, number] = [-4.98, -11.2];
export const ROAD_SIGN: [number, number] = [5.75, -13.2];
/** Tea stall: middle of the counter. It is 1.65 long (along z) and 0.68 deep. */
export const TEA_STALL = { x: -7.32, z: -6.7 } as const;

// ---- Wind ----------------------------------------------------------------------------------------
export interface WindConfig { enabled: boolean; speedMps: number; directionDeg: number; gustiness: number }
/** One wind for leaves, washing, wires, awnings, rain and steam. Depends only on place and time. */
export function sampleWind(x: number, y: number, z: number, timeSec: number, cfg: WindConfig): THREE.Vector3 {
  if (!cfg.enabled) return new THREE.Vector3();
  const dir = (cfg.directionDeg * Math.PI) / 180, height = Math.min(1, 0.35 + 0.65 * Math.sqrt(Math.max(0, y) / 12)), phase = x * 0.23 + z * 0.19 - timeSec * 1.1;
  const gust = Math.sin(phase) * 0.55 + Math.sin(phase * 2.13 + y * 0.31) * 0.3 + Math.cos(phase * 0.47 - z * 0.11) * 0.15, k = height * (1 + gust * cfg.gustiness) * cfg.speedMps;
  return new THREE.Vector3(Math.cos(dir) * k, gust * cfg.speedMps * 0.04, Math.sin(dir) * k);
}
