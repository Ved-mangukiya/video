import React, { useMemo } from 'react';
import { createWindowInteriorTexture, getSuratPBR } from '../suratTextures';

/** Recessed authentic Indian window with dark frame, interior depth curtain texture, glass pane & chhajja sun-hood */
export const SuratWindow: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  variant?: number;
  hasShutters?: boolean;
  hasHood?: boolean;
  hoodColor?: string;
}> = ({
  position,
  rotationY = 0,
  width = 1.35,
  height = 1.55,
  variant = 0,
  hasShutters = false,
  hasHood = true,
  hoodColor = '#C6B9A3',
}) => {
  const winTex = useMemo(() => createWindowInteriorTexture(variant), [variant]);
  const teak = useMemo(() => getSuratPBR('teak-wood', 1, 1, 128), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Recessed dark window interior with curtains */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[width - 0.14, height - 0.14]} />
        <meshStandardMaterial map={winTex} roughness={0.75} />
      </mesh>
      {/* Subtle reflective glass pane */}
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[width - 0.12, height - 0.12]} />
        <meshPhysicalMaterial
          color="#A6B4BE"
          transparent
          opacity={0.22}
          roughness={0.08}
          metalness={0.18}
          clearcoat={0.9}
          reflectivity={0.85}
        />
      </mesh>
      {/* Outer window frame bars */}
      <mesh position={[0, height / 2 - 0.04, 0.07]} castShadow>
        <boxGeometry args={[width, 0.08, 0.12]} />
        <meshStandardMaterial color="#342C24" roughness={0.72} />
      </mesh>
      <mesh position={[0, -height / 2 + 0.04, 0.08]} castShadow>
        <boxGeometry args={[width + 0.08, 0.09, 0.18]} />
        <meshStandardMaterial color={hoodColor} roughness={0.88} />
      </mesh>
      {[-width / 2 + 0.04, 0, width / 2 - 0.04].map((mx) => (
        <mesh key={mx} position={[mx, 0, 0.065]}>
          <boxGeometry args={[mx === 0 ? 0.045 : 0.075, height, mx === 0 ? 0.05 : 0.11]} />
          <meshStandardMaterial color="#342C24" roughness={0.72} />
        </mesh>
      ))}
      {/* Optional open wooden louvered shutters (Kshetrapal Sheri heritage character) */}
      {hasShutters &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (width / 2 + 0.2), 0, 0.14]}
            rotation={[0, side * -0.42, 0]}
            castShadow
          >
            <boxGeometry args={[0.38, height - 0.08, 0.045]} />
            <meshStandardMaterial
              map={teak.map}
              normalMap={teak.normalMap}
              roughnessMap={teak.roughnessMap}
              roughness={0.72}
            />
          </mesh>
        ))}
      {/* Classic Indian concrete chhajja weather sun-hood casting crisp shadows */}
      {hasHood && (
        <mesh position={[0, height / 2 + 0.08, 0.24]} castShadow receiveShadow>
          <boxGeometry args={[width + 0.34, 0.085, 0.48]} />
          <meshStandardMaterial color={hoodColor} roughness={0.88} />
        </mesh>
      )}
    </group>
  );
};
