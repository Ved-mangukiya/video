import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { createLicensePlateTexture, getContactShadowTexture } from './suratTextures';

/** Shared wheel with rubber tire + recessed steel/alloy rim + center hub */
const Wheel: React.FC<{
  radius: number;
  width: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  rimColor?: string;
}> = ({ radius, width, position, rotation = [0, 0, Math.PI / 2], rimColor = '#9AA0A6' }) => (
  <group position={position} rotation={rotation}>
    {/* Matte vulcanized rubber tire */}
    <mesh castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, width, 24]} />
      <meshStandardMaterial color="#1F2022" roughness={0.9} metalness={0.04} />
    </mesh>
    {/* Subtle rounded tire sidewall ring */}
    <mesh position={[0, width * 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[radius * 0.72, radius * 0.14, 10, 24]} />
      <meshStandardMaterial color="#252729" roughness={0.88} />
    </mesh>
    {/* Steel/Alloy wheel rim */}
    <mesh position={[0, 0, 0]}>
      <cylinderGeometry args={[radius * 0.56, radius * 0.56, width * 1.03, 18]} />
      <meshStandardMaterial color={rimColor} roughness={0.34} metalness={0.78} />
    </mesh>
    {/* Center lug hub */}
    <mesh position={[0, 0, 0]}>
      <cylinderGeometry args={[radius * 0.18, radius * 0.18, width * 1.08, 12]} />
      <meshStandardMaterial color="#3A3D42" roughness={0.45} metalness={0.8} />
    </mesh>
  </group>
);

/**
 * Iconic Surat CNG Auto-Rickshaw (GJ-05)
 * Real-world scale: ~2.62m long x 1.28m wide x 1.68m tall.
 * Seated strictly with tires resting on y = 0.
 */
export const AutoRickshawGJ05: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  plateNumber?: string;
}> = ({ position, rotationY = 0, plateNumber = 'AX 4821' }) => {
  const plateTex = useMemo(() => createLicensePlateTexture('GJ 05', plateNumber, true), [plateNumber]);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  return (
    <group name="AutoRickshaw_GJ05" position={position} rotation={[0, rotationY, 0]}>
      {/* Grounded contact shadow AO pad */}
      <mesh position={[0, 0.008, -0.05]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.1, 3.4]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.78} depthWrite={false} />
      </mesh>

      {/* Chassis floorpan */}
      <mesh position={[0, 0.34, -0.08]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.09, 2.02]} />
        <meshStandardMaterial color="#232527" roughness={0.78} metalness={0.35} />
      </mesh>

      {/* Front curved mudguard / nose cowl (forest green + yellow band) */}
      <RoundedBox args={[0.78, 0.56, 0.58]} radius={0.12} smoothness={4} position={[0, 0.66, 0.96]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#1F4D34" roughness={0.38} metalness={0.18} clearcoat={0.55} clearcoatRoughness={0.28} />
      </RoundedBox>
      {/* Front wheel fender arch */}
      <mesh position={[0, 0.38, 1.06]} castShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.26, 20, 1, false, 0, Math.PI]} />
        <meshPhysicalMaterial color="#C89B2B" roughness={0.38} metalness={0.15} clearcoat={0.5} />
      </mesh>
      {/* Classic mustard-yellow horizontal stripe around front */}
      <mesh position={[0, 0.78, 1.245]}>
        <boxGeometry args={[0.68, 0.14, 0.03]} />
        <meshPhysicalMaterial color="#C89B2B" roughness={0.4} metalness={0.12} clearcoat={0.5} />
      </mesh>
      {/* Center round headlamp + chrome bezel */}
      <group position={[0, 0.72, 1.26]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.095, 0.1, 0.06, 20]} />
          <meshStandardMaterial color="#8A8E94" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.028]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.078, 0.078, 0.015, 20]} />
          <meshPhysicalMaterial color="#E6E1D4" roughness={0.1} metalness={0.2} clearcoat={1} />
        </mesh>
      </group>
      {/* Amber turn indicators */}
      {[-0.27, 0.27].map((ix) => (
        <mesh key={ix} position={[ix, 0.78, 1.26]}>
          <boxGeometry args={[0.075, 0.048, 0.025]} />
          <meshStandardMaterial color="#C9731A" roughness={0.3} />
        </mesh>
      ))}
      {/* Front bumper bar */}
      <mesh position={[0, 0.34, 1.32]} castShadow>
        <boxGeometry args={[1.08, 0.055, 0.055]} />
        <meshStandardMaterial color="#2C2F33" metalness={0.65} roughness={0.48} />
      </mesh>
      {/* Front GJ-05 yellow license plate */}
      <mesh position={[0, 0.52, 1.26]}>
        <planeGeometry args={[0.26, 0.115]} />
        <meshStandardMaterial map={plateTex} roughness={0.45} />
      </mesh>

      {/* Angled Hollow Windshield Frame + Transparent Glass + Wiper */}
      <group position={[0, 1.2, 0.94]} rotation={[-0.22, 0, 0]}>
        {/* Top & bottom frame rails */}
        <mesh position={[0, 0.255, 0]} castShadow>
          <boxGeometry args={[1.06, 0.065, 0.055]} />
          <meshPhysicalMaterial color="#C89B2B" roughness={0.42} metalness={0.15} clearcoat={0.45} />
        </mesh>
        <mesh position={[0, -0.255, 0]} castShadow>
          <boxGeometry args={[1.06, 0.065, 0.055]} />
          <meshPhysicalMaterial color="#C89B2B" roughness={0.42} metalness={0.15} clearcoat={0.45} />
        </mesh>
        {/* Left & right A-pillar frame rails */}
        {[-0.495, 0.495].map((fx) => (
          <mesh key={fx} position={[fx, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 0.52, 0.055]} />
            <meshPhysicalMaterial color="#C89B2B" roughness={0.42} metalness={0.15} clearcoat={0.45} />
          </mesh>
        ))}
        {/* Clear tinted automotive glass pane */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.92, 0.45, 0.014]} />
          <meshPhysicalMaterial
            color="#B8C7CF"
            transparent
            opacity={0.34}
            roughness={0.06}
            metalness={0.2}
            clearcoat={1}
            reflectivity={0.95}
          />
        </mesh>
        {/* Wiper arm */}
        <mesh position={[0.06, -0.02, 0.018]} rotation={[0, 0, 0.38]}>
          <boxGeometry args={[0.015, 0.34, 0.012]} />
          <meshStandardMaterial color="#1C1C1C" roughness={0.6} />
        </mesh>
      </group>

      {/* Rear Passenger Tub (classic green lower + yellow waist band) */}
      <RoundedBox args={[1.26, 0.58, 1.18]} radius={0.07} smoothness={3} position={[0, 0.65, -0.58]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#1F4D34" roughness={0.4} metalness={0.18} clearcoat={0.5} clearcoatRoughness={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.88, -0.58]} castShadow>
        <boxGeometry args={[1.28, 0.14, 1.2]} />
        <meshPhysicalMaterial color="#C89B2B" roughness={0.42} metalness={0.12} clearcoat={0.48} />
      </mesh>
      {/* Rear panel license plate & brake lights */}
      <mesh position={[0, 0.58, -1.18]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.28, 0.125]} />
        <meshStandardMaterial map={plateTex} roughness={0.45} />
      </mesh>
      {[-0.44, 0.44].map((lx) => (
        <mesh key={lx} position={[lx, 0.64, -1.175]}>
          <boxGeometry args={[0.14, 0.075, 0.025]} />
          <meshStandardMaterial color="#8F1D1D" roughness={0.32} />
        </mesh>
      ))}

      {/* Interior dark vinyl driver seat & rear passenger bench */}
      <RoundedBox args={[0.42, 0.1, 0.38]} radius={0.03} position={[0, 0.56, 0.32]}>
        <meshStandardMaterial color="#23201E" roughness={0.82} />
      </RoundedBox>
      <RoundedBox args={[1.08, 0.14, 0.46]} radius={0.04} position={[0, 0.64, -0.62]}>
        <meshStandardMaterial color="#23201E" roughness={0.82} />
      </RoundedBox>
      <RoundedBox args={[1.08, 0.42, 0.1]} radius={0.03} position={[0, 0.88, -0.88]}>
        <meshStandardMaterial color="#23201E" roughness={0.82} />
      </RoundedBox>

      {/* Handlebar steering column */}
      <mesh position={[0, 0.72, 0.7]} rotation={[-0.2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.032, 0.44, 12]} />
        <meshStandardMaterial color="#26282B" metalness={0.65} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.9, 0.65]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, 0.56, 12]} />
        <meshStandardMaterial color="#1F2022" roughness={0.7} />
      </mesh>

      {/* Tubular canopy support pillars */}
      {[
        [-0.56, 1.24, -1.08],
        [0.56, 1.24, -1.08],
        [-0.56, 1.24, 0.05],
        [0.56, 1.24, 0.05],
        [-0.52, 1.24, 0.82],
        [0.52, 1.24, 0.82],
      ].map(([px, py, pz], i) => (
        <mesh key={i} position={[px, py, pz]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.76, 10]} />
          <meshStandardMaterial color="#2B2D30" metalness={0.65} roughness={0.45} />
        </mesh>
      ))}

      {/* Side Wing Mirrors */}
      {[-0.64, 0.64].map((mx) => (
        <mesh key={mx} position={[mx, 1.28, 0.88]} castShadow>
          <boxGeometry args={[0.14, 0.095, 0.025]} />
          <meshStandardMaterial color="#252729" roughness={0.55} />
        </mesh>
      ))}

      {/* Matte Black Ribbed Canvas Soft-Top Canopy */}
      <RoundedBox args={[1.22, 0.14, 2.08]} radius={0.07} smoothness={3} position={[0, 1.62, -0.08]} castShadow receiveShadow>
        <meshStandardMaterial color="#222325" roughness={0.94} metalness={0.04} />
      </RoundedBox>
      {/* Rear matte canvas curtain */}
      <mesh position={[0, 1.24, -1.11]} castShadow>
        <boxGeometry args={[1.18, 0.64, 0.04]} />
        <meshStandardMaterial color="#242528" roughness={0.94} />
      </mesh>

      {/* 3 Realistic Wheels resting flush at y = 0 (radius = 0.21) */}
      <Wheel radius={0.21} width={0.14} position={[0, 0.21, 1.04]} />
      <Wheel radius={0.21} width={0.14} position={[-0.58, 0.21, -0.78]} />
      <Wheel radius={0.21} width={0.14} position={[0.58, 0.21, -0.78]} />
    </group>
  );
};

/**
 * Classic Indian Commuter Scooter (Activa / Vespa inspired)
 * Grounded at y = 0 with gentle lean on kickstand.
 */
export const CommuterScooter: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  bodyColor?: string;
}> = ({ position, rotationY = 0, bodyColor = '#6B7278' }) => {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  return (
    <group name="CommuterScooter" position={position} rotation={[0, rotationY, 0.05]}>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.95, 2.15]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.72} depthWrite={false} />
      </mesh>

      {/* Foot floorboard */}
      <mesh position={[0, 0.28, 0.05]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.055, 0.56]} />
        <meshStandardMaterial color="#232527" roughness={0.85} />
      </mesh>

      {/* Curved front apron leg shield */}
      <RoundedBox args={[0.42, 0.62, 0.16]} radius={0.07} smoothness={3} position={[0, 0.58, 0.42]} rotation={[-0.24, 0, 0]} castShadow>
        <meshPhysicalMaterial color={bodyColor} roughness={0.34} metalness={0.32} clearcoat={0.68} clearcoatRoughness={0.2} />
      </RoundedBox>
      {/* Front mudguard */}
      <mesh position={[0, 0.34, 0.62]} castShadow>
        <cylinderGeometry args={[0.21, 0.21, 0.14, 16, 1, false, 0, Math.PI]} />
        <meshPhysicalMaterial color={bodyColor} roughness={0.36} metalness={0.3} clearcoat={0.65} />
      </mesh>

      {/* Handlebar cowl & headlamp */}
      <RoundedBox args={[0.34, 0.16, 0.2]} radius={0.05} position={[0, 0.94, 0.34]} castShadow>
        <meshPhysicalMaterial color={bodyColor} roughness={0.34} metalness={0.32} clearcoat={0.7} />
      </RoundedBox>
      <mesh position={[0, 0.94, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.02, 16]} />
        <meshPhysicalMaterial color="#E5E1D6" roughness={0.08} clearcoat={1} />
      </mesh>
      {/* Grips & twin mirrors */}
      <mesh position={[0, 0.92, 0.28]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, 0.64, 10]} />
        <meshStandardMaterial color="#1F2022" roughness={0.75} />
      </mesh>
      {[-0.28, 0.28].map((mx) => (
        <group key={mx} position={[mx, 1.06, 0.3]}>
          <mesh rotation={[0, 0, mx > 0 ? -0.35 : 0.35]}>
            <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
            <meshStandardMaterial color="#404347" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[mx > 0 ? 0.04 : -0.04, 0.09, 0]}>
            <cylinderGeometry args={[0.042, 0.042, 0.018, 14]} />
            <meshStandardMaterial color="#252729" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Sculpted rear body side cowls */}
      <RoundedBox args={[0.44, 0.36, 0.86]} radius={0.1} smoothness={3} position={[0, 0.5, -0.36]} castShadow receiveShadow>
        <meshPhysicalMaterial color={bodyColor} roughness={0.34} metalness={0.32} clearcoat={0.68} clearcoatRoughness={0.22} />
      </RoundedBox>
      {/* Padded dual seat */}
      <RoundedBox args={[0.34, 0.11, 0.68]} radius={0.04} smoothness={2} position={[0, 0.72, -0.32]} castShadow>
        <meshStandardMaterial color="#242220" roughness={0.84} />
      </RoundedBox>
      {/* Rear chrome grab rail */}
      <mesh position={[0, 0.75, -0.72]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.014, 8, 20, Math.PI]} />
        <meshStandardMaterial color="#A8ADB2" metalness={0.9} roughness={0.26} />
      </mesh>
      {/* Rear taillight */}
      <mesh position={[0, 0.58, -0.795]}>
        <boxGeometry args={[0.14, 0.075, 0.02]} />
        <meshStandardMaterial color="#8F1D1D" roughness={0.3} />
      </mesh>
      {/* Side kickstand leg touching pavement */}
      <mesh position={[-0.14, 0.15, -0.05]} rotation={[0.15, 0, 0.35]}>
        <cylinderGeometry args={[0.01, 0.01, 0.32, 8]} />
        <meshStandardMaterial color="#252729" metalness={0.7} roughness={0.5} />
      </mesh>

      {/* Two Wheels */}
      <Wheel radius={0.185} width={0.1} position={[0, 0.185, 0.62]} />
      <Wheel radius={0.185} width={0.11} position={[0, 0.185, -0.58]} />
    </group>
  );
};

/**
 * Refined Parked Compact Indian Sedan (Midground street scale & authenticity)
 */
export const ParkedSedan: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  bodyColor?: string;
}> = ({ position, rotationY = 0, bodyColor = '#9DA1A4' }) => {
  const plateTex = useMemo(() => createLicensePlateTexture('GJ 05', 'CR 7104', false), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const cabinShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-1.38, 0);
    s.lineTo(-0.82, 0.54);
    s.lineTo(0.62, 0.54);
    s.lineTo(1.16, 0);
    s.closePath();
    return s;
  }, []);

  return (
    <group name="ParkedSedan" position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 4.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.82} depthWrite={false} />
      </mesh>
      {/* Lower body hull */}
      <RoundedBox args={[1.72, 0.62, 4.22]} radius={0.11} smoothness={3} position={[0, 0.55, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color={bodyColor} roughness={0.32} metalness={0.44} clearcoat={0.78} clearcoatRoughness={0.18} />
      </RoundedBox>
      {/* Sculpted sloped sedan cabin greenhouse */}
      <mesh position={[-0.73, 0.84, -0.05]} rotation={[0, Math.PI / 2, 0]} castShadow>
        <extrudeGeometry args={[cabinShape, { depth: 1.46, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 }]} />
        <meshPhysicalMaterial color={bodyColor} roughness={0.3} metalness={0.42} clearcoat={0.78} />
      </mesh>
      {/* Sloped dark tinted rear window glass */}
      <mesh position={[0, 1.12, -1.04]} rotation={[-0.76, 0, 0]}>
        <planeGeometry args={[1.32, 0.56]} />
        <meshPhysicalMaterial color="#182028" roughness={0.12} metalness={0.25} clearcoat={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* Sloped front windshield glass */}
      <mesh position={[0, 1.12, 0.94]} rotation={[0.76, 0, 0]}>
        <planeGeometry args={[1.32, 0.56]} />
        <meshPhysicalMaterial color="#182028" roughness={0.12} metalness={0.25} clearcoat={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* Side windows band */}
      <mesh position={[0, 1.07, -0.1]}>
        <boxGeometry args={[1.57, 0.34, 1.56]} />
        <meshPhysicalMaterial color="#1E252D" roughness={0.1} metalness={0.25} clearcoat={1} />
      </mesh>
      {/* Side mirrors */}
      {[-0.9, 0.9].map((mx) => (
        <mesh key={mx} position={[mx, 0.96, 0.52]} castShadow>
          <boxGeometry args={[0.16, 0.1, 0.12]} />
          <meshStandardMaterial color={bodyColor} roughness={0.35} metalness={0.4} />
        </mesh>
      ))}
      {/* Front grille & headlamps (proud of bumper at +2.11) */}
      <mesh position={[0, 0.52, 2.115]}>
        <boxGeometry args={[0.88, 0.18, 0.025]} />
        <meshStandardMaterial color="#1F2124" roughness={0.6} />
      </mesh>
      {[-0.64, 0.64].map((hx) => (
        <mesh key={hx} position={[hx, 0.64, 2.11]}>
          <boxGeometry args={[0.3, 0.11, 0.04]} />
          <meshPhysicalMaterial color="#E6E4DC" roughness={0.1} clearcoat={1} />
        </mesh>
      ))}
      {/* Rear taillights & license plate (proud of bumper at -2.11) */}
      {[-0.6, 0.6].map((tx) => (
        <mesh key={tx} position={[tx, 0.67, -2.115]}>
          <boxGeometry args={[0.32, 0.11, 0.03]} />
          <meshStandardMaterial color="#8A1E1E" roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 2.125]}>
        <planeGeometry args={[0.42, 0.12]} />
        <meshStandardMaterial map={plateTex} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.5, -2.125]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.42, 0.12]} />
        <meshStandardMaterial map={plateTex} roughness={0.4} />
      </mesh>
      {/* 4 Rubber Tires + Alloy Rims */}
      <Wheel radius={0.3} width={0.21} position={[-0.82, 0.3, 1.3]} rimColor="#B0B5BA" />
      <Wheel radius={0.3} width={0.21} position={[0.82, 0.3, 1.3]} rimColor="#B0B5BA" />
      <Wheel radius={0.3} width={0.21} position={[-0.82, 0.3, -1.32]} rimColor="#B0B5BA" />
      <Wheel radius={0.3} width={0.21} position={[0.82, 0.3, -1.32]} rimColor="#B0B5BA" />
    </group>
  );
};
