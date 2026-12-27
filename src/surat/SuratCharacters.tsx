import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { getContactShadowTexture } from './suratTextures';

export type StickmanPose = 'walk' | 'stand-relaxed' | 'chai-sip' | 'conversation';

interface StickmanNPCProps {
  name: string;
  position: [number, number, number];
  rotationY?: number;
  pose?: StickmanPose;
  time: number;
  phase?: number;
  heightScale?: number;
  shirtColor: string;
  pantsColor: string;
  stoleColor?: string;
  hasBag?: boolean;
  isKurta?: boolean;
}

/**
 * High-Quality Articulated 3D Stick-Man NPC
 * Warm matte-ivory sculpted 3D stick-man anatomy (joints, tapered limbs, hands,
 * shoes, ovoid head) dressed in restrained earth-toned everyday Surati clothing.
 * Grounded strictly with shoe soles on local y = 0.
 */
export const StickmanNPC: React.FC<StickmanNPCProps> = ({
  name,
  position,
  rotationY = 0,
  pose = 'stand-relaxed',
  time,
  phase = 0,
  heightScale = 1,
  shirtColor,
  pantsColor,
  stoleColor,
  hasBag = false,
  isKurta = false,
}) => {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  // Deterministic subtle breathing & pose articulation
  const breath = Math.sin(time * 2.1 + phase) * 0.012;
  const walkCycle = pose === 'walk' ? Math.sin(time * 4.2 + phase) : 0;
  const strideL = walkCycle * 0.42;
  const strideR = -walkCycle * 0.42;
  const kneeL = pose === 'walk' ? Math.max(0, -walkCycle) * 0.48 : 0.04;
  const kneeR = pose === 'walk' ? Math.max(0, walkCycle) * 0.48 : 0.04;

  // Arm pose angles [shoulderX, shoulderZ, elbowX]
  let armL: [number, number, number] = [0.04, 0.12, -0.14];
  let armR: [number, number, number] = [-0.04, -0.12, -0.14];
  let headTilt: [number, number, number] = [0, 0, 0];
  let hipBob = 0;

  if (pose === 'walk') {
    armL = [-walkCycle * 0.34, 0.1, -0.22];
    armR = [walkCycle * 0.34, -0.1, -0.22];
    hipBob = Math.abs(Math.cos(time * 4.2 + phase)) * 0.025;
  } else if (pose === 'chai-sip') {
    armL = [0.1, 0.15, -0.35];
    armR = [-0.72, -0.18, -1.25 + Math.sin(time * 1.4 + phase) * 0.08];
    headTilt = [0.08, 0.14, 0];
  } else if (pose === 'conversation') {
    armL = [-0.45 + Math.sin(time * 2.2 + phase) * 0.14, 0.22, -0.92];
    armR = [-0.32 + Math.cos(time * 1.8 + phase) * 0.12, -0.2, -0.68];
    headTilt = [Math.sin(time * 1.5 + phase) * 0.06, -0.18, 0.03];
  } else {
    armL = [0.03, 0.14, -0.18];
    armR = [-0.06, -0.16, -0.22];
    headTilt = [0.02, Math.sin(time * 0.7 + phase) * 0.18, 0];
  }

  const bodyMat = { color: '#E8E3DA', roughness: 0.72, metalness: 0.02 };
  const jointMat = { color: '#DFD9CE', roughness: 0.68, metalness: 0.03 };
  const shoeMat = { color: '#2B2825', roughness: 0.78, metalness: 0.06 };

  return (
    <group
      name={name}
      position={[position[0], position[1], position[2]]}
      rotation={[0, rotationY, 0]}
      scale={[heightScale, heightScale, heightScale]}
    >
      {/* Grounded contact AO shadow decal beneath feet */}
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.78, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.68} depthWrite={false} />
      </mesh>

      {/* Pelvis root at real human hip height ~0.88m */}
      <group position={[0, 0.88 + hipBob, 0]}>
        {/* Sculpted pelvis block */}
        <RoundedBox args={[0.28, 0.14, 0.17]} radius={0.055} smoothness={3} position={[0, 0.02, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={pantsColor} roughness={0.86} />
        </RoundedBox>

        {/* Left Leg */}
        <group position={[-0.085, -0.02, 0]} rotation={[strideL, 0, 0]}>
          <mesh>
            <sphereGeometry args={[0.06, 14, 14]} />
            <meshStandardMaterial color={pantsColor} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.21, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.064, 0.052, 0.42, 16]} />
            <meshStandardMaterial color={pantsColor} roughness={0.86} />
          </mesh>
          {/* Knee joint + Shin */}
          <group position={[0, -0.42, 0]} rotation={[kneeL, 0, 0]}>
            <mesh>
              <sphereGeometry args={[0.05, 14, 14]} />
              <meshStandardMaterial color={pantsColor} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.05, 0.04, 0.4, 16]} />
              <meshStandardMaterial color={pantsColor} roughness={0.86} />
            </mesh>
            {/* Ankle ball joint */}
            <mesh position={[0, -0.4, 0]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshStandardMaterial {...jointMat} />
            </mesh>
            {/* Sculpted everyday shoe resting flush on y=0 */}
            <RoundedBox args={[0.092, 0.072, 0.22]} radius={0.028} smoothness={2} position={[0, -0.415, 0.055]} castShadow>
              <meshStandardMaterial {...shoeMat} />
            </RoundedBox>
          </group>
        </group>

        {/* Right Leg */}
        <group position={[0.085, -0.02, 0]} rotation={[strideR, 0, 0]}>
          <mesh>
            <sphereGeometry args={[0.06, 14, 14]} />
            <meshStandardMaterial color={pantsColor} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.21, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.064, 0.052, 0.42, 16]} />
            <meshStandardMaterial color={pantsColor} roughness={0.86} />
          </mesh>
          <group position={[0, -0.42, 0]} rotation={[kneeR, 0, 0]}>
            <mesh>
              <sphereGeometry args={[0.05, 14, 14]} />
              <meshStandardMaterial color={pantsColor} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.05, 0.04, 0.4, 16]} />
              <meshStandardMaterial color={pantsColor} roughness={0.86} />
            </mesh>
            <mesh position={[0, -0.4, 0]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshStandardMaterial {...jointMat} />
            </mesh>
            <RoundedBox args={[0.092, 0.072, 0.22]} radius={0.028} smoothness={2} position={[0, -0.415, 0.055]} castShadow>
              <meshStandardMaterial {...shoeMat} />
            </RoundedBox>
          </group>
        </group>

        {/* Optional Longer Kurta Skirt Hem */}
        {isKurta && (
          <RoundedBox args={[0.31, 0.26, 0.2]} radius={0.045} smoothness={2} position={[0, -0.06, 0]} castShadow>
            <meshStandardMaterial color={shirtColor} roughness={0.88} />
          </RoundedBox>
        )}

        {/* Torso Spine (Upper Body) */}
        <group position={[0, 0.09 + breath * 0.4, 0]}>
          {/* Fitted Linen Shirt / Kurta Torso */}
          <RoundedBox args={[0.34, 0.48, 0.19]} radius={0.075} smoothness={4} position={[0, 0.24, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={shirtColor} roughness={0.88} />
          </RoundedBox>
          {/* Subtle Collar Rim */}
          <mesh position={[0, 0.48, 0.01]}>
            <torusGeometry args={[0.075, 0.018, 10, 20]} />
            <meshStandardMaterial color={shirtColor} roughness={0.88} />
          </mesh>

          {/* Optional Subtle Draped Scarf / Stole */}
          {stoleColor && (
            <group>
              <mesh position={[0, 0.47, 0.01]} rotation={[0.18, 0, 0]}>
                <torusGeometry args={[0.095, 0.024, 10, 20]} />
                <meshStandardMaterial color={stoleColor} roughness={0.92} />
              </mesh>
              <mesh position={[-0.1, 0.28, 0.095]} rotation={[0.05, 0, 0.08]} castShadow>
                <boxGeometry args={[0.065, 0.38, 0.022]} />
                <meshStandardMaterial color={stoleColor} roughness={0.92} />
              </mesh>
              <mesh position={[0.1, 0.3, 0.095]} rotation={[0.05, 0, -0.08]} castShadow>
                <boxGeometry args={[0.065, 0.32, 0.022]} />
                <meshStandardMaterial color={stoleColor} roughness={0.92} />
              </mesh>
            </group>
          )}

          {/* Optional Crossbody Leather Satchel Bag */}
          {hasBag && (
            <group>
              <mesh position={[0.01, 0.24, 0.0]} rotation={[0, 0, 0.56]}>
                <torusGeometry args={[0.26, 0.014, 8, 24]} />
                <meshStandardMaterial color="#4A3525" roughness={0.78} />
              </mesh>
              <RoundedBox args={[0.075, 0.21, 0.25]} radius={0.02} position={[0.21, 0.02, -0.02]} castShadow>
                <meshStandardMaterial color="#573D2A" roughness={0.76} />
              </RoundedBox>
            </group>
          )}

          {/* Left Arm */}
          <group position={[-0.21, 0.42, 0]} rotation={[armL[0], 0, armL[1]]}>
            <mesh>
              <sphereGeometry args={[0.052, 14, 14]} />
              <meshStandardMaterial color={shirtColor} roughness={0.86} />
            </mesh>
            <mesh position={[0, -0.14, 0]} castShadow>
              <cylinderGeometry args={[0.044, 0.038, 0.28, 14]} />
              <meshStandardMaterial color={shirtColor} roughness={0.86} />
            </mesh>
            {/* Elbow joint + matte stickman forearm */}
            <group position={[0, -0.28, 0]} rotation={[armL[2], 0, 0]}>
              <mesh>
                <sphereGeometry args={[0.036, 12, 12]} />
                <meshStandardMaterial {...jointMat} />
              </mesh>
              <mesh position={[0, -0.13, 0]} castShadow>
                <cylinderGeometry args={[0.034, 0.028, 0.26, 14]} />
                <meshStandardMaterial {...bodyMat} />
              </mesh>
              {/* Wrist & sculpted hand */}
              <RoundedBox args={[0.045, 0.088, 0.068]} radius={0.02} position={[0, -0.29, 0.01]} castShadow>
                <meshStandardMaterial {...bodyMat} />
              </RoundedBox>
            </group>
          </group>

          {/* Right Arm */}
          <group position={[0.21, 0.42, 0]} rotation={[armR[0], 0, armR[1]]}>
            <mesh>
              <sphereGeometry args={[0.052, 14, 14]} />
              <meshStandardMaterial color={shirtColor} roughness={0.86} />
            </mesh>
            <mesh position={[0, -0.14, 0]} castShadow>
              <cylinderGeometry args={[0.044, 0.038, 0.28, 14]} />
              <meshStandardMaterial color={shirtColor} roughness={0.86} />
            </mesh>
            <group position={[0, -0.28, 0]} rotation={[armR[2], 0, 0]}>
              <mesh>
                <sphereGeometry args={[0.036, 12, 12]} />
                <meshStandardMaterial {...jointMat} />
              </mesh>
              <mesh position={[0, -0.13, 0]} castShadow>
                <cylinderGeometry args={[0.034, 0.028, 0.26, 14]} />
                <meshStandardMaterial {...bodyMat} />
              </mesh>
              {/* Watchband accent */}
              <mesh position={[0, -0.23, 0]}>
                <cylinderGeometry args={[0.032, 0.032, 0.02, 12]} />
                <meshStandardMaterial color="#3B2E22" roughness={0.6} />
              </mesh>
              <RoundedBox args={[0.045, 0.088, 0.068]} radius={0.02} position={[0, -0.29, 0.01]} castShadow>
                <meshStandardMaterial {...bodyMat} />
              </RoundedBox>
              {/* Optional small cutting-chai glass in hand when sipping */}
              {pose === 'chai-sip' && (
                <mesh position={[0, -0.31, 0.065]} rotation={[0.5, 0, 0]}>
                  <cylinderGeometry args={[0.028, 0.022, 0.075, 14]} />
                  <meshPhysicalMaterial color="#D6C8B0" roughness={0.18} clearcoat={0.9} transparent opacity={0.82} />
                </mesh>
              )}
            </group>
          </group>

          {/* Neck + Sculpted 3D Stick-Man Head */}
          <group position={[0, 0.5, 0]} rotation={headTilt}>
            <mesh position={[0, 0.045, 0]} castShadow>
              <cylinderGeometry args={[0.042, 0.048, 0.1, 14]} />
              <meshStandardMaterial {...jointMat} />
            </mesh>
            {/* Smooth ovoid sculpted head (iconic high-craft 3D white stick-man aesthetic) */}
            <mesh position={[0, 0.19, 0.008]} scale={[0.92, 1.08, 0.96]} castShadow receiveShadow>
              <sphereGeometry args={[0.125, 24, 24]} />
              <meshStandardMaterial {...bodyMat} />
            </mesh>
            {/* Subtle warm-graphite minimalist eyes (not cartoon, quiet silhouette readability) */}
            {[-0.038, 0.038].map((ex) => (
              <mesh key={ex} position={[ex, 0.2, 0.118]}>
                <sphereGeometry args={[0.009, 8, 8]} />
                <meshStandardMaterial color="#3A3835" roughness={0.6} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
};
