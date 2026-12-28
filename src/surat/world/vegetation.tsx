import React from 'react';
import { AgedMaterial } from '../../world/AgedMaterial';
import { Tree } from '../../world/Tree';

/** Neem in a square kerbed pit on the footpath. */
export const NeemTree: React.FC<{ position: [number, number, number]; time: number; seed: number; scale?: number; rotationY?: number }> = ({ position, time, seed, scale = 1, rotationY = 0 }) => (
  <group position={position}>
    {[[0, 0.52, 1.14, 0.1], [0, -0.52, 1.14, 0.1], [0.52, 0, 0.1, 0.94], [-0.52, 0, 0.1, 0.94]].map(([x, z, w, d], i) => (
      <mesh key={i} position={[x, 0.05, z]} castShadow receiveShadow><boxGeometry args={[w, 0.1, d]} /><AgedMaterial color="#9d968a" roughness={0.94} stain={0.6} ageScale={2} /></mesh>
    ))}
    <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[0.96, 0.96]} /><AgedMaterial color="#5b4935" roughness={1} stain={0.9} ageScale={5} /></mesh>
    <Tree position={[0, 0, 0]} time={time} seed={seed} scale={scale} rotationY={rotationY} />
  </group>
);
