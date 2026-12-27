import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { createLicensePlateTexture, createShopSignTexture, getContactShadowTexture, getSuratPBR } from '../../surat/suratTextures';
import { Protagonist3D } from '../characterSystem';

/**
 * STAGE 01 — BIRTH: HOSPITAL (Tapi Memorial Hospital, Surat)
 * STRICT STORYTELLING RULE: Zero childbirth / delivery room imagery.
 * Builds quiet emotional tension through exterior establishing architecture,
 * ambulance bay, glazed-tile corridor, walking nurse, closed wing door,
 * and spatially approaching off-screen newborn cry (see AUDIO/spatial_manifest.json).
 */
export const Stage01Hospital: React.FC<{ time: number }> = ({ time }) => {
  const plaster = useMemo(() => getSuratPBR('plaster-cream', 2, 2, 256), []);
  const concrete = useMemo(() => getSuratPBR('raw-concrete', 2, 1, 256), []);
  const asphalt = useMemo(() => getSuratPBR('asphalt', 2, 6, 256), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  const signTex = useMemo(
    () =>
      createShopSignTexture(
        'TAPI MEMORIAL HOSPITAL',
        'MATERNITY & GENERAL WING · SURAT',
        '#F2F4F2',
        '#1F3A3A',
        '#8E3B3B'
      ),
    []
  );
  const ambPlate = useMemo(() => createLicensePlateTexture('GJ 05', 'G 1084', false), []);

  // Subtle nurse walking smoothly deeper into corridor -> crossing toward closed wing
  const nurseZ = -10.5 - time * 0.55;

  return (
    <group name="Stage01_Hospital_World">
      <color attach="background" args={['#CBD1CF']} />
      <fog attach="fog" args={['#CBD1CF', 18, 65]} />

      <hemisphereLight args={['#D8E2E0', '#7B807D', 0.88]} />
      <directionalLight
        position={[16, 18, 16]}
        intensity={2.45}
        color="#F6F2EA"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={16}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0004}
      />

      {/* Exterior Asphalt Forecourt & Concrete Portico Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]} receiveShadow>
        <planeGeometry args={[38, 22]} />
        <meshStandardMaterial map={asphalt.map} normalMap={asphalt.normalMap} roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.08, -0.5]} receiveShadow>
        <boxGeometry args={[22, 0.16, 6]} />
        <meshStandardMaterial map={concrete.map} roughness={0.86} />
      </mesh>

      {/* Main Indian Hospital Exterior Facade (centered at z = -3.0) */}
      <group position={[0, 0, -3.0]}>
        {/* Left & Right Wings flanking central glass entrance */}
        {[-6.5, 6.5].map((wx) => (
          <group key={wx} position={[wx, 0, 0]}>
            <mesh position={[0, 5.2, 0]} castShadow receiveShadow>
              <boxGeometry args={[9.0, 10.4, 2.2]} />
              <meshStandardMaterial color="#DCDAD2" roughness={0.88} />
            </mesh>
            {/* Exterior horizontal floor slab bands */}
            {[3.6, 6.9, 10.1].map((by) => (
              <mesh key={by} position={[0, by, 1.16]} castShadow>
                <boxGeometry args={[9.1, 0.22, 0.35]} />
                <meshStandardMaterial color="#C8C7BF" roughness={0.86} />
              </mesh>
            ))}
            {/* Multi-floor recessed hospital ward windows */}
            {[1.9, 5.2, 8.4].map((wy) =>
              [-2.8, 0.0, 2.8].map((wxx) => (
                <group key={`${wy}-${wxx}`} position={[wxx, wy, 1.12]}>
                  <mesh>
                    <boxGeometry args={[1.65, 1.42, 0.06]} />
                    <meshStandardMaterial color="#3A4A4D" roughness={0.32} metalness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.78, 0.16]} castShadow>
                    <boxGeometry args={[1.95, 0.1, 0.36]} />
                    <meshStandardMaterial color="#C4C5BE" roughness={0.88} />
                  </mesh>
                </group>
              ))
            )}
          </group>
        ))}
        {/* Upper lintel bridge above entrance portico */}
        <mesh position={[0, 6.8, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 7.2, 2.2]} />
          <meshStandardMaterial color="#DCDAD2" roughness={0.88} />
        </mesh>
        {/* Cantilevered drop-off concrete portico canopy */}
        <mesh position={[0, 3.65, 2.6]} castShadow receiveShadow>
          <boxGeometry args={[9.6, 0.36, 4.6]} />
          <meshStandardMaterial map={concrete.map} roughness={0.85} />
        </mesh>
        {[-4.2, 4.2].map((px) => (
          <mesh key={px} position={[px, 1.82, 4.4]} castShadow>
            <boxGeometry args={[0.42, 3.64, 0.42]} />
            <meshStandardMaterial color="#B5BCB9" roughness={0.84} />
          </mesh>
        ))}
        {/* Main Hospital Signage */}
        <mesh position={[0, 4.55, 4.92]}>
          <boxGeometry args={[8.8, 1.38, 0.14]} />
          <meshStandardMaterial color="#E6ECEA" roughness={0.62} />
        </mesh>
        <mesh position={[0, 4.55, 5.0]}>
          <planeGeometry args={[8.6, 1.3]} />
          <meshStandardMaterial map={signTex} roughness={0.55} />
        </mesh>

        {/* Glass Entrance Portico Doors (clear sightline straight into corridor!) */}
        {[-1.55, 1.55].map((dx) => (
          <mesh key={dx} position={[dx, 1.55, 0.9]}>
            <boxGeometry args={[1.0, 3.1, 0.08]} />
            <meshPhysicalMaterial
              color="#B8C8C8"
              transparent
              opacity={0.34}
              roughness={0.08}
              clearcoat={1}
            />
          </mesh>
        ))}
      </group>

      {/* Parked Indian GJ-05 Ambulance (Ambulance Bay, Exterior Right) */}
      <group name="HospitalAmbulance_GJ05" position={[5.8, 0, 5.8]} rotation={[0, -0.22, 0]}>
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.9, 5.6]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.78} depthWrite={false} />
        </mesh>
        <RoundedBox args={[1.95, 1.75, 4.6]} radius={0.12} smoothness={3} position={[0, 1.25, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#ECEBE6" roughness={0.36} metalness={0.12} clearcoat={0.55} />
        </RoundedBox>
        {/* Subtle muted medical stripe */}
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[1.98, 0.16, 4.4]} />
          <meshStandardMaterial color="#8F3434" roughness={0.45} />
        </mesh>
        {/* Windshield */}
        <mesh position={[0, 1.55, 2.31]}>
          <planeGeometry args={[1.55, 0.62]} />
          <meshPhysicalMaterial color="#2A363B" roughness={0.1} clearcoat={1} />
        </mesh>
        {/* Muted roof beacon bar (NOT sci-fi glowing neon) */}
        <mesh position={[-0.3, 2.18, 1.2]}>
          <boxGeometry args={[0.38, 0.11, 0.18]} />
          <meshStandardMaterial color="#A83232" roughness={0.28} />
        </mesh>
        <mesh position={[0.3, 2.18, 1.2]}>
          <boxGeometry args={[0.38, 0.11, 0.18]} />
          <meshStandardMaterial color="#2F5980" roughness={0.28} />
        </mesh>
        {/* License plate */}
        <mesh position={[0, 0.62, 2.32]}>
          <planeGeometry args={[0.42, 0.12]} />
          <meshStandardMaterial map={ambPlate} roughness={0.45} />
        </mesh>
        {/* 4 rubber tires */}
        {[-0.88, 0.88].map((wx) =>
          [-1.35, 1.35].map((wz) => (
            <mesh key={`${wx}-${wz}`} position={[wx, 0.34, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.34, 0.34, 0.22, 18]} />
              <meshStandardMaterial color="#222325" roughness={0.9} />
            </mesh>
          ))
        )}
      </group>

      {/* Quiet Long Glazed-Tile Interior Hospital Corridor (z = -3 to z = -28) */}
      <group name="HospitalCorridor">
        {/* Glazed ceramic reflective floor tiles */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.16, -15.5]} receiveShadow>
          <planeGeometry args={[4.4, 26]} />
          <meshPhysicalMaterial color="#CFD4D1" roughness={0.22} metalness={0.05} clearcoat={0.5} />
        </mesh>
        {/* Ceiling slab + recessed muted fluorescent light panels */}
        <mesh position={[0, 3.35, -15.5]}>
          <boxGeometry args={[4.6, 0.2, 26]} />
          <meshStandardMaterial color="#E2E5E2" roughness={0.9} />
        </mesh>
        {[-6.5, -11.5, -16.5, -21.5].map((lz) => (
          <group key={lz} position={[0, 3.23, lz]}>
            <mesh>
              <boxGeometry args={[1.15, 0.04, 0.38]} />
              <meshStandardMaterial color="#F2F6F4" emissive="#E4ECE9" emissiveIntensity={0.9} />
            </mesh>
            <pointLight position={[0, -0.45, 0]} intensity={1.8} color="#EEF4F2" distance={10} decay={2} />
          </group>
        ))}

        {/* Left & Right Corridor Walls with Hospital-Sage Dado & Stainless Handrails */}
        {[-2.2, 2.2].map((cx) => (
          <group key={cx}>
            <mesh position={[cx, 1.75, -15.5]} receiveShadow>
              <boxGeometry args={[0.2, 3.2, 26]} />
              <meshStandardMaterial color="#DFE2DE" roughness={0.86} />
            </mesh>
            {/* Pale sage lower protective dado */}
            <mesh position={[cx + (cx > 0 ? -0.11 : 0.11), 0.72, -15.5]}>
              <boxGeometry args={[0.02, 1.15, 25.8]} />
              <meshStandardMaterial color="#A8B8B0" roughness={0.78} />
            </mesh>
            {/* Brushed stainless handrail */}
            <mesh position={[cx + (cx > 0 ? -0.16 : 0.16), 0.96, -15.5]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.024, 0.024, 25.2, 10]} />
              <meshStandardMaterial color="#AEB4B2" metalness={0.82} roughness={0.32} />
            </mesh>
          </group>
        ))}

        {/* Closed Ward Doors along both sides (NO open delivery room!) */}
        {[-7.5, -13.0, -18.5].map((dz) => (
          <React.Fragment key={dz}>
            <mesh position={[-2.08, 1.24, dz]}>
              <boxGeometry args={[0.05, 2.15, 1.05]} />
              <meshStandardMaterial color="#8A7662" roughness={0.78} />
            </mesh>
            <mesh position={[2.08, 1.24, dz]}>
              <boxGeometry args={[0.05, 2.15, 1.05]} />
              <meshStandardMaterial color="#8A7662" roughness={0.78} />
            </mesh>
          </React.Fragment>
        ))}

        {/* Nursing Waiting Bench + IV Stand */}
        <group position={[-1.45, 0.16, -9.2]}>
          <RoundedBox args={[0.62, 0.08, 1.85]} radius={0.02} position={[0, 0.45, 0]} castShadow>
            <meshStandardMaterial color="#657570" roughness={0.72} />
          </RoundedBox>
          {[-0.7, 0.7].map((lz) => (
            <mesh key={lz} position={[0, 0.22, lz]}>
              <boxGeometry args={[0.5, 0.44, 0.06]} />
              <meshStandardMaterial color="#404544" metalness={0.7} roughness={0.45} />
            </mesh>
          ))}
        </group>

        {/* Stainless Steel IV Drip Stand */}
        <group position={[1.55, 0.16, -11.4]}>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.02, 1.8, 8]} />
            <meshStandardMaterial color="#B8BEBC" metalness={0.88} roughness={0.28} />
          </mesh>
          <mesh position={[0, 1.62, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.18, 12]} />
            <meshPhysicalMaterial color="#DAE8E5" transparent opacity={0.72} roughness={0.18} />
          </mesh>
        </group>

        {/* Closed Far Wing End-Wall with Subtle Warm Light Under Door (Off-Screen Newborn Cry Origin!) */}
        <mesh position={[0, 1.75, -28.0]}>
          <boxGeometry args={[4.6, 3.2, 0.24]} />
          <meshStandardMaterial color="#CFD4D0" roughness={0.88} />
        </mesh>
        <mesh position={[0, 1.24, -27.85]}>
          <boxGeometry args={[1.65, 2.2, 0.06]} />
          <meshStandardMaterial color="#7C6A58" roughness={0.75} />
        </mesh>
        {/* Subtle warm light spilling beneath the closed wing door */}
        <mesh position={[0, 0.18, -27.6]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.5, 1.4]} />
          <meshBasicMaterial color="#F2E2C2" transparent opacity={0.26} depthWrite={false} />
        </mesh>

        {/* Subtle Corridor Staff / Nurse walking peacefully ahead */}
        <Protagonist3D
          age="young-adulthood"
          position={[0.35, 0.16, Math.max(-23.0, nurseZ)]}
          rotationY={Math.PI}
          pose="walk"
          time={time}
          phase={0.5}
        />

        {/* Waiting Father seated quietly in corridor fore-midground */}
        <Protagonist3D
          age="young-adulthood"
          position={[-1.32, 0.16, -9.2]}
          rotationY={Math.PI / 2}
          pose="sit"
          time={time}
          phase={1.8}
        />
      </group>
    </group>
  );
};
