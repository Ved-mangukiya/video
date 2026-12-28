import * as THREE from 'three';
import { BONE, BONES, PARENTS, SKIN_INDEX, SKIN_WEIGHT, type Person } from './humanMesh';

/** World-space delta rotation and posed joint for every bone; a pure function of its inputs. */
export interface SolvedPose {
  rot: THREE.Quaternion[];
  joint: THREE.Vector3[];
  tail: THREE.Vector3[];
}

export type HumanAction =
  | 'stand' | 'walk' | 'cane-walk' | 'sit' | 'study' | 'chai-sip' | 'conversation' | 'lie' | 'crawl' | 'clipboard' | 'wait';

export interface PoseInput {
  action: HumanAction;
  time: number;
  phase?: number;
  /** Metres per second along +Z while walking; feet stay locked to the ground at this speed. */
  speed?: number;
  /** Forward stoop of the back in radians. */
  stoop?: number;
  /** Seat height in metres for seated actions. */
  seat?: number;
  /** Desk height in metres for the study action. */
  desk?: number;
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
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const axisQ = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (x: number) => x - Math.floor(x);
export const hash = (n: number) => fract(Math.sin(n * 127.1 + 11.7) * 43758.5453);

const frame = (dir: THREE.Vector3, side: THREE.Vector3): THREE.Quaternion => {
  const d = dir.clone().normalize();
  const n = side.clone().addScaledVector(d, -side.dot(d)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, n, d.clone().cross(n)));
};
const align = (d0: THREE.Vector3, n0: THREE.Vector3, d1: THREE.Vector3, n1: THREE.Vector3) =>
  frame(d1, n1).multiply(frame(d0, n0).invert());

/** Analytic two-bone solve; returns the middle joint and the reachable end point. */
const twoBone = (root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) => {
  const line = target.clone().sub(root);
  const dist = Math.min(Math.max(line.length(), Math.abs(a - b) + 1e-3), (a + b) * 0.9995);
  line.normalize();
  const side = line.clone().cross(pole).normalize();
  const out = side.clone().cross(line).normalize();
  const cos = (a * a + dist * dist - b * b) / (2 * a * dist);
  const mid = root.clone().addScaledVector(line, a * cos).addScaledVector(out, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  return { mid, end: root.clone().addScaledVector(line, dist), side };
};

export const legLength = (p: Person) => {
  const h = (b: string) => V().fromArray(p.heads, BONE[b] * 3);
  return h('upperleg01.L').distanceTo(h('lowerleg01.L')) + h('lowerleg01.L').distanceTo(h('foot.L'));
};

export const stridePeriod = (p: Person, speed: number) => {
  const leg = legLength(p);
  const stride = 1.55 * leg * Math.sqrt(Math.max(speed, 0.15) / (1.32 * Math.sqrt(leg / 0.85)));
  return stride / Math.max(speed, 0.15);
};

export const solvePose = (person: Person, input: PoseInput): SolvedPose => {
  const { action, time, phase = 0, stoop = 0 } = input;
  const rest = BONES.map((_, i) => V().fromArray(person.heads, i * 3));
  const restTail = BONES.map((_, i) => V().fromArray(person.tails, i * 3));
  const rot = BONES.map(() => new THREE.Quaternion());
  const joint = rest.map((v) => v.clone());
  const at = (b: string) => BONE[b];
  const place = (b: number) => {
    const p = PARENTS[b];
    joint[b].copy(rest[b]).sub(rest[p]).applyQuaternion(rot[p]).add(joint[p]);
  };
  const setFK = (b: string, q: THREE.Quaternion) => { const i = at(b); place(i); rot[i].copy(q); };

  const walking = action === 'walk' || action === 'cane-walk';
  const seated = action === 'sit' || action === 'study';
  const speed = input.speed ?? (action === 'cane-walk' ? 0.42 : 1.05);
  const leg = legLength(person);
  const k = person.height / 1.75;
  const T = stridePeriod(person, speed);
  const cycle = fract(time / T + phase / (2 * Math.PI));
  const breath = Math.sin(time * 1.55 + phase);
  const weightShift = walking || seated ? 0 : Math.sin(time * 0.37 + phase * 1.7);

  // --- pelvis -------------------------------------------------------------
  const hipY = rest[at('upperleg01.L')].y;
  const ankleY = rest[at('foot.L')].y;
  const pelvisDrop = seated
    ? (input.seat ?? 0.45) + 0.085 * k - hipY
    : walking
      ? -0.028 * leg - 0.012 * k * Math.cos(cycle * 4 * Math.PI) - stoop * 0.05
      : -0.008 * k - stoop * 0.05;
  const sway = walking ? 0.016 * k * Math.sin(cycle * 2 * Math.PI + 0.6) : weightShift * 0.012 * k;
  const root = at('root');
  joint[root].add(V(sway, pelvisDrop, seated ? 0 : -stoop * 0.1));
  const pelvisYaw = walking ? 0.09 * Math.cos(cycle * 2 * Math.PI) : 0;
  const pelvisQ = axisQ(Y, pelvisYaw)
    .multiply(axisQ(Z, walking ? 0.03 * Math.sin(cycle * 2 * Math.PI) : -weightShift * 0.018))
    .multiply(axisQ(X, seated ? -0.12 : stoop * 0.25));
  rot[root].copy(pelvisQ);

  // --- spine, neck, head ----------------------------------------------------
  const lean = stoop + (action === 'study' ? 0.2 : seated ? 0.1 : walking ? 0.035 : 0) + breath * 0.006;
  const chain = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'];
  chain.forEach((b, i) => {
    const t = (i + 1) / chain.length;
    setFK(b, axisQ(Y, pelvisYaw * (1 - 1.9 * t)).multiply(axisQ(Z, weightShift * 0.012 * t)).multiply(axisQ(X, lean * t + (seated ? -0.1 * (1 - t) : 0))));
  });
  // Eyes and head drift slowly between fixation points instead of swinging like a pendulum.
  const beat = time * 0.42 + phase * 3.1;
  const n = Math.floor(beat), e = smooth((beat - n) * 3.2);
  const gaze = (seed: number) => mix(hash(n + seed) - 0.5, hash(n + 1 + seed) - 0.5, e);
  const base: [number, number, number] =
    action === 'study' ? [0.32, 0, 0] : action === 'chai-sip' ? [0.05, 0, 0] : action === 'clipboard' ? [0.28, 0.1, 0] : [0.02, 0, 0];
  const look = input.look ?? [0, 0, 0];
  const pitch = base[0] + look[0] + gaze(3) * 0.07;
  const yaw = base[1] + look[1] + gaze(17) * (walking ? 0.12 : 0.3);
  const roll = base[2] + look[2] + gaze(29) * 0.06;
  const headQ = axisQ(Y, yaw).multiply(axisQ(X, pitch)).multiply(axisQ(Z, roll));
  const chestQ = rot[at('spine01')];
  ['neck01', 'neck02', 'neck03'].forEach((b, i) => setFK(b, chestQ.clone().slerp(headQ, 0.2 + i * 0.25)));
  setFK('head', headQ);
  setFK('jaw', headQ.clone().multiply(axisQ(X, action === 'conversation' ? 0.05 + 0.05 * Math.max(0, Math.sin(time * 9.1 + phase) * Math.sin(time * 3.3)) : 0)));

  // --- legs -----------------------------------------------------------------
  const duty = 0.62;
  const stride = speed * T;
  (['L', 'R'] as const).forEach((s) => {
    const sgn = s === 'L' ? 1 : -1;
    const [u1, u2, l1, l2, foot, toe] = ['upperleg01.', 'upperleg02.', 'lowerleg01.', 'lowerleg02.', 'foot.', 'toe3-1.'].map((b) => at(b + s));
    place(u1);
    const hip = joint[u1];
    const ball0 = rest[toe];
    const track = (walking ? 0.055 : 0.1) * k;
    const ball = V(sgn * track, ball0.y, ball0.z - rest[foot].z + rest[root].z);
    let footPitch = 0;
    let toeBend = 0;
    let lift = 0;
    const heelLen = 0.05 * k;
    if (walking) {
      const f = fract(cycle + (s === 'L' ? 0 : 0.5));
      if (f < duty) {
        ball.z += stride * duty * (0.5 - f / duty);
        footPitch = f < 0.09 ? -0.3 * (1 - smooth(f / 0.09)) : f > 0.36 ? 0.95 * smooth((f - 0.36) / (duty - 0.36)) * Math.min(1, speed + 0.25) : 0;
      } else {
        const g = (f - duty) / (1 - duty);
        ball.z += stride * duty * (-0.5 + smooth(g));
        footPitch = mix(0.95 * Math.min(1, speed + 0.25), -0.3, smooth(g * 1.15));
        lift = (action === 'cane-walk' ? 0.035 : 0.055) * k * Math.sin(Math.PI * g);
      }
      if (action === 'cane-walk') footPitch *= 0.55;
      if (footPitch > 0) toeBend = -footPitch * (f < duty ? 0.95 : 0.4);
    } else if (seated) {
      ball.z += rest[u1].distanceTo(rest[l1]) * 0.98 + (s === 'R' ? 0.05 * k : 0);
      ball.x = sgn * 0.12 * k;
      const rest3 = s === 'L' ? input.footL : input.footR;
      if (rest3) { ball.x = rest3[0]; lift = rest3[1]; ball.z = rest3[2]; }
    } else {
      ball.z += s === 'L' ? 0.035 * k : -0.02 * k;
    }
    const outYaw = sgn * (walking ? 0.09 : 0.2);
    const footQ = axisQ(Y, outYaw - sgn * 0.12).multiply(axisQ(X, footPitch));
    // Heel strike pivots on the heel, push-off pivots on the ball of the foot.
    const ankle = rest[foot].clone().sub(ball0).applyQuaternion(footQ).add(ball);
    ankle.y += lift + (footPitch < 0 ? Math.sin(-footPitch) * (ball0.z - rest[foot].z + heelLen) - heelLen * 0.0 : 0);
    if (footPitch < 0) ankle.y = lift + ankleY + Math.sin(-footPitch) * heelLen * 0.6;
    const pole = V(sgn * (seated ? 0.12 : 0.1), seated ? 0.6 : 0, 1).normalize();
    const { mid, end } = twoBone(hip, ankle, rest[u1].distanceTo(rest[l1]), rest[l1].distanceTo(rest[foot]), pole);
    const sideRest = rest[foot].clone().sub(rest[u1]).cross(V(sgn * 0.12, 0, 1)).normalize();
    const sidePosed = end.clone().sub(hip).cross(pole).normalize();
    const thighQ = align(rest[l1].clone().sub(rest[u1]), sideRest, mid.clone().sub(hip), sidePosed);
    const shinQ = align(rest[foot].clone().sub(rest[l1]), sideRest, end.clone().sub(mid), sidePosed);
    rot[u1].copy(thighQ); place(u2); rot[u2].copy(thighQ);
    joint[l1].copy(mid); rot[l1].copy(shinQ);
    place(l2); rot[l2].copy(shinQ);
    joint[foot].copy(end); rot[foot].copy(footQ);
    place(toe); rot[toe].copy(footQ.clone().multiply(axisQ(X, toeBend)));
  });

  // --- arms -----------------------------------------------------------------
  const swing = walking ? Math.cos(cycle * 2 * Math.PI) * Math.min(0.42, 0.16 + speed * 0.2) : 0;
  (['L', 'R'] as const).forEach((s) => {
    const sgn = s === 'L' ? 1 : -1;
    const [cl, sh, u1, u2, l1, l2, wr] = ['clavicle.', 'shoulder01.', 'upperarm01.', 'upperarm02.', 'lowerarm01.', 'lowerarm02.', 'wrist.'].map((b) => at(b + s));
    place(cl); rot[cl].copy(chestQ).multiply(axisQ(Z, sgn * (0.012 * breath - 0.09)));
    place(sh); rot[sh].copy(rot[cl]).multiply(axisQ(Z, -sgn * 0.17));
    place(u1);
    const shoulder = joint[u1];
    const A = rest[u1].distanceTo(rest[l1]);
    const B = rest[l1].distanceTo(rest[wr]);
    const chest = joint[at('spine01')];
    const local = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(chestQ);
    const armSwing = s === 'L' ? -swing : swing;
    const hang = (forward: number, flex: number, out: number) =>
      shoulder.clone()
        .add(local(sgn * Math.sin(out), -Math.cos(out) * Math.cos(forward), Math.sin(forward)).normalize().multiplyScalar(A))
        .add(local(sgn * Math.sin(out) * 0.35, -Math.cos(forward + flex), Math.sin(forward + flex)).normalize().multiplyScalar(B));
    let target = hang(-0.05 + armSwing + (walking ? 0 : 0.01 * breath), 0.24 + Math.max(0, armSwing) * 0.7, input.armOut ?? 0.1);
    let pole = local(sgn * 0.45, 0, -1);
    let grip = 0.42;
    let palm: THREE.Quaternion | null = null;

    if (action === 'sit') {
      target = V(sgn * 0.13 * k, joint[at('upperleg01.L')].y + 0.115 * k, joint[root].z + rest[at('upperleg01.L')].distanceTo(rest[at('lowerleg01.L')]) * 0.72);
      pole = local(sgn * 0.8, 0.0, -1); grip = 0.22;
    } else if (action === 'study') {
      const write = s === 'R' ? Math.sin(time * 5.2 + phase) * 0.008 : 0;
      target = V(sgn * (s === 'R' ? 0.13 : 0.19) * k + write + (s === 'R' ? fract(time * 0.13) * 0.05 : 0), (input.desk ?? 0.74) + 0.045 * k, joint[root].z + 0.42 * k);
      pole = local(sgn * 1, -0.35, -0.5); grip = s === 'R' ? 0.62 : 0.2;
    } else if (action === 'chai-sip') {
      const cycleSip = fract(time / 6.5 + phase * 0.21);
      const up = s === 'R' ? smooth(cycleSip * 7) * (1 - smooth((cycleSip - 0.36) * 6)) : 0;
      if (s === 'R') {
        target = chest.clone().add(local(-0.12 * k, mix(-0.16, 0.115, up) * k, mix(0.3, 0.215, up) * k));
        pole = local(-0.7, -1, -0.25); grip = 0.72;
        palm = axisQ(Y, 0.5).multiply(axisQ(Z, 1.0)).multiply(axisQ(X, -0.5 - up * 0.35));
      }
    } else if (action === 'conversation') {
      const beatHand = Math.sin(time * (s === 'R' ? 1.9 : 1.35) + phase + (s === 'R' ? 0 : 1.7));
      target = chest.clone().add(local(sgn * (0.2 + 0.03 * beatHand) * k, (-0.2 + 0.05 * beatHand) * k, (0.27 + 0.03 * beatHand) * k));
      pole = local(sgn * 0.8, -1, -0.5); grip = 0.3 + 0.12 * beatHand;
    } else if (action === 'wait' && s === 'R') {
      target = hang(0.05, 0.3, 0.13);
    } else if (action === 'clipboard') {
      target = chest.clone().add(local(sgn * (s === 'L' ? 0.1 : 0.12) * k, (s === 'L' ? -0.17 : -0.1) * k, 0.27 * k));
      pole = local(sgn * 0.9, -1, -0.35); grip = 0.6;
    } else if (action === 'cane-walk' && s === 'R') {
      const reach = Math.cos(cycle * 2 * Math.PI) * stride * 0.18;
      target = V(-0.27 * k, 0.86 * k, 0.2 * k + reach); pole = local(-0.5, -0.2, -1); grip = 0.85;
    }
    const override = s === 'L' ? input.handL : input.handR;
    if (override) { target = V(...override); pole = local(sgn * 0.7, -0.8, -0.6); }

    const { mid, end } = twoBone(shoulder, target, A, B, pole);
    const line0 = rest[wr].clone().sub(rest[u1]);
    const pole0 = rest[l1].clone().sub(rest[u1]);
    const side0 = line0.clone().cross(pole0).normalize();
    const side1 = end.clone().sub(shoulder).cross(pole).normalize();
    const upQ = align(rest[l1].clone().sub(rest[u1]), side0, mid.clone().sub(shoulder), side1);
    const foreQ = align(rest[wr].clone().sub(rest[l1]), side0, end.clone().sub(mid), side1);
    rot[u1].copy(rot[sh].clone().slerp(upQ, 0.82)); place(u2);
    rot[u1].copy(upQ); place(u2); rot[u2].copy(upQ);
    joint[l1].copy(mid); rot[l1].copy(foreQ);
    const handQ = palm ? foreQ.clone().slerp(palm, 0.55) : foreQ.clone();
    if (action === 'study' || action === 'sit') handQ.slerp(axisQ(Y, sgn * -0.9).multiply(axisQ(Z, sgn * 0.55)), action === 'study' ? 0.45 : 0.3);
    const bend = s === 'L' ? input.wristL : input.wristR;
    if (bend) handQ.premultiply(chestQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...bend))).multiply(chestQ.clone().invert()));
    grip = (s === 'L' ? input.gripL : input.gripR) ?? grip;
    place(l2); rot[l2].copy(foreQ).slerp(handQ, 0.4);
    joint[wr].copy(end); rot[wr].copy(handQ);

    // --- fingers: curl around each finger's own hinge -----------------------
    const across = rest[at('finger5-1.' + s)].clone().sub(rest[at('finger2-1.' + s)]);
    for (let f = 1; f <= 5; f++) {
      const along = rest[at(`finger${f}-2.${s}`)].clone().sub(rest[at(`finger${f}-1.${s}`)]).normalize();
      const palmNormal = across.clone().cross(along).multiplyScalar(sgn).normalize();
      const hinge = f === 1 ? across.clone().normalize().multiplyScalar(-1).cross(along).cross(along).normalize() : along.clone().cross(palmNormal).normalize();
      const amount = f === 1 ? grip * 0.35 : grip * (0.85 + 0.08 * f);
      // Relaxed fingers lie together; the rest pose has them fanned out.
      const middle = rest[at('finger3-2.' + s)].clone().sub(rest[at('finger3-1.' + s)]).normalize();
      let q = handQ.clone();
      if (f !== 1) q.multiply(new THREE.Quaternion().setFromUnitVectors(along, along.clone().lerp(middle, 0.72).normalize()));
      else q.multiply(new THREE.Quaternion().setFromUnitVectors(along, along.clone().lerp(middle, 0.3).normalize()));
      for (let j = 1; j <= 3; j++) {
        const i = at(`finger${f}-${j}.${s}`);
        q = q.clone().multiply(axisQ(hinge, amount * (j === 1 ? 0.7 : j === 2 ? 1 : 0.7)));
        place(i); rot[i].copy(q);
      }
    }
  });

  // --- eyes and lids ----------------------------------------------------------
  const blinkEvery = 3.4 + hash(phase * 7.3) * 1.8;
  const b = fract(time / blinkEvery + hash(phase + 0.31)) * blinkEvery;
  const closed = action === 'lie' ? 1 : b < 0.2 ? Math.sin((b / 0.2) * Math.PI) : 0;
  const eyeYaw = gaze(47) * 0.25, eyePitch = gaze(61) * 0.1 + (action === 'study' || action === 'clipboard' ? 0.18 : 0);
  (['L', 'R'] as const).forEach((s) => {
    setFK('eye.' + s, headQ.clone().multiply(axisQ(Y, eyeYaw)).multiply(axisQ(X, eyePitch)));
    setFK('orbicularis03.' + s, headQ.clone().multiply(axisQ(X, closed * 0.62 + eyePitch * 0.4)));
  });

  const tail = BONES.map((_, i) => restTail[i].clone().sub(rest[i]).applyQuaternion(rot[i]).add(joint[i]));
  return { rot, joint, tail };
};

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
