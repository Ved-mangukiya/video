import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap } from '../streetKit';
import { HeapView } from '../StreetLife';
import { createSkylineFacadeTexture } from '../suratTextures';
import { hashFloat01 } from './deterministicRng';
import { merged } from './groundMesh';
import { CROSS_Z } from './worldLayout';

type Tower = [x: number, z: number, w: number, h: number, d: number, skin: 0 | 1 | 2];
/** Apartment towers on every horizon, set back behind the streets and softened by haze. */
const TOWERS: Tower[] = [
  [-21, -104, 15, 28, 13, 1], [-39, -98, 17, 34, 14, 0], [21, -108, 15, 25, 12, 2], [38, -100, 17, 31, 13, 1], [-15, -124, 16, 36, 14, 2], [17, -128, 17, 30, 14, 0], [0, -152, 20, 26, 14, 1], [-32, -132, 18, 40, 15, 1], [36, -134, 18, 37, 15, 2], [-58, -112, 19, 30, 15, 2], [58, -118, 19, 27, 15, 0],
  [-31, -62, 14, 24, 13, 2], [33, -66, 15, 28, 13, 0], [-52, -72, 16, 30, 14, 1], [54, -76, 16, 25, 14, 2],
  [-78, -31, 14, 27, 19, 0], [80, -33, 14, 31, 20, 1], [-74, -8, 15, 33, 15, 1], [74, -4, 15, 25, 15, 2], [-84, -56, 16, 36, 16, 2], [86, -58, 16, 29, 16, 0], [-40, 12, 15, 26, 14, 0], [40, 9, 15, 30, 14, 1], [-58, 28, 16, 22, 15, 2], [58, 32, 16, 34, 15, 0],
  [-33, 78, 17, 30, 14, 1], [-11, 84, 16, 24, 13, 2], [11, 80, 15, 33, 13, 0], [31, 86, 17, 27, 14, 1],
];

const MIDDLE = -28;
/** Second ring, 100 to 150 m out: simple L-shaped blocks in three tints. Streets stay open to the sky. */
const midRing = () => [0, 1, 2].map((tint) => merged(Array.from({ length: 44 }, (_, i) => i).filter((i) => i % 3 === tint).flatMap((i) => {
  const r = (k: number) => hashFloat01(i, 720 + k), a = (i / 44) * Math.PI * 2 + (r(1) - 0.5) * 0.08, R = 104 + 42 * r(2), x = Math.sin(a) * R, z = MIDDLE + Math.cos(a) * R;
  if (Math.abs(x) < 15 || Math.abs(z - CROSS_Z) < 12) return [];
  const w = 11 + 9 * r(3), d = 10 + 6 * r(4), h = 13 + 21 * r(5), turn = r(6) > 0.5 ? 1 : -1;
  return [box(w, h, d, [x, h / 2, z]), box(w * 0.45, h * (0.7 + 0.2 * r(7)), d * 1.7, [x + turn * w * 0.32, h * 0.4, z + d * 0.4]), box(3, 2.6, 3, [x - turn * w * 0.2, h + 1.3, z]), box(3.4, 1.6, 1.5, [x + turn * w * 0.2, h + 1.6, z])];
})));
/** Last ring, 160 to 250 m: one stepped silhouette that seals the horizon, open where the main street meets the sky. */
const farRing = () => merged([...Array.from({ length: 84 }, (_, i) => {
  const r = (k: number) => hashFloat01(i, 740 + k), a = (i / 84) * Math.PI * 2, R = 165 + 80 * r(1), notch = Math.abs(((a - Math.PI + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.11, h = notch ? 9 + 5 * r(2) : 14 + 28 * r(2) * r(3);
  return box((R * Math.PI * 2) / 84 + 9, h, 12, [0, 0, 0], [0, a, 0]).translate(Math.sin(a) * R, h / 2, MIDDLE + Math.cos(a) * R);
}), ...[[0.5, 58, 0.5], [2.35, 64, 0.45], [4.4, 52, 0.5]].map(([a, h, w]) => box(w, h, w, [Math.sin(a) * 190, h / 2, MIDDLE + Math.cos(a) * 190])),
  // Two water towers on legs.
  ...[1.25, 3.9].flatMap((a) => { const x = Math.sin(a) * 175, z = MIDDLE + Math.cos(a) * 175; return [box(3, 24, 3, [x, 12, z]), new THREE.CylinderGeometry(6, 4, 6, 14).translate(x, 27, z)]; })]);

export const DistantSuratSkyline: React.FC = () => {
  const built = useMemo(() => {
    const skins = [createSkylineFacadeTexture('#A8977C', 8, 4), createSkylineFacadeTexture('#8F9390', 10, 4), createSkylineFacadeTexture('#A9805C', 7, 4)].map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.94 }));
    const solid = new Heap();
    for (const [x, z, w, h, d] of TOWERS) {
      for (let f = 1; f < Math.floor(h / 3.1); f++) solid.add('matte', '#a39c90', box(w + 0.7, 0.2, d + 0.7, [x, 3.1 * f, z]));
      solid.add('matte', '#9e988e', box(w * 0.34, 2.4, d * 0.34, [x - w * 0.12, h + 1.2, z]), box(w + 0.2, 0.9, 0.2, [x, h + 0.45, z + d / 2]), box(w + 0.2, 0.9, 0.2, [x, h + 0.45, z - d / 2]), box(0.2, 0.9, d, [x + w / 2, h + 0.45, z]), box(0.2, 0.9, d, [x - w / 2, h + 0.45, z]));
      const near = Math.hypot(x, z - MIDDLE) < 95, r = (k: number) => hashFloat01(Math.round(x * 3 + z), 700 + k), tank = ['#33373a', '#5d7d94', '#c4c1b6', '#33373a'][Math.floor(r(1) * 4)];
      for (let k = 0; k < 1 + Math.floor(r(2) * 3); k++) solid.add('matte', k ? '#33373a' : tank, new THREE.CylinderGeometry(0.75, 0.75, 1.6, 12).translate(x + w * 0.26 - (k > 1 ? 1.8 : 0), h + 1.7, z + (k === 1 ? 1.8 : 0)));
      if (!near) continue;
      // Shaded balcony recesses up the two broad sides, with a rail across each.
      for (const s of [-1, 1]) for (const q of [-0.27, 0.27]) for (let f = 1; f < Math.floor(h / 3.1); f++) {
        solid.add('matte', '#5a5650', box(2.5, 2.1, 0.05, [x + q * w, 3.1 * f + 1.2, z + s * (d / 2 + 0.02)])).add('metal', '#6c6f70', box(2.7, 0.06, 0.05, [x + q * w, 3.1 * f + 1.05, z + s * (d / 2 + 0.72)])).add('matte', '#a39c90', box(2.8, 0.16, 0.75, [x + q * w, 3.1 * f + 0.08, z + s * (d / 2 + 0.37)]));
      }
      // Dishes and solar heaters face the southern sky (+Z).
      for (let k = 0; k < 2 + Math.floor(r(3) * 3); k++) solid.add('matte', '#b7b9b5', new THREE.CircleGeometry(0.4, 10).rotateX(-0.75).rotateY((r(10 + k) - 0.5) * 0.28).translate(x + (r(20 + k) - 0.5) * w * 0.8, h + 1.4, z + d * 0.3));
      if (r(4) > 0.5) solid.add('gloss', '#23262f', box(2, 0.06, 1.5, [x - w * 0.3, h + 1.1, z + d * 0.2], [0.37, 0, 0])).add('metal', '#a9adae', new THREE.CylinderGeometry(0.2, 0.2, 2.1, 10).rotateZ(Math.PI / 2).translate(x - w * 0.3, h + 1.55, z + d * 0.2 - 0.75));
    }
    const mid = midRing().map((geometry, i) => ({ geometry, material: new THREE.MeshStandardMaterial({ color: ['#a59a88', '#9a9c98', '#a8927c'][i], roughness: 0.94 }) }));
    return { mid, far: farRing(), haze: new THREE.MeshStandardMaterial({ color: '#8f8c88', roughness: 1 }), solid: solid.build(), towers: skins.map((material, k) => ({ material, geometry: merged(TOWERS.filter((t) => t[5] === k).map(([x, z, w, h, d]) => box(w, h, d, [x, h / 2, z]))) })) };
  }, []);
  return (
    <group name="DistantSuratSkyline">
      {built.towers.map((t, i) => <mesh key={i} geometry={t.geometry} material={t.material} />)}
      {built.mid.map((t, i) => <mesh key={`mid${i}`} geometry={t.geometry} material={t.material} />)}
      <mesh geometry={built.far} material={built.haze} />
      <HeapView meshes={built.solid} />
    </group>
  );
};
