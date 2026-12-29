import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Outfit } from '../humans/Human';
import { BODY, BONE, BONES, SKIN_INDEX, vertexAt, type Person } from '../humans/humanMesh';
import { landmarks, rayBody } from '../humans/garments';
import { CANE_TURN, HELD, type PropName, type SolvedPose } from '../humans/pose';
import { V } from './ikSolver';

/** Rigid pieces, each tied to one bone (in rest-pose metres) or to something in the hand (around its middle). */
export interface HardParts { solid: Rigid | null; clear: Rigid | null }
export interface Rigid { geo: THREE.BufferGeometry; rest: Float32Array; restN: Float32Array; owner: Uint8Array; owners: string[]; triangles: number }
interface Piece { geo: THREE.BufferGeometry; color: string; rough: number; metal: number; owner: string; alpha?: number }

const UP = V(0, 1, 0);
const rod = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 6, caps = false) => new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sides, 1, !caps).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
const pipe = (pts: THREE.Vector3[], r: number, steps: number, sides: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, r, sides);
const slab = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);
const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));

const merge = (pieces: Piece[], clear: boolean): Rigid | null => {
  if (!pieces.length) return null;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], fin: number[] = [], idx: number[] = [], owner: number[] = [], owners: string[] = [];
  for (const p of pieces) {
    const base = pos.length / 3, P = p.geo.getAttribute('position'), N = p.geo.getAttribute('normal'), c = new THREE.Color(p.color);
    let o = owners.indexOf(p.owner); if (o < 0) o = owners.push(p.owner) - 1;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); if (clear) col.push(p.alpha ?? 0.12); fin.push(p.rough, p.metal); owner.push(o); }
    if (p.geo.index) for (const i of Array.from(p.geo.index.array)) idx.push(base + i); else for (let i = 0; i < P.count; i++) idx.push(base + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, clear ? 4 : 3)); geo.setAttribute('aFinish', new THREE.Float32BufferAttribute(fin, 2)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.9);
  return { geo, rest: Float32Array.from(pos), restN: Float32Array.from(nor), owner: Uint8Array.from(owner), owners, triangles: idx.length / 3 };
};

export const buildHardParts = (person: Person, o: Outfit, held: PropName[], level: 0 | 1 | 2): HardParts => {
  const k = person.height / 1.75, h = (b: string) => V().fromArray(person.heads, BONE[b] * 3), fine = [1, 0.7, 0.45][level], n = (x: number, min = 3) => Math.max(min, Math.round(x * fine));
  const solid: Piece[] = [], clear: Piece[] = [], add = (owner: string, geo: THREE.BufferGeometry, color: string, rough = 0.5, metal = 0) => { solid.push({ geo, color, rough, metal, owner }); };
  const eye = h('eye.L'), { shoulder, waist } = landmarks(person);
  let earX = 0;
  for (const v of BODY.cornerVert) if (SKIN_INDEX[v * 4] === BONE.head) earX = Math.max(earX, person.rest[v * 3]);

  if (o.spectacles) {
    const s = Math.sqrt(k), r = 0.0215 * s, z = eye.z + 0.0285 * s, y = eye.y - 0.004, dark = '#2a211a', x = eye.x * 1.04;
    for (const e of [-1, 1]) {
      const lens = (g: THREE.BufferGeometry) => place(g.scale(1.14, 0.9, 1), e * x, y, z, -0.07, e * 0.1, 0);
      add('head', lens(new THREE.TorusGeometry(r, 0.0013, n(5), n(22, 10))), dark, 0.35, 0.4);
      if (level < 2) clear.push({ geo: lens(new THREE.CircleGeometry(r, n(20))), color: '#ffffff', rough: 0, metal: 0, owner: 'head' });
      // The arm runs back over the ear and bends down behind it.
      add('head', pipe([V(e * (x + r * 1.12), y + 0.007, z - 0.003), V(e * (earX - 0.012), y + 0.009, z - 0.045 * s), V(e * (earX - 0.01), y + 0.007, z - 0.088 * s), V(e * (earX - 0.013), y - 0.016, z - 0.106 * s)], 0.0012, n(9), n(5)), dark, 0.35, 0.4);
      if (level === 0) add('head', place(new THREE.SphereGeometry(0.0026, 5, 4).scale(0.6, 1.4, 1), e * 0.0088 * s, y - 0.006, z - 0.004), '#cbbfae', 0.4);
    }
    add('head', pipe([V(-(x - r * 1.1), y + 0.004, z), V(0, y + 0.0085, z + 0.0025), V(x - r * 1.1, y + 0.004, z)], 0.0013, n(6), n(5)), dark, 0.35, 0.4);
  }
  if (o.bindi) { const v = vertexAt(0.8185, 0.4818) * 3; add('head', place(new THREE.CircleGeometry(0.0036, n(14, 6)), 0, person.rest[v + 1], person.rest[v + 2] + 0.0011, -0.12), '#7a1016', 0.7); }
  if (o.headphones) {
    const mid = (person.height + h('head').y) / 2, z = eye.z - 0.075;
    add('head', place(new THREE.TorusGeometry(0.1, 0.0075, n(7), n(22), Math.PI).scale((earX + 0.02) / 0.1, (person.height - mid + 0.026) / 0.1, 1), 0, mid + 0.004, z), '#202226', 0.45);
    for (const e of [-1, 1]) { add('head', place(new THREE.CylinderGeometry(0.036, 0.034, 0.02, n(18), 1), e * (earX + 0.017), mid - 0.008, z, 0, 0, Math.PI / 2), '#26282c', 0.4); add('head', place(new THREE.TorusGeometry(0.024, 0.0115, n(6), n(16)), e * (earX + 0.004), mid - 0.008, z, 0, Math.PI / 2), '#141416', 0.8); }
  }
  if (o.backpack) {
    const y = (shoulder[1] + waist) / 2 - 0.005 * k, back = rayBody(person, [0, y, h('neck01').z], [0, 0, -1], false).t, z = h('neck01').z - back - 0.092 * k;
    add('spine02', place(slab(0.29 * k, 0.4 * k, 0.13 * k, 0.04 * k), 0, y, z), o.backpack, 0.85); add('spine02', place(slab(0.23 * k, 0.19 * k, 0.05 * k, 0.02 * k), 0, y - 0.075 * k, z - 0.08 * k), o.backpack, 0.8);
    add('spine02', place(new THREE.BoxGeometry(0.2 * k, 0.004, 0.004), 0, y + 0.026 * k, z - 0.107 * k), '#b9b2a4', 0.35, 0.8);
    add('spine02', place(new THREE.TorusGeometry(0.028 * k, 0.006 * k, n(5), n(12), Math.PI), 0, y + 0.197 * k, z), '#22252a', 0.9);
  }
  if (o.satchel) {
    const x = -0.235 * k, y = waist - 0.17 * k;
    add('root', place(slab(0.075 * k, 0.24 * k, 0.32 * k, 0.018), x, y, 0.01, 0, 0, -0.04), o.satchel, 0.5); add('root', place(slab(0.014, 0.15 * k, 0.324 * k, 0.006), x - 0.041 * k, y + 0.05 * k, 0.01, 0, 0, -0.04), o.satchel, 0.42);
    add('root', place(new THREE.BoxGeometry(0.004, 0.02, 0.03), x - 0.051 * k, y - 0.02 * k, 0.01), '#b08a4a', 0.3, 0.9);
  }
  if (o.watch) {
    // The strap follows the outline of this wrist, a millimetre off the skin.
    const a = h('lowerarm02.L'), b = h('wrist.L'), dir = b.clone().sub(a).normalize(), at = a.clone().lerp(b, 0.82), out = V(1, 0.15, 0).addScaledVector(dir, -dir.x - 0.15 * dir.y).normalize(), side = dir.clone().cross(out), sides = n(20, 8), reach = new Array(sides).fill(0), q = V();
    for (const v of new Set(BODY.cornerVert)) if (/^(lowerarm02|wrist)\.L$/.test(BONES[SKIN_INDEX[v * 4]])) {
      q.fromArray(person.rest, v * 3).sub(at); if (Math.abs(q.dot(dir)) > 0.02 * k) continue;
      const t = Math.atan2(q.dot(side), q.dot(out)) / (2 * Math.PI), r = Math.hypot(q.dot(out), q.dot(side));
      for (let i = 0; i < sides; i++) { const d = Math.abs(((t - i / sides + 1.5) % 1) - 0.5) * 2 * Math.PI; if (d < 0.5) reach[i] = Math.max(reach[i], r * Math.cos(d)); }
    }
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= sides; i++) { const t = (i / sides) * 2 * Math.PI, r = (reach[i % sides] || 0.028 * k) + 0.0012; for (const [e, up] of [[-0.0085, 0], [-0.0075, 0.0018], [0.0075, 0.0018], [0.0085, 0]]) pos.push(...at.clone().addScaledVector(out, Math.cos(t) * (r + up)).addScaledVector(side, Math.sin(t) * (r + up)).addScaledVector(dir, e).toArray()); if (i) for (let c = 0; c < 3; c++) { const m = (i - 1) * 4 + c; idx.push(m, m + 1, m + 5, m, m + 5, m + 4); } }
    const strap = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); strap.setIndex(idx); strap.computeVertexNormals();
    add('lowerarm02.L', strap, '#2a211c', 0.5);
    add('lowerarm02.L', rod(at.clone().addScaledVector(out, reach[0] + 0.001), at.clone().addScaledVector(out, reach[0] + 0.0092), 0.0165, 0.0155, n(18), true), '#c9cbca', 0.25, 0.9);
    add('lowerarm02.L', rod(at.clone().addScaledVector(out, reach[0] + 0.0092), at.clone().addScaledVector(out, reach[0] + 0.0096), 0.0135, 0.0135, n(16), true), '#efece2', 0.35);
  }
  if (o.badge) {
    // Blank identity card on its ribbon: a coloured header, a portrait box and lines, no names.
    const y = shoulder[1] - 0.235 * k, z = h('neck01').z + rayBody(person, [0, y, h('neck01').z], [0, 0, 1], false).t + (o.over ? 0.03 : 0.031) * k, card = (w: number, t: number, dx: number, dy: number, dz: number, c: string) => add('spine03', place(new THREE.BoxGeometry(w, t, 0.0016), dx, y + dy, z + dz, -0.12), c, 0.35);
    card(0.056, 0.084, 0, 0, 0, '#eceeea'); card(0.056, 0.017, 0, 0.0335, 0.0052, '#2f6f73');
    if (level < 2) { card(0.02, 0.025, -0.012, 0.007, 0.0014, '#a3aeb0'); [0, 1, 2].forEach((i) => card(0.034 - i * 0.006, 0.0025, 0, -0.016 - i * 0.008, -0.0012 - i * 0.001, '#6b767a')); }
  }
  if (o.stethoscope) {
    const y = shoulder[1] - 0.2 * k, x = 0.085 * k, z = h('neck01').z + rayBody(person, [x, y, h('neck01').z], [0, 0, 1], false).t + 0.036 * k;
    add('spine03', place(new THREE.CylinderGeometry(0.0215, 0.0215, 0.009, n(20), 1), x, y - 0.012 * k, z, Math.PI / 2 - 0.1), '#c4c8ca', 0.22, 0.95); add('spine03', place(new THREE.CylinderGeometry(0.0165, 0.0165, 0.0095, n(16), 1), x, y - 0.012 * k, z + 0.001, Math.PI / 2 - 0.1), '#e6e6e0', 0.5);
  }
  if (o.pocketPen) { const x = 0.085 * k, y = shoulder[1] - 0.115 * k, z = h('neck01').z + rayBody(person, [x, y, h('neck01').z], [0, 0, 1], false).t + 0.036 * k; add('spine02', rod(V(x, y - 0.03, z), V(x, y + 0.03, z - 0.006), 0.0036, 0.0036, n(7), true), '#1f3350', 0.35); add('spine02', rod(V(x, y + 0.003, z + 0.004), V(x, y + 0.028, z + 0.0015), 0.001, 0.001, 4), '#c9ccd0', 0.2, 0.9); }

  if (held.includes('cane')) {
    const L = 0.85 * k, wood = '#4a2f1c', along = (z: number, y: number) => V(Math.sin(CANE_TURN) * z, y, Math.cos(CANE_TURN) * z), neck = along(0.056, -0.042), foot = V(0, -L, 0), at = (t: number) => foot.clone().lerp(neck, t);
    // Crook handle: straight where the hand lies, the shaft in front of the index finger, the end curling down behind.
    add('cane', rod(at(0.028), at(1.004), 0.0085, HELD.cane.r, n(9)), wood, 0.32);
    add('cane', pipe([neck, along(0.05, -0.013), along(0.03, 0), along(0, 0), along(-0.045, 0), along(-0.07, -0.013), along(-0.079, -0.038)], HELD.cane.r, n(16), n(8)), wood, 0.32);
    add('cane', rod(at(0.955), at(0.975), 0.0122, 0.0122, n(12)), '#b28a45', 0.28, 0.95); add('cane', rod(foot, at(0.034), 0.0135, 0.0105, n(10), true), '#1b1a19', 0.9);
  }
  if (held.includes('glass')) {
    const { half } = HELD.glass;
    clear.push({ geo: new THREE.CylinderGeometry(0.0255, 0.0205, half * 2, n(20), 1, true), color: '#eef4f2', rough: 0, metal: 0, owner: 'glass', alpha: 0.3 }, { geo: new THREE.CylinderGeometry(0.0205, 0.02, 0.006, n(16)).translate(0, -half + 0.003, 0), color: '#dfe9e6', rough: 0, metal: 0, owner: 'glass', alpha: 0.4 });
    add('glass', new THREE.CylinderGeometry(0.0236, 0.0198, 0.05, n(18)).translate(0, -half + 0.031, 0), '#9a5a2c', 0.25);
    if (level < 2) add('glass', new THREE.TorusGeometry(0.0255, 0.0007, 4, n(20)).rotateX(Math.PI / 2).translate(0, half, 0), '#dfe8e6', 0.1);
  }
  if (held.includes('pen')) { add('pen', rod(V(0, 0.012, 0), V(0, 0.142, 0), 0.0038, 0.0038, n(8), true), '#20304e', 0.35); add('pen', rod(V(0, 0, 0), V(0, 0.012, 0), 0.0006, 0.0034, n(8)), '#c9ccd0', 0.25, 0.9); add('pen', rod(V(0.0044, 0.098, 0), V(0.0044, 0.138, 0), 0.0008, 0.0008, 4), '#c9ccd0', 0.25, 0.9); }
  if (held.includes('stamp')) { add('stamp', rod(V(0, -0.03, 0), V(0, 0.022, 0), 0.0095, 0.012, n(14)), '#5a3018', 0.35); add('stamp', place(new THREE.SphereGeometry(0.0152, n(14), n(8)), 0, 0.026, 0), '#5a3018', 0.35); add('stamp', place(slab(0.05, 0.016, 0.034, 0.003), 0, -0.038, 0), '#6b3a1e', 0.4); add('stamp', place(new THREE.BoxGeometry(0.046, 0.005, 0.03), 0, -0.0485, 0), '#7b2f3c', 0.9); }
  if (held.includes('clipboard')) {
    const { x, y, z } = HELD.board;
    // Board, sheet and clip. +Z faces the reader and -Y is the lower edge; the hand's own axes are handled by the pose.
    add('clipboard', slab(x * 2, y * 2, z * 2, 0.0025), '#6b4a2f', 0.6); add('clipboard', place(new THREE.BoxGeometry(x * 1.82, y * 1.8, 0.0009), 0, 0.01, z + 0.0006), '#f1eee4', 0.9);
    const ink = (w: number, dx: number, dy: number, t = 0.0014) => add('clipboard', place(new THREE.PlaneGeometry(w, t), dx, dy, z + 0.0014), '#59636f', 1);
    if (level < 2) { ink(0.12, -0.02, -0.108, 0.004); for (let i = 0; i < (level ? 6 : 12); i++) ink(0.15 - 0.045 * ((i * 7) % 5) / 5, -0.012 - 0.02 * ((i * 3) % 4) / 4, -0.088 + i * (level ? 0.036 : 0.018)); }
    add('clipboard', place(slab(0.09, 0.024, 0.009, 0.003), 0, -y + 0.012, z + 0.004), '#b8bcc0', 0.3, 0.9);
  }
  return { solid: merge(solid, false), clear: merge(clear, true) };
};

const q = new THREE.Quaternion(), t = new THREE.Vector3(), m = new THREE.Matrix4();
/** Moves every rigid piece with its bone or its hand. */
export const poseHardParts = (person: Person, r: Rigid, pose: SolvedPose) => {
  const P = r.geo.getAttribute('position') as THREE.BufferAttribute, N = r.geo.getAttribute('normal') as THREE.BufferAttribute;
  const mats = r.owners.map((name) => {
    const prop = pose.props[name as PropName];
    if (prop) { q.copy(prop.q); t.copy(prop.p); } else { const b = BONE[name] ?? 0; q.copy(pose.rot[b]); t.fromArray(person.heads, b * 3).applyQuaternion(q).negate().add(pose.joint[b]); }
    return Float32Array.from(m.makeRotationFromQuaternion(q).setPosition(t).elements);
  });
  const p = P.array as Float32Array, n = N.array as Float32Array, a = r.rest, b = r.restN;
  for (let i = 0; i < r.owner.length; i++) {
    const e = mats[r.owner[i]], o = i * 3;
    for (let c = 0; c < 3; c++) { p[o + c] = e[c] * a[o] + e[4 + c] * a[o + 1] + e[8 + c] * a[o + 2] + e[12 + c]; n[o + c] = e[c] * b[o] + e[4 + c] * b[o + 1] + e[8 + c] * b[o + 2]; }
  }
  P.needsUpdate = true; N.needsUpdate = true;
};
