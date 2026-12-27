import React, { useMemo } from 'react';
import * as THREE from 'three';
import { getSuratPBR } from './suratTextures';
import { WetRoadPuddleLayer } from '../lifeInMotion/physicsSystems';

/**
 * Realistic Layered Indian Road Assembly
 * Includes genuine parabolic drainage camber (crowned center sloping to gutters),
 * bitumen repair patches, cast-iron manhole covers, stormwater drain grates,
 * thermoplastic speed breaker, weathered markings, and optional wet-road puddles.
 */
export const SuratRoad: React.FC<{
  length?: number;
  width?: number;
  centerZ?: number;
  isWet?: boolean;
  time?: number;
}> = ({ length = 145, width = 9.4, centerZ = -50, isWet = false, time = 0 }) => {
  const asphalt = useMemo(() => getSuratPBR('asphalt', 2, Math.round(length / 6.5), 256), [length]);
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 2, Math.round(length / 4.2), 256), [length]);

  // Real parabolic crowned road camber (center +0.065m higher than gutters at ±4.7m)
  const camberedRoadGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width, length, 16, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const norm = x / (width / 2);
      const crown = (1 - norm * norm) * 0.065;
      pos.setZ(i, crown);
    }
    geo.computeVertexNormals();
    return geo;
  }, [width, length]);

  const patches: Array<[number, number, number, number]> = [
    [-1.8, -6.5, 1.85, 2.4],
    [1.6, -15.2, 1.4, 3.1],
    [-2.4, -24.5, 2.1, 1.7],
    [0.9, -31.0, 1.6, 2.2],
  ];

  return (
    <group name="SuratLayeredRoad">
      {/* Cambered main asphalt carriageway */}
      <mesh
        geometry={camberedRoadGeo}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, centerZ]}
        receiveShadow
      >
        <meshStandardMaterial
          map={asphalt.map}
          normalMap={asphalt.normalMap}
          normalScale={new THREE.Vector2(0.4, 0.4)}
          roughnessMap={asphalt.roughnessMap}
          roughness={isWet ? 0.56 : 0.94}
          metalness={isWet ? 0.14 : 0.02}
        />
      </mesh>

      {/* Asphalt repair patches */}
      {patches.map(([px, pz, pw, pd], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i % 2 === 0 ? 0.03 : -0.02)]} position={[px, 0.048, pz]} receiveShadow>
          <planeGeometry args={[pw, pd]} />
          <meshStandardMaterial
            color="#2E3033"
            roughness={isWet ? 0.42 : 0.9}
            metalness={isWet ? 0.12 : 0.03}
          />
        </mesh>
      ))}

      {/* Circular cast-iron manhole covers with concrete collar rings */}
      {[
        [-0.9, -5.8],
        [1.2, -19.0],
        [-1.1, -34.0],
      ].map(([mx, mz], i) => (
        <group key={i} position={[mx, 0.064, mz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <ringGeometry args={[0.31, 0.42, 20]} />
            <meshStandardMaterial color="#8A857C" roughness={0.94} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
            <circleGeometry args={[0.31, 20]} />
            <meshStandardMaterial color="#343537" metalness={0.62} roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* Subtle Indian yellow/black rumble speed breaker near intersection */}
      <group position={[0, 0.045, -13.5]}>
        {Array.from({ length: 10 }, (_, idx) => {
          const sx = -4.05 + idx * 0.9;
          return (
            <mesh key={idx} position={[sx, 0.015, 0]} scale={[1, 0.3, 1]} receiveShadow castShadow>
              <boxGeometry args={[0.88, 0.22, 0.48]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#A88A2E' : '#2C2E30'}
                roughness={0.86}
              />
            </mesh>
          );
        })}
      </group>

      {/* Faded center dashed markings & worn zebra crossing following parabolic crown */}
      {Array.from({ length: 18 }, (_, idx) => (
        <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.074, -9 - idx * 5.2]}>
          <planeGeometry args={[0.14, 2.5]} />
          <meshStandardMaterial color="#C8C3B8" roughness={0.9} transparent opacity={0.76} />
        </mesh>
      ))}
      {[-3.4, -2.55, -1.7, -0.85, 0, 0.85, 1.7, 2.55, 3.4].map((zx) => {
        const norm = zx / (width / 2);
        const crownY = (1 - norm * norm) * 0.065 + 0.009;
        return (
          <mesh key={zx} rotation={[-Math.PI / 2, 0, 0]} position={[zx, crownY, 1.2]}>
            <planeGeometry args={[0.45, 2.2]} />
            <meshStandardMaterial color="#C9C4B8" roughness={0.92} transparent opacity={0.68} />
          </mesh>
        );
      })}

      {/* Raised concrete road divider median */}
      <mesh position={[0, 0.14, -44]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.16, 56]} />
        <meshStandardMaterial color="#9E968B" roughness={0.92} />
      </mesh>

      {/* Interlocking Paver-Block Footpaths & Concrete Curbs */}
      {[-6.6, 6.6].map((fx) => (
        <group key={fx}>
          <mesh position={[fx, 0.08, centerZ]} receiveShadow>
            <boxGeometry args={[4.0, 0.16, length]} />
            <meshStandardMaterial
              map={pavers.map}
              normalMap={pavers.normalMap}
              roughnessMap={pavers.roughnessMap}
              roughness={isWet ? 0.62 : 0.88}
            />
          </mesh>
          <mesh position={[fx > 0 ? 4.55 : -4.55, 0.09, centerZ]} receiveShadow castShadow>
            <boxGeometry args={[0.2, 0.18, length]} />
            <meshStandardMaterial color="#9F988D" roughness={0.92} />
          </mesh>
        </group>
      ))}

      {/* Gutter stormwater grates on both curbs */}
      {[-1.5, -14.5, -28.0].map((gz) =>
        [-4.25, 4.25].map((gx) => (
          <mesh key={`${gx}-${gz}`} rotation={[-Math.PI / 2, 0, 0]} position={[gx, 0.012, gz]}>
            <planeGeometry args={[0.42, 0.72]} />
            <meshStandardMaterial color="#2D2E30" metalness={0.68} roughness={0.65} />
          </mesh>
        ))
      )}

      {/* Optional Fresnel wet-road puddle & raindrop ripple overlay */}
      {isWet && <WetRoadPuddleLayer width={width} length={length} centerZ={centerZ} time={time} />}
    </group>
  );
};
