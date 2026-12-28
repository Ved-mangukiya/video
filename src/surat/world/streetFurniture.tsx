import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { SignLocale } from '../../lifeInMotion/signage';
import { createRoadSignTexture } from '../suratTextures';

/** Galvanized Steel Indian Boulevard Streetlight Pole */
export const StreetLampPole: React.FC<{ position: [number, number, number]; armDir: 1 | -1 }> = ({ position, armDir }) => (
  <group position={position}>
    <mesh position={[0, 3.6, 0]} castShadow>
      <cylinderGeometry args={[0.055, 0.095, 7.2, 12]} />
      <meshStandardMaterial color="#4A4E52" metalness={0.72} roughness={0.48} />
    </mesh>
    <mesh position={[armDir * 0.72, 7.05, 0]} rotation={[0, 0, armDir * -1.28]} castShadow>
      <cylinderGeometry args={[0.032, 0.042, 1.55, 8]} />
      <meshStandardMaterial color="#4A4E52" metalness={0.72} roughness={0.48} />
    </mesh>
    <mesh position={[armDir * 1.48, 7.28, 0]} castShadow>
      <boxGeometry args={[0.42, 0.09, 0.22]} />
      <meshStandardMaterial color="#383B3E" metalness={0.75} roughness={0.42} />
    </mesh>
  </group>
);

/** Subtle Catenary Overhead Utility Wire spanning cleanly between poles */
export const OverheadWire: React.FC<{ from: [number, number, number]; to: [number, number, number]; sag?: number }> = ({
  from,
  to,
  sag = 0.55,
}) => {
  const geo = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    return new THREE.TubeGeometry(curve, 18, 0.012, 6, false);
  }, [from, to, sag]);

  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#202122" roughness={0.85} />
    </mesh>
  );
};

/** Authentic Green IRC Directional Road Sign */
export const SuratRoadSign: React.FC<{ position: [number, number, number]; locale: SignLocale }> = ({ position, locale }) => {
  const signTex = useMemo(() => createRoadSignTexture(locale), [locale]);
  return (
    <group name="RoadSign_GhodDod" position={position}>
      {[-0.65, 0.65].map((px) => (
        <mesh key={px} position={[px, 1.8, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.048, 3.6, 10]} />
          <meshStandardMaterial color="#55595E" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 3.25, 0.06]} castShadow>
        <boxGeometry args={[1.95, 1.14, 0.05]} />
        <meshStandardMaterial color="#244032" metalness={0.45} roughness={0.62} />
      </mesh>
      <mesh position={[0, 3.25, 0.088]}>
        <planeGeometry args={[1.9, 1.1]} />
        <meshStandardMaterial map={signTex} roughness={0.52} />
      </mesh>
    </group>
  );
};

/** Clean Matte Municipal Steel Dustbin */
export const Dustbin: React.FC = () => (
  <group position={[-5.1, 0.16, -6.1]}>
    <mesh position={[0, 0.42, 0]} castShadow>
      <cylinderGeometry args={[0.18, 0.16, 0.84, 16]} />
      <meshStandardMaterial color="#3C4E42" roughness={0.58} metalness={0.4} />
    </mesh>
    <mesh position={[0, 0.86, 0]}>
      <cylinderGeometry args={[0.2, 0.2, 0.06, 16]} />
      <meshStandardMaterial color="#2C2E30" roughness={0.55} metalness={0.6} />
    </mesh>
  </group>
);
