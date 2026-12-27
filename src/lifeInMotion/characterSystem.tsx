import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { getContactShadowTexture } from '../surat/suratTextures';

export type ProtagonistAge =
  | 'newborn'
  | 'infancy'
  | 'early-childhood'
  | 'school-years'
  | 'adolescence'
  | 'young-adulthood'
  | 'family-life'
  | 'old-age';

export type CharacterPose =
  | 'sleep'
  | 'crawl'
  | 'stand'
  | 'walk'
  | 'sit'
  | 'study'
  | 'cane-walk';

interface AgeSpec {
  heightScale: number;
  headScale: number;
  shoulderW: number;
  stoopRad: number;
  shirt: string;
  pants: string;
  hairColor?: string;
  hasGlasses?: boolean;
  hasCane?: boolean;
  hasBackpack?: boolean;
  hasHeadphones?: boolean;
  hasShawl?: boolean;
  hasTie?: boolean;
}

/**
 * Shared Identity Bible for Protagonist "Arjun" across all 8 life stages.
 * Warm matte-ivory 3D stick-man anatomical core stays recognizable from birth to old age.
 */
export const PROTAGONIST_AGE_SPECS: Record<ProtagonistAge, AgeSpec> = {
  newborn: { heightScale: 0.34, headScale: 1.45, shoulderW: 0.24, stoopRad: 0, shirt: '#EAE3D6', pants: '#EAE3D6' },
  infancy: { heightScale: 0.44, headScale: 1.38, shoulderW: 0.26, stoopRad: 0.15, shirt: '#D9CDBB', pants: '#B8C2C8' },
  'early-childhood': { heightScale: 0.62, headScale: 1.24, shoulderW: 0.28, stoopRad: 0, shirt: '#B57B5A', pants: '#45515E' },
  'school-years': { heightScale: 0.82, headScale: 1.1, shoulderW: 0.31, stoopRad: 0, shirt: '#E8E6DF', pants: '#344154', hasBackpack: true, hasTie: true },
  adolescence: { heightScale: 0.96, headScale: 1.02, shoulderW: 0.33, stoopRad: 0.03, shirt: '#53626E', pants: '#2F3238', hasHeadphones: true },
  'young-adulthood': { heightScale: 1.02, headScale: 0.98, shoulderW: 0.35, stoopRad: 0, shirt: '#C9D0D4', pants: '#2E3236' },
  'family-life': { heightScale: 1.01, headScale: 0.99, shoulderW: 0.36, stoopRad: 0.02, shirt: '#6C735F', pants: '#3C3A36', hasGlasses: true },
  'old-age': { heightScale: 0.94, headScale: 1.0, shoulderW: 0.33, stoopRad: 0.22, shirt: '#DDD6C8', pants: '#4E4A44', hairColor: '#C8C6C0', hasGlasses: true, hasCane: true, hasShawl: true },
};

export const Protagonist3D: React.FC<{
  age: ProtagonistAge;
  position: [number, number, number];
  rotationY?: number;
  pose?: CharacterPose;
  time: number;
  phase?: number;
  label?: string;
}> = ({ age, position, rotationY = 0, pose = 'stand', time, phase = 0 }) => {
  const spec = PROTAGONIST_AGE_SPECS[age];
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  // Newborn rendered strictly as a serene swaddled infant bundle (never graphic medical imagery)
  if (age === 'newborn') {
    const breath = Math.sin(time * 2.4 + phase) * 0.008;
    return (
      <group name="Protagonist_Newborn" position={position} rotation={[0, rotationY, 0]}>
        <RoundedBox args={[0.26, 0.14 + breath, 0.44]} radius={0.07} smoothness={3} position={[0, 0.08, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#E8E1D5" roughness={0.92} />
        </RoundedBox>
        <mesh position={[0, 0.12, 0.2]} scale={[0.92, 0.95, 1.0]} castShadow>
          <sphereGeometry args={[0.078, 18, 16]} />
          <meshStandardMaterial color="#E6DFD3" roughness={0.76} />
        </mesh>
        {/* Subtle blanket fold band */}
        <mesh position={[0, 0.11 + breath, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.105, 0.016, 8, 20]} />
          <meshStandardMaterial color="#C8D1CC" roughness={0.92} />
        </mesh>
      </group>
    );
  }

  const walk = pose === 'walk' || pose === 'cane-walk';
  const freq = pose === 'cane-walk' ? 2.1 : 4.0;
  const wc = walk ? Math.sin(time * freq + phase) : 0;
  const stride = pose === 'cane-walk' ? 0.24 : 0.4;
  const isSit = pose === 'sit' || pose === 'study';

  const legL = isSit ? -1.45 : wc * stride;
  const legR = isSit ? -1.45 : -wc * stride;
  const kneeL = isSit ? 1.48 : walk ? Math.max(0, -wc) * 0.42 : 0.03;
  const kneeR = isSit ? 1.48 : walk ? Math.max(0, wc) * 0.42 : 0.03;
  const hipY = isSit ? 0.5 : 0.88;

  const armL: [number, number, number] =
    pose === 'study'
      ? [-0.72, 0.14, -0.78]
      : pose === 'sit'
        ? [-0.55, 0.15, -0.58]
        : [-wc * 0.3, 0.11, -0.2];
  const armR: [number, number, number] =
    pose === 'cane-walk' || spec.hasCane
      ? [-0.38, -0.14, -0.52]
      : pose === 'study'
        ? [-0.78, -0.14, -0.75]
        : pose === 'sit'
          ? [-0.55, -0.15, -0.58]
          : [wc * 0.3, -0.11, -0.2];

  const breath = Math.sin(time * 2.0 + phase) * 0.01;
  const ivory = { color: '#EAE4DA', roughness: 0.72, metalness: 0.02 };

  return (
    <group
      name={`Protagonist_${age}`}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={[spec.heightScale, spec.heightScale, spec.heightScale]}
    >
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.78, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.68} depthWrite={false} />
      </mesh>

      <group position={[0, hipY + (walk ? Math.abs(Math.cos(time * freq + phase)) * 0.02 : 0), 0]}>
        <RoundedBox args={[spec.shoulderW * 0.82, 0.14, 0.17]} radius={0.055} smoothness={3} position={[0, 0.02, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={spec.pants} roughness={0.88} />
        </RoundedBox>

        {/* Left & Right Articulated Legs */}
        {([-1, 1] as const).map((side) => {
          const swing = side === -1 ? legL : legR;
          const knee = side === -1 ? kneeL : kneeR;
          return (
            <group key={side} position={[side * 0.085, -0.02, 0]} rotation={[swing, 0, 0]}>
              <mesh><sphereGeometry args={[0.058, 12, 12]} /><meshStandardMaterial color={spec.pants} roughness={0.86} /></mesh>
              <mesh position={[0, -0.21, 0]} castShadow><cylinderGeometry args={[0.062, 0.05, 0.42, 14]} /><meshStandardMaterial color={spec.pants} roughness={0.88} /></mesh>
              <group position={[0, -0.42, 0]} rotation={[knee, 0, 0]}>
                <mesh><sphereGeometry args={[0.048, 12, 12]} /><meshStandardMaterial color={spec.pants} roughness={0.86} /></mesh>
                <mesh position={[0, -0.2, 0]} castShadow><cylinderGeometry args={[0.048, 0.038, 0.4, 14]} /><meshStandardMaterial color={spec.pants} roughness={0.88} /></mesh>
                <mesh position={[0, -0.4, 0]}><sphereGeometry args={[0.035, 10, 10]} /><meshStandardMaterial {...ivory} /></mesh>
                <RoundedBox args={[0.09, 0.07, 0.21]} radius={0.025} position={[0, -0.415, 0.055]} castShadow>
                  <meshStandardMaterial color="#2C2926" roughness={0.82} />
                </RoundedBox>
              </group>
            </group>
          );
        })}

        {/* Upper Torso with Natural Age Stoop */}
        <group position={[0, 0.08 + breath * 0.4, 0]} rotation={[spec.stoopRad, 0, 0]}>
          <RoundedBox args={[spec.shoulderW, 0.48, 0.19]} radius={0.075} smoothness={4} position={[0, 0.24, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={spec.shirt} roughness={0.88} />
          </RoundedBox>

          {/* School Uniform Tie */}
          {spec.hasTie && (
            <mesh position={[0, 0.28, 0.1]}>
              <boxGeometry args={[0.045, 0.26, 0.015]} />
              <meshStandardMaterial color="#6D2E2E" roughness={0.85} />
            </mesh>
          )}

          {/* School Backpack */}
          {spec.hasBackpack && (
            <RoundedBox args={[0.26, 0.34, 0.14]} radius={0.04} position={[0, 0.26, -0.15]} castShadow>
              <meshStandardMaterial color="#3A4C58" roughness={0.86} />
            </RoundedBox>
          )}

          {/* Dignified Elderly Warm Shawl */}
          {spec.hasShawl && (
            <group>
              <mesh position={[0, 0.45, 0.0]} rotation={[0.18, 0, 0]}>
                <torusGeometry args={[0.15, 0.04, 10, 22]} />
                <meshStandardMaterial color="#B5A68E" roughness={0.94} />
              </mesh>
              <mesh position={[-0.13, 0.22, 0.095]} castShadow>
                <boxGeometry args={[0.09, 0.42, 0.03]} />
                <meshStandardMaterial color="#B5A68E" roughness={0.94} />
              </mesh>
            </group>
          )}

          {/* Arms */}
          {([-1, 1] as const).map((side) => {
            const rot = side === -1 ? armL : armR;
            return (
              <group key={side} position={[side * (spec.shoulderW * 0.62), 0.42, 0]} rotation={[rot[0], 0, rot[1]]}>
                <mesh><sphereGeometry args={[0.05, 12, 12]} /><meshStandardMaterial color={spec.shirt} roughness={0.86} /></mesh>
                <mesh position={[0, -0.14, 0]} castShadow><cylinderGeometry args={[0.042, 0.036, 0.28, 12]} /><meshStandardMaterial color={spec.shirt} roughness={0.86} /></mesh>
                <group position={[0, -0.28, 0]} rotation={[rot[2], 0, 0]}>
                  <mesh><sphereGeometry args={[0.034, 10, 10]} /><meshStandardMaterial {...ivory} /></mesh>
                  <mesh position={[0, -0.13, 0]} castShadow><cylinderGeometry args={[0.032, 0.026, 0.26, 12]} /><meshStandardMaterial {...ivory} /></mesh>
                  <RoundedBox args={[0.044, 0.086, 0.066]} radius={0.02} position={[0, -0.285, 0.01]} castShadow>
                    <meshStandardMaterial {...ivory} />
                  </RoundedBox>
                  {/* Wooden Walking Cane anchored down to ground in old-age stage */}
                  {side === 1 && spec.hasCane && (
                    <group position={[0, -0.28, 0.04]} rotation={[0.68, 0, 0]}>
                      <mesh position={[0, -0.45, 0]} castShadow>
                        <cylinderGeometry args={[0.016, 0.014, 0.9, 10]} />
                        <meshStandardMaterial color="#5C412B" roughness={0.72} />
                      </mesh>
                      <mesh position={[0, 0.01, -0.04]} rotation={[0, 0, Math.PI / 2]}>
                        <torusGeometry args={[0.042, 0.015, 8, 16, Math.PI]} />
                        <meshStandardMaterial color="#4A3321" roughness={0.68} />
                      </mesh>
                    </group>
                  )}
                </group>
              </group>
            );
          })}

          {/* Neck + Consistent Sculpted Head Identity */}
          <group position={[0, 0.5, 0]} rotation={[-spec.stoopRad * 0.65, 0, 0]}>
            <mesh position={[0, 0.045, 0]}><cylinderGeometry args={[0.04, 0.046, 0.1, 12]} /><meshStandardMaterial {...ivory} /></mesh>
            <mesh position={[0, 0.19 * spec.headScale * 0.95, 0.008]} scale={[0.92 * spec.headScale, 1.07 * spec.headScale, 0.96 * spec.headScale]} castShadow receiveShadow>
              <sphereGeometry args={[0.125, 22, 22]} />
              <meshStandardMaterial {...ivory} />
            </mesh>
            {/* Subtle warm-graphite eyes */}
            {[-0.038, 0.038].map((ex) => (
              <mesh key={ex} position={[ex * spec.headScale, 0.2 * spec.headScale * 0.95, 0.118 * spec.headScale]}>
                <sphereGeometry args={[0.009, 8, 8]} />
                <meshStandardMaterial color="#3A3835" roughness={0.6} />
              </mesh>
            ))}
            {/* Silver Hair Cap (old age) */}
            {spec.hairColor && (
              <mesh position={[0, 0.23 * spec.headScale * 0.95, -0.01]} scale={[0.95, 0.72, 1.0]}>
                <sphereGeometry args={[0.124, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                <meshStandardMaterial color={spec.hairColor} roughness={0.92} />
              </mesh>
            )}
            {/* Subtle Spectacles (mature adulthood & old age) */}
            {spec.hasGlasses &&
              [-0.04, 0.04].map((gx) => (
                <mesh key={gx} position={[gx, 0.2 * spec.headScale * 0.95, 0.122 * spec.headScale]}>
                  <torusGeometry args={[0.025, 0.004, 8, 16]} />
                  <meshStandardMaterial color="#3C322A" metalness={0.5} roughness={0.45} />
                </mesh>
              ))}
            {/* Teen Headphones */}
            {spec.hasHeadphones && (
              <group position={[0, 0.21, 0]}>
                <mesh><torusGeometry args={[0.128, 0.012, 8, 24, Math.PI]} /><meshStandardMaterial color="#2C2F33" roughness={0.65} /></mesh>
                {[-0.125, 0.125].map((hx) => (
                  <mesh key={hx} position={[hx, -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.036, 0.036, 0.026, 12]} />
                    <meshStandardMaterial color="#25272A" roughness={0.5} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        </group>
      </group>
    </group>
  );
};
