import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { RoundedBox } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { ShaderOverlay } from '../../libraries/effects/ShaderPresets';
import { CameraRig, SceneEnvironment3D } from '../components/SceneEnvironment3D';
import { Prop3DType, SceneProp3D } from '../components/SceneProps3D';
import { createPlaqueTexture, getPBRTextures, getRadialGlowTexture } from '../three/proceduralPBR';
import { VideoCompositionProps } from '../types';

interface ShowcaseEntry {
  type: Prop3DType;
  label: string;
  accent: string;
}

const SHOWCASE_PROPS: ShowcaseEntry[] = [
  { type: 'portal-rings', label: 'ARMILLARY ASTROLABE', accent: '#38BDF8' },
  { type: 'document-stack', label: 'ARCHIVAL PORTFOLIO', accent: '#F59E0B' },
  { type: 'shield-emblem', label: 'VAULT AEGIS SHIELD', accent: '#34D399' },
  { type: 'academic-crest', label: 'HONORS CREST & SCROLL', accent: '#E8B954' },
  { type: 'arch-pavilion', label: 'TRIUMPHAL ROTUNDA', accent: '#38BDF8' },
  { type: 'passport-compass', label: 'MARINE COMPASS FOLIO', accent: '#60A5FA' },
  { type: 'growth-bars', label: 'KINETIC SPIRE GRAPH', accent: '#34D399' },
  { type: 'terrace-lamp', label: 'HERITAGE LANTERN', accent: '#F59E0B' },
  { type: 'server-monolith', label: 'BLADE MONOLITH RACK', accent: '#38BDF8' },
  { type: 'hourglass-chronos', label: 'CHRONOS HOURGLASS', accent: '#FBBF24' },
  { type: 'telescope-lens', label: 'APOCHROMATIC OPTIC', accent: '#38BDF8' },
  { type: 'globe-telemetry', label: 'MERIDIAN GLOBE', accent: '#34D399' },
];

/**
 * Stepped Obsidian-Marble & Brushed-Brass Gallery Plinth
 * Grounds every showcased 3D prop inside the cathedral colonnade.
 */
const GalleryPlinth: React.FC<{
  entry: ShowcaseEntry;
  position: [number, number, number];
  time: number;
  scale?: number;
}> = ({ entry, position, time, scale = 1 }) => {
  const marbleTex = useMemo(() => getPBRTextures('dark-marble', 1, 1, 256), []);
  const stoneTex = useMemo(() => getPBRTextures('travertine-stone', 1, 1, 256), []);
  const goldTex = useMemo(() => getPBRTextures('brushed-gold', 1, 1, 256), []);
  const glowTex = useMemo(() => getRadialGlowTexture(), []);
  const plaqueTex = useMemo(() => createPlaqueTexture(entry.label, entry.accent), [entry.label, entry.accent]);

  // Causeway surface is at Y = -1.92
  return (
    <group position={[position[0], -1.92, position[2]]} scale={[scale, scale, scale]}>
      {/* Bottom stepped travertine footing */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.88, 0.96, 0.16, 8]} />
        <meshStandardMaterial
          map={stoneTex.map}
          normalMap={stoneTex.normalMap}
          roughnessMap={stoneTex.roughnessMap}
          roughness={0.82}
        />
      </mesh>
      {/* Mid polished dark-marble drum */}
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.72, 0.82, 24]} />
        <meshPhysicalMaterial
          map={marbleTex.map}
          normalMap={marbleTex.normalMap}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          roughnessMap={marbleTex.roughnessMap}
          roughness={0.28}
          metalness={0.22}
          clearcoat={0.88}
          clearcoatRoughness={0.14}
        />
      </mesh>
      {/* Brass top rim collar */}
      <mesh position={[0, 1.01, 0]} castShadow>
        <cylinderGeometry args={[0.68, 0.64, 0.085, 32]} />
        <meshStandardMaterial map={goldTex.map} metalness={0.95} roughness={0.2} />
      </mesh>
      {/* Glowing circular recessed uplight ring */}
      <mesh position={[0, 1.058, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.52, 0.016, 12, 48]} />
        <meshStandardMaterial
          color={entry.accent}
          emissive={entry.accent}
          emissiveIntensity={2.6}
          toneMapped={false}
        />
      </mesh>
      {/* Soft radial uplight glow on pedestal deck */}
      <mesh position={[0, 1.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial
          map={glowTex}
          color={entry.accent}
          transparent
          opacity={0.4}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Recessed brass nameplate plaque with offline engraved CanvasTexture */}
      <group position={[0, 0.56, 0.7]}>
        <RoundedBox args={[0.92, 0.24, 0.036]} radius={0.012} smoothness={2}>
          <meshStandardMaterial map={goldTex.map} metalness={0.94} roughness={0.22} />
        </RoundedBox>
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[0.88, 0.21]} />
          <meshStandardMaterial map={plaqueTex} roughness={0.32} metalness={0.22} />
        </mesh>
      </group>

      {/* Hero 3D Prop poised cleanly above glowing pedestal ring */}
      <SceneProp3D
        type={entry.type}
        accent={entry.accent}
        time={time}
        position={[0, 1.69, 0]}
        scale={0.88}
        floatAmp={0.04}
        spinSpeed={0.95}
      />
    </group>
  );
};

/**
 * Full-Gallery Walkthrough Showcase of All 12 Photorealistic 3D Props
 * Inside the Monumental Cathedral Colonnade & Reflecting Water Surroundings.
 */
export const PropsShowcase3D: React.FC<VideoCompositionProps> = ({
  orientation,
  config,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const isPortrait = orientation === 'portrait';
  const t = frame / fps;

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 6 pairs spaced 4.6m apart along the marble causeway
  const rowSpacing = 4.8;
  const totalRows = Math.ceil(SHOWCASE_PROPS.length / 2);
  const startZ = 1.6;
  const endZ = startZ - (totalRows - 1) * rowSpacing;

  const camZ = interpolate(progress, [0, 1], [6.4, endZ + 3.4]);
  const camX = Math.sin(progress * Math.PI * 3) * (isPortrait ? 0.25 : 0.65);
  const camY = 0.65 + Math.cos(progress * Math.PI * 2) * 0.14;

  const corridorLength = totalRows * rowSpacing + 28;

  return (
    <AbsoluteFill style={{ backgroundColor: config.project.theme.bgPrimary }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{
          position: [camX, camY, camZ],
          fov: isPortrait ? 54 : 44,
          near: 0.1,
          far: 140,
        }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
      >
        <CameraRig
          position={[camX, camY, camZ]}
          lookAt={[camX * 0.35, 0.12, camZ - 9.0]}
        />
        <SceneEnvironment3D
          time={t}
          camZ={camZ}
          corridorLength={corridorLength}
          accentGold={config.project.theme.accentGold}
          accentCyan={config.project.theme.accentCyan}
          bgColor={config.project.theme.bgPrimary}
        />

        {SHOWCASE_PROPS.map((entry, idx) => {
          const row = Math.floor(idx / 2);
          const side = idx % 2 === 0 ? -1 : 1;
          const x = side * (isPortrait ? 0.92 : 1.55);
          const z = startZ - row * rowSpacing;
          return (
            <GalleryPlinth
              key={entry.type}
              entry={entry}
              position={[x, 0, z]}
              time={t}
              scale={isPortrait ? 0.72 : 0.94}
            />
          );
        })}

        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.0} intensity={0.55} />
          <Vignette eskil={false} offset={0.28} darkness={0.32} />
        </EffectComposer>
      </ThreeCanvas>

      {/* Title of the test gallery (top-left). Off inside a film: it is in English and not from the config. */}
      {config.branding.header.enabled && <div
        style={{
          position: 'absolute',
          top: isPortrait ? 48 : 34,
          left: isPortrait ? 40 : 48,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontFamily: 'system-ui, sans-serif',
            fontSize: isPortrait ? 18 : 14,
            fontWeight: 700,
            letterSpacing: '0.26em',
            color: '#E8B954',
            textTransform: 'uppercase',
          }}
        >
          3D Prop & Environment Gallery
        </span>
        <span
          style={{
            fontFamily: 'system-ui, sans-serif',
            fontSize: isPortrait ? 34 : 28,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: '#F8FAFC',
          }}
        >
          12 Procedural PBR Hero Assets
        </span>
      </div>}

      <ShaderOverlay preset="copper-luxe" grainOpacity={0.03} vignetteStrength={0.28} />
    </AbsoluteFill>
  );
};
