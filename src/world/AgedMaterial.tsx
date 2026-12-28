import React, { useMemo } from 'react';
import * as THREE from 'three';
import { weathered } from './surfaces';

/** Drop-in for <meshStandardMaterial> on masonry: adds world-space stains, streaks and damp at the base. */
export const AgedMaterial: React.FC<THREE.MeshStandardMaterialParameters & { stain?: number; ageScale?: number; damp?: number }> = ({ stain = 0.34, ageScale = 0.5, damp = 0.35, ...rest }) => {
  const key = Object.entries(rest).map(([k, v]) => `${k}:${(v as THREE.Texture)?.uuid ?? String(v)}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const material = useMemo(() => weathered(new THREE.MeshStandardMaterial(rest), { stain, scale: ageScale, damp }), [key, stain, ageScale, damp]);
  return <primitive object={material} attach="material" />;
};
