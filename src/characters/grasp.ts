import * as THREE from 'three';
import { BODY, BONE, BONES, SKIN_INDEX, type Person } from '../humans/humanMesh';
import { align, axisQ, pillDistance, V, type Pill } from './ikSolver';

/** A hand in its rest pose: which way it points, where the palm faces, and one hinge line per finger. */
interface Finger { joints: THREE.Vector3[]; radius: number[]; hinge: THREE.Vector3; settle: THREE.Quaternion }
export interface HandRig { side: 'L' | 'R'; wrist: THREE.Vector3; dir: THREE.Vector3; palm: THREE.Vector3; across: THREE.Vector3; fingers: Finger[]; k: number; /** Skin of the palm and wrist. */ skin: THREE.Vector3[] }
/** Bend of the three joints of thumb, index, middle, ring and little finger, plus how far the thumb swings in front of the palm. */
export interface Curl { bend: number[][]; oppose: number }

/** Thickness of the finger bones when the mesh gives no answer. */
const RADIUS = [[0.0165, 0.0115, 0.0092], [0.0108, 0.0102, 0.008], [0.0112, 0.0102, 0.008], [0.0104, 0.0095, 0.0074], [0.009, 0.0082, 0.0064]];
const rigs = new Map<Person, Record<'L' | 'R', HandRig>>();
export const handRig = (p: Person, side: 'L' | 'R'): HandRig => {
  let both = rigs.get(p);
  if (!both) {
    const make = (s: 'L' | 'R'): HandRig => {
      const h = (b: string) => V().fromArray(p.heads, BONE[b + s] * 3), k = p.height / 1.75;
      const wrist = h('wrist.'), dir = h('finger3-1.').sub(wrist).normalize(), across = h('finger5-1.').sub(h('finger2-1.'));
      across.addScaledVector(dir, -across.dot(dir)).normalize();
      const palm = dir.clone().cross(across).multiplyScalar(s === 'L' ? -1 : 1).normalize();
      const middle = h('finger3-2.').sub(h('finger3-1.')).normalize();
      const byBone = new Map<string, THREE.Vector3[]>();
      for (const v of new Set(BODY.cornerVert)) { const b = BONES[SKIN_INDEX[v * 4]]; if (b.endsWith('.' + s) && /^(finger|wrist)/.test(b)) { const l = byBone.get(b) ?? []; l.push(V().fromArray(p.rest, v * 3)); byBone.set(b, l); } }
      /** Thickness of a finger bone on the side that grips, measured on the skin. */
      const girth = (f: number, j: number, a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3) => {
        const d = b.clone().sub(a), l = d.length(), r: number[] = []; d.divideScalar(l);
        for (const v of byBone.get(`finger${f}-${j}.${s}`) ?? []) { const o = v.clone().sub(a), t = o.dot(d); if (t < 0 || t > l * 0.95) continue; o.addScaledVector(d, -t); if (o.dot(side) > 0) r.push(o.length()); }
        r.sort((x, y) => x - y);
        return r.length ? Math.max(r[Math.floor((r.length - 1) * 0.95)], RADIUS[f - 1][j - 1] * k * 0.8) : RADIUS[f - 1][j - 1] * k;
      };
      const fingers = [1, 2, 3, 4, 5].map((f): Finger => {
        const joints = [1, 2, 3].map((j) => h(`finger${f}-${j}.`));
        joints.push(V().fromArray(p.tails, BONE[`finger${f}-3.${s}`] * 3));
        const along = joints[1].clone().sub(joints[0]).normalize();
        // Fingers lie nearly side by side in life; the rest pose has them fanned out.
        const settle = new THREE.Quaternion().setFromUnitVectors(along, f === 1 ? along : along.clone().lerp(middle, 0.62).normalize());
        const towards = f === 1 ? across.clone().multiplyScalar(0.8).addScaledVector(palm, 0.6) : palm;
        return { joints, radius: [1, 2, 3].map((j) => Math.min(girth(f, j, joints[j - 1], joints[j], towards), RADIUS[f - 1][j - 1] * k * 1.6)), hinge: along.clone().cross(towards).normalize(), settle };
      });
      return { side: s, wrist, dir, palm, across, fingers, k, skin: byBone.get('wrist.' + s) ?? [] };
    };
    both = { L: make('L'), R: make('R') };
    rigs.set(p, both);
  }
  return both[side];
};

/** Hand rotation that points the fingers one way and the palm another. */
export const handFacing = (rig: HandRig, dir: THREE.Vector3, palm: THREE.Vector3) => align(rig.dir, rig.palm, dir, palm);

/** An evenly curled hand: 0 flat, about 0.35 relaxed, 1 a fist. */
export const relaxed = (grip: number, oppose = 0.25): Curl => ({ bend: [[0.06, 0.14, 0.2], [0.55, 0.75, 0.5], [0.66, 0.85, 0.55], [0.76, 0.92, 0.58], [0.86, 0.95, 0.6]].map((f, i) => f.map((a) => a * grip * (i ? 1.75 : 1.5))), oppose });

/** Rotation of every finger bone relative to the hand, and where its joints end up, in rest-pose space. */
export const fingerFrames = (rig: HandRig, f: number, bend: number[], oppose: number) => {
  const { joints, hinge, settle } = rig.fingers[f];
  // The base of the thumb rolls around the hand's own axis; its hinge rolls with it.
  let q = f === 0 ? axisQ(rig.dir, (rig.side === 'L' ? -1 : 1) * oppose) : settle.clone();
  const turns: THREE.Quaternion[] = [], at = [joints[0].clone()];
  for (let j = 0; j < 3; j++) {
    q = q.clone().multiply(axisQ(hinge, bend[j]));
    turns.push(q);
    at.push(joints[j + 1].clone().sub(joints[j]).applyQuaternion(q).add(at[j]));
  }
  return { turns, at };
};

/** The hand as rounded rods: four palm bones and every finger bone, in rest-pose space. */
export const handPills = (rig: HandRig, curl: Curl): Pill[] => {
  const out: Pill[] = [1, 2, 3, 4].map((f) => ({ a: rig.wrist.clone().lerp(rig.fingers[f].joints[0], 0.25), b: rig.fingers[f].joints[0].clone(), r: 0.0128 * rig.k }));
  for (let f = 0; f < 5; f++) { const { at } = fingerFrames(rig, f, curl.bend[f], curl.oppose); for (let j = 0; j < 3; j++) out.push({ a: at[j], b: at[j + 1], r: rig.fingers[f].radius[j] }); }
  return out;
};

const LIMIT = [[0.7, 0.9, 1.1], [1.5, 1.75, 1.15], [1.5, 1.75, 1.15], [1.5, 1.75, 1.15], [1.5, 1.75, 1.15]];
/**
 * Closes each finger until it touches: when a finger bone reaches the surface, the joints before it stop and the ones
 * after it go on. `surface` is a signed distance in rest-pose space, `gap` the space that must remain.
 */
export const closeOn = (rig: HandRig, surface: (p: THREE.Vector3) => number, { gap = 0.0015, start = 0, oppose = 0.25, only = [0, 1, 2, 3, 4], limit = 1 }: { gap?: number; start?: number; oppose?: number; only?: number[]; limit?: number } = {}): Curl => {
  const curl = relaxed(start, oppose), p = V(), palm = handPills(rig, curl).slice(0, 4);
  for (const f of only) {
    const bend = curl.bend[f].slice(), rate = f ? [0.05, 0.062, 0.04] : [0.03, 0.045, 0.05];
    // Only the bones that still move are asked: one that already rests on the surface must not hide the next contact.
    const touching = (b: number[], from: number) => {
      const { at } = fingerFrames(rig, f, b, oppose);
      for (let j = from; j < 3; j++) for (let i = 0; i <= 5; i++) {
        p.copy(at[j]).lerp(at[j + 1], i / 5);
        // The two outer bones also stop at the palm, so a finger with nothing to hold makes a fist instead of going through the hand.
        if (surface(p) < rig.fingers[f].radius[j] + gap || (f && j && b[0] > 0.8 && Math.min(...palm.map((x) => pillDistance(p, x))) < rig.fingers[f].radius[j])) return j;
      }
      return -1;
    };
    // A finger that starts inside the surface is straightened first, a little past flat if need be.
    if (f) for (let guard = 0; guard < 24; guard++) { const j = touching(bend, 0); if (j < 0) break; for (let i = 0; i <= j; i++) bend[i] = Math.max(i ? -0.3 : -0.45, bend[i] - 0.03); }
    let first = 0;
    for (let guard = 0; guard < 120 && first < 3; guard++) {
      const next = bend.map((a, j) => (j < first ? a : Math.min(LIMIT[f][j] * limit, a + rate[j])));
      const hit = touching(next, first);
      if (hit >= first) { first = hit + 1; continue; }
      if (next.every((a, j) => a === bend[j])) break;
      next.forEach((a, j) => { bend[j] = a; });
    }
    curl.bend[f] = bend;
  }
  return curl;
};

/** Distance to slide a held thing out of the palm until no skin of the hand is inside it. */
export const palmRoom = (rig: HandRig, surface: (p: THREE.Vector3) => number, dir: THREE.Vector3, { oppose = 0.25, start = 0.05, gap = 0.0006, fingers = [0, 1, 2, 3, 4] } = {}) => {
  const curl = relaxed(start, oppose), rods = fingers.flatMap((f) => { const { at } = fingerFrames(rig, f, curl.bend[f], oppose); return [0, 0.25, 0.5, 0.75, 1].map((t) => ({ p: at[0].clone().lerp(at[1], t), r: rig.fingers[f].radius[0] })); }), q = V();
  const clear = (d: number) => rig.skin.every((v) => surface(q.copy(v).addScaledVector(dir, -d)) > gap) && rods.every((x) => surface(q.copy(x.p).addScaledVector(dir, -d)) > x.r + gap);
  let d = 0;
  while (d < 0.03 && !clear(d)) d += 0.0005;
  return d;
};
/** Lowest point of a turned hand below its wrist. */
export const handDepth = (rig: HandRig, curl: Curl, q: THREE.Quaternion) => {
  let low = 0; const p = V();
  for (const v of rig.skin) low = Math.min(low, p.copy(v).sub(rig.wrist).applyQuaternion(q).y);
  for (const x of handPills(rig, curl).slice(4)) for (const e of [x.a, x.b]) low = Math.min(low, p.copy(e).sub(rig.wrist).applyQuaternion(q).y - x.r);
  return -low;
};

/** Both hands folded: the right one is a loose fist, the left palm rests against it and its fingers wrap around. */
export interface Clasp { right: Curl; left: Curl; /** Left hand seen from the right hand's rest space. */ turn: THREE.Quaternion; wrist: THREE.Vector3; gap: number }
const clasps = new Map<Person, Clasp>();
export const clasp = (p: Person): Clasp => {
  let c = clasps.get(p);
  if (c) return c;
  const R = handRig(p, 'R'), L = handRig(p, 'L'), k = R.k, right: Curl = { bend: [[0.15, 0.4, 0.4], ...[1, 2, 3, 4].map(() => [1.2, 1.45, 0.85])], oppose: 0.9 };
  const fist = handPills(R, right), solid = (q: THREE.Vector3) => Math.min(...fist.map((x) => pillDistance(q, x)));
  // Angles found by a search for the closest wrap that keeps every finger clear; both forearms then come in as mirror images.
  const [c1, s1, c2, s2] = [Math.cos(1.222), Math.sin(1.222), Math.cos(0.349), Math.sin(0.349)];
  const dir = R.dir.clone().multiplyScalar(c1).addScaledVector(R.palm, -s1).multiplyScalar(c2).addScaledVector(R.across, s2), face = R.dir.clone().multiplyScalar(-s1).addScaledVector(R.palm, -c1);
  const turn = handFacing(L, dir, face), knuckles = R.fingers[2].joints[1].clone().add(R.fingers[3].joints[1]).multiplyScalar(0.5);
  const open = relaxed(0.12, 0); open.bend[0] = [-0.35, 0, 0];
  const pills = handPills(L, open), centre = L.wrist.clone().lerp(L.fingers[2].joints[0], 1.2);
  const place = (d: number) => knuckles.clone().addScaledVector(face, -d).sub(centre.clone().sub(L.wrist).applyQuaternion(turn));
  let far = 0.13 * k;
  const room = (d: number) => { const w = place(d), q = V(); let m = 9; for (const x of pills) for (let i = 0; i <= 5; i++) { q.copy(x.a).lerp(x.b, i / 5).sub(L.wrist).applyQuaternion(turn).add(w); m = Math.min(m, solid(q) - x.r); } return m; };
  while (far > -0.05 && room(far - 0.001) > 0.003) far -= 0.001;
  const wrist = place(far), left = closeOn(L, (q) => solid(q.clone().sub(L.wrist).applyQuaternion(turn).add(wrist)), { gap: 0.0025, start: 0.12, oppose: 0 });
  let gap = 9;
  const q = V();
  for (const x of handPills(L, left)) for (let i = 0; i <= 8; i++) { q.copy(x.a).lerp(x.b, i / 8).sub(L.wrist).applyQuaternion(turn).add(wrist); gap = Math.min(gap, solid(q) - x.r); }
  c = { right, left, turn, wrist, gap };
  clasps.set(p, c);
  return c;
};
