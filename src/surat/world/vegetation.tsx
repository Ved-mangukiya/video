import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AgedMaterial } from '../../world/AgedMaterial';
import { Tree } from '../../world/Tree';
import { merged } from './groundMesh';
import { getFootpathElevation, TREES, type WindConfig } from './worldLayout';

const at = (x: number, z: number) => new THREE.Vector3(x, getFootpathElevation(x, z), z);
/** Neem and gulmohar in square kerbed pits along both footpaths. */
export const StreetTrees: React.FC<{ time: number; wind: WindConfig }> = ({ time, wind }) => {
  const lens = useThree((q) => q.camera).position;
  const { kerbs, soil } = useMemo(() => {
    const spots = TREES.map((t) => at(t.x, t.z));
    const kerbs = merged(spots.flatMap((p) => [[0, 0.54, 1.18, 0.1], [0, -0.54, 1.18, 0.1], [0.54, 0, 0.1, 0.98], [-0.54, 0, 0.1, 0.98]].map(([x, z, w, d]) => new THREE.BoxGeometry(w, 0.16, d).translate(p.x + x, p.y, p.z + z))));
    // Loose earth heaped a little towards the trunk.
    const soil = merged(spots.map((p) => { const g = new THREE.PlaneGeometry(0.98, 0.98, 10, 10).rotateX(-Math.PI / 2), a = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, 0.03 + 0.05 * Math.exp(-(x * x + z * z) * 9) + 0.008 * Math.sin(x * 31 + p.z) * Math.sin(z * 27)); } g.computeVertexNormals(); return g.translate(p.x, p.y, p.z); }));
    return { kerbs, soil };
  }, []);
  return (
    <group name="StreetTrees">
      <mesh geometry={kerbs} castShadow receiveShadow><AgedMaterial color="#9d968a" roughness={0.94} stain={0.6} ageScale={2} /></mesh>
      <mesh geometry={soil} receiveShadow><AgedMaterial color="#5b4935" roughness={1} stain={0.9} ageScale={5} /></mesh>
      {TREES.map((t, i) => <Tree key={i} species={t.species} position={at(t.x, t.z).toArray()} time={time} seed={t.seed} scale={t.scale} rotationY={t.yaw} leafy={t.leafy} far={Math.hypot(lens.x - t.x, lens.z - t.z) > 13} wind={wind.enabled ? wind.speedMps / 2.4 : 0} />)}
    </group>
  );
};
