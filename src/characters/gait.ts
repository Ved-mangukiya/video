import { BODY, BONE, BONES, SKIN_INDEX, type Person } from '../humans/humanMesh';
import { clamp, hermite, smooth } from './ikSolver';

/**
 * Walking from footprints. Every step is a fixed mark on the ground, taken from where the body is at mid-stance,
 * and the leg solver reaches for that mark. A planted foot therefore cannot slide, on a straight line or in a turn.
 */
export interface GaitStyle { step: number; ref: number; clearance: number; push: number }
const GAITS: Record<string, GaitStyle> = {
  walk: { step: 0.62, ref: 1.15, clearance: 0.075, push: 1 },
  'clipboard-walk': { step: 0.68, ref: 1.32, clearance: 0.075, push: 1 },
  'calm-walk': { step: 0.56, ref: 1.05, clearance: 0.07, push: 0.95 },
  'anxious-pace': { step: 0.48, ref: 0.62, clearance: 0.055, push: 0.75 },
  'cane-walk': { step: 0.42, ref: 0.7, clearance: 0.045, push: 0.55 },
};
export const isWalking = (action: string) => action in GAITS;
export const gaitOf = (action: string) => GAITS[action] ?? GAITS.walk;
export const STANCE = 0.56;
const MID = 0.28, DEG = Math.PI / 180;

/** Step length in metres: the table value for adults, shorter legs and slower walks take shorter steps. */
export const stepLength = (p: Person, speed: number, action = 'walk') => {
  const g = gaitOf(action), k = p.height / 1.75;
  return g.step * k ** 1.2 * Math.sqrt(Math.max(speed, 0.08) / (g.ref * Math.sqrt(k)));
};
/** Seconds for two steps; the left heel lands at cycle 0 and the right one at 0.5. */
export const stridePeriod = (p: Person, speed: number, action = 'walk') => (2 * stepLength(p, speed, action)) / Math.max(speed, 0.08);

export interface Mark { x: number; z: number; yaw: number }
const PACE = { span: 2.4, walk: 4.7, turn: 1.5 };
/** Where the body is on the ground at a moment. Pacing goes up and down a 2.4 m line and turns at both ends. */
export const travelAt = (action: string, speed: number, time: number): Mark => {
  if (action !== 'anxious-pace') return { x: 0, z: isWalking(action) ? speed * time : 0, yaw: 0 };
  const half = PACE.walk + PACE.turn, n = Math.floor(time / half), t = time - n * half, back = ((n % 2) + 2) % 2;
  // Speeds up from the turn, walks steadily, slows down into the next one.
  const e = 0.9, v = PACE.span / (PACE.walk - e), u = clamp(t, 0, PACE.walk);
  const d = u < e ? (v * u * u) / (2 * e) : u > PACE.walk - e ? PACE.span - (v * (PACE.walk - u) ** 2) / (2 * e) : v * (u - e / 2);
  const w = clamp((t - PACE.walk) / PACE.turn), turned = w * w * w * (w * (6 * w - 15) + 10);
  const z = d - PACE.span / 2, side = 0.1 * Math.sin(Math.PI * turned);
  return { x: back ? -side : side, z: back ? -z : z, yaw: Math.PI * (n + turned) };
};
/** World position expressed in the body's own axes. */
export const toLocal = (m: Mark, at: Mark): Mark => {
  const dx = m.x - at.x, dz = m.z - at.z, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c, yaw: m.yaw - at.yaw };
};

/** Side profile of the sole, measured from the mesh: u runs along the foot from the ankle, y is up. */
export interface FootShape { ankleY: number; yaw: number; heel: number; ballU: number; ballY: number; /** Lower outline behind and in front of the ball joint, relative to the ankle and to the ball. */ rear: Array<[number, number]>; toes: Array<[number, number]> }
/** Lower half of the convex outline: the only points that can reach the ground. */
const underside = (pts: Array<[number, number]>) => {
  const out: Array<[number, number]> = [];
  for (const p of pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); }
    out.push(p);
  }
  return out;
};
const shapes = new Map<Person, FootShape>();
export const footShape = (p: Person): FootShape => {
  let s = shapes.get(p);
  if (s) return s;
  const h = (b: string, a: number) => p.heads[BONE[b] * 3 + a], ax = h('foot.L', 0), az = h('foot.L', 2);
  const yaw = Math.atan2(h('toe3-1.L', 0) - ax, h('toe3-1.L', 2) - az), along = (x: number, z: number) => (x - ax) * Math.sin(yaw) + (z - az) * Math.cos(yaw);
  let heel = 9;
  const ankleY = h('foot.L', 1), ballU = along(h('toe3-1.L', 0), h('toe3-1.L', 2)), ballY = h('toe3-1.L', 1), rear: Array<[number, number]> = [], toes: Array<[number, number]> = [];
  for (const v of new Set(BODY.cornerVert)) {
    const b = BONES[SKIN_INDEX[v * 4]], y = p.rest[v * 3 + 1], u = along(p.rest[v * 3], p.rest[v * 3 + 2]);
    if (y > 0.05 || !/^(foot|toe3-1)\.L$/.test(b)) continue;
    if (y < 0.004) heel = Math.min(heel, u);
    if (b === 'foot.L') rear.push([u, y - ankleY]); else toes.push([u - ballU, y - ballY]);
  }
  s = { ankleY, yaw, heel, ballU, ballY, rear: underside(rear), toes: underside(toes) };
  shapes.set(p, s);
  return s;
};

/** Side profile of a shoe or sandal, from its own mesh, so that what is worn meets the ground and not the foot inside it. */
export const outlineOf = (p: Person, g: { rest: Float32Array; index: ArrayLike<number> }, sole: number): FootShape => {
  const f = footShape(p), ax = p.heads[BONE['foot.L'] * 3], az = p.heads[BONE['foot.L'] * 3 + 2], rear: Array<[number, number]> = [], toes: Array<[number, number]> = [];
  let heel = 9;
  for (let v = 0; v < g.rest.length / 3; v++) {
    const x = g.rest[v * 3], y = g.rest[v * 3 + 1] + sole, u = (x - ax) * Math.sin(f.yaw) + (g.rest[v * 3 + 2] - az) * Math.cos(f.yaw), b = BONES[g.index[v * 4]];
    if (x < 0 || y > 0.05) continue;
    if (y < 0.004) heel = Math.min(heel, u);
    if (b === 'foot.L') rear.push([u, y - f.ankleY]); else if (b === 'toe3-1.L') toes.push([u - f.ballU, y - f.ballY]);
  }
  return rear.length && toes.length ? { ...f, heel, rear: underside(rear), toes: underside(toes) } : f;
};
/** How far the top of a foot reaches below the ankle when the foot is turned over, as in crawling. */
export const instepDepth = (p: Person, q: { x: number; y: number; z: number; w: number }) => {
  const a = [0, 1, 2].map((i) => p.heads[BONE['foot.L'] * 3 + i]), r1 = 2 * (q.x * q.y + q.w * q.z), r2 = 1 - 2 * (q.x * q.x + q.z * q.z), r3 = 2 * (q.y * q.z - q.w * q.x);
  let low = 0;
  for (const v of new Set(BODY.cornerVert)) if (/^(foot|toe).*L$/.test(BONES[SKIN_INDEX[v * 4]])) low = Math.min(low, r1 * (p.rest[v * 3] - a[0]) + r2 * (p.rest[v * 3 + 1] - a[1]) + r3 * (p.rest[v * 3 + 2] - a[2]));
  return -low;
};

export interface FootPose { x: number; y: number; z: number; yaw: number; pitch: number; toeBend: number; planted: boolean; mark: Mark }
/** Ankle height that puts the lowest point of a pitched foot on the ground, `sole` below y = 0. */
const ankleHeight = (f: FootShape, sole: number, pitch: number, toeBend: number) => {
  const turn = ([u, y]: [number, number], a: number) => (y - sole) * Math.cos(a) - u * Math.sin(a), ball = (f.ballY - f.ankleY) * Math.cos(pitch) - f.ballU * Math.sin(pitch);
  let low = 9;
  for (const q of f.rear) low = Math.min(low, turn(q, pitch));
  for (const q of f.toes) low = Math.min(low, ball + turn(q, pitch + toeBend));
  return -sole - low;
};

export interface WalkSpec { person: Person; action: string; speed: number; phase: number; sole: number; width: number; toeOut: number; /** Profile of the footwear; the bare foot when missing. */ outline?: FootShape }
/** One foot at one moment, in the walker's own axes. */
export const footAt = (w: WalkSpec, side: 'L' | 'R', time: number): FootPose => {
  const { person: p, action, speed, phase, sole } = w, sgn = side === 'L' ? 1 : -1, k = p.height / 1.75, g = gaitOf(action), f = w.outline ?? footShape(p);
  const T = stridePeriod(p, speed, action), offset = phase / (2 * Math.PI) + (side === 'L' ? 0 : 0.5), c = time / T + offset, n = Math.floor(c), u = c - n;
  const hipZ = p.heads[BONE['upperleg01.L'] * 3 + 2] + 0.02 * k, heelUp = -14 * DEG * clamp(g.push + 0.2, 0, 1), pushOff = 24 * DEG * g.push;
  const mark = (m: number): Mark => {
    const b = travelAt(action, speed, (m + MID - offset) * T), cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), x = sgn * w.width;
    return { x: b.x + x * cs + hipZ * sn, z: b.z - x * sn + hipZ * cs, yaw: b.yaw + sgn * w.toeOut };
  };
  const stance = (m: Mark, s: number) => {
    const pitch = s < 0.1 ? heelUp * (1 - smooth(s / 0.1)) : s > 0.44 ? pushOff * ((s - 0.44) / 0.12) ** 2 : 0, toeBend = pitch > 0 ? -pitch : 0;
    // Landing rolls over the back of the heel, push-off over the ball while the toes stay flat.
    const pu = pitch < 0 ? f.heel : f.ballU, py = (pitch < 0 ? -sole : f.ballY) - f.ankleY, slip = pu - (py * Math.sin(pitch) + pu * Math.cos(pitch));
    return { x: m.x + Math.sin(m.yaw) * slip, z: m.z + Math.cos(m.yaw) * slip, pitch, toeBend, yaw: m.yaw };
  };
  const here = travelAt(action, speed, time), a = mark(n);
  let s = stance(a, Math.min(u, STANCE)), lift = 0;
  if (u > STANCE) {
    const b = mark(n + 1), q = (u - STANCE) / (1 - STANCE), span = 1 - STANCE, h = 0.004;
    const s0 = stance(a, STANCE - h), s1 = stance(b, 0), s2 = stance(b, h), rate = span / h;
    const go = (key: 'x' | 'z') => hermite(s[key], (s[key] - s0[key]) * rate, s1[key], (s2[key] - s1[key]) * rate, q);
    const pitch = hermite(pushOff, (pushOff * 2 * span) / 0.12, heelUp, 0, q);
    lift = g.clearance * k * clamp(Math.sqrt(speed / g.ref), 0.35, 1) * Math.sin(Math.PI * q) ** 2;
    s = { x: go('x'), z: go('z'), pitch, toeBend: pitch > 0 ? -pitch * (1 - smooth(q / 0.4)) : 0, yaw: a.yaw + (b.yaw - a.yaw) * smooth(q) };
  }
  const local = toLocal({ x: s.x, z: s.z, yaw: s.yaw }, here);
  return { x: local.x, y: ankleHeight(f, sole, s.pitch, s.toeBend) + lift, z: local.z, yaw: local.yaw, pitch: s.pitch, toeBend: s.toeBend, planted: u <= STANCE, mark: a };
};

/** Pelvis over the legs: rises over the planted leg, dips as weight is taken, drops on the swinging side. */
export const pelvisMotion = (cycle: number, k: number, amount: number) => {
  const c = Math.cos((cycle - MID) * 2 * Math.PI);
  return { sway: 0.024 * k * c * amount, bob: 0.0185 * k * amount * Math.cos((cycle - MID) * 4 * Math.PI), list: 3.5 * DEG * c * amount, yaw: -5 * DEG * Math.cos(cycle * 2 * Math.PI) * amount };
};
/** A stick keeps time with the opposite foot: planted, then lifted forward to the next mark. */
export const caneTipAt = (w: WalkSpec, time: number, x: number, ahead: number) => {
  const { person: p, action, speed, phase } = w, T = stridePeriod(p, speed, action), offset = phase / (2 * Math.PI), c = time / T + offset, n = Math.floor(c), u = c - n;
  const z = (m: number) => speed * (m + MID - offset) * T + ahead, q = clamp((u - 0.62) / 0.36);
  return { x, y: 0.035 * Math.sin(Math.PI * q) ** 2, z: z(n) + (z(n + 1) - z(n)) * smooth(q) - speed * time, planted: q === 0 || q === 1 };
};
