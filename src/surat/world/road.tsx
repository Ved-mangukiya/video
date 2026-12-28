import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AgedMaterial } from '../../world/AgedMaterial';
import { MirrorSurface } from '../../world/MirrorSurface';
import { surface, weathered } from '../../world/surfaces';
import { SURAT_STREET_METRICS } from '../../lifeInMotion/worldConstants';

const LENGTH = 145, CENTRE_Z = -50;

/** Paint worn away by tyres: alpha noise in world metres. */
const paint = (color: string, wear: number) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  weathered(m, { stain: 0.3, scale: 1.4 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `diffuseColor.a *= smoothstep( ${(wear - 0.12).toFixed(2)}, ${(wear + 0.1).toFixed(2)}, an( vAge * 7.0 ) * 0.35 + an( vAge * 29.0 ) * 0.35 + an( vAge * 83.0 ) * 0.3 );\n#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => `road-paint-${wear}`;
  return m;
};

/** One flat carriageway at y = 0, so tyres and puddles share the same ground. Wet roads mirror the street. */
export const SuratRoad: React.FC<{ isWet?: boolean; time: number }> = ({ isWet = false, time }) => {
  const width = SURAT_STREET_METRICS.roadWidthM;
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, LENGTH), [width]);
  const material = useMemo(() => {
    const maps = surface('asphalt', [3, 47], 1.1, 1024);
    const m = new THREE.MeshStandardMaterial({ ...maps, roughness: 1, color: isWet ? '#85827d' : '#e0d8cb', normalScale: new THREE.Vector2(0.32, 0.32) });
    return isWet ? m : weathered(m, { stain: 0.55, scale: 0.28, dust: '#b09a7c' });
  }, [isWet]);
  const patch = useMemo(() => weathered(new THREE.MeshStandardMaterial({ ...surface('asphalt', [1, 1], 1, 1024), color: '#bdb6aa', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { stain: 0.5, scale: 0.9 }), []);
  const white = useMemo(() => paint('#d6d1c4', 0.27), []);
  const yellow = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#b8932d', roughness: 0.8 }), { stain: 0.7, scale: 1.5 }), []);
  const black = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.85 }), { stain: 0.7, scale: 1.5 }), []);
  const patches: Array<[number, number, number, number]> = [[-1.8, -6.5, 1.85, 2.4], [1.6, -15.2, 1.4, 3.1], [-2.4, -24.5, 2.1, 1.7], [0.9, -31, 1.6, 2.2]];

  return (
    <group name="SuratRoad">
      {isWet
        ? <MirrorSurface geometry={geometry} material={material} height={0} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, CENTRE_Z]} time={time} look={{ f0: 0.03, strength: 1, blur: 3.4, puddles: 0.85, rain: 1 }} />
        : <mesh geometry={geometry} material={material} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, CENTRE_Z]} receiveShadow />}
      {!isWet && patches.map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, i % 2 ? -0.02 : 0.03]} position={[x, 0.003, z]} material={patch} receiveShadow><planeGeometry args={[w, d]} /></mesh>
      ))}
      {[[-0.9, -5.8], [1.2, -19], [-1.1, -34]].map(([x, z]) => (
        <group key={z} position={[x, 0.004, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh receiveShadow><ringGeometry args={[0.31, 0.4, 40]} /><meshStandardMaterial color="#77726a" roughness={0.94} /></mesh>
          <mesh position={[0, 0, 0.002]} receiveShadow><circleGeometry args={[0.31, 40]} /><meshStandardMaterial color="#3b3a38" metalness={0.75} roughness={isWet ? 0.3 : 0.55} /></mesh>
          {[0.08, 0.15, 0.22].map((r) => <mesh key={r} position={[0, 0, 0.003]}><ringGeometry args={[r, r + 0.018, 36]} /><meshStandardMaterial color="#5c5a56" metalness={0.8} roughness={0.4} /></mesh>)}
        </group>
      ))}
      {/* Painted speed breaker: a low rounded hump */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[-4.05 + i * 0.9, 0, -13.5]} rotation={[0, 0, Math.PI / 2]} scale={[0.2, 1, 1]} material={i % 2 ? black : yellow} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.24, 0.9, 20, 1, false, 0, Math.PI]} />
        </mesh>
      ))}
      {Array.from({ length: 18 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -9 - i * 5.2]} material={white} receiveShadow><planeGeometry args={[0.14, 2.5]} /></mesh>
      ))}
      {[-3.4, -2.55, -1.7, -0.85, 0, 0.85, 1.7, 2.55, 3.4].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.005, 1.2]} material={white} receiveShadow><planeGeometry args={[0.45, 2.2]} /></mesh>
      ))}
    </group>
  );
};

/** Raised concrete median past the intersection. */
export const RoadMedian: React.FC = () => (
  <mesh position={[0, 0.08, -42]} castShadow receiveShadow>
    <boxGeometry args={[0.42, 0.16, 62]} />
    <AgedMaterial color="#9E968B" roughness={0.92} />
  </mesh>
);

/** Cast-iron gutter drain grates along the west kerb. */
export const DrainGrates: React.FC = () => (
  <>
    {[-1.5, -14.5, -28.0].map((gz) => (
      <mesh key={gz} rotation={[-Math.PI / 2, 0, 0]} position={[-4.25, 0.006, gz]}>
        <planeGeometry args={[0.42, 0.72]} />
        <meshStandardMaterial color="#323335" metalness={0.65} roughness={0.68} />
      </mesh>
    ))}
  </>
);
