import * as THREE from 'three';
import { caneTipAt, footShape, footAt, instepDepth, gaitOf, isWalking, pelvisMotion, stridePeriod, travelAt, type FootPose, type FootShape, type WalkSpec } from '../characters/gait';
import { clasp, closeOn, fingerFrames, handFacing, handPills, handRig, handDepth, palmRoom, relaxed, type Curl, type HandRig } from '../characters/grasp';
import { align, axisQ, boxDistance, clamp, fract, mix, pillDistance, smooth, swivelPole, twoBone, V, X, Y, Z, type Pill } from '../characters/ikSolver';
import { BONE, BONES, PARENTS, SKIN_INDEX, SKIN_WEIGHT, TIGHTS, vertexAt, type Person } from './humanMesh';

export { stridePeriod } from '../characters/gait';

/** Where something held in the hand sits, in the figure's own space. */
export interface Placed { p: THREE.Vector3; q: THREE.Quaternion }
export type PropName = 'glass' | 'pen' | 'stamp' | 'clipboard' | 'cane';
/** World-space delta rotation and posed joint for every bone; a pure function of its inputs. */
export interface SolvedPose {
  rot: THREE.Quaternion[];
  joint: THREE.Vector3[];
  tail: THREE.Vector3[];
  props: Partial<Record<PropName, Placed>>;
  feet: { L: FootPose; R: FootPose } | null;
}

export type HumanAction =
  | 'stand' | 'walk' | 'cane-walk' | 'sit' | 'study' | 'chai-sip' | 'conversation' | 'lie' | 'crawl' | 'clipboard' | 'wait'
  | 'anxious-pace' | 'bench-wait' | 'clipboard-walk' | 'calm-walk' | 'serene-rest';

export interface PoseInput {
  action: HumanAction;
  time: number;
  phase?: number;
  /** Moments, in seconds, when a sound or a flicker makes a waiting person look up. Without them they look up on their own rhythm. */
  cues?: readonly number[];
  /** Metres per second along +Z while walking; feet stay locked to the ground at this speed. */
  speed?: number;
  /** Forward stoop of the back in radians. */
  stoop?: number;
  /** Seat height in metres for seated actions; mattress height for lying ones. */
  seat?: number;
  /** How far a soft seat gives way under the body, in metres. */
  cushion?: number;
  /** Profile of the footwear, filled in by the body builder. */
  outline?: FootShape;
  /** Desk height in metres for the study action. */
  desk?: number;
  /** What the writing hand holds at a desk. */
  tool?: 'pen' | 'stamp';
  /** How far relaxed arms hang from the body in radians; wide skirts need more. */
  armOut?: number;
  /** Extra head turn [pitch, yaw, roll]. */
  look?: [number, number, number];
  /** Overrides for the wrists in character space. */
  handL?: [number, number, number];
  handR?: [number, number, number];
  /** How far the fingers close, 0 flat .. 1 fist, and a turn of the hand at the wrist [bend, twist, side]. */
  gripL?: number; gripR?: number;
  wristL?: [number, number, number]; wristR?: [number, number, number];
  /** Where the ball of a seated foot rests (sideways, height of the floor, forward), for footboards and pedals. */
  footL?: [number, number, number];
  footR?: [number, number, number];
  /** Thickness of the shoe sole below y = 0. */
  sole?: number;
  /** Cloth lying on the thighs, which hands and elbows rest on. */
  lap?: number;
  /** The action this one takes over from, the moment it was left at, and how far the change has come, 0..1. */
  settle?: { from: HumanAction; time: number; mix: number };
}

export const hash = (n: number) => fract(Math.sin(n * 127.1 + 11.7) * 43758.5453);
const DEG = Math.PI / 180;

export const legLength = (p: Person) => {
  const h = (b: string) => V().fromArray(p.heads, BONE[b] * 3);
  return h('upperleg01.L').distanceTo(h('lowerleg01.L')) + h('lowerleg01.L').distanceTo(h('foot.L'));
};

const hips = new Map<string, number>();
/** Half the width of the body where relaxed hands hang. */
const hipHalf = (p: Person) => {
  let w = hips.get(p.name);
  if (w === undefined) { w = 0; const y = p.heads[BONE['upperleg01.L'] * 3 + 1]; for (let v = 0; v < p.rest.length / 3; v++) { const b = SKIN_INDEX[v * 4]; if ((b === BONE.root || b === BONE['upperleg01.L']) && Math.abs(p.rest[v * 3 + 1] - y) < 0.09 * (p.height / 1.75)) w = Math.max(w, p.rest[v * 3]); } hips.set(p.name, w); }
  return w;
};
export const isSeated = (action: HumanAction) => action === 'sit' || action === 'study' || action === 'bench-wait' || action === 'serene-rest';
const speedOf = (input: PoseInput) => input.speed ?? gaitOf(input.action).ref;
const walkSpec = (person: Person, input: PoseInput): WalkSpec => ({ person, action: input.action, speed: speedOf(input), phase: input.phase ?? 0, sole: input.sole ?? 0, outline: input.outline, width: 0.052 * (person.height / 1.75), toeOut: (input.action === 'cane-walk' ? 8 : 6.5) * DEG });

/** Calm people breathe about every four seconds; worried ones faster and high in the chest; resting ones slowly. */
const rhythm = (action: HumanAction) =>
  action === 'bench-wait' || action === 'anxious-pace' ? { breath: 0.38, blink: 2.6, chest: 0.5, shoulder: 0.1, tense: 0.085 }
    : action === 'serene-rest' || action === 'lie' ? { breath: 0.18, blink: 4.4, chest: 1.5, shoulder: 0.02, tense: 0 }
      : { breath: 0.25, blink: 4, chest: 1, shoulder: 0.03, tense: 0 };

/** 0 open, 1 closed. Quick to close, slower to open, now and then twice in a row. */
export const blinkAt = (time: number, seed: number, every: number) => {
  const lid = (t: number) => (t < 0 || t > 0.292 ? 0 : t < 0.083 ? t / 0.083 : t < 0.125 ? 1 : 1 - smooth((t - 0.125) / 0.167));
  let c = 0;
  for (let n = Math.floor(time / every) - 1; n <= time / every; n++) {
    const t = time - (n + 0.22 * hash(n * 3.1 + seed)) * every;
    c = Math.max(c, lid(t), hash(n * 5.7 + seed) < 0.12 ? lid(t - 0.38) : 0);
  }
  return c;
};

/** Vertices that touch a seat or a mattress. */
const TOUCH = Array.from(new Set(TIGHTS)).filter((v) => /^(root|spine|upperleg)/.test(BONES[SKIN_INDEX[v * 4]]));
const touchIndex = new Uint8Array(TOUCH.length * 4), touchWeight = new Uint8Array(TOUCH.length * 4);
TOUCH.forEach((v, i) => { for (let j = 0; j < 4; j++) { touchIndex[i * 4 + j] = SKIN_INDEX[v * 4 + j]; touchWeight[i * 4 + j] = SKIN_WEIGHT[v * 4 + j]; } });
const lowest = (person: Person, pose: SolvedPose) => {
  const rest = new Float32Array(TOUCH.length * 3), out = new Float32Array(rest.length);
  TOUCH.forEach((v, i) => { for (let a = 0; a < 3; a++) rest[i * 3 + a] = person.rest[v * 3 + a]; });
  skin(person, pose, rest, out, touchIndex, touchWeight);
  const y = Array.from({ length: TOUCH.length }, (_, i) => out[i * 3 + 1]).sort((a, b) => a - b);
  return y[Math.floor(y.length * 0.012)];
};
/** Flesh under a sitting person spreads out: the lowest point settles this far into the seat plane before it is flattened. */
export const SIT_SPREAD = 0.012;
/** Trouser cloth between skin and seat. */
export const SEAT_CLOTH = 0.008;

const hipHeights = new Map<string, number>();
/** Height of the hip joints that brings body and seat together exactly, measured on the posed mesh. */
const settledHip = (person: Person, input: PoseInput): number => {
  const plane = (input.seat ?? 0.45) - (input.cushion ?? 0), key = [person.name, input.action, plane, input.stoop, input.footL, input.footR, input.sole].join('|');
  let h = hipHeights.get(key);
  if (h === undefined) {
    h = plane + 0.085 * (person.height / 1.75);
    for (let i = 0; i < 3; i++) h += plane + SEAT_CLOTH - SIT_SPREAD - lowest(person, solvePose(person, { ...input, time: 0, look: undefined }, h));
    hipHeights.set(key, h);
  }
  return h;
};

/** Average height of the walking pelvis: as high as the legs allow over a whole cycle. */
const rideHeights = new Map<string, number>();
const rideHeight = (person: Person, w: WalkSpec, reach: number) => {
  const key = [person.name, w.action, w.speed, w.sole, w.outline?.heel, w.outline?.toes.length].join('|');
  let h = rideHeights.get(key);
  if (h !== undefined) return h;
  h = 9;
  const T = stridePeriod(person, w.speed, w.action), k = person.height / 1.75, hip = V().fromArray(person.heads, BONE['upperleg01.L'] * 3), amount = strideAmount(w);
  // Pacing changes speed; it is measured on its fastest stretch.
  const from = w.action === 'anxious-pace' ? 1.6 : 0;
  for (let i = 0; i < 48; i++) {
    const t = from + (i / 48) * T, m = pelvisMotion(t / T + w.phase / (2 * Math.PI), k, amount);
    for (const s of ['L', 'R'] as const) {
      const f = footAt(w, s, t), sgn = s === 'L' ? 1 : -1, x = m.sway + sgn * hip.x, z = hip.z - sgn * hip.x * m.yaw;
      h = Math.min(h, f.y + Math.sqrt(Math.max(0.01, reach * reach - (f.x - x) ** 2 - (f.z - z) ** 2)) - sgn * hip.x * m.list - m.bob);
    }
  }
  rideHeights.set(key, h);
  return h;
};
/** How far the outside of the thigh stands off the line from hip to knee. */
const thighSides = new Map<Person, number>();
const thighSide = (p: Person) => {
  let r = thighSides.get(p);
  if (r === undefined) {
    r = 0; const a = V().fromArray(p.heads, BONE['upperleg01.L'] * 3), d = V().fromArray(p.heads, BONE['lowerleg01.L'] * 3).sub(a), l = d.length(), o = V(); d.divideScalar(l);
    for (const v of new Set(TIGHTS)) if (p.rest[v * 3] > a.x && /^upperleg0\d\.L$/.test(BONES[SKIN_INDEX[v * 4]])) { o.fromArray(p.rest, v * 3).sub(a); const t = o.dot(d); o.addScaledVector(d, -t); if (t > 0.12 * l && t < 0.75 * l && Math.abs(o.z) < 0.5 * o.x) r = Math.max(r, o.length()); }
    thighSides.set(p, r);
  }
  return r;
};
const strideAmount = (w: WalkSpec) => clamp(Math.sqrt(w.speed / gaitOf(w.action).ref), 0.3, 1.1) * (w.action === 'cane-walk' ? 0.8 : 1);

/** Things in the hand, in the hand's rest space: the middle of the object and how the fingers close on it. */
export const HELD = { glass: { r: 0.0255, half: 0.039 }, stamp: { r: 0.0125, half: 0.034 }, cane: { r: 0.0105, half: 0.055 }, pen: { r: 0.0038 }, board: { x: 0.1125, y: 0.1575, z: 0.003 } } as const;
/** The handle of a stick points a little outwards, in line with the forearm. */
export const CANE_TURN = 0.6;
const grips = new Map<string, { at: THREE.Vector3; end: THREE.Vector3; curl: Curl }>();
const rodGrip = (rig: HandRig, person: Person, what: 'glass' | 'stamp' | 'cane') => {
  const key = person.name + rig.side + what;
  let g = grips.get(key);
  if (!g) {
    const { r, half } = HELD[what], k = rig.k;
    const at = rig.wrist.clone().addScaledVector(rig.dir, (what === 'glass' ? 0.093 : 0.088) * k).addScaledVector(rig.palm, 0.0135 * k + r + 0.0015).addScaledVector(rig.across, what === 'cane' ? 0 : 0.004);
    const pill: Pill = { a: at.clone().addScaledVector(rig.across, -half), b: at.clone().addScaledVector(rig.across, half), r };
    const oppose = what === 'cane' ? 0.5 : 0.7, room = palmRoom(rig, (p) => pillDistance(p, pill), rig.palm, { oppose });
    for (const p of [at, pill.a, pill.b]) p.addScaledVector(rig.palm, room);
    g = { at, end: pill.a, curl: closeOn(rig, (p) => pillDistance(p, pill), { gap: 0.001, start: 0.05, oppose }) };
    grips.set(key, g);
  }
  return g;
};
/** Writing grip: the pen lies in the fork of the thumb, held by the thumb, index and middle finger. */
const penGrip = (rig: HandRig, person: Person) => {
  const key = person.name + rig.side + 'pen';
  let g = grips.get(key);
  if (!g) {
    const k = rig.k, r = HELD.pen.r, index = [0.72, 0.62, 0.3], { at } = fingerFrames(rig, 1, index, 0);
    const pad = at[3].clone().lerp(at[2], 0.25).addScaledVector(rig.palm, rig.fingers[1].radius[2] + r + 0.0028).addScaledVector(rig.dir, -0.004 * k);
    const fork = rig.fingers[1].joints[0].clone().lerp(rig.fingers[0].joints[1], 0.42).addScaledVector(rig.across, -0.012 * k).addScaledVector(rig.palm, 0.004 * k);
    const line = pad.clone().sub(fork).normalize(), nib = pad.clone().addScaledVector(line, 0.032 * k), top = nib.clone().addScaledVector(line, -0.142), pill: Pill = { a: nib, b: top, r };
    const near = (p: THREE.Vector3) => pillDistance(p, pill), curl = closeOn(rig, near, { gap: 0.0008, start: 0.1, oppose: 0.8, only: [0, 2] });
    curl.bend[1] = index;
    curl.bend[3] = curl.bend[2].map((a) => a + 0.03); curl.bend[4] = curl.bend[2].map((a) => a + 0.06);
    g = { at: nib, end: top, curl };
    grips.set(key, g);
  }
  return g;
};
/** A board between the thumb in front and four flat fingers behind. */
const boardGrip = (rig: HandRig, person: Person) => {
  const key = person.name + rig.side + 'board';
  let g = grips.get(key);
  if (!g) {
    const { x, y, z } = HELD.board, k = rig.k, at = rig.wrist.clone().addScaledVector(rig.dir, 0.083 * k + x).addScaledVector(rig.palm, 0.0185 * k + z).addScaledVector(rig.across, 0.03);
    const half = V(x, y, z), rel = V(), near = (p: THREE.Vector3) => { rel.copy(p).sub(at); return boxDistance(V(rel.dot(rig.dir), rel.dot(rig.across), rel.dot(rig.palm)), half); };
    at.addScaledVector(rig.palm, palmRoom(rig, near, rig.palm, { start: 0, fingers: [1, 2, 3, 4] }));
    const curl = closeOn(rig, near, { gap: 0.0035, start: 0, oppose: 0.1, only: [1, 2, 3, 4], limit: 0.5 });
    // The thumb comes over the edge: swing it in front first, then press down.
    let best = 9;
    for (let o = 0.2; o <= 1.5; o += 0.1) for (let b = -0.5; b <= 0.7; b += 0.1) for (let c = -0.2; c <= 0.8; c += 0.2) {
      const { at: j } = fingerFrames(rig, 0, [b, c, c * 0.7], o), tip = j[3].clone().sub(at);
      let gap = 9;
      for (let s = 0; s < 3; s++) for (let i = 0; i <= 6; i++) gap = Math.min(gap, near(j[s].clone().lerp(j[s + 1], i / 6)) - rig.fingers[0].radius[s]);
      const front = tip.dot(rig.palm), over = tip.dot(rig.dir) + x, cost = (gap < 0.0025 ? 2 + (0.0025 - gap) * 400 : gap * 8) + Math.abs(front - z - rig.fingers[0].radius[2]) * 30 + Math.max(0, 0.012 - over) * 30;
      if (cost < best) { best = cost; curl.bend[0] = [b, c, c * 0.7]; curl.oppose = o; }
    }
    g = { at, end: at, curl };
    grips.set(key, g);
  }
  return g;
};

/** Joint positions and rotations at a moment. `hipY` is only used while the seat height is being measured. */
export const solvePose = (person: Person, input: PoseInput, hipY?: number): SolvedPose => {
  const { action, time, phase = 0, stoop = 0, sole = 0 } = input, lap = input.lap ?? 0;
  const rest = BONES.map((_, i) => V().fromArray(person.heads, i * 3));
  const restTail = BONES.map((_, i) => V().fromArray(person.tails, i * 3));
  const rot = BONES.map(() => new THREE.Quaternion());
  const joint = rest.map((v) => v.clone());
  const props: SolvedPose['props'] = {};
  const at = (b: string) => BONE[b];
  const place = (b: number) => {
    const p = PARENTS[b];
    joint[b].copy(rest[b]).sub(rest[p]).applyQuaternion(rot[p]).add(joint[p]);
  };
  const setFK = (b: string, q: THREE.Quaternion) => { const i = at(b); place(i); rot[i].copy(q); };
  const seg = (a: string, b: string) => rest[at(a)].distanceTo(rest[at(b)]);

  const walking = isWalking(action), seated = isSeated(action), lying = action === 'lie', crawling = action === 'crawl', desk = action === 'study', clasped = action === 'bench-wait' || action === 'anxious-pace';
  const k = person.height / 1.75, walk = walkSpec(person, input), T = stridePeriod(person, walk.speed, action), turns = time / T + phase / (2 * Math.PI), cycle = fract(turns);
  const L1 = seg('upperleg01.L', 'lowerleg01.L'), L2 = seg('lowerleg01.L', 'foot.L'), A = seg('upperarm01.L', 'lowerarm01.L'), B = seg('lowerarm01.L', 'wrist.L');
  const beatOf = rhythm(action), breath = Math.sin(time * beatOf.breath * 2 * Math.PI + phase), favour = hash(phase * 3.7 + person.height) > 0.5 ? 1 : -1;
  const still = !walking && !seated && !lying && !crawling, shift = still ? favour * (0.72 + 0.28 * Math.sin(time * 0.37 + phase * 1.7)) : 0;
  const m = walking ? pelvisMotion(cycle, k, strideAmount(walk)) : { sway: 0, bob: 0, list: 0, yaw: 0 };
  const foot = footShape(person);

  // --- pelvis -------------------------------------------------------------
  const root = at('root'), hipRest = rest[at('upperleg01.L')], back = seated ? (action === 'serene-rest' ? -0.62 : desk ? 0.04 : action === 'bench-wait' ? 0.27 : -0.1) : stoop * 0.25;
  const pelvisQ = axisQ(Y, m.yaw).multiply(axisQ(Z, m.list + shift * 0.045)).multiply(axisQ(X, crawling ? 1.36 : back));
  rot[root].copy(pelvisQ);
  const hipOff = (s: 'L' | 'R') => rest[at('upperleg01.' + s)].clone().sub(rest[root]).applyQuaternion(pelvisQ);
  const feet = walking ? { L: footAt(walk, 'L', time), R: footAt(walk, 'R', time) } : null;
  joint[root].copy(rest[root]).add(V(m.sway + shift * 0.02 * k, 0, seated || lying ? 0 : -stoop * 0.1));
  const reach = (L1 + L2) * 0.992;

  // --- where the feet go ----------------------------------------------------
  const spread = action === 'serene-rest' ? 0.02 : 9 * DEG;
  const ankles = (['L', 'R'] as const).map((s) => {
    const sgn = s === 'L' ? 1 : -1;
    if (feet) { const f = feet[s]; return { at: V(f.x, f.y, f.z), yaw: f.yaw, pitch: f.pitch, toe: f.toeBend }; }
    const free = seated ? input[s === 'L' ? 'footL' : 'footR'] : undefined;
    if (free) return { at: V(free[0], free[1] + foot.ankleY, free[2] - foot.ballU), yaw: 0.12 * sgn, pitch: 0, toe: 0 };
    if (action === 'serene-rest') return { at: V(sgn * 0.075 * k, (input.seat ?? 0.45) - (input.cushion ?? 0) + 0.055 * k, hipRest.z + (L1 + L2) * 0.985), yaw: 0.1 * sgn, pitch: -1.25, toe: 0 };
    if (seated) return { at: V(sgn * (hipRest.x + Math.sin(spread) * L1), foot.ankleY, hipRest.z + L1 * 0.93 + (s === 'R' ? 0.05 : -0.015) * k), yaw: sgn * 0.16, pitch: 0, toe: 0 };
    if (lying) return { at: V(sgn * 0.07 * k, foot.ankleY, hipRest.z + 0.01), yaw: sgn * 0.3, pitch: 0.35, toe: 0 };
    // The free leg of a standing person rests a little forward and turned out, its knee soft.
    const bears = sgn === favour;
    return { at: V(sgn * (bears ? 0.06 : 0.095) * k, foot.ankleY, hipRest.z + (bears ? 0 : 0.055) * k), yaw: sgn * (bears ? 0.1 : 0.24), pitch: 0, toe: 0 };
  });
  if (seated) joint[root].y += (hipY ?? settledHip(person, input)) - joint[root].y - (hipOff('L').y + hipOff('R').y) / 2;
  else if (crawling) joint[root].y = L1 * 0.99 + 0.045 * k - hipOff('L').y;
  else {
    let room = 9;
    (['L', 'R'] as const).forEach((s, i) => { const h = hipOff(s).add(joint[root]), a = ankles[i].at; room = Math.min(room, a.y + Math.sqrt(Math.max(0.01, reach * reach - (a.x - h.x) ** 2 - (a.z - h.z) ** 2)) - h.y); });
    joint[root].y += walking ? Math.min(room, rideHeight(person, walk, reach) + m.bob - joint[root].y - (hipOff('L').y + hipOff('R').y) / 2) : room;
  }

  // --- spine, neck, head ----------------------------------------------------
  // Eyes and head drift slowly between fixation points instead of swinging like a pendulum.
  const gaze = (seed: number, ahead = 0) => { const beat = (time + ahead) * 0.42 + phase * 3.1, n = Math.floor(beat); return mix(hash(n + seed) - 0.5, hash(n + 1 + seed) - 0.5, smooth((beat - n) * 3.2)); };
  // A worried man looks up at the doors every few seconds and drops his head again.
  const glance = action === 'bench-wait' || action === 'anxious-pace' ? (t: number) => {
    const lift = (u: number) => smooth(u / 0.45) * (1 - smooth((u - 1.7) / 0.8));
    return input.cues ? input.cues.reduce((most, cue) => Math.max(most, lift(t - cue - 0.18)), 0) : lift(fract(t / 6.4 + phase * 0.17) * 6.4);
  } : () => 0;
  const chart = action === 'clipboard-walk' ? smooth(Math.sin(time * 1.15 + phase) * 2 - 0.4) : 0;
  const look = input.look ?? [0, 0, 0], base = desk ? 0.34 : action === 'chai-sip' ? 0.05 : action === 'clipboard' ? 0.3 : action === 'bench-wait' ? 0.2 : action === 'anxious-pace' ? 0.14 : action === 'serene-rest' ? -0.08 : 0.02 + 0.3 * chart;
  const sip = action === 'chai-sip' ? (() => { const u = fract(time / 6.5 + phase * 0.21); return smooth(u * 7) * (1 - smooth((u - 0.36) * 6)); })() : 0;
  const wide = walking ? 0.12 : 0.3;
  const facing = (ahead: number, eyes: number) => ({ yaw: look[1] + gaze(17, ahead) * wide * eyes, pitch: base * (1 - 0.75 * glance(time + ahead)) + look[0] + gaze(3, ahead) * 0.07 * eyes + 0.1 * sip + (action === 'calm-walk' ? 0.02 * Math.sin(turns * 4 * Math.PI) : 0) });
  const head = facing(0, 1), headQ = axisQ(Y, head.yaw + m.yaw * 0.1).multiply(axisQ(X, head.pitch)).multiply(axisQ(Z, look[2] + gaze(29) * 0.06 + shift * 0.02));
  const chain = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'];
  const trunk = (top: number) => {
    chain.forEach((b, i) => {
      const t = (i + 1) / chain.length, low = crawling ? 1.36 : back, rise = i > 1 ? -0.008 * breath * beatOf.chest : 0;
      setFK(b, axisQ(Y, m.yaw * (1 - 1.75 * t)).multiply(axisQ(Z, (m.list + shift * 0.045) * (1 - 1.3 * t))).multiply(axisQ(X, mix(low, top, t) + rise)));
    });
    const chestQ = rot[at('spine01')];
    ['neck01', 'neck02', 'neck03'].forEach((b, i) => setFK(b, chestQ.clone().slerp(headQ, [0.3, 0.6, 0.82][i])));
    setFK('head', headQ); setFK('jaw', headQ);
    (['L', 'R'] as const).forEach((s) => {
      const sgn = s === 'L' ? 1 : -1, cl = at('clavicle.' + s), sh = at('shoulder01.' + s);
      // Nobody carries both shoulders at the same height. Worry lifts them; so does breathing high in the chest.
      const raise = beatOf.shoulder * 0.5 * (breath + 1) + beatOf.tense + sgn * favour * (seated ? 0.02 : 0.05) * -1 - 0.035;
      place(cl); rot[cl].copy(chestQ).multiply(axisQ(Z, sgn * raise));
      place(sh); rot[sh].copy(rot[cl]).multiply(axisQ(Z, -sgn * 0.1));
      place(at('upperarm01.' + s));
    });
  };
  const upright = stoop + (desk ? 10 * DEG : action === 'serene-rest' ? -0.5 : seated ? 0.1 : crawling ? 1.62 : walking ? (action === 'clipboard-walk' ? 0.05 : 0.035) : 0.01);
  trunk(upright);

  // --- legs -----------------------------------------------------------------
  const knees: Record<'L' | 'R', THREE.Vector3> = { L: V(), R: V() };
  (['L', 'R'] as const).forEach((s, i) => {
    const sgn = s === 'L' ? 1 : -1;
    const [u1, u2, l1, l2, ft, toe] = ['upperleg01.', 'upperleg02.', 'lowerleg01.', 'lowerleg02.', 'foot.', 'toe3-1.'].map((b) => at(b + s));
    place(u1);
    const hip = joint[u1];
    let { at: ankle } = ankles[i], pole = V(sgn * (walking ? 0.08 : 0.12), 0, 1), footQ = axisQ(Y, ankles[i].yaw - sgn * foot.yaw).multiply(axisQ(X, ankles[i].pitch));
    if (seated) pole = V(sgn * Math.sin(spread) * 0.4, action === 'serene-rest' ? 1 : 0.75, 1);
    let bend: ReturnType<typeof twoBone>;
    if (crawling) {
      const step = 0.05 * k * Math.sin((time * 0.7 + (s === 'L' ? 0 : 0.5)) * 2 * Math.PI + phase), knee = V(hip.x * 1.1, 0.045 * k, hip.z - 0.02 * k + step).sub(hip).setLength(L1).add(hip);
      // The shin lies on the floor and the foot on its instep, toes pointing back.
      footQ = axisQ(X, 2.62); const rise = instepDepth(person, footQ) + 0.001;
      ankle = knee.clone(); ankle.x -= sgn * 0.01; ankle.y = rise; ankle.z -= Math.sqrt(L2 * L2 - (rise - knee.y) ** 2 - 1e-4);
      bend = { mid: knee, end: ankle, side: X.clone().multiplyScalar(-1) };
      pole = knee.clone().sub(hip.clone().lerp(ankle, 0.5));
    } else bend = twoBone(hip, ankle, L1, L2, pole.normalize());
    const { mid, end } = bend;
    knees[s].copy(mid);
    const sideRest = rest[ft].clone().sub(rest[u1]).cross(V(sgn * 0.12, 0, 1)).normalize(), sidePosed = end.clone().sub(hip).cross(pole).normalize();
    const thighQ = align(rest[l1].clone().sub(rest[u1]), sideRest, mid.clone().sub(hip), sidePosed), shinQ = align(rest[ft].clone().sub(rest[l1]), sideRest, end.clone().sub(mid), sidePosed);
    rot[u1].copy(thighQ); place(u2); rot[u2].copy(thighQ);
    joint[l1].copy(mid); rot[l1].copy(shinQ);
    place(l2); rot[l2].copy(shinQ);
    joint[ft].copy(end); rot[ft].copy(footQ);
    place(toe); rot[toe].copy(footQ.clone().multiply(axisQ(X, ankles[i].toe)));
  });

  // --- arms -----------------------------------------------------------------
  const chestQ = () => rot[at('spine01')], local = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(chestQ());
  const thigh = (s: 'L' | 'R', t: number) => joint[at('upperleg01.' + s)].clone().lerp(knees[s], t), thighR = (t: number) => mix(0.086, 0.062, t) * k + SEAT_CLOTH + lap;
  const thighUp = (s: 'L' | 'R') => { const d = knees[s].clone().sub(joint[at('upperleg01.' + s)]).normalize(); return Y.clone().addScaledVector(d, -d.y).normalize(); };
  /** Elbows rest on the thighs; the back leans until the shoulders are exactly an upper arm away from them. */
  const elbows: Partial<Record<'L' | 'R', THREE.Vector3>> = {};
  if (action === 'bench-wait') {
    const rest4 = (s: 'L' | 'R', t: number) => thigh(s, t).addScaledVector(thighUp(s), thighR(t) + 0.036 * k).addScaledVector(X, (s === 'L' ? 1 : -1) * 0.004);
    let best = 9;
    for (let i = 0; i <= 24; i++) {
      // The back rounds as well as leans: the hips tip a little, the shoulders most.
      trunk((26 + i * 1.5) * DEG);
      const pick = (['L', 'R'] as const).map((s) => { const sh = joint[at('upperarm01.' + s)]; let t = 0.8, e = 9; for (let u = 0.6; u <= 0.98; u += 0.01) { const d = Math.abs(rest4(s, u).distanceTo(sh) - A); if (d < e) { e = d; t = u; } } return { s, t, e }; });
      const off = pick[0].e + pick[1].e;
      if (off < best - 1e-4) { best = off; pick.forEach(({ s, t }) => { elbows[s] = rest4(s, t); }); if (off < 0.004) break; }
    }
  }
  const torso: Pill[] = [-1, 1].map((x) => ({ a: joint[at('spine05')].clone().add(local(x * 0.05 * k, 0.02 * k, 0.01 * k)), b: joint[at('spine01')].clone().add(local(x * 0.06 * k, 0.02 * k, 0.035 * k)), r: 0.1 * k }));
  const swingC = Math.cos(cycle * 2 * Math.PI), lagC = Math.cos((cycle - 0.04) * 2 * Math.PI), amount = walking ? strideAmount(walk) : 0;

  /** Folded hands: the pair is placed as one piece in front of the body. */
  let folded: Record<'L' | 'R', { wrist: THREE.Vector3; q: THREE.Quaternion; curl: Curl }> | undefined;
  if (clasped) {
    const c = clasp(person), R = handRig(person, 'R'), bench = action === 'bench-wait';
    const facingQ = handFacing(R, V(0.62, bench ? -0.2 : 0.16, 0.77), V(0.77, 0.08, -0.62)), qR = bench ? facingQ : chestQ().clone().multiply(facingQ);
    const middle = R.wrist.clone().lerp(c.wrist, 0.5), offR = R.wrist.clone().sub(middle).applyQuaternion(qR), offL = c.wrist.clone().sub(middle).applyQuaternion(qR);
    const centre = joint[at('spine02')].clone().add(local(0, -0.085 * k, 0.24 * k));
    if (bench && elbows.L && elbows.R) {
      // Two forearms of fixed length meet at the hands: solve for how far in front that is.
      centre.set(0, (elbows.L.y + elbows.R.y) / 2 + 0.035 * k, (elbows.L.z + elbows.R.z) / 2 + 0.2 * k);
      for (let i = 0; i < 12; i++) {
        const gR = centre.clone().add(offR).sub(elbows.R), gL = centre.clone().add(offL).sub(elbows.L), eR = gR.length() - B, eL = gL.length() - B;
        const a = gR.x / gR.length(), b = gR.z / gR.length(), d = gL.x / gL.length(), e = gL.z / gL.length(), det = a * e - b * d || 1e-6;
        centre.x -= clamp((eR * e - b * eL) / det, -0.05, 0.05); centre.z -= clamp((a * eL - d * eR) / det, -0.05, 0.05);
      }
    }
    folded = { R: { wrist: centre.clone().add(offR), q: qR, curl: c.right }, L: { wrist: centre.clone().add(offL), q: qR.clone().multiply(c.turn), curl: c.left } };
  }

  (['L', 'R'] as const).forEach((s) => {
    const sgn = s === 'L' ? 1 : -1, rig = handRig(person, s);
    const [sh, u1, u2, l1, l2, wr] = ['shoulder01.', 'upperarm01.', 'upperarm02.', 'lowerarm01.', 'lowerarm02.', 'wrist.'].map((b) => at(b + s));
    const shoulder = joint[u1], chest = joint[at('spine01')];
    // Swing: the arm goes with the opposite leg, the elbow folds a moment later, the wrist trails.
    const damp = action === 'clipboard-walk' ? 0.65 : action === 'cane-walk' ? 0.7 : 1, fwd = (s === 'L' ? -swingC : swingC) * amount * damp, late = (s === 'L' ? -lagC : lagC) * amount * damp;
    const hang = (forward: number, flex: number, out: number) => shoulder.clone()
      .add(local(sgn * Math.sin(out), -Math.cos(out) * Math.cos(forward), Math.sin(forward)).normalize().multiplyScalar(A))
      .add(local(sgn * Math.sin(out) * 0.35, -Math.cos(forward + flex), Math.sin(forward + flex)).normalize().multiplyScalar(B));
    let target = hang((walking ? -2 + 22 * fwd : 1.5 + (s === 'L' ? 1.5 : -1)) * DEG + 0.008 * breath, (walking ? 23 + 11 * late : 15 + (s === 'R' ? 3 : 0)) * DEG, input.armOut ?? 0.055);
    // Hands hang beside the hips, not inside them.
    if (!seated && !crawling && !lying) { const side = local(1, 0, 0), from = target.clone().sub(joint[root]), out = from.dot(side) * sgn, need = hipHalf(person) + (0.034 + 1.1 * (input.lap ?? 0)) * k + 0.012 * k * (walking ? 1 : 0); if (out < need) target.addScaledVector(side, sgn * (need - out)); }
    let pole = local(sgn * 0.24, 0, -1), curl = relaxed(0.36 + 0.05 * hash(phase + sgn), 0.3), hand: THREE.Quaternion | null = null, surface: Pill[] = torso, held: { name: PropName; at: THREE.Vector3; q: THREE.Quaternion } | undefined, elbow: THREE.Vector3 | undefined;
    const wristFor = (q: THREE.Quaternion, restPoint: THREE.Vector3, world: THREE.Vector3) => world.clone().sub(restPoint.clone().sub(rig.wrist).applyQuaternion(q));

    if (folded) { ({ wrist: target, q: hand, curl } = folded[s]); pole = local(sgn * 0.9, -0.75, -0.35); elbow = elbows[s]; }
    else if (action === 'sit' || action === 'serene-rest') {
      const t = action === 'sit' ? 0.7 : 0.42, up = thighUp(s), along = knees[s].clone().sub(joint[at('upperleg01.' + s)]).normalize();
      hand = handFacing(rig, along.clone().multiplyScalar(0.9).addScaledVector(X, -sgn * 0.42).addScaledVector(up, -0.06), up.clone().multiplyScalar(-1).addScaledVector(X, -sgn * 0.12));
      target = thigh(s, t).addScaledVector(up, thighR(t) + 0.022 * k).addScaledVector(X, sgn * 0.022 * k);
      const leg: Pill = { a: thigh(s, 0), b: thigh(s, 1), r: thighR(0.75) - 0.002 }, q = hand, w = target;
      curl = closeOn(rig, (p) => pillDistance(p.clone().sub(rig.wrist).applyQuaternion(q).add(w), leg), { gap: 0.001, start: 0.06, oppose: 0.05, limit: 0.75 });
      pole = local(sgn * 0.9, -0.1, -1);
    } else if (desk) {
      const top = input.desk ?? 0.74, z = joint[root].z, table = (q: THREE.Quaternion, w: THREE.Vector3) => (p: THREE.Vector3) => p.clone().sub(rig.wrist).applyQuaternion(q).add(w).y - top;
      if (s === 'R') {
        const line = 0.05 * fract(time * 0.13), jot = V(Math.sin(time * 5.2 + phase) * 0.005 + line, 0, Math.cos(time * 5.2 + phase) * 0.004);
        const grip = input.tool === 'stamp' ? rodGrip(rig, person, 'stamp') : penGrip(rig, person);
        // Tilt the hand until its outer edge rests on the paper while the nib touches it.
        let bestQ = new THREE.Quaternion(), bestGap = 9;
        for (let a = 0; a <= 24; a++) {
          const tip = -0.75 + a * 0.05, q = input.tool === 'stamp' ? handFacing(rig, V(0.55, -0.12, 0.8), V(0.8, -0.1, -0.55)) : handFacing(rig, V(0.5, tip, 0.8), V(0.72, -0.62, -0.1));
          const nib = grip.at.clone().sub(rig.wrist).applyQuaternion(q).y;
          const gap = -handDepth(rig, grip.curl, q) - nib;
          if (Math.abs(gap - 0.0015) < Math.abs(bestGap - 0.0015)) { bestGap = gap; bestQ = q; }
          if (input.tool === 'stamp') break;
        }
        hand = bestQ; curl = grip.curl;
        const spot = V(-0.055 * k, top + (input.tool === 'stamp' ? 0.052 : 0.001), z + 0.395 * k).add(input.tool === 'stamp' ? V() : jot);
        target = wristFor(hand, grip.at, spot);
        const up = grip.end.clone().sub(grip.at).normalize().applyQuaternion(hand);
        held = { name: input.tool ?? 'pen', at: grip.at, q: new THREE.Quaternion().setFromUnitVectors(Y, up) };
      } else {
        hand = handFacing(rig, V(-0.62, -0.1, 0.78), V(0, -1, -0.08));
        target = V(0.185 * k, top + 0.001 + handDepth(rig, relaxed(0.04, 0.05), hand), z + 0.335 * k);
        curl = closeOn(rig, table(hand, target), { gap: 0.001, start: 0.04, oppose: 0.05, limit: 0.7 });
      }
      // The forearm lies on the table edge, so the elbow stays just above the top.
      pole = swivelPole(shoulder, target, A, B, local(sgn, -0.6, -0.5), (e) => 30 * Math.abs(e.y - (top + 0.047 * k)) + 20 * Math.max(0, 0.05 * k - Math.min(...torso.map((t) => pillDistance(e, t)))));
    } else if (action === 'chai-sip' && s === 'R') {
      const grip = rodGrip(rig, person, 'glass'), tilt = 0.62 * sip, lips = V().fromArray(person.rest, vertexAt(0.9068, 0.4818) * 3).sub(rest[at('head')]).applyQuaternion(headQ).add(joint[at('head')]);
      const axis = V(0, Math.cos(tilt), -Math.sin(tilt)).applyQuaternion(headQ), outward = V(0, Math.sin(tilt), Math.cos(tilt)).applyQuaternion(headQ);
      const atLips = lips.clone().addScaledVector(axis, -HELD.glass.half + 0.003).addScaledVector(outward, 0.0295), low = chest.clone().add(local(-0.1 * k, -0.13 * k, 0.27 * k));
      const centre = low.lerp(atLips, sip).add(V(0, 0, 0.05 * k * Math.sin(Math.PI * sip))), axisNow = Y.clone().lerp(axis, sip).normalize(), point = V(mix(0.55, 0.95, sip), 0.3 * sip, mix(0.83, 0.12, sip));
      point.addScaledVector(axisNow, -point.dot(axisNow)).normalize();
      hand = handFacing(rig, point, point.clone().cross(axisNow.clone().multiplyScalar(-1)));
      target = wristFor(hand, grip.at, centre); curl = grip.curl; pole = local(-0.75, -1, -0.25);
      held = { name: 'glass', at: grip.at, q: new THREE.Quaternion().setFromUnitVectors(Y, axisNow) };
    } else if (action === 'conversation') {
      const beat = (t: number) => Math.sin(t * (s === 'R' ? 1.9 : 1.35) + phase + (s === 'R' ? 0 : 1.7)), b = beat(time), lead = beat(time + 0.1), rise = s === 'R' ? 1 : 0.35;
      // One hand does the talking, the other only follows.
      target = chest.clone().add(local(sgn * (0.17 + 0.02 * b) * k, (-0.23 + 0.05 * b * rise + 0.03 * rise) * k, (0.282 + 0.03 * b * rise + lap) * k));
      hand = chestQ().clone().multiply(handFacing(rig, V(-sgn * (0.35 + 0.1 * lead), 0.22 + 0.2 * lead * rise, 0.85), V(-sgn * 0.75, 0.6 - 0.2 * lead, -0.1)));
      pole = local(sgn * 0.8, -1, -0.5); curl = relaxed(0.26 + 0.08 * b, 0.2);
    } else if ((action === 'clipboard' || action === 'clipboard-walk') && s === 'L') {
      const grip = boardGrip(rig, person), centre = joint[at('spine02')].clone().add(local(0.03 * k, 0.0, 0.3 * k));
      hand = axisQ(Y, m.yaw * -0.6).multiply(handFacing(rig, V(-0.84, 0.05, 0.54), V(-0.4, 0.62, -0.67)));
      target = wristFor(hand, grip.at, centre); curl = grip.curl; pole = local(1, -0.9, -0.55);
      held = { name: 'clipboard', at: grip.at, q: hand.clone().multiply(align(X, Z, rig.dir, rig.palm)) };
    } else if (action === 'cane-walk' && s === 'R') {
      const grip = rodGrip(rig, person, 'cane'), length = 0.85 * k, tip = caneTipAt(walk, time, -0.285 * k, 0.17 * k);
      const top = V(-0.255 * k, 0, 0.13 * k + 0.4 * (tip.z - 0.17 * k)), low = V(tip.x, tip.y - sole, tip.z);
      top.y = low.y + Math.sqrt(length * length - (top.x - low.x) ** 2 - (top.z - low.z) ** 2);
      const lean = new THREE.Quaternion().setFromUnitVectors(Y, top.clone().sub(low).normalize());
      hand = lean.clone().multiply(axisQ(Y, CANE_TURN)).multiply(handFacing(rig, V(-0.5, -0.87, 0), V(0.87, -0.5, 0)));
      target = wristFor(hand, grip.at, top); curl = grip.curl; pole = local(-0.55, -0.1, -1);
      held = { name: 'cane', at: grip.at, q: lean };
    } else if (crawling) {
      const step = -0.05 * k * Math.sin((time * 0.7 + (s === 'L' ? 0 : 0.5)) * 2 * Math.PI + phase);
      hand = handFacing(rig, V(-sgn * 0.1, -0.05, 1), V(0, -1, -0.05)); pole = V(sgn * 0.5, 0, -1); curl = relaxed(0.05, 0);
      target = V(shoulder.x * 1.05, handDepth(rig, curl, hand) + 0.001, shoulder.z + step);
      // The arms decide how far the chest sinks.
      const drop = shoulder.y - target.y - (A + B) * 0.97;
      if (drop > 0) target.y += drop;
    }
    const override = s === 'L' ? input.handL : input.handR;
    if (override) { target = V(...override); pole = local(sgn * 0.7, -0.8, -0.6); hand = null; held = undefined; elbow = undefined; }
    if (!elbow && !desk) pole = swivelPole(shoulder, target, A, B, pole.clone().normalize(), (e) => {
      let room = 9;
      for (const t of surface) for (const x of [0.6, 1]) room = Math.min(room, pillDistance(shoulder.clone().lerp(e, x), t) - 0.05 * k, pillDistance(e.clone().lerp(target, 0.45), t) - 0.045 * k);
      return Math.max(0, 0.012 - room) * 6;
    });
    if (elbow) pole = elbow.clone().sub(shoulder);

    const hanging = !hand && !override && !seated && !crawling && !lying;
    for (let pass = 0; pass < (hanging ? 4 : 1); pass++) {
    const solved = twoBone(shoulder, target, A, B, pole), mid = elbow ? elbow.clone() : solved.mid, end = elbow ? target.clone() : solved.end;
    const side0 = rest[wr].clone().sub(rest[u1]).cross(rest[l1].clone().sub(rest[u1])).normalize(), side1 = end.clone().sub(shoulder).cross(pole).normalize();
    const upQ = align(rest[l1].clone().sub(rest[u1]), side0, mid.clone().sub(shoulder), side1), foreQ = align(rest[wr].clone().sub(rest[l1]), side0, end.clone().sub(mid), side1);
    rot[u1].copy(rot[sh]).slerp(upQ, 0.82); place(u2);
    rot[u1].copy(upQ); place(u2); rot[u2].copy(upQ);
    joint[l1].copy(mid); rot[l1].copy(foreQ);
    let handQ = foreQ.clone();
    if (hand) handQ = hand;
    // A hanging hand turns its palm to the thigh, thumb forwards.
    else if (hanging) handQ = handFacing(rig, rig.dir.clone().applyQuaternion(foreQ).add(local(-sgn * 0.06, 0, walking ? 0.1 * (fwd - late) : 0.03)).normalize(), local(-sgn * 0.88, 0, -0.47));
    else if (!override) handQ.premultiply(chestQ().clone().multiply(axisQ(X, (walking ? 0.16 * (fwd - late) - 0.05 : -0.04))).multiply(chestQ().clone().invert()));
    const bend = s === 'L' ? input.wristL : input.wristR, grip = s === 'L' ? input.gripL : input.gripR;
    if (bend) handQ.premultiply(chestQ().clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...bend))).multiply(chestQ().clone().invert()));
    if (grip !== undefined) curl = relaxed(grip, 0.3 + 0.4 * grip);
    // The forearm twists along its length, so half of the hand's turn is taken before the wrist.
    const axis = end.clone().sub(mid).normalize(), delta = handQ.clone().multiply(foreQ.clone().invert()), along = delta.x * axis.x + delta.y * axis.y + delta.z * axis.z;
    const twist = 2 * Math.atan2(along, delta.w), wrapped = Math.atan2(Math.sin(twist), Math.cos(twist));
    rot[l1].copy(axisQ(axis, wrapped * 0.15).multiply(foreQ));
    place(l2); joint[l2].copy(mid).lerp(end, rest[l2].distanceTo(rest[l1]) / B); rot[l2].copy(axisQ(axis, wrapped * 0.62).multiply(foreQ));
    joint[wr].copy(end); rot[wr].copy(handQ);
    if (hanging) {
      // Fingers brush past the trouser leg: move the hand out until every finger clears it.
      const out = local(sgn, 0, 0), leg: Pill = { a: joint[at('upperleg01.' + s)], b: knees[s], r: thighSide(person) + 0.017 * k + (input.lap ?? 0) }, w = V();
      let room = 9;
      for (const x of handPills(rig, curl)) for (const t of [0, 0.5, 1]) room = Math.min(room, pillDistance(w.copy(x.a).lerp(x.b, t).sub(rig.wrist).applyQuaternion(handQ).add(end), leg) - x.r);
      if (room < 0.004 && pass < 3) { target = target.clone().addScaledVector(out, 0.0045 - room); continue; }
    }
    for (let f = 0; f < 5; f++) fingerFrames(rig, f, curl.bend[f], curl.oppose).turns.forEach((q, j) => { const i = at(`finger${f + 1}-${j + 1}.${s}`); place(i); rot[i].copy(handQ).multiply(q); });
    if (held) props[held.name] = { p: held.at.clone().sub(rig.wrist).applyQuaternion(handQ).add(end), q: held.q };
    break;
    }
  });

  // --- eyes and lids ----------------------------------------------------------
  const swept = Math.abs(glance(time + 0.05) - glance(time - 0.05)) > 0.12 ? 0.8 : 0;
  const closed = lying ? 1 : Math.max(action === 'serene-rest' ? 0.3 : 0, swept, blinkAt(time, hash(phase + 0.31) * 40, beatOf.blink));
  // The eyes arrive about an eighth of a second before the head does.
  const early = facing(0.12, 1.55), eyeYaw = clamp(early.yaw - head.yaw, -0.4, 0.4), eyePitch = clamp(early.pitch - head.pitch, -0.3, 0.3) + (desk || action === 'clipboard' ? 0.18 : 0.2 * chart);
  (['L', 'R'] as const).forEach((s) => {
    setFK('eye.' + s, headQ.clone().multiply(axisQ(Y, eyeYaw + (s === 'L' ? -0.014 : 0.014))).multiply(axisQ(X, eyePitch)));
    setFK('orbicularis03.' + s, headQ.clone().multiply(axisQ(X, closed * 0.62 + eyePitch * 0.4)));
  });

  const pose: SolvedPose = { rot, joint, tail: [], props, feet };
  if (lying) {
    const flat = axisQ(X, -Math.PI / 2);
    joint.forEach((j) => j.applyQuaternion(flat)); rot.forEach((q) => q.premultiply(flat));
    const drop = (input.seat ?? 0) - lowest(person, pose);
    joint.forEach((j) => { j.y += drop; j.z += person.height / 2; });
  }
  pose.tail = BONES.map((_, i) => restTail[i].clone().sub(rest[i]).applyQuaternion(rot[i]).add(joint[i]));
  return pose;
};

/** The pose at a moment, on its way out of an earlier action if there is one: a walk ends in a stance instead of jumping into it. */
export const settlePose = (person: Person, input: PoseInput): SolvedPose => {
  const pose = solvePose(person, input), s = input.settle;
  if (!s || s.mix >= 1) return pose;
  const old = solvePose(person, { ...input, action: s.from, time: s.time }), m = smooth(s.mix);
  const turn = (q: THREE.Quaternion, from: THREE.Quaternion) => { const to = q.clone(); q.copy(from).slerp(to, m); };
  pose.rot.forEach((q, i) => turn(q, old.rot[i]));
  pose.joint.forEach((p, i) => p.lerpVectors(old.joint[i], p.clone(), m));
  pose.tail.forEach((p, i) => p.lerpVectors(old.tail[i], p.clone(), m));
  (Object.keys(pose.props) as PropName[]).forEach((k) => { const a = old.props[k], b = pose.props[k]; if (a && b) { b.p.lerpVectors(a.p, b.p.clone(), m); turn(b.q, a.q); } });
  return pose;
};

/** Ground track of a figure that moves by itself (pacing); everyone else is moved by the scene. */
export const paceOf = (input: PoseInput) => travelAt(input.action === 'anxious-pace' ? input.action : 'stand', speedOf(input), input.time);

/** Linear blend skinning on the CPU: identical on every render worker and in the shadow pass. */
export const skin = (
  person: Person, pose: SolvedPose, source: Float32Array, out: Float32Array,
  index: ArrayLike<number> = SKIN_INDEX, weight: ArrayLike<number> = SKIN_WEIGHT,
): Float32Array => {
  const m = new Float32Array(BONES.length * 12);
  const mat = new THREE.Matrix4();
  const off = new THREE.Vector3();
  BONES.forEach((_, i) => {
    mat.makeRotationFromQuaternion(pose.rot[i]);
    off.fromArray(person.heads, i * 3).applyQuaternion(pose.rot[i]);
    const e = mat.elements;
    m.set([e[0], e[4], e[8], pose.joint[i].x - off.x, e[1], e[5], e[9], pose.joint[i].y - off.y, e[2], e[6], e[10], pose.joint[i].z - off.z], i * 12);
  });
  const count = source.length / 3;
  for (let v = 0; v < count; v++) {
    const x = source[v * 3], y = source[v * 3 + 1], z = source[v * 3 + 2];
    let px = 0, py = 0, pz = 0;
    for (let j = 0; j < 4; j++) {
      const w = weight[v * 4 + j] / 255;
      if (w === 0) continue;
      const b = index[v * 4 + j] * 12;
      px += w * (m[b] * x + m[b + 1] * y + m[b + 2] * z + m[b + 3]);
      py += w * (m[b + 4] * x + m[b + 5] * y + m[b + 6] * z + m[b + 7]);
      pz += w * (m[b + 8] * x + m[b + 9] * y + m[b + 10] * z + m[b + 11]);
    }
    out[v * 3] = px; out[v * 3 + 1] = py; out[v * 3 + 2] = pz;
  }
  return out;
};
