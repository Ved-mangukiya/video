import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';

export type Prop3DType =
  | 'portal-rings'
  | 'document-stack'
  | 'shield-emblem'
  | 'academic-crest'
  | 'arch-pavilion'
  | 'passport-compass'
  | 'growth-bars'
  | 'terrace-lamp';

interface SceneProp3DProps {
  type?: Prop3DType;
  accent: string;
  time: number;
  position: [number, number, number];
  scale?: number;
}

export const SceneProp3D: React.FC<SceneProp3DProps> = ({
  type = 'portal-rings',
  accent,
  time,
  position,
  scale = 1,
}) => {
  const shieldShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.72);
    s.lineTo(0.55, 0.5);
    s.quadraticCurveTo(0.52, -0.25, 0, -0.78);
    s.quadraticCurveTo(-0.52, -0.25, -0.55, 0.5);
    s.closePath();
    return s;
  }, []);

  const rotY = Math.sin(time * 0.9) * 0.35 + time * 0.32;
  const bob = Math.sin(time * 2.1) * 0.08;

  return (
    <group position={[position[0], position[1] + bob, position[2]]} scale={[scale, scale, scale]}>
      {type === 'portal-rings' && (
        <group rotation={[0.25, rotY, 0]}>
          <mesh castShadow>
            <torusGeometry args={[0.62, 0.045, 16, 48]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh rotation={[Math.PI / 3, time * 0.6, 0]}>
            <torusGeometry args={[0.46, 0.032, 16, 42]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} />
          </mesh>
          <mesh>
            <octahedronGeometry args={[0.18, 0]} />
            <meshStandardMaterial color="#FFFFFF" emissive={accent} emissiveIntensity={1.4} metalness={0.3} roughness={0.2} />
          </mesh>
        </group>
      )}

      {type === 'document-stack' && (
        <group rotation={[0.18, rotY * 0.6, -0.06]}>
          {[0, 1, 2].map((idx) => (
            <RoundedBox
              key={idx}
              args={[0.92, 1.16, 0.045]}
              radius={0.03}
              smoothness={3}
              position={[idx * 0.06 - 0.06, idx * 0.05 - 0.05, -idx * 0.08]}
              castShadow
            >
              <meshStandardMaterial color={idx === 0 ? '#F8FAFC' : '#CBD5E1'} roughness={0.55} metalness={0.08} />
            </RoundedBox>
          ))}
          {/* Metallic Verification Seal */}
          <mesh position={[0.24, -0.32, 0.06]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 0.04, 24]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.18} />
          </mesh>
          {/* Emissive Header Line */}
          <mesh position={[0, 0.36, 0.035]}>
            <boxGeometry args={[0.62, 0.06, 0.02]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} />
          </mesh>
        </group>
      )}

      {type === 'shield-emblem' && (
        <group rotation={[0, rotY * 0.7, 0]}>
          <mesh position={[0, 0, -0.06]} castShadow>
            <extrudeGeometry args={[shieldShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }]} />
            <meshStandardMaterial color="#0F2144" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.05, 0.11]}>
            <octahedronGeometry args={[0.18, 1]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.0} />
          </mesh>
          <mesh rotation={[Math.PI / 2.2, 0, time * 0.8]}>
            <torusGeometry args={[0.78, 0.025, 12, 48]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.88} roughness={0.2} />
          </mesh>
        </group>
      )}

      {type === 'academic-crest' && (
        <group rotation={[0.15, rotY * 0.7, 0]}>
          <mesh position={[0, 0.25, 0]} rotation={[0.1, Math.PI / 4, 0]} castShadow>
            <boxGeometry args={[0.92, 0.06, 0.92]} />
            <meshStandardMaterial color="#132242" metalness={0.45} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.06, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.34, 0.32, 24]} />
            <meshStandardMaterial color="#0B162C" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0.42, 0.04, 0.38]}>
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshStandardMaterial color="#D4AF37" emissive="#D4AF37" emissiveIntensity={1.2} />
          </mesh>
          <mesh position={[0, -0.34, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.9, 20]} />
            <meshStandardMaterial color="#F4E6C3" roughness={0.45} metalness={0.15} />
          </mesh>
        </group>
      )}

      {type === 'arch-pavilion' && (
        <group rotation={[0, rotY * 0.5, 0]}>
          <mesh position={[-0.48, -0.1, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.9, 16]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0.48, -0.1, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 0.9, 16]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.35, 0]} castShadow>
            <torusGeometry args={[0.48, 0.075, 16, 36, Math.PI]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <sphereGeometry args={[0.14, 20, 20]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.2} />
          </mesh>
        </group>
      )}

      {type === 'passport-compass' && (
        <group rotation={[0.2, rotY * 0.7, 0]}>
          <RoundedBox args={[0.78, 1.05, 0.1]} radius={0.04} smoothness={3} castShadow>
            <meshStandardMaterial color="#1D335E" metalness={0.35} roughness={0.4} />
          </RoundedBox>
          <mesh position={[0, 0.1, 0.07]}>
            <torusGeometry args={[0.22, 0.025, 12, 32]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.1, 0.08]} rotation={[0, 0, time * 1.4]}>
            <coneGeometry args={[0.06, 0.28, 4]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} />
          </mesh>
        </group>
      )}

      {type === 'growth-bars' && (
        <group rotation={[0.1, rotY * 0.55, 0]}>
          {[0.35, 0.55, 0.78, 1.05].map((h, idx) => (
            <RoundedBox
              key={idx}
              args={[0.18, h, 0.18]}
              radius={0.03}
              smoothness={2}
              position={[(idx - 1.5) * 0.26, h / 2 - 0.5, 0]}
              castShadow
            >
              <meshStandardMaterial
                color={idx === 3 ? '#D4AF37' : accent}
                emissive={idx === 3 ? '#D4AF37' : accent}
                emissiveIntensity={idx === 3 ? 1.4 : 0.45}
                metalness={0.75}
                roughness={0.22}
              />
            </RoundedBox>
          ))}
        </group>
      )}

      {type === 'terrace-lamp' && (
        <group rotation={[0, rotY * 0.4, 0]}>
          <mesh position={[0, -0.45, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.28, 0.12, 20]} />
            <meshStandardMaterial color="#132242" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.05, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.05, 0.9, 12]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.88} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.54, 0]}>
            <sphereGeometry args={[0.18, 24, 24]} />
            <meshStandardMaterial color="#FDE68A" emissive="#F59E0B" emissiveIntensity={2.4} />
          </mesh>
        </group>
      )}
    </group>
  );
};
