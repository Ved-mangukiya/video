import { FIXED, type Box } from '../surat/world/collisionAudit';
import { MOVERS, moverAt } from '../surat/world/traffic';
import { getGroundElevation, getRoadElevation, HERO_PLOTS, KIOSKS, LAMP_HEIGHT, LAMP_POLES, LANE_PARKED, PARKED, PLINTH_Y, PLOTS, PSC_HEIGHT, PSC_POLES, TREES, VEHICLE_SIZE } from '../surat/world/worldLayout';
import type { CameraPresetId } from './cameraRigs';
import { CEILING, COUNTER, FATHER, FLOOR, HALF, HOSPITAL_BOXES, LOBBY_HALF, nurseAt, Z } from './stages/hospital/layout';

/**
 * What a camera may not fly through. Footprints come from the collision lists the street and the hospital already
 * have; this file only adds how high each thing is. The rooms of stages 2 to 8 are not listed: the clip checker
 * measures their real meshes instead, so they cannot fall out of date.
 */
type P3 = [number, number, number];
export interface Solid extends Box { y0: number; y1: number; /** Seen through: stops the camera but not the view. */ clear?: boolean }
export interface Person { id: string; x: number; z: number; /** Head height above the ground. */ y0: number; y1: number }
export type BoundScene = 'hospital' | 'street';

const between = (id: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, clear = false): Solid => ({ id, group: 'wall', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0), d: Math.abs(z1 - z0), yaw: 0, y0, y1, clear });
const tall = (b: Box, y0: number, y1: number, clear = false): Solid => ({ ...b, y0, y1, clear });

// ---- Hospital ------------------------------------------------------------------------------------
/** Tops of the things in HOSPITAL_BOXES; anything not named reaches the ceiling. */
const HOSPITAL_TOP: Array<[RegExp, number]> = [[/^Bench/, FLOOR + 0.9], [/^DripStand/, FLOOR + 2], [/^Gurney/, FLOOR + 1.15], [/^Counter/, FLOOR + COUNTER.height], [/^Bin/, FLOOR + 0.6], [/^Ambulance/, 2.65], [/^Bollard/, 1], [/^Wheelchair/, FLOOR + 1], [/^FloorSign/, FLOOR + 0.7]];
const CANOPY_Y = 3.6;
export const HOSPITAL_SOLIDS: Solid[] = [
  ...HOSPITAL_BOXES.map((b) => tall(b, 0, HOSPITAL_TOP.find(([re]) => re.test(b.id))?.[1] ?? 3.6, /^DripStand/.test(b.id))),
  ...[-1, 1].flatMap((s) => [
    between(`LobbyWall${s}`, s * LOBBY_HALF, s * (LOBBY_HALF + 0.3), 0, 3.6, Z.lobbyFront, Z.lobbyBack),
    between(`LobbyReturn${s}`, s * HALF, s * (LOBBY_HALF + 0.3), 0, 3.6, Z.lobbyBack + 0.05, Z.lobbyBack - 0.2),
    between(`Facade${s}`, s * LOBBY_HALF, s * 14, 0, 9, Z.facade, Z.facade - 6),
    // The doors stand open between these two panes.
    between(`EntranceGlass${s}`, s * 2.1, s * LOBBY_HALF, 0, 3.6, Z.glass + 0.07, Z.glass - 0.07, true),
  ]),
  between('EntranceTransom', -LOBBY_HALF, LOBBY_HALF, FLOOR + 2.33, 3.65, Z.glass + 0.1, Z.glass - 0.1, true),
  between('LobbyHeader', -LOBBY_HALF, LOBBY_HALF, 2.9, 3.65, Z.lobbyFront + 0.12, Z.lobbyFront - 0.08),
  between('Canopy', -5.3, 5.3, CANOPY_Y, 4.1, Z.facade, Z.canopyFront),
  between('LobbyCeiling', -LOBBY_HALF, LOBBY_HALF, CEILING.lobby, 4, Z.lobbyFront, Z.lobbyBack),
  between('CorridorCeiling', -HALF, HALF, CEILING.corridor, 4, Z.lobbyBack, Z.drop),
  between('LowCeiling', -HALF, HALF, CEILING.low, 4, Z.drop, Z.end),
];
/** Pavement outside, the raised floor from the kerb inwards. */
export const hospitalFloor = (z: number) => (z < Z.kerb ? FLOOR : 0);

// ---- Street --------------------------------------------------------------------------------------
const VEHICLE_TOP = new Map([...PARKED, ...LANE_PARKED].map((v) => [v.id, VEHICLE_SIZE[v.kind].h]));
const PLOT_TOP = new Map([...HERO_PLOTS, ...PLOTS].map((p) => [p.id, p.floors * p.floorH + 1]));
const POLE_TOP = new Map([...PSC_POLES.map((p) => [p.id, PSC_HEIGHT] as const), ...LAMP_POLES.map((p) => [p.id, LAMP_HEIGHT] as const)]);
const streetTop = (b: Box) => VEHICLE_TOP.get(b.id) ?? PLOT_TOP.get(b.id) ?? POLE_TOP.get(b.id) ?? (b.id === 'Kiosks' ? KIOSKS.height : /^Tree/.test(b.id) ? 2.6 : /^Bollard|^Dustbin/.test(b.id) ? 1 : 2.6);
export const STREET_SOLIDS: Solid[] = [
  ...FIXED.map((b) => { const y = b.group === 'wall' ? 0 : getGroundElevation(b.x, b.z); return tall(b, y, y + streetTop(b)); }),
  // Leaves begin above the trunk: a camera may pass under a tree, not through it.
  ...TREES.map((t, i): Solid => ({ id: `Crown${i}`, group: 'fixed', x: t.x, z: t.z, w: 3.2 * t.scale, d: 3.2 * t.scale, yaw: 0, y0: 2.9, y1: 6.5 * t.scale, clear: true })),
  // Awnings and shop signs reach 1.25 m over the footpath along both hero fronts.
  ...HERO_PLOTS.filter((p) => p.shops).map((p): Solid => ({ id: `Awning${p.id}`, group: 'wall', x: p.x - Math.sign(p.x) * 0.63, z: p.z, w: 1.25, d: p.width, yaw: 0, y0: PLINTH_Y + 2.1, y1: PLINTH_Y + 3.4 })),
];

/** Vehicles driving at that moment; `time` is the time of the street, not of the shot. */
export const movingSolids = (scene: BoundScene, time: number): Solid[] => (scene === 'street' ? MOVERS.map((m) => { const p = moverAt(m, time), v = VEHICLE_SIZE[m.kind]; return { id: m.id, group: 'moving', x: p.x, z: p.z, yaw: p.yaw, w: v.w, d: v.l, y0: p.y, y1: p.y + v.h }; }) : []);

/** People the scene places by itself; the street's are read from the running scene by the checker. */
export const scenePeople = (scene: BoundScene, time: number): Person[] => {
  if (scene !== 'hospital') return [];
  const n = nurseAt(time);
  return [{ id: 'Nurse', x: n[0], z: n[2], y0: FLOOR, y1: FLOOR + 1.65 }, { id: 'WaitingFather', x: FATHER[0], z: FATHER[2], y0: FLOOR, y1: FLOOR + 1.35 }];
};

export const SCENE_SOLIDS: Record<BoundScene, Solid[]> = { hospital: HOSPITAL_SOLIDS, street: STREET_SOLIDS };
export const sceneFloor = (scene: BoundScene, x: number, z: number) => (scene === 'hospital' ? hospitalFloor(z) : getGroundElevation(x, z));

// ---- Geometry ------------------------------------------------------------------------------------
const local = (b: Box, x: number, z: number): [number, number] => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; };
/** Metres from a point to the outside of a solid; negative inside. */
export const solidDistance = (p: P3, b: Solid): number => {
  const [x, z] = local(b, p[0], p[2]), q = [Math.abs(x) - b.w / 2, Math.max(b.y0 - p[1], p[1] - b.y1), Math.abs(z) - b.d / 2], out = Math.hypot(...q.map((v) => Math.max(0, v)));
  return out > 0 ? out : Math.max(...q);
};
/** How far along the line a..b (0 to 1) it enters the solid; null when it misses. */
export const solidHit = (a: P3, b: P3, s: Solid): number | null => {
  const [ax, az] = local(s, a[0], a[2]), [bx, bz] = local(s, b[0], b[2]), from = [ax, a[1], az], to = [bx, b[1], bz], lo = [-s.w / 2, s.y0, -s.d / 2], hi = [s.w / 2, s.y1, s.d / 2];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = to[i] - from[i];
    if (Math.abs(d) < 1e-9) { if (from[i] < lo[i] || from[i] > hi[i]) return null; continue; }
    const u = (lo[i] - from[i]) / d, v = (hi[i] - from[i]) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : null;
};

// ---- Where the presets are filmed ----------------------------------------------------------------
/** Where the hero of a scene is, and how much room there is to film from. */
export interface Spot {
  anchor: P3; yaw: number;
  reachM?: number;
  follow?: { perSec: [number, number]; untilSec: number };
  /** Solids that are the subject, so they may fill the view. */
  subject?: string[];
  /** Metres round the hero that belong to the picture: a desk, a cradle, a rug. Nothing there counts as in the way. */
  clearM?: number;
}
const deg = (d: number) => (d * Math.PI) / 180;
interface SceneSpots { scene: string; main: Spot; other?: Partial<Record<CameraPresetId, Spot>> }
const room = (scene: string, x: number, z: number, front: number): SceneSpots => ({ scene, main: { anchor: [x, 0, z], yaw: 0, reachM: front - 0.35 - z, clearM: 1.3 } });
const PORTICO: Spot = { anchor: [0, FLOOR, Z.glass], yaw: 0 };
/** The tea seller looks across the road; the angles are the ones that miss the parked scooters, the pole and the traffic. */
const tea = (yawDeg: number): Spot => ({ anchor: [-7.32, 0.2, -6.7], yaw: deg(yawDeg), subject: ['TeaStall', 'AwningTapiChaiArcade'] });
const STREET_SPOTS: SceneSpots = {
  scene: 'street', main: tea(70),
  other: {
    'asphalt-skim-to-viewer': tea(75), 'oppenheimer-atmospheric-pullback': tea(60), 'whip-tilt-to-reveal': tea(35), 'golden-years-slow-push': tea(5),
    // Round the vegetable cart on the east footpath.
    'gentle-orbit': { anchor: [6.5, 0.19, -9], yaw: deg(-25) },
  },
};
/** Rooms are 8 m deep, so the wide end of a long move is shortened there; the lens stays the same. */
export const SCENE_SPOTS: Record<string, SceneSpots> = {
  'surat-street': STREET_SPOTS, 'surat-wet-rain': STREET_SPOTS,
  'life-stage-01': {
    // The nurse walks east of the middle, so a long hold on the doors stands a little to the west.
    scene: 'hospital', main: PORTICO,
    other: { 'hospital-corridor-push': { anchor: [0, FLOOR, -24], yaw: 0 }, 'hospital-door-hold': { anchor: [0, FLOOR, Z.end + 0.1], yaw: deg(-5), subject: ['WingDoors'] } },
  },
  'life-stage-02': room('stage-02', 0.3, -1.1, 4.4), 'life-stage-03': { scene: 'stage-03', main: { anchor: [-0.5, 0, -1.8], yaw: 0, clearM: 1.3 } }, 
  // Down the aisle when the camera starts low, so no desk stands in front of it.
  'life-stage-04': { ...room('stage-04', 0, -1.5, 4), other: { 'whip-tilt-to-reveal': room('stage-04', 0.95, -1.5, 4).main } },
  'life-stage-05': room('stage-05', 0, -2.1, 4.4), 'life-stage-06': room('stage-06', 0, -1.75, 4.4), 'life-stage-07': room('stage-07', 0, -1.88, 4.4), 
  // The old man crosses the room with his stick at 0.16 m/s and rests from 7.2 s; the camera goes with him, a little ahead of his face.
  'life-stage-08': { scene: 'stage-08', main: { ...room('stage-08', -0.45, -2.35, 4.4).main, follow: { perSec: [0.154, 0], untilSec: 7.7 } } },
};
export interface PresetPlace extends Spot { preset: CameraPresetId; scene: string }
/** Where to put a preset in a scene of the master timeline; null when that scene has no 3D place for one. */
export const placePreset = (preset: CameraPresetId, sceneType: string): PresetPlace | null => {
  const s = SCENE_SPOTS[sceneType];
  return s ? { preset, scene: s.scene, ...(s.other?.[preset] ?? s.main) } : null;
};

/** The scene each preset was made for, checked on every run in both formats. */
export const PRESET_HOMES: Record<CameraPresetId, { sceneType: string; durationSec: number }> = {
  'fighter-kinetic-opener': { sceneType: 'surat-street', durationSec: 5 },
  'asphalt-skim-to-viewer': { sceneType: 'surat-wet-rain', durationSec: 5 },
  'hospital-corridor-push': { sceneType: 'life-stage-01', durationSec: 7 },
  'hospital-door-hold': { sceneType: 'life-stage-01', durationSec: 6 },
  'oppenheimer-atmospheric-pullback': { sceneType: 'surat-street', durationSec: 8 },
  'whip-tilt-to-reveal': { sceneType: 'life-stage-01', durationSec: 3 },
  'gentle-orbit': { sceneType: 'surat-street', durationSec: 8 },
  'golden-years-slow-push': { sceneType: 'life-stage-08', durationSec: 8 },
};
