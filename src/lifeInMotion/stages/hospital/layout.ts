import type { Box } from '../../../surat/world/collisionAudit';
import type { ModelName } from '../../../world/importedModels';
import { VEHICLE_SIZE } from '../../../surat/world/worldLayout';

/** All hospital measurements in metres: +X east, +Y up, -Z into the building. */
export type V3 = [number, number, number];
export const FLOOR = 0.16;
/** Half the clear width of the corridor and of the lobby. */
export const HALF = 2.2, LOBBY_HALF = 3.8;
export const CEILING = { lobby: 3.5, corridor: 3.2, low: 2.95 } as const;
/** The ceiling steps down half a metre behind the fourth fitting, so the step does not cut through it. */
export const Z = { canopyFront: 4.8, kerb: 2.3, glass: -0.8, facade: -3, lobbyFront: -3.2, lobbyBack: -9.2, drop: -21, end: -28 } as const;

export const PILASTERS_Z = [-11, -15.2, -19.4, -23.6];
export interface WardDoorSpot { side: -1 | 1; z: number; room: string }
/** The west door that would sit behind the parked gurney is a shallow recess instead. */
export const WARD_DOORS: WardDoorSpot[] = [
  { side: -1, z: -13.3, room: '201' }, { side: 1, z: -12.6, room: '202' }, { side: 1, z: -17.8, room: '204' }, { side: -1, z: -22.5, room: '205' }, { side: 1, z: -22.5, room: '206' },
];
export const RECESS = { side: -1 as const, z0: -16.6, z1: -19.15, depth: 0.3 };
export const DOOR = { width: 1.05, height: 2.12, frame: 0.08, recess: 0.08 } as const;
export const WING = { width: 1.92, height: 2.26, sill: 0.018, z: -27.9 } as const;

export const BENCH_A: V3 = [-3.05, FLOOR, -6.2], BENCH_B: V3 = [-1.52, FLOOR, -10.8], BENCH = { length: 1.78, depth: 0.6, seat: 0.44 } as const;
export const FATHER: V3 = [-1.45, FLOOR, -10.8];
export const DRIP_STANDS: V3[] = [[1.55, FLOOR, -11.6], [-1.45, FLOOR, -19.45]];
export const GURNEY = { at: [-1.62, FLOOR, -17.9] as V3, yaw: 0.04, length: 2.02, width: 0.7 };
export const MONITOR: V3 = [1.96, 1.52, -14.2];
export const COUNTER = { x0: 2.25, x1: 3.55, z0: -4.8, z1: -7.8, height: 1.08, low: 0.78, split: -5.55, depth: 0.62 } as const;
export const AMBULANCE_AT = { x: 5.8, z: 5.8, yaw: -0.22, length: 4.6, width: 1.9 };
export const COLUMNS: Array<[number, number]> = [[-4.75, 1.5], [4.75, 1.5]];
export const BOLLARDS_AT: Array<[number, number]> = [[-5.5, 2.85], [-4.6, 2.85], [3.3, 2.85], [2.4, 2.85]];
/** Lit name board over the porch: front face at `z`, middle at `y`. */
export const SIGN_BOX = { w: 6.4, h: 1.4, y: 4.86, z: 4.72, depth: 0.2 } as const;
export const STREET_LAMPS: Array<{ x: number; z: number; arm: -1 | 1 }> = [{ x: -7.4, z: 7.2, arm: 1 }, { x: 9.6, z: 8.4, arm: -1 }];
/** 1 in 12 slope: 0.16 m of rise over 1.92 m. */
/** Ready-made props (config/imported_models.json); `w` and `d` are the footprint before turning. */
export const HOSPITAL_PROPS: Array<{ id: string; model: ModelName; x: number; y: number; z: number; yaw: number; w: number; d: number; lift?: number }> = [
  { id: 'WheelchairLobby', model: 'wheelchair', x: -3.2, y: FLOOR, z: -4.3, yaw: 1.35, w: 0.83, d: 1.1 },
  { id: 'WheelchairWard', model: 'wheelchair', x: 1.62, y: FLOOR, z: -20.6, yaw: 0.06, w: 0.83, d: 1.1 },
  { id: 'FloorSign', model: 'floorSign', x: 1.75, y: FLOOR, z: -2.35, yaw: 0.35, w: 0.3, d: 0.36 },
  { id: 'CounterPlant', model: 'pottedPlant', x: 2.62, y: FLOOR + COUNTER.height, z: -7.45, yaw: 0.4, w: 0.17, d: 0.17, lift: COUNTER.height },
];
export const HOSPITAL_MODELS = Array.from(new Set(HOSPITAL_PROPS.map((p) => p.model)));
export const RAMP = { x0: -4.2, x1: -1.8, z0: Z.kerb, z1: Z.kerb + FLOOR * 12 } as const;
export const BIN: V3 = [-3.45, FLOOR, -7.5];

export const NURSE_SPEED = 1.32;
/** The nurse sets off through the lobby, passes the waiting father at 1.9 m, stays ahead of the camera and is still short of the doors at the end. */
export const nurseAt = (time: number): V3 => [0.42, FLOOR, -4.5 - NURSE_SPEED * nurseWalk(time)];
/** Longer shots only: she stops 1.7 m before the doors and waits there with her chart. The stop falls where one foot passes the other, the moment of a step nearest to standing. */
const NURSE_STOP = 16.469, NURSE_BRAKE = 0.7, NURSE_SETTLE = 0.55, NURSE_STANDS = NURSE_STOP + NURSE_BRAKE / 2 - 0.25;
export const nurseWaits = (time: number) => time >= NURSE_STANDS;
/** Her last step comes down and her weight evens out over half a second, 0..1. */
export const nurseSettles = (time: number) => Math.min(1, Math.max(0, (time - NURSE_STANDS) / NURSE_SETTLE));
/** Seconds of steady walking done so far; her steps follow this clock. */
export const nurseWalk = (time: number) => { const x = Math.min(NURSE_BRAKE, time - NURSE_STOP + NURSE_BRAKE / 2); return x <= 0 ? time : NURSE_STOP - NURSE_BRAKE / 2 + x - (x * x) / (2 * NURSE_BRAKE); };

/** Ground rectangles for the collision audit. */
const rect = (id: string, group: Box['group'], x: number, z: number, w: number, d: number, yaw = 0): Box => ({ id, group, x, z, w, d, yaw });
export const HOSPITAL_BOXES: Box[] = [
  rect('BenchA', 'prop', BENCH_A[0], BENCH_A[2], BENCH.depth, BENCH.length), rect('BenchB', 'prop', BENCH_B[0], BENCH_B[2], BENCH.depth, BENCH.length),
  ...DRIP_STANDS.map((p, i) => rect(`DripStand${i + 1}`, 'fixed', p[0], p[2], 0.56, 0.56)), rect('Gurney', 'prop', GURNEY.at[0], GURNEY.at[2], GURNEY.width + 0.06, GURNEY.length, GURNEY.yaw),
  rect('CounterMain', 'prop', COUNTER.x0 + COUNTER.depth / 2, (COUNTER.split + COUNTER.z1) / 2, COUNTER.depth, COUNTER.split - COUNTER.z1), rect('Bin', 'prop', BIN[0], BIN[2], 0.28, 0.28),
  rect('Ambulance', 'parked', AMBULANCE_AT.x, AMBULANCE_AT.z, AMBULANCE_AT.width, AMBULANCE_AT.length, AMBULANCE_AT.yaw),
  ...COLUMNS.map(([x, z], i) => rect(`Column${i}`, 'fixed', x, z, 0.54, 0.54)), ...BOLLARDS_AT.map(([x, z], i) => rect(`Bollard${i}`, 'fixed', x, z, 0.18, 0.18)),
  ...STREET_LAMPS.map(({ x, z }, i) => rect(`StreetLamp${i}`, 'fixed', x, z, 0.34, 0.34)),
  ...HOSPITAL_PROPS.filter((p) => !p.lift).map((p) => rect(p.id, 'prop', p.x, p.z, p.w, p.d, p.yaw)),
  // Corridor walls up to the handrails, and the pilasters.
  rect('WallWest', 'wall', -HALF - 0.15, (Z.lobbyBack + Z.end) / 2, 0.3, Z.lobbyBack - Z.end), rect('WallEast', 'wall', HALF + 0.15, (Z.lobbyBack + Z.end) / 2, 0.3, Z.lobbyBack - Z.end),
  ...PILASTERS_Z.flatMap((z) => [-1, 1].map((s) => rect(`Pilaster${z}${s}`, 'wall', s * (HALF - 0.08), z, 0.16, 0.28))), rect('WingDoors', 'wall', 0, Z.end, 3, 0.3),
];
export const AMBULANCE_WHEELS = { sedanLike: VEHICLE_SIZE.sedan.wheelR };

/** Opening move: past the wet forecourt, over the threshold, then a slow push down the corridor. */
interface CameraKey { t: number; eye: V3; at: V3; lens: number }
export const CAMERA_KEYS: CameraKey[] = [
  { t: 0, eye: [0.9, 1.15, 14.2], at: [2.1, 1.95, -1], lens: 35 },
  { t: 3.5, eye: [0.25, 1.32, 4.9], at: [0.3, 1.75, -9], lens: 35 },
  { t: 6.5, eye: [-0.05, 1.34, -4.1], at: [-0.25, 1.5, -20], lens: 40 },
  { t: 12, eye: [-0.12, 1.28, -12.9], at: [0, 1.42, -28], lens: 50 },
];
/** Upright frames start square to the porch, looking higher, so the whole lit sign clears the phone's top bar. */
export const CAMERA_KEYS_PORTRAIT: CameraKey[] = [{ t: 0, eye: [0.17, 1.15, 14.2], at: [0.32, 2.9, -1], lens: 35 }, { t: 3.5, eye: [0.05, 1.32, 4.9], at: [0.1, 1.85, -9], lens: 35 }, ...CAMERA_KEYS.slice(2)];
/** Seconds of the walk itself. */
export const HOSPITAL_WALK_SEC = CAMERA_KEYS[CAMERA_KEYS.length - 1].t;
/** The path for a shot of `durationSec`. Past the walk the camera does not stop: it slows down and keeps creeping towards the doors. `lens` holds one focal length. */
export const hospitalKeys = (portrait: boolean, durationSec = HOSPITAL_WALK_SEC, lens?: number): CameraKey[] => {
  const walk = portrait ? CAMERA_KEYS_PORTRAIT : CAMERA_KEYS, end = walk[walk.length - 1], extra = durationSec - end.t;
  const keys = extra > 0.05 ? [...walk, { t: durationSec, eye: [end.eye[0], end.eye[1], end.eye[2] - Math.min(4.2, 0.16 * extra)] as V3, at: end.at, lens: end.lens + Math.min(5, 0.2 * extra) }] : walk;
  return lens ? keys.map((k) => ({ ...k, lens })) : keys;
};
/** Smooth pass through every key at its own time, starting and ending at rest (Hermite, no overshoot). */
export const hospitalCamera = (time: number, keys: CameraKey[] = CAMERA_KEYS) => {
  const last = keys.length - 1, t = Math.min(keys[last].t, Math.max(0, time));
  let i = 0;
  while (i < last - 1 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], h = b.t - a.t, u = (t - a.t) / h, flat = (k: CameraKey) => [...k.eye, ...k.at, k.lens];
  const slope = (n: number, c: number) => {
    if (n === 0 || n === last) return 0;
    const d0 = (flat(keys[n])[c] - flat(keys[n - 1])[c]) / (keys[n].t - keys[n - 1].t), d1 = (flat(keys[n + 1])[c] - flat(keys[n])[c]) / (keys[n + 1].t - keys[n].t);
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  };
  const A = flat(a), B = flat(b), u2 = u * u, u3 = u2 * u, v = A.map((p, c) => (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * slope(i, c) + (3 * u2 - 2 * u3) * B[c] + (u3 - u2) * h * slope(i + 1, c));
  // The operator breathes: never more than 0.008 rad.
  const yaw = 0.0032 * Math.sin(time * 0.73) + 0.0014 * Math.sin(time * 1.87 + 1), pitch = 0.0026 * Math.sin(time * 0.91 + 0.6) + 0.001 * Math.sin(time * 2.3), reach = Math.hypot(v[3] - v[0], v[5] - v[2]);
  return { eye: [v[0], v[1], v[2]] as V3, at: [v[3] + yaw * reach, v[4] + pitch * reach, v[5]] as V3, lens: v[6] };
};
