import * as THREE from 'three';

/** Closed-form limb solving shared by every figure. No state, so any frame can be rendered first. */
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
export const axisQ = (axis: THREE.Vector3, angle: number) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const fract = (x: number) => x - Math.floor(x);
export const hermite = (a: number, va: number, b: number, vb: number, t: number) => {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * va + (3 * t2 - 2 * t3) * b + (t3 - t2) * vb;
};

const frame = (dir: THREE.Vector3, side: THREE.Vector3): THREE.Quaternion => {
  const d = dir.clone().normalize();
  const n = side.clone().addScaledVector(d, -side.dot(d)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, n, d.clone().cross(n)));
};
/** Rotation that carries one direction and side vector onto another pair. */
export const align = (d0: THREE.Vector3, n0: THREE.Vector3, d1: THREE.Vector3, n1: THREE.Vector3) => frame(d1, n1).multiply(frame(d0, n0).invert());

/** Law of cosines: middle joint and reachable end. `reach` below 1 keeps the joint from locking straight. */
export const twoBone = (root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3, reach = 0.995) => {
  const line = target.clone().sub(root);
  const d = clamp(line.length(), Math.max(0.05, Math.abs(a - b) + 1e-3), (a + b) * reach);
  line.normalize();
  const side = line.clone().cross(pole).normalize();
  const out = side.clone().cross(line).normalize();
  const cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const mid = root.clone().addScaledVector(line, a * cos).addScaledVector(out, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  return { mid, end: root.clone().addScaledVector(line, d), side };
};

/** The middle joint can turn around the line from root to end; picks the turn with the lowest cost. */
export const swivelPole = (root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, first: THREE.Vector3, cost: (mid: THREE.Vector3) => number): THREE.Vector3 => {
  const line = target.clone().sub(root).normalize();
  const at = (angle: number) => first.clone().applyAxisAngle(line, angle);
  const score = (angle: number) => cost(twoBone(root, target, a, b, at(angle)).mid) + 0.004 * angle * angle;
  let best = 0, low = score(0);
  for (const span of [0.12, 0.02, 0.004]) {
    const centre = best;
    for (let i = -20; i <= 20; i++) { const s = score(centre + i * span); if (s < low) { low = s; best = centre + i * span; } }
  }
  return at(best);
};

export interface Pill { a: THREE.Vector3; b: THREE.Vector3; r: number }
/** Signed distance from a point to a rounded rod. */
export const pillDistance = (p: THREE.Vector3, { a, b, r }: Pill) => {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, px = p.x - a.x, py = p.y - a.y, pz = p.z - a.z;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - r;
};
/** Signed distance from a point to a box, given in the box's own axes. */
export const boxDistance = (p: THREE.Vector3, half: THREE.Vector3) => {
  const x = Math.abs(p.x) - half.x, y = Math.abs(p.y) - half.y, z = Math.abs(p.z) - half.z;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z));
};
