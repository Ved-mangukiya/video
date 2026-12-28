import * as THREE from 'three';
import type { V3 } from '../types';
import type { VehicleKit } from './Assembly';
import { coilover, lathe, pad, plateOf, type Pt } from './geometryHelpers';

const along = (a: V3, b: V3) => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length();
  return { L, m: new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)) };
};
/** Spring over damper from the lower to the upper eye. */
export const shock = (k: VehicleKit, a: V3, b: V3, o: { coil?: number; wire?: number; turns?: number; tight?: number; spring?: 'chrome' | 'chassis' | 'signal' } = {}): void => {
  const s = coilover(a, b, o);
  k.add(o.spring ?? 'chrome', s.spring).add('chassis', s.body).add('chrome', s.rod);
};
/** Telescopic leg: cast slider, pleated rubber gaiter, chrome stanchion. */
export const forkLeg = (k: VehicleKit, axle: V3, top: V3, o: { slider?: number; stanchion?: number; rings?: number } = {}): void => {
  const { slider = 0.021, stanchion = 0.0145, rings = 8 } = o, { L, m } = along(axle, top), s0 = L * 0.42, g0 = L * 0.44, g1 = L * 0.72;
  k.add('cast', lathe([[slider * 0.7, -0.03], [slider * 1.15, -0.02], [slider * 1.15, 0.03], [slider, 0.05], [slider, s0 - 0.02], [slider * 1.15, s0], [slider * 0.9, s0 + 0.008]], 14).applyMatrix4(m));
  const pleat: Pt[] = [[stanchion, g0 - 0.006]];
  for (let i = 0; i < rings; i++) { const t = i / rings, y = g0 + (g1 - g0) * t, r = slider * (1.42 - 0.34 * t); pleat.push([r * 0.8, y], [r, y + (g1 - g0) / rings * 0.45]); }
  pleat.push([stanchion * 1.12, g1], [stanchion, g1 + 0.006]);
  k.add('rubber', lathe(pleat, 14).applyMatrix4(m));
  k.add('chrome', new THREE.CylinderGeometry(stanchion, stanchion, L - g1 + 0.01, 14).translate(0, (L + g1) / 2, 0).applyMatrix4(m));
};
/** Stack of curved leaves, shortest at the bottom, clamped by U-bolts at the axle. */
export const leafSprings = (k: VehicleKit, p: V3, span: number, arch: number, leaves = 5, width = 0.06, thick = 0.008): void => {
  for (let i = 0; i < leaves; i++) {
    const half = (span / 2) * (1 - i * 0.16), sh = new THREE.Shape(), n = 12, y = (z: number) => arch * (z / (span / 2)) ** 2 - i * (thick + 0.0015);
    for (let j = 0; j <= n; j++) { const z = -half + (2 * half * j) / n; if (j) sh.lineTo(z, y(z)); else sh.moveTo(z, y(z)); }
    for (let j = n; j >= 0; j--) { const z = -half + (2 * half * j) / n; sh.lineTo(z, y(z) - thick); }
    sh.closePath();
    k.add('chassis', plateOf(sh, width, 0.0015, 4, 1).rotateY(-Math.PI / 2).translate(...p));
  }
  for (const s of [-1, 1]) k.add('steel', pad(width + 0.024, 0.07, 0.014, 0.004, 1).translate(p[0], p[1] - 0.015, p[2] + s * 0.05));
};
