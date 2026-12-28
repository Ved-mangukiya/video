import * as THREE from 'three';
import type { V3 } from '../types';
import type { VehicleKit } from './Assembly';
import { at, bar, few, isFar, lathe, pad, plateOf, rounded, tube, type Pt } from './geometryHelpers';

/** Upholstered pad: crowned top, soft edges, stitched ribs across the width. Centre at the base. */
export const cushion = (w: number, h: number, d: number, o: { ribs?: number; ribDepth?: number; crown?: number; r?: number; seg?: [number, number]; along?: 'x' | 'z'; dish?: number } = {}): THREE.BufferGeometry => {
  const { ribDepth = 0.006, crown = 0.018, r = 0.03, along = 'x', dish = 0 } = o, ribs = isFar() ? 0 : o.ribs ?? 0, seg = isFar() ? [4, 5] : (o.seg ?? [22, 30]).map((n) => few(n, 8));
  const g = new THREE.BoxGeometry(w, h, d, seg[0], isFar() ? 2 : 3, seg[1]), p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), half = new THREE.Vector3(w / 2, h / 2, d / 2), q = Math.min(r, h * 0.48, w * 0.45, d * 0.45);
  const inner = half.clone().subScalar(q);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.copy(v).clamp(inner.clone().negate(), inner);
    const n = v.clone().sub(c); if (n.lengthSq() > 1e-12) v.copy(c).add(n.setLength(Math.min(n.length(), q)));
    const u = v.x / half.x, t = v.z / half.z, up = THREE.MathUtils.smoothstep(v.y, -h * 0.1, h * 0.5);
    let y = v.y + up * (crown * (1 - u * u) * (1 - 0.6 * t * t) - dish * (1 - Math.abs(u)) * (1 - u * u));
    if (ribs) { const s = ((along === 'x' ? t : u) * 0.5 + 0.5) * ribs, f = Math.abs(s - Math.round(s)); y -= up * ribDepth * Math.pow(1 - Math.min(1, f * 5), 2) * (1 - Math.pow(Math.abs(along === 'x' ? u : t), 6)); }
    p.setXYZ(i, v.x, y + h / 2, v.z);
  }
  g.computeVertexNormals();
  return g;
};
/** Raised welt following the edge of a pad. */
export const piping = (w: number, d: number, y: number, r = 0.0055, corner = 0.03, inset = 0.004): THREE.BufferGeometry => {
  const pts: V3[] = [], a = w / 2 - inset, b = d / 2 - inset, q = Math.min(corner, a, b);
  for (const [cx, cz, s] of [[a - q, b - q, 0], [-(a - q), b - q, 1], [-(a - q), -(b - q), 2], [a - q, -(b - q), 3]] as const) for (let i = 0; i <= 4; i++) { const t = (s + i / 4) * (Math.PI / 2); pts.push([cx + Math.cos(t) * q, y, cz + Math.sin(t) * q]); }
  return tube(pts, r, { closed: true, seg: 72, ring: 6 });
};
/** Three-spoke wheel in the XY plane, facing +Z towards the driver; blank centre pad. */
export const steeringWheel = (k: VehicleKit, p: V3, r: V3, radius = 0.185, grip = 0.015): void => {
  k.add('grip', at(new THREE.TorusGeometry(radius, grip, 10, 40), p, r));
  const local = (g: THREE.BufferGeometry) => at(g, p, r);
  k.add('abs', local(pad(radius * 0.72, radius * 0.6, 0.045, 0.02, 3).translate(0, -radius * 0.04, -0.012)));
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) k.add('abs', local(plateOf(rounded(radius * 0.72, 0.036, 0.01), 0.014, 0.004, 5).translate(radius * 0.62, 0, -0.008).rotateZ(a)));
  k.add('alu', local(plateOf(rounded(radius * 0.4, 0.014, 0.005), 0.006, 0.002, 4).translate(radius * 0.6, 0, 0.002).rotateZ(-Math.PI / 2)));
  k.add('abs', local(new THREE.CylinderGeometry(0.03, 0.038, 0.26, 12).rotateX(Math.PI / 2).translate(0, 0, -0.16)));
  for (const s of [-1, 1]) k.add('abs', local(bar([s * 0.03, 0, -0.07], [s * 0.17, 0.012, -0.055], 0.008, 8)));
};
/** Instrument pod standing on the dashboard: hooded shell, sloping face, two dials and a warning strip. Faces the driver at -Z. */
export const instruments = (k: VehicleKit, p: V3, w = 0.34, r = 0.05): void => {
  const put = (g: THREE.BufferGeometry, q: V3 = [0, 0, 0], tilt = 0.3) => at(g, [p[0] + q[0], p[1] + q[1], p[2] + q[2]], [tilt, 0, 0]);
  const h = r * 2.7, hood: Pt[] = [], n = isFar() ? 6 : 16;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI, c = Math.cos(a), s = Math.sin(a); hood.push([Math.sign(c) * Math.pow(Math.abs(c), 0.42) * w / 2, Math.pow(s, 0.5) * h * 0.62 - h * 0.12]); }
  const outer = hood.map(([x, y]) => [x * 1.05, y + 0.012] as Pt), sh = new THREE.Shape();
  [...outer, ...[...hood].reverse()].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
  k.add('abs', put(new THREE.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 4 }), [0, 0, -0.035], 0.1));
  k.add('abs', put(pad(w * 1.02, h * 0.5, 0.16, 0.02, 2), [0, -h * 0.34, 0.04], 0.1));
  k.add('piano', put(pad(w * 0.98, h * 0.74, 0.01, 0.004, 1), [0, h * 0.14, 0.012]));
  for (const x of [-w * 0.24, w * 0.24]) {
    k.add('dial', put(new THREE.CircleGeometry(r, isFar() ? 8 : 28).rotateY(Math.PI), [x, h * 0.2, 0.005]));
    k.add('chrome', put(new THREE.TorusGeometry(r, 0.0022, 5, isFar() ? 8 : 32), [x, h * 0.2, 0.004]));
  }
  k.add('screen', put(pad(w * 0.1, r * 0.9, 0.004, 0.0015, 1), [0, h * 0.2, 0.005]));
};
/** Contoured seat with side bolsters, headrest and posts. Origin at the floor below the cushion. */
export const carSeat = (k: VehicleKit, p: V3, o: { w?: number; h?: number; back?: number; mat?: 'vinyl' | 'vinylLight'; head?: boolean } = {}): void => {
  const { w = 0.5, h = 0.28, back = 0.62, mat = 'vinylLight', head = true } = o, [x, y, z] = p;
  k.add('abs', at(pad(w * 0.8, h - 0.06, 0.44, 0.03, 2), [x, y + (h - 0.06) / 2, z]));
  k.add(mat, at(cushion(w, 0.13, 0.52, { ribs: 6, dish: 0.02, crown: 0.004, r: 0.045, seg: [14, 18] }), [x, y + h - 0.07, z + 0.02], [-0.1, 0, 0]));
  k.add(mat, at(cushion(w * 0.96, 0.13, back, { ribs: 7, dish: 0.024, crown: 0.004, r: 0.05, seg: [14, 18] }), [x, y + h + back * 0.5, z - 0.34], [Math.PI / 2 - 0.26, 0, 0]));
  if (head) {
    k.add(mat, at(pad(w * 0.52, 0.17, 0.1, 0.045, 3), [x, y + h + back + 0.12, z - 0.42], [-0.2, 0, 0]));
    for (const s of [-1, 1]) k.add('chrome', bar([x + s * 0.05, y + h + back - 0.05, z - 0.37], [x + s * 0.05, y + h + back + 0.08, z - 0.41], 0.006, 6));
  }
};
/** Wiper standing in the plane of the glass; swings about its spindle. */
export const wiper = (k: VehicleKit, pivot: V3, tilt: number, arm: number, blade: number, park: number, sweep: number, phase = 0): void => {
  const a = park + Math.sin(THREE.MathUtils.clamp(phase, 0, 1) * Math.PI) * sweep;
  const put = (g: THREE.BufferGeometry) => at(at(g, [0, 0, 0], [0, 0, a]), pivot, [tilt, 0, 0]);
  k.add('abs', put(new THREE.CylinderGeometry(0.014, 0.017, 0.024, 14).rotateX(Math.PI / 2)));
  k.add('abs', put(plateOf(rounded(0.016, arm, 0.006), 0.007, 0.002, 4, 1).translate(0, arm / 2, 0.014)), put(plateOf(rounded(0.012, blade, 0.004), 0.009, 0.002, 4, 1).translate(0, arm * 0.96, 0.012)));
  k.add('rubber', put(new THREE.BoxGeometry(0.005, blade * 0.98, 0.012).translate(0, arm * 0.96, 0.003)));
  k.add('steel', put(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6).rotateX(Math.PI / 2).translate(0, 0, 0.018)));
};
/** Mirror head: domed shell behind, silvered glass in a slim rim facing -Z. */
export const mirrorHead = (k: VehicleKit, p: V3, r: V3, w: number, h: number, shell: 'abs' | 'paint' | 'chrome' = 'abs', round = 0.035): void => {
  const g = new THREE.SphereGeometry(1, isFar() ? 8 : 16, isFar() ? 2 : 7, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), v = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < v.count; i++) { // Square the circle: a rounded-rectangle dome.
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i), l = Math.hypot(x, y) || 1, k0 = Math.pow(Math.pow(Math.abs(x / l), 5) + Math.pow(Math.abs(y / l), 5), -1 / 5);
    v.setXYZ(i, x * k0 * w / 2, y * k0 * h / 2, z * Math.min(w, h) * 0.32);
  }
  g.computeVertexNormals();
  k.add(shell, at(g, p, r));
  const back = new THREE.Vector3(0, 0, -0.002).applyEuler(new THREE.Euler(...r)), face = new THREE.Vector3(0, 0, -0.0055).applyEuler(new THREE.Euler(...r));
  k.add('abs', at(plateOf(rounded(w * 0.985, h * 0.985, round), 0.006, 0.002, 5, 1), [p[0] + back.x, p[1] + back.y, p[2] + back.z], r));
  k.add('mirror', at(new THREE.ShapeGeometry(rounded(w * 0.9, h * 0.88, round * 0.8), 6).rotateY(Math.PI), [p[0] + face.x, p[1] + face.y, p[2] + face.z], r));
};
/** Handlebar grip with a flange and rings, lever and its perch. `s` is the side. */
export const barEnd = (k: VehicleKit, a: V3, b: V3, s: number, lever = 0.17): void => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
  if (isFar()) { k.add('grip', new THREE.CylinderGeometry(0.018, 0.018, L, 5).translate(0, L / 2, 0).applyMatrix4(m)); return; }
  const prof: Array<[number, number]> = [[0.013, 0], [0.024, 0], [0.024, 0.006], [0.0175, 0.01]];
  for (let i = 0; i < 7; i++) { const y = 0.014 + ((L - 0.03) * i) / 7; prof.push([0.0175, y], [0.0165, y + 0.004]); }
  prof.push([0.0175, L - 0.012], [0.021, L - 0.008], [0.019, L], [0.002, L + 0.002]);
  k.add('grip', lathe(prof, 14).applyMatrix4(m));
  const root: V3 = [A.x - s * 0.05, A.y - 0.002, A.z + 0.024];
  k.add('abs', at(pad(0.05, 0.036, 0.04, 0.008, 1), [A.x - s * 0.035, A.y, A.z + 0.006]));
  k.add('alu', tube([root, [root[0] + s * 0.035, root[1], root[2] + 0.022], [root[0] + s * lever * 0.62, root[1] - 0.004, root[2] + 0.026], [root[0] + s * lever, root[1] - 0.004, root[2] + 0.006]], 0.0058, { seg: 14, ring: 7 }), at(new THREE.SphereGeometry(0.0095, 7, 5), [root[0] + s * lever, root[1] - 0.004, root[2] + 0.006]));
  for (const [i, c] of (['signal', 'white'] as const).entries()) k.add(c, at(pad(0.011, 0.008, 0.01, 0.002, 1), [A.x - s * 0.044 + i * 0.016, A.y + 0.006, A.z - 0.016]));
};
/** Trolley bed, folded legs, straps and drip stand: calm outline behind frosted glass. */
export const stretcher = (k: VehicleKit, p: V3): void => {
  const [x, y, z] = p;
  k.add('vinyl', at(pad(0.5, 0.09, 1.7, 0.035, 2), [x, y + 0.42, z]), at(pad(0.5, 0.09, 0.5, 0.035, 2), [x, y + 0.53, z + 0.66], [-0.5, 0, 0]));
  k.add('white', at(pad(0.4, 0.09, 0.26, 0.04, 2), [x, y + 0.63, z + 0.74], [-0.5, 0, 0]), at(pad(0.52, 0.02, 0.8, 0.008, 1), [x, y + 0.47, z - 0.35]));
  k.add('alu', ...[-1, 1].flatMap((s) => [bar([x + s * 0.26, y + 0.36, z - 0.85], [x + s * 0.26, y + 0.36, z + 0.85], 0.014, 8), bar([x + s * 0.24, y + 0.08, z - 0.6], [x + s * 0.24, y + 0.36, z + 0.3], 0.012, 8), bar([x + s * 0.24, y + 0.08, z + 0.6], [x + s * 0.24, y + 0.36, z - 0.3], 0.012, 8), tube([[x + s * 0.27, y + 0.36, z - 0.3], [x + s * 0.27, y + 0.56, z - 0.26], [x + s * 0.27, y + 0.56, z + 0.26], [x + s * 0.27, y + 0.36, z + 0.3]], 0.009, { seg: 18, ring: 7 })]));
  k.add('rubber', ...[-1, 1].flatMap((s) => [-0.6, 0.6].map((dz) => at(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateZ(Math.PI / 2), [x + s * 0.24, y + 0.06, z + dz]))));
  k.add('grip', ...[-0.45, 0.15].map((dz) => at(pad(0.53, 0.012, 0.05, 0.004, 1), [x, y + 0.485, z + dz])));
  k.add('chrome', bar([x - 0.32, y + 0.35, z + 0.4], [x - 0.32, y + 1.42, z + 0.4], 0.009, 8), tube([[x - 0.42, y + 1.38, z + 0.4], [x - 0.38, y + 1.42, z + 0.4], [x - 0.26, y + 1.42, z + 0.4], [x - 0.22, y + 1.38, z + 0.4]], 0.005, { seg: 14, ring: 6 }));
};
