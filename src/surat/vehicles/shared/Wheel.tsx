import React from 'react';
import * as THREE from 'three';
import type { V3, WheelSpec } from '../types';
import { newKit, Parts, useKit, type Palette, type VehicleKit } from './Assembly';
import { at, bar, bolts, lathe, outline, plateOf, tube, type Pt } from './geometryHelpers';

/** Cross-section through both sidewalls, tread ribs and rain grooves; radius first, then width. */
const tyreProfile = (R: number, rb: number, hw: number, grooves: number): Pt[] => {
  const q = (t: number) => rb + (R - rb) * t;
  const mid: Pt[] = grooves >= 3
    ? [[R - 0.001, -0.56], [R - 0.007, -0.5], [R - 0.007, -0.4], [R - 0.0004, -0.34], [R, -0.1], [R - 0.007, -0.05], [R - 0.007, 0.05], [R, 0.1], [R - 0.0004, 0.34], [R - 0.007, 0.4], [R - 0.007, 0.5], [R - 0.001, 0.56]]
    : [[R - 0.0016, -0.52], [R - 0.0062, -0.32], [R - 0.0062, -0.22], [R - 0.0004, -0.15], [R, 0], [R - 0.0004, 0.15], [R - 0.0062, 0.22], [R - 0.0062, 0.32], [R - 0.0016, 0.52]];
  const side: Pt[] = [[rb - 0.004, -0.72], [rb + 0.008, -0.79], [q(0.28), -0.94], [q(0.56), -1], [q(0.8), -0.94], [q(0.93), -0.84], [R - 0.006, -0.74]];
  return [...side, ...mid, ...side.map(([r, x]) => [r, -x] as Pt).reverse()].map(([r, x]) => [r, x * hw]);
};
/** Pushes a flat face into a dish: axial offset as a function of radius. Face lies in XY. */
const dish = (g: THREE.BufferGeometry, f: (r: number) => number) => {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + f(Math.hypot(p.getX(i), p.getY(i))));
  g.computeVertexNormals();
  return g;
};
/**
 * Pressed wheel face. Two strips of quads run either side of a line of holes, so the dish stays smooth and the
 * hole edges stay clean. `hole` is [centre radius, half height, half angle, squareness]; edges fold inwards by `lip`.
 */
const pressed = (r0: number, r1: number, face: (r: number) => number, n: number, hole: [number, number, number, number] | null, lip = 0.005, per = 18, rings = 9): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [], cols: Array<[number, number]> = [], [mid, up, half, sq] = hole ?? [(r0 + r1) / 2, 0, 0.1, 2];
  for (let i = 0; i < n; i++) {
    const c = (i / n) * Math.PI * 2, gap = Math.PI * 2 / n - half * 2;
    const inHole = hole ? Math.round(per * 0.6) : 0, rest = Math.max(1, per - inHole);
    for (let j = 0; j < inHole; j++) { const u = -Math.cos((j / inHole) * Math.PI); cols.push([c + u * half, up * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), sq)), 1 / sq)]); }
    for (let j = 0; j < rest; j++) cols.push([c + half + (j / rest) * gap, 0]);
  }
  const strip = (at0: (h: number, t: number) => [number, number], m: number, flip = false) => {
    const base = pos.length / 3, C = cols.length;
    for (const [a, h] of cols) for (let j = 0; j <= m; j++) { const [r, z] = at0(h, j / m); pos.push(Math.cos(a) * r, Math.sin(a) * r, z); }
    for (let i = 0; i < C; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = base + ((i + 1) % C) * (m + 1) + j;
      if (flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  strip((h, t) => { const r = r0 + (mid - h - r0) * t; return [r, face(r)]; }, rings);
  strip((h, t) => { const r = mid + h + (r1 - mid - h) * t; return [r, face(r)]; }, rings);
  if (hole) { // Folded edges; collapsed where there is no hole.
    strip((h, t) => { const r = mid - h; return [r, face(r) - (h > 0 ? lip * t : 0)]; }, 1);
    strip((h, t) => { const r = mid + h; return [r, face(r) - (h > 0 ? lip * t : 0)]; }, 1, true);
  }
  const keep: number[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = idx.slice(i, i + 3).map((k) => new THREE.Vector3().fromArray(pos, k * 3));
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-18) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 2), 2));
  g.setIndex(keep); g.computeVertexNormals();
  return g;
};
const X = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2);

const rolling = (s: WheelSpec, hero: boolean): VehicleKit => {
  const k = newKit(), R = s.outerRadius, rb = s.rimDiameter / 2, hw = s.tireWidth / 2, seg = 80; // 16 sides from afar: a corner of the tyre rests on the road
  const about = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2);
  k.add('tyre', about(lathe(hero ? tyreProfile(R, rb, hw, s.grooves) : [[rb, -hw * 0.75], [rb + (R - rb) * 0.55, -hw], [R - 0.004, -hw * 0.78], [R, -hw * 0.4], [R, hw * 0.4], [R - 0.004, hw * 0.78], [rb + (R - rb) * 0.55, hw], [rb, hw * 0.75]], seg)));
  const lip: Pt[] = [[rb + 0.004, hw * 0.74], [rb + 0.006, hw * 0.8], [rb - 0.002, hw * 0.82], [rb - 0.008, hw * 0.72], [rb - 0.012, hw * 0.4]];
  const barrel: Pt[] = [...lip, [rb - 0.022, 0], [rb - 0.012, -hw * 0.5], [rb - 0.004, -hw * 0.76], [rb + 0.004, -hw * 0.8]];
  const circle = (n: number, r: number, off = 0): Pt[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2 + off) * r, Math.sin((i / n) * Math.PI * 2 + off) * r]);
  const nuts = (n: number, r: number, x: number, size: number, m: 'chrome' | 'steel' = 'chrome') => {
    if (hero) k.add(m, circle(n, r, 0.3).map(([y, z]) => new THREE.CylinderGeometry(size * 0.62, size, size * 1.7, 6).rotateZ(-Math.PI / 2).translate(x, y, z)));
  };
  const valve = () => { if (hero) k.add('abs', bar([hw * 0.62, rb * 0.86, 0], [hw * 0.98, rb * 0.8, 0], 0.004, 6)); };

  if (s.rimStyle === 'steel-dish' || s.rimStyle === 'commercial-steel') {
    const heavy = s.rimStyle === 'commercial-steel', n = heavy ? 6 : 8;
    k.add('rim', about(lathe(barrel, seg)));
    const rf = rb - 0.014;
    const depth = heavy ? 0.05 : 0.022;
    // Raised centre on scooters and rickshaws, deep set face on the van.
    k.add('rim', X(pressed(0.012, rf, (r) => { const t = THREE.MathUtils.smoothstep(r / rf, 0.32, 0.62) - THREE.MathUtils.smoothstep(r / rf, 0.86, 1) * 0.9; return hw * (heavy ? 0.34 : 0.3) + depth * (heavy ? t * 0.6 : 0.7 - t); }, n, hero ? [rf * (heavy ? 0.74 : 0.74), rb * (heavy ? 0.12 : 0.09), heavy ? 0.24 : 0.18, heavy ? 3 : 2] : null, 0.006, hero ? 13 : 4, hero ? 4 : 2)));
    k.add('dark', X(new THREE.CircleGeometry(rf * 0.98, hero ? 28 : 12).translate(0, 0, -hw * 0.1)));
    const face = hw * (heavy ? 0.34 : 0.3) + depth * (heavy ? 0 : 0.7);
    if (heavy) k.add('chassis', about(lathe([[0.062, face - 0.01], [0.06, face + 0.034], [0.05, face + 0.046], [0.03, face + 0.05], [0, face + 0.05]], 24)));
    else k.add('rim', about(lathe([[0.034, face - 0.006], [0.032, face + 0.014], [0.022, face + 0.02], [0, face + 0.021]], 20)));
    nuts(s.lugCount, heavy ? rb * 0.44 : rb * 0.46, face + (heavy ? 0.012 : 0.007), heavy ? 0.013 : 0.0075);
    valve();
  } else if (s.rimStyle === 'alloy-5-twin') {
    k.add('chassis', about(lathe(barrel, seg)));
    k.add('alloy', about(lathe([...lip, [rb - 0.02, hw * 0.55], [rb - 0.012, hw * 0.4]], seg)));
    const spoke = (a: number): THREE.BufferGeometry[] => [-1, 1].map((side) => {
      const w0 = rb * 0.095, w1 = rb * 0.075, r1 = rb * 0.955;
      const sh = outline([[rb * 0.16, side * 0.002], [rb * 0.42, side * 0.006], [r1, side * rb * 0.23 - w1 * side], [r1 * 0.985, side * rb * 0.3 + w1 * side], [rb * 0.4, side * (0.006 + w0 * 1.5)], [rb * 0.16, side * rb * 0.15]], 0.004);
      return X(dish(plateOf(sh, 0.017, 0.0035, 6), (r) => hw * 0.52 + 0.014 * Math.sin((r / rb) * Math.PI) - 0.02 * (1 - r / rb)).rotateZ(a));
    });
    for (let i = 0; i < 5; i++) k.add('alloy', spoke((i / 5) * Math.PI * 2));
    k.add('alloy', about(lathe([[rb * 0.24, hw * 0.2], [rb * 0.25, hw * 0.48], [rb * 0.2, hw * 0.54], [rb * 0.155, hw * 0.52]], 28)));
    k.add('abs', about(lathe([[rb * 0.155, hw * 0.4], [rb * 0.15, hw * 0.55], [rb * 0.1, hw * 0.585], [0, hw * 0.595]], 24)));
    nuts(s.lugCount, rb * 0.2, hw * 0.5, 0.007);
    valve();
  } else {
    k.add('chrome', about(lathe(([[rb + 0.003, -hw * 0.76], [rb + 0.005, -hw * 0.84], [rb - 0.006, -hw * 0.8], [rb - 0.01, -hw * 0.5], [rb - 0.021, -hw * 0.2], [rb - 0.021, hw * 0.2], [rb - 0.01, hw * 0.5], [rb - 0.006, hw * 0.8], [rb + 0.005, hw * 0.84], [rb + 0.003, hw * 0.76]] as Pt[]).reverse(), seg)));
    const hub: Pt[] = [[0.02, -0.062], [0.066, -0.058], [0.068, -0.05]];
    for (let i = 0; i < 5; i++) { const x = -0.034 + i * 0.017; hub.push([0.058, x - 0.005], [0.066, x - 0.002], [0.066, x + 0.002], [0.058, x + 0.005]); }
    hub.push([0.068, 0.05], [0.066, 0.058], [0.02, 0.062]);
    k.add('cast', about(lathe(hub, 28)));
    const n = hero ? 36 : 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sgn = i % 2 ? 1 : -1, cross = (Math.floor(i / 2) % 2 ? 1 : -1) * 0.95, x = sgn * 0.05;
      const from: V3 = [x, Math.cos(a + cross) * 0.062, Math.sin(a + cross) * 0.062], to: V3 = [sgn * 0.006, Math.cos(a) * (rb - 0.018), Math.sin(a) * (rb - 0.018)];
      k.add('chrome', bar(from, to, hero ? 0.0017 : 0.0024, hero ? 5 : 4));
      if (hero) k.add('steel', bar(to, [to[0], to[1] * 0.93, to[2] * 0.93], 0.0032, 5));
    }
  }
  return k;
};

/** Parts that steer but never spin: back plate, calliper, hose. */
const still = (s: WheelSpec): VehicleKit => {
  const k = newKit(), hw = s.tireWidth / 2, r = s.brakeRadius, about = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2);
  if (s.brakeType === 'drum') {
    k.add('cast', about(lathe([[0, -hw * 0.5], [r * 0.9, -hw * 0.5], [r, -hw * 0.42], [r, -hw * 0.3], [r * 0.96, -hw * 0.26]], 28)));
    k.add('steel', bar([-hw * 0.62, r * 0.5, 0], [-hw * 0.66, r * 0.9, r * 0.35], 0.006, 8), bar([-hw * 0.66, r * 0.9, r * 0.35], [-hw * 0.66, r * 0.8, -r * 0.9], 0.003, 6), ...bolts([[-hw * 0.55, 0, r * 0.4], [-hw * 0.55, 0, -r * 0.4]], [-1, 0, 0], 0.006));
  } else if (s.brakeType !== 'none') {
    const a = Math.PI / 2 + 0.61, y = Math.sin(a) * r * 0.86, z = Math.cos(a) * r * 0.86;
    k.add('cast', at(plateOf(outline([[-0.035, -0.05], [0.035, -0.05], [0.042, 0], [0.035, 0.05], [-0.035, 0.05]], 0.008), 0.062, 0.006, 6), [0, y, z], [a - Math.PI / 2, Math.PI / 2, 0]));
    k.add('rubber', tube([[-hw * 0.5, y + 0.02, z - 0.02], [-hw * 1.1, y + 0.09, z - 0.05], [-hw * 1.6, y + 0.06, z + 0.02]], 0.005, { seg: 14, ring: 6 }));
  }
  return k;
};
/** Disc that spins with the wheel. */
const disc = (s: WheelSpec): THREE.BufferGeometry => {
  const r = s.brakeRadius, t = s.brakeType === 'disc-ventilated' ? 0.011 : 0.004;
  const g = new THREE.CylinderGeometry(r, r, t * 2, 40).rotateZ(-Math.PI / 2), p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getY(i) / r) * 0.5, 0.5 + (p.getZ(i) / r) * 0.5);
  return g;
};

/** Turns about +X. `side` is the vehicle side the outer face looks at. */
export const Wheel: React.FC<{ spec: WheelSpec; position: V3; side?: 1 | -1; angle: number; steer?: number; pal: Palette; hero: boolean; /** See useKit. Small, or a corner of the tyre no longer rests on the road. */ limit?: number }> = ({ spec, position, side = 1, angle, steer = 0, pal, hero, limit = 0.002 }) => {
  const roll = useKit(`wheel:${JSON.stringify(spec)}`, () => { const k = rolling(spec, hero); if (hero && spec.rimStyle === 'alloy-5-twin' && spec.brakeType.startsWith('disc')) k.add('rotor', disc(spec)); return k; }, hero, limit);
  const fixed = useKit(`brake:${JSON.stringify(spec)}`, () => still(spec), hero, limit);
  const face = side < 0 ? Math.PI : 0;
  return (
    <group name={`Wheel_${spec.id}`} position={position} rotation={[0, steer, 0]}>
      <group rotation={[angle, 0, 0]}><group rotation={[0, face, 0]}><Parts kit={roll} pal={pal} data={{ wheel: spec.id }} /></group></group>
      {hero && fixed.length > 0 && <group rotation={[0, face, 0]}><Parts kit={fixed} pal={pal} /></group>}
    </group>
  );
};
