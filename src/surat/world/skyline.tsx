import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap } from '../streetKit';
import { HeapView } from '../StreetLife';
import { createSkylineFacadeTexture } from '../suratTextures';
import { merged } from './groundMesh';

type Tower = [x: number, z: number, w: number, h: number, d: number, skin: 0 | 1 | 2];
/** Apartment towers on every horizon, set back behind the streets and softened by haze. */
const TOWERS: Tower[] = [
  [-21, -104, 15, 28, 13, 1], [-39, -98, 17, 34, 14, 0], [21, -108, 15, 25, 12, 2], [38, -100, 17, 31, 13, 1], [-15, -124, 16, 36, 14, 2], [17, -128, 17, 30, 14, 0], [0, -152, 20, 26, 14, 1], [-32, -132, 18, 40, 15, 1], [36, -134, 18, 37, 15, 2], [-58, -112, 19, 30, 15, 2], [58, -118, 19, 27, 15, 0],
  [-31, -62, 14, 24, 13, 2], [33, -66, 15, 28, 13, 0], [-52, -72, 16, 30, 14, 1], [54, -76, 16, 25, 14, 2],
  [-78, -31, 14, 27, 19, 0], [80, -33, 14, 31, 20, 1], [-74, -8, 15, 33, 15, 1], [74, -4, 15, 25, 15, 2], [-84, -56, 16, 36, 16, 2], [86, -58, 16, 29, 16, 0], [-40, 12, 15, 26, 14, 0], [40, 9, 15, 30, 14, 1], [-58, 28, 16, 22, 15, 2], [58, 32, 16, 34, 15, 0],
  [-33, 78, 17, 30, 14, 1], [-11, 84, 16, 24, 13, 2], [11, 80, 15, 33, 13, 0], [31, 86, 17, 27, 14, 1],
];

export const DistantSuratSkyline: React.FC = () => {
  const built = useMemo(() => {
    const skins = [createSkylineFacadeTexture('#A8977C', 8, 4), createSkylineFacadeTexture('#8F9390', 10, 4), createSkylineFacadeTexture('#A9805C', 7, 4)].map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.94 }));
    const solid = new Heap();
    for (const [x, z, w, h, d] of TOWERS) {
      for (let f = 1; f < Math.floor(h / 3.1); f++) solid.add('matte', '#a39c90', box(w + 0.7, 0.2, d + 0.7, [x, 3.1 * f, z]));
      solid.add('matte', '#9e988e', box(w * 0.34, 2.4, d * 0.34, [x - w * 0.12, h + 1.2, z]), box(w + 0.2, 0.9, 0.2, [x, h + 0.45, z + d / 2]), box(w + 0.2, 0.9, 0.2, [x, h + 0.45, z - d / 2]), box(0.2, 0.9, d, [x + w / 2, h + 0.45, z]), box(0.2, 0.9, d, [x - w / 2, h + 0.45, z]));
      solid.add('matte', '#33373a', new THREE.CylinderGeometry(0.75, 0.75, 1.6, 12).translate(x + w * 0.26, h + 1.7, z), new THREE.CylinderGeometry(0.75, 0.75, 1.6, 12).translate(x + w * 0.26, h + 1.7, z + 1.8));
    }
    return { solid: solid.build(), towers: skins.map((material, k) => ({ material, geometry: merged(TOWERS.filter((t) => t[5] === k).map(([x, z, w, h, d]) => box(w, h, d, [x, h / 2, z]))) })) };
  }, []);
  return (
    <group name="DistantSuratSkyline">
      {built.towers.map((t, i) => <mesh key={i} geometry={t.geometry} material={t.material} />)}
      <HeapView meshes={built.solid} />
    </group>
  );
};
