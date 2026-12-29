import { getGroundElevation, VEHICLE_SIZE, type VehicleKind } from './worldLayout';

/** How a vehicle sits on the cambered road: every wheel touches the surface under it. */
export const settle = (kind: VehicleKind, x: number, z: number, yaw: number) => {
  const { front, rear, track } = VEHICLE_SIZE[kind], c = Math.cos(yaw), s = Math.sin(yaw), at = (dx: number, dz: number) => getGroundElevation(x + dx * c + dz * s, z - dx * s + dz * c);
  const single = kind === 'auto' || track === 0, yF = single ? at(0, front) : (at(-track, front) + at(track, front)) / 2, yR = track === 0 ? at(0, rear) : (at(-track, rear) + at(track, rear)) / 2;
  const pitch = -Math.atan2(yF - yR, front - rear), tilt = track === 0 ? 0 : Math.atan2(((at(track, rear) - at(-track, rear)) + (single ? at(track, rear) - at(-track, rear) : at(track, front) - at(-track, front))) / 2, 2 * track);
  return { y: yR + ((yF - yR) * -rear) / (front - rear), pitch, roll: tilt };
};

export interface Mover {
  id: string; kind: VehicleKind;
  from: [x: number, z: number]; to: [x: number, z: number];
  speed: number;
  /** Metres already driven at t = 0. */
  start: number;
  body?: string; plate: string;
}
/** Every loop takes the same time, so vehicles that clear each other once clear each other for ever. */
export const LOOP_SEC = 24;
const lane = (m: Omit<Mover, 'to'> & { dir: [number, number] }): Mover => ({ ...m, to: [m.from[0] + m.dir[0] * m.speed * LOOP_SEC, m.from[1] + m.dir[1] * m.speed * LOOP_SEC] });
/** Keep left, as in India: north-bound on the west half, south-bound on the east half. */
export const MOVERS: Mover[] = [
  lane({ id: 'MovingAuto', kind: 'auto', from: [-1.5, 36], dir: [0, -1], speed: 5.4, start: 28, plate: 'AX 7093' }),
  lane({ id: 'MovingScooter', kind: 'scooter', from: [1.68, -96], dir: [0, 1], speed: 6.2, start: 52, body: '#8c2f28', plate: 'SC 3368' }),
  lane({ id: 'MovingSedan', kind: 'ambassador', from: [-57.6, -33.9], dir: [1, 0], speed: 4.8, start: 41.6, plate: 'CB 4471' }),
  lane({ id: 'MovingCoach', kind: 'coach', from: [57.6, -30.0], dir: [-1, 0], speed: 4.8, start: 8, plate: 'CH 7710' }),
];
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Position, heading, wheel turn and tilt of a moving vehicle, straight from the time. */
export const moverAt = (m: Mover, time: number) => {
  const length = Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]), s = mod(m.start + m.speed * time, length), dx = (m.to[0] - m.from[0]) / length, dz = (m.to[1] - m.from[1]) / length;
  // The scooter weaves a hand's width within its lane and leans with it.
  const weave = m.kind === 'scooter' ? 0.11 : 0, w = (2 * Math.PI) / (length / 5), side = weave * Math.sin(s * w), slope = weave * w * Math.cos(s * w), bend = -weave * w * w * Math.sin(s * w);
  const x = m.from[0] + dx * s + dz * side, z = m.from[1] + dz * s - dx * side, hx = dx + dz * slope, hz = dz - dx * slope, yaw = Math.atan2(hx, hz), rest = settle(m.kind, x, z, yaw);
  const { front, rear, wheelR } = VEHICLE_SIZE[m.kind];
  return { x, z, yaw, s, wheelAngle: s / wheelR, steer: Math.atan((front - rear) * bend), lean: m.kind === 'scooter' ? Math.atan((m.speed * m.speed * bend) / 9.81) : 0, ...rest, pitch: rest.pitch * 0.92 };
};
