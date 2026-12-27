import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { RoundedBox, Text } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { ShaderOverlay } from '../../libraries/effects/ShaderPresets';
import { FourthWallHook } from '../components/FourthWallHook';
import { ModularHeader } from '../components/ModularHeader';
import { SceneProp3D } from '../components/SceneProps3D';
import { SignatureEndCard } from '../components/SignatureEndCard';
import { SubtitleOverlay } from '../components/SubtitleOverlay';
import { SceneStage, VideoCompositionProps } from '../types';

/**
 * Custom Water / Liquid Reflective Shader Floor (GLSL)
 * Deterministic time-driven ripples + Fresnel rim response.
 */
const LiquidShaderFloor: React.FC<{ time: number }> = ({ time }) => {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#040914') },
      uAccentColor: { value: new THREE.Color('#1E3A8A') },
      uGoldColor: { value: new THREE.Color('#D4AF37') },
    }),
    []
  );
  uniforms.uTime.value = time;

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, -10]} receiveShadow>
      <planeGeometry args={[80, 90, 48, 48]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`
          uniform float uTime;
          varying vec2 vUv;
          varying float vWave;
          void main() {
            vUv = uv;
            vec3 pos = position;
            float w = sin(pos.x * 0.45 + uTime * 1.4) * 0.08 + cos(pos.y * 0.35 - uTime * 1.1) * 0.08;
            pos.z += w;
            vWave = w;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 uDeepColor;
          uniform vec3 uAccentColor;
          uniform vec3 uGoldColor;
          varying vec2 vUv;
          varying float vWave;
          void main() {
            float dist = length(vUv - vec2(0.5, 0.5));
            float grid = smoothstep(0.96, 1.0, abs(sin(vUv.x * 80.0))) + smoothstep(0.96, 1.0, abs(sin(vUv.y * 80.0)));
            vec3 base = mix(uAccentColor * 0.45, uDeepColor, clamp(dist * 1.5, 0.0, 1.0));
            base += uGoldColor * max(0.0, vWave * 2.2) * 0.35;
            base += vec3(0.15, 0.35, 0.65) * grid * 0.14;
            gl_FragColor = vec4(base, 1.0);
          }
        `}
      />
    </mesh>
  );
};

/**
 * Instanced Architectural Telemetry Pillars (GPU InstancedMesh)
 */
const InstancedCorridorPillars: React.FC = () => {
  const count = 28;
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useMemo(() => {
    // Matrices are set deterministically on mount via ref callback below
  }, []);

  const setInstances = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const x = side * (4.6 + (row % 3) * 0.7);
      const z = -row * 2.8 + 2;
      const h = 3.2 + ((row * 17) % 5) * 0.65;
      dummy.position.set(x, -2.2 + h / 2, z);
      dummy.scale.set(0.45, h, 0.45);
      dummy.rotation.set(0, side * 0.15, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return (
    <instancedMesh ref={setInstances} args={[undefined, undefined, count]} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#0F2144" roughness={0.35} metalness={0.68} />
    </instancedMesh>
  );
};

/**
 * Deterministic Atmospheric Particle Field
 */
const AtmosphericParticles: React.FC<{ time: number }> = ({ time }) => {
  const count = 160;
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((i * 7127 + 13107) % 233280) / 233280;
      const r3 = ((i * 3571 + 9187) % 233280) / 233280;
      arr[i * 3] = (r1 - 0.5) * 16;
      arr[i * 3 + 1] = ((r2 * 8 + time * 0.35) % 8) - 2;
      arr[i * 3 + 2] = -r3 * 28 + 3;
    }
    return arr;
  }, [time]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial size={0.075} color="#DFB963" transparent opacity={0.78} sizeAttenuation />
    </points>
  );
};

/**
 * Floating 3D Milestone Card with Beveled Frame, PBR Finish & Emissive Beacon
 */
const MilestoneCard3D: React.FC<{
  stage: SceneStage;
  index: number;
  time: number;
  isPortrait: boolean;
}> = ({ stage, index, time, isPortrait }) => {
  const zPos = -index * 7.2 - 4.2;
  const xPos = index % 2 === 0 ? (isPortrait ? -0.1 : -1.1) : isPortrait ? 0.1 : 1.1;
  const cardScale = isPortrait ? 0.72 : 1.0;
  const bob = Math.sin(time * 1.8 + index * 1.3) * 0.12;
  const yaw = index % 2 === 0 ? (isPortrait ? 0.08 : 0.14) : isPortrait ? -0.08 : -0.14;

  return (
    <group position={[xPos, 0.25 + bob, zPos]} rotation={[0, yaw, 0]} scale={[cardScale, cardScale, cardScale]}>
      {/* Outer Brushed-Gold Beveled Frame */}
      <RoundedBox args={[3.4, 2.25, 0.16]} radius={0.14} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#C89B3C" metalness={0.85} roughness={0.22} />
      </RoundedBox>

      {/* Inner Matte Navy Slate */}
      <RoundedBox args={[3.22, 2.08, 0.19]} radius={0.11} smoothness={4} position={[0, 0, 0.02]}>
        <meshStandardMaterial color="#0B162C" metalness={0.25} roughness={0.45} />
      </RoundedBox>

      {/* Emissive Top Accent Strip */}
      <mesh position={[0, 0.92, 0.13]}>
        <boxGeometry args={[2.75, 0.055, 0.03]} />
        <meshStandardMaterial
          color={stage.accent}
          emissive={stage.accent}
          emissiveIntensity={2.2}
        />
      </mesh>

      {/* Stage Label */}
      <Text
        position={[-1.25, 0.62, 0.14]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.16}
        color={stage.accent}
      >
        {`${stage.tag}  ·  ${stage.metric}`}
      </Text>

      {/* Title */}
      <Text
        position={[-1.25, 0.22, 0.14]}
        anchorX="left"
        anchorY="middle"
        fontSize={0.3}
        maxWidth={2.6}
        color="#FFFFFF"
      >
        {stage.title}
      </Text>

      {/* Detail */}
      <Text
        position={[-1.25, -0.35, 0.14]}
        anchorX="left"
        anchorY="top"
        fontSize={0.155}
        maxWidth={2.6}
        lineHeight={1.35}
        color="#CBD5E1"
      >
        {stage.detail}
      </Text>

      {/* Modular Procedural 3D Prop Crowning Card */}
      <SceneProp3D
        type={stage.propType ?? 'portal-rings'}
        accent={stage.accent}
        time={time}
        position={[1.38, 1.32, 0.42]}
        scale={0.62}
      />
    </group>
  );
};

export const WrapperScene3D: React.FC<VideoCompositionProps> = ({
  orientation,
  locale,
  config,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const isPortrait = orientation === 'portrait';

  const endCardFrames = config.endCard.enabled ? Math.round(config.endCard.durationSec * fps) : 0;
  const mainFrames = Math.max(fps, durationInFrames - endCardFrames);
  const t = frame / fps;

  // Deterministic Camera Flythrough along Z corridor
  const flyProgress = interpolate(frame, [0, mainFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const camZ = interpolate(flyProgress, [0, 1], [3.8, -(config.scenes.length - 1) * 7.2 + 0.8]);
  const camX = Math.sin(flyProgress * Math.PI * 2) * (isPortrait ? 0.35 : 0.75);
  const camY = 0.55 + Math.cos(flyProgress * Math.PI) * 0.22;

  const captions = config.locales[locale]?.captions ?? config.locales.en.captions;

  return (
    <AbsoluteFill style={{ backgroundColor: config.project.theme.bgPrimary }}>
      {/* 3D WebGL Pipeline */}
      {frame < mainFrames && (
        <ThreeCanvas
          width={width}
          height={height}
          shadows
          camera={{ position: [camX, camY, camZ], fov: isPortrait ? 52 : 42, near: 0.1, far: 100 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
        >
          <color attach="background" args={[config.project.theme.bgPrimary]} />
          <fog attach="fog" args={[config.project.theme.bgPrimary, 7, 32]} />

          <ambientLight intensity={0.45} />
          <directionalLight
            position={[6, 10, camZ + 5]}
            intensity={2.1}
            color="#FFF5D6"
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <pointLight position={[-3.5, 2.2, camZ - 3]} intensity={1.8} color="#38BDF8" distance={14} />
          <pointLight position={[3.5, 1.5, camZ - 6]} intensity={1.8} color="#D4AF37" distance={14} />

          <LiquidShaderFloor time={t} />
          <InstancedCorridorPillars />
          <AtmosphericParticles time={t} />

          {config.scenes.map((stage, idx) => (
            <MilestoneCard3D
              key={stage.id}
              stage={stage}
              index={idx}
              time={t}
              isPortrait={isPortrait}
            />
          ))}

          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur luminanceThreshold={0.9} intensity={0.65} />
          </EffectComposer>
        </ThreeCanvas>
      )}

      {/* Modular Header */}
      <ModularHeader config={config} orientation={orientation} />

      {/* Exclusive 4th-Wall Break Opening Hook */}
      <FourthWallHook config={config} orientation={orientation} />

      {/* Burned-In Bilingual Subtitles */}
      <SubtitleOverlay
        captions={captions}
        orientation={orientation}
        accentColor={config.project.theme.accentGold}
      />

      {/* 5-Second Signature End Card */}
      {config.endCard.enabled && (
        <Sequence from={mainFrames} durationInFrames={endCardFrames}>
          <SignatureEndCard config={config} orientation={orientation} />
        </Sequence>
      )}

      {/* Film Finishing Overlay */}
      <ShaderOverlay preset="copper-luxe" grainOpacity={0.04} vignetteStrength={0.42} />
    </AbsoluteFill>
  );
};
