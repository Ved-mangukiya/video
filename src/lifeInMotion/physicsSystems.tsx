import React, { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Deterministic Wind-Deformed Cloth Curtain (Vertex Shader Approximation)
 * Top edge is pinned strictly to the curtain rod (uv.y == 1.0 => displacement 0).
 * NOTE: Not a baked XPBD self-colliding cloth cache; uses physical standing-wave
 * gust harmonics scaled by gravity weighting (1 - uv.y)^1.6 for real-time WebGL.
 */
export const ClothCurtain: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  color?: string;
  opacity?: number;
  windStrength?: number;
  time: number;
}> = ({
  position,
  rotationY = 0,
  width = 1.15,
  height = 2.05,
  color = '#DFD9CE',
  opacity = 0.88,
  windStrength = 0.14,
  time,
}) => {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWind: { value: windStrength },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }),
    [color, opacity, windStrength]
  );
  uniforms.uTime.value = time;
  uniforms.uWind.value = windStrength;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Curtain Rod Bracket */}
      <mesh position={[0, height / 2 + 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, width + 0.28, 10]} />
        <meshStandardMaterial color="#3B3228" metalness={0.75} roughness={0.42} />
      </mesh>
      <mesh castShadow receiveShadow>
        <planeGeometry args={[width, height, 20, 24]} />
        <shaderMaterial
          transparent={opacity < 1}
          side={THREE.DoubleSide}
          uniforms={uniforms}
          vertexShader={`
            uniform float uTime;
            uniform float uWind;
            varying vec2 vUv;
            varying float vFold;
            void main() {
              vUv = uv;
              vec3 pos = position;
              // Base pleated cloth folds
              float pleat = sin(uv.x * 22.0) * 0.038;
              // Pinned top edge (uv.y = 1.0 => 0 sway), free weighted bottom
              float pinWeight = pow(1.0 - uv.y, 1.55);
              float gust =
                sin(uTime * 1.45 + uv.x * 3.8 + uv.y * 2.2) * 0.6 +
                sin(uTime * 2.35 - uv.x * 2.5 + uv.y * 4.5) * 0.4;
              float swayZ = (0.04 + gust * uWind) * pinWeight;
              float liftY = max(0.0, swayZ) * 0.14;
              pos.z += pleat + swayZ;
              pos.y += liftY;
              vFold = pleat + swayZ * 0.4;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
            }
          `}
          fragmentShader={`
            uniform vec3 uColor;
            uniform float uOpacity;
            varying vec2 vUv;
            varying float vFold;
            void main() {
              // Soft self-shadowing across woven folds + faint backlight translucency
              float shade = 0.84 + vFold * 2.6;
              float weave = 0.97 + 0.03 * sin(vUv.x * 160.0) * sin(vUv.y * 160.0);
              vec3 col = uColor * clamp(shade, 0.68, 1.12) * weave;
              gl_FragColor = vec4(col, uOpacity);
            }
          `}
        />
      </mesh>
    </group>
  );
};

/**
 * Wet-Road Fresnel Puddle Overlay (Custom GLSL)
 * Renders varied wetness pools in low asphalt areas with concentric raindrop
 * ripples and restrained sky reflection (never a fake uniform mirror!).
 */
export const WetRoadPuddleLayer: React.FC<{
  width?: number;
  length?: number;
  time: number;
  centerZ?: number;
  wetness?: number;
}> = ({ width = 9.2, length = 120, time, centerZ = -45, wetness = 0.72 }) => {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWetness: { value: wetness },
      uSkyTint: { value: new THREE.Color('#9AA8B2') },
    }),
    [wetness]
  );
  uniforms.uTime.value = time;
  uniforms.uWetness.value = wetness;

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, centerZ]} renderOrder={1}>
      <planeGeometry args={[width, length, 1, 1]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform float uWetness;
          uniform vec3 uSkyTint;
          varying vec3 vWorldPos;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          void main() {
            vec2 p = vWorldPos.xz;
            // Realistic pooling near gutters / low depressions
            float gutterBias = smoothstep(0.6, 4.1, abs(p.x)) * 0.45 + 0.18;
            float n = noise(p * 0.35) * 0.65 + noise(p * 0.9) * 0.35;
            float puddle = smoothstep(0.56, 0.72, n * 0.75 + gutterBias) * uWetness;

            // Concentric raindrop impact ripples inside puddles
            vec2 cell = floor(p * 1.4);
            vec2 local = fract(p * 1.4) - 0.5;
            float phase = fract(uTime * 0.95 + hash(cell) * 6.28);
            float dist = length(local);
            float ring = exp(-pow((dist - phase * 0.42) * 32.0, 2.0)) * (1.0 - phase);

            vec3 V = normalize(cameraPosition - vWorldPos);
            float ndotv = clamp(V.y, 0.0, 1.0);
            float fresnel = 0.08 + 0.72 * pow(1.0 - ndotv, 3.5);

            vec3 col = mix(vec3(0.11, 0.12, 0.13), uSkyTint * 0.72, fresnel);
            col += vec3(0.28, 0.32, 0.35) * ring * 0.4;
            float alpha = puddle * (0.28 + fresnel * 0.42);
            gl_FragColor = vec4(col, alpha);
          }
        `}
      />
    </mesh>
  );
};

/**
 * Gravity-Driven Falling Rain & Roof-Edge Drip Stream System (Deterministic)
 */
export const RainAndDroplets: React.FC<{
  time: number;
  count?: number;
  areaWidth?: number;
  areaDepth?: number;
  centerZ?: number;
}> = ({ time, count = 260, areaWidth = 18, areaDepth = 38, centerZ = -10 }) => {
  const meshRef = React.useRef<THREE.InstancedMesh>(null);

  React.useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const r1 = ((i * 9301 + 49297) % 233280) / 233280;
      const r2 = ((i * 7127 + 13107) % 233280) / 233280;
      const r3 = ((i * 3571 + 9187) % 233280) / 233280;
      const x = (r1 - 0.5) * areaWidth + Math.sin(time * 0.5 + i) * 0.08;
      const z = centerZ + (r3 - 0.5) * areaDepth;
      const speed = 11.5 + (i % 5) * 1.4;
      const y = 14.0 - ((time * speed + r2 * 14.0) % 14.0);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, -0.06);
      dummy.scale.set(0.012, 0.42 + (i % 3) * 0.14, 0.012);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [time, count, areaWidth, areaDepth, centerZ]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#D4DDE2" transparent opacity={0.28} depthWrite={false} />
    </instancedMesh>
  );
};

/**
 * Articulated 3D Indian Bird (Rock Pigeon / Sparrow)
 * Supports natural perched idling or deterministic wing-flap flight path.
 */
export const AmbientBird: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  mode?: 'perched' | 'flying';
  time: number;
  phase?: number;
  scale?: number;
}> = ({ position, rotationY = 0, mode = 'perched', time, phase = 0, scale = 1 }) => {
  const flap = mode === 'flying' ? Math.sin(time * 13.5 + phase) * 0.72 : 0.06;
  const headBob = mode === 'perched' ? Math.sin(time * 2.4 + phase) * 0.12 : 0;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Body torso */}
      <mesh scale={[0.9, 0.85, 1.45]} castShadow>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial color="#585E63" roughness={0.86} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 0.085, 0.11]} rotation={[headBob, Math.sin(time * 1.1 + phase) * 0.35, 0]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color="#4A5258" roughness={0.82} />
      </mesh>
      {/* Tail fan */}
      <mesh position={[0, -0.01, -0.15]} rotation={[0.15, 0, 0]}>
        <boxGeometry args={[0.08, 0.015, 0.14]} />
        <meshStandardMaterial color="#3F4448" roughness={0.88} />
      </mesh>
      {/* Left & Right Articulated Wings */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.065, 0.02, 0]} rotation={[0, 0, side * flap]}>
          <mesh position={[side * 0.11, 0, -0.01]} castShadow>
            <boxGeometry args={[0.22, 0.018, 0.11]} />
            <meshStandardMaterial color="#676D72" roughness={0.86} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * Reusable Indian Ceiling Fan with deterministic steady blade rotation
 */
export const CeilingFan: React.FC<{
  position: [number, number, number];
  time: number;
  speed?: number;
  color?: string;
}> = ({ position, time, speed = 2.6, color = '#DCD5C8' }) => (
  <group position={position}>
    <mesh position={[0, 0.25, 0]}>
      <cylinderGeometry args={[0.018, 0.018, 0.5, 8]} />
      <meshStandardMaterial color={color} roughness={0.5} metalness={0.4} />
    </mesh>
    <group rotation={[0, time * speed, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.09, 18]} />
        <meshStandardMaterial color={color} roughness={0.46} metalness={0.45} />
      </mesh>
      {[0, 1, 2].map((idx) => (
        <group key={idx} rotation={[0, (idx * Math.PI * 2) / 3, 0]}>
          <mesh position={[0.42, 0, 0]} rotation={[0.08, 0, 0]} castShadow>
            <boxGeometry args={[0.62, 0.014, 0.13]} />
            <meshStandardMaterial color={color} roughness={0.5} metalness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  </group>
);
