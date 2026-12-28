import React, { useMemo } from 'react';
import * as THREE from 'three';
import { surface, weathered } from '../../world/surfaces';
import { getSuratPBR } from '../suratTextures';

/** Materials of the ground and footpaths. Made once by the scene, before anything else is drawn. */
export const useGroundSurfaces = (wet: boolean) => {
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 3, 100, 512), []);
  const ground = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#8F877B', roughness: 0.96, ...surface('plaster', [60, 60]) }), { stain: 0.5, scale: 0.12 }), []);
  const paving = useMemo(() => weathered(new THREE.MeshStandardMaterial({ map: pavers.map, normalMap: pavers.normalMap, roughnessMap: pavers.roughnessMap, roughness: wet ? 0.5 : 0.9, color: wet ? '#9a958f' : '#ffffff' }), { stain: 0.45, scale: 0.35 }), [pavers, wet]);
  const curb = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#A0998E', roughness: 0.92, ...surface('plaster', [1, 60], 1.5) }), { stain: 0.6, scale: 0.8 }), []);
  return { ground, paving, curb };
};
type GroundSurfaces = ReturnType<typeof useGroundSurfaces>;

/** Dusty open ground under and beyond the street. */
export const GroundSkirt: React.FC<{ surfaces: GroundSurfaces }> = ({ surfaces: { ground } }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -55]} material={ground} receiveShadow>
    <planeGeometry args={[320, 320]} />
  </mesh>
);

/** Paver-block footpaths, top at y = 0.16, with weathered kerbs. */
export const Footpaths: React.FC<{ surfaces: GroundSurfaces }> = ({ surfaces: { paving, curb } }) => (
  <>
    {[-6.6, 6.6].map((fx) => (
      <group key={fx}>
        <mesh position={[fx, 0.08, -50]} material={paving} receiveShadow><boxGeometry args={[4.0, 0.16, 145]} /></mesh>
        <mesh position={[fx > 0 ? 4.55 : -4.55, 0.09, -50]} material={curb} receiveShadow castShadow><boxGeometry args={[0.2, 0.18, 145]} /></mesh>
      </group>
    ))}
  </>
);
