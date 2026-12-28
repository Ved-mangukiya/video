import React, { useMemo } from 'react';
import * as THREE from 'three';
import { createSkylineFacadeTexture } from '../suratTextures';

/** Distant Surat Skyline Towers with authentic window grids softening into atmospheric haze */
export const DistantSuratSkyline: React.FC = () => {
  const texWarm = useMemo(() => createSkylineFacadeTexture('#A8977C', 8, 4), []);
  const texCool = useMemo(() => createSkylineFacadeTexture('#8F9390', 10, 4), []);
  const texOchre = useMemo(() => createSkylineFacadeTexture('#A9805C', 7, 4), []);

  // Positioned naturally on both flanks leaving a warm open sky corridor straight down -Z
  const towers: Array<[number, number, number, number, number, THREE.CanvasTexture]> = [
    [-16, -72, 13, 25, 12, texWarm],
    [-31, -82, 15, 31, 13, texCool],
    [16, -74, 12, 26, 12, texOchre],
    [32, -84, 16, 22, 13, texWarm],
    [-13, -96, 14, 28, 12, texCool],
    [14, -98, 15, 24, 12, texWarm],
    [-25, -108, 17, 34, 14, texOchre],
    [26, -110, 18, 29, 14, texCool],
    [-2, -122, 16, 19, 14, texCool],
  ];

  return (
    <group name="DistantSuratSkyline">
      {towers.map(([x, z, w, h, d, tex], idx) => (
        <group key={idx} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial map={tex} roughness={0.94} />
          </mesh>
          {Array.from({ length: Math.floor(h / 3.1) }, (_, f) => (
            <mesh key={f} position={[0, 3.1 * (f + 1), 0]}><boxGeometry args={[w + 0.7, 0.2, d + 0.7]} /><meshStandardMaterial color="#a39c90" roughness={0.95} /></mesh>
          ))}
          {/* Rooftop stairwell core silhouette */}
          <mesh position={[0, h + 1.1, 0]}>
            <boxGeometry args={[w * 0.34, 2.2, d * 0.34]} />
            <meshStandardMaterial color="#9E988E" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
