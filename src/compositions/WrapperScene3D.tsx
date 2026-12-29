import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { RoundedBox } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { ShaderOverlay } from '../../libraries/effects/ShaderPresets';
import { FourthWallHook } from '../components/FourthWallHook';
import { ModularHeader } from '../components/ModularHeader';
import { CameraRig, SceneEnvironment3D } from '../components/SceneEnvironment3D';
import { SceneProp3D } from '../components/SceneProps3D';
import { SignatureEndCard } from '../components/SignatureEndCard';
import { SubtitleOverlay } from '../components/SubtitleOverlay';
import { createCardFaceTexture, getPBRTextures, getRadialGlowTexture } from '../three/proceduralPBR';
import { SceneStage, VideoCompositionProps } from '../types';

/**
 * Grounded Museum-Grade 3D Milestone Totem
 * Beveled brushed-gold chassis with corner fasteners, clearcoated obsidian-marble
 * backplate, glowing top status strip, procedural PBR hero prop, and slim brass
 * anchor pylons seated onto a stepped travertine/marble plinth on the causeway.
 */
const MilestoneCard3D: React.FC<{
  stage: SceneStage;
  index: number;
  time: number;
  isPortrait: boolean;
}> = ({ stage, index, time, isPortrait }) => {
  const goldTex = useMemo(() => getPBRTextures('brushed-gold', 1, 1, 256), []);
  const marbleTex = useMemo(() => getPBRTextures('dark-marble', 1, 1, 256), []);
  const stoneTex = useMemo(() => getPBRTextures('travertine-stone', 1, 1, 256), []);
  const glowTex = useMemo(() => getRadialGlowTexture(), []);
  const cardFaceTex = useMemo(
    () => createCardFaceTexture(stage.tag, stage.metric, stage.title, stage.detail, stage.accent),
    [stage.tag, stage.metric, stage.title, stage.detail, stage.accent]
  );

  const zPos = -index * 7.4 - 4.4;
  const xPos = index % 2 === 0 ? (isPortrait ? -0.06 : -0.78) : isPortrait ? 0.06 : 0.78;
  const cardScale = isPortrait ? 0.7 : 0.9;
  const bob = Math.sin(time * 1.55 + index * 1.3) * 0.055;
  const yaw = index % 2 === 0 ? (isPortrait ? 0.08 : 0.16) : isPortrait ? -0.08 : -0.16;

  // Causeway deck top surface sits at Y = -1.92
  const deckY = -1.92;
  const cardCenterY = 0.34;
  const pylonHeight = (cardCenterY - 1.12 * cardScale - deckY) + 0.05;

  return (
    <group position={[xPos, 0, zPos]} rotation={[0, yaw, 0]}>
      {/* Grounded Architectural Pedestal Base seated directly on the marble causeway */}
      <group position={[0, deckY, 0]} scale={[cardScale, 1, cardScale]}>
        <RoundedBox args={[2.1, 0.14, 0.78]} radius={0.025} smoothness={2} position={[0, 0.07, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            map={stoneTex.map}
            normalMap={stoneTex.normalMap}
            roughnessMap={stoneTex.roughnessMap}
            roughness={0.82}
          />
        </RoundedBox>
        <mesh position={[0, 0.155, 0]} castShadow>
          <boxGeometry args={[1.88, 0.04, 0.56]} />
          <meshStandardMaterial map={goldTex.map} metalness={0.95} roughness={0.22} />
        </mesh>
        {/* Twin slender brushed-brass support pylons anchoring frame to base */}
        {[-0.68, 0.68].map((px) => (
          <group key={px}>
            <mesh position={[px, 0.16 + pylonHeight / 2, -0.02]} castShadow>
              <cylinderGeometry args={[0.045, 0.058, Math.max(0.25, pylonHeight), 16]} />
              <meshStandardMaterial map={goldTex.map} metalness={0.94} roughness={0.22} />
            </mesh>
            <mesh position={[px, 0.2, -0.02]}>
              <cylinderGeometry args={[0.09, 0.105, 0.06, 16]} />
              <meshStandardMaterial color="#0F172A" metalness={0.82} roughness={0.32} />
            </mesh>
          </group>
        ))}
        {/* Soft uplight pool glow onto pedestal surface */}
        <mesh position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.4, 1.3]} />
          <meshBasicMaterial
            map={glowTex}
            color={stage.accent}
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Main Beveled Exhibition Display Frame */}
      <group position={[0, cardCenterY + bob, 0]} scale={[cardScale, cardScale, cardScale]}>
        {/* Outer Brushed-Gold Beveled Frame */}
        <RoundedBox args={[3.44, 2.28, 0.17]} radius={0.13} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial
            map={goldTex.map}
            normalMap={goldTex.normalMap}
            roughnessMap={goldTex.roughnessMap}
            metalness={0.94}
            roughness={0.22}
          />
        </RoundedBox>

        {/* Corner Machined Hex Fasteners */}
        {[
          [-1.56, 0.98],
          [1.56, 0.98],
          [-1.56, -0.98],
          [1.56, -0.98],
        ].map(([rx, ry], i) => (
          <mesh key={i} position={[rx, ry, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.042, 0.048, 0.032, 6]} />
            <meshStandardMaterial color="#271F14" metalness={0.9} roughness={0.28} />
          </mesh>
        ))}

        {/* Inner Honed Obsidian-Marble Clearcoated Backplate */}
        <RoundedBox args={[3.24, 2.08, 0.195]} radius={0.1} smoothness={4} position={[0, 0, 0.018]} receiveShadow>
          <meshPhysicalMaterial
            map={marbleTex.map}
            normalMap={marbleTex.normalMap}
            normalScale={new THREE.Vector2(0.35, 0.35)}
            roughnessMap={marbleTex.roughnessMap}
            roughness={0.34}
            metalness={0.2}
            clearcoat={0.82}
            clearcoatRoughness={0.16}
          />
        </RoundedBox>

        {/* Subtle Dark Matte Backing Pad behind text for razor-sharp contrast */}
        <RoundedBox args={[2.98, 1.84, 0.02]} radius={0.07} smoothness={2} position={[0, 0, 0.118]}>
          <meshStandardMaterial color="#071122" roughness={0.72} metalness={0.18} />
        </RoundedBox>

        {/* Crisp Offline High-Resolution Card Face Plate */}
        <mesh position={[0, 0, 0.132]}>
          <planeGeometry args={[2.96, 1.84]} />
          <meshStandardMaterial
            map={cardFaceTex}
            roughness={0.42}
            metalness={0.14}
            emissive="#FFFFFF"
            emissiveMap={cardFaceTex}
            emissiveIntensity={0.3}
          />
        </mesh>

        {/* Museum-Grade Procedural 3D Hero Prop Crowning the Card */}
        <SceneProp3D
          type={stage.propType ?? 'portal-rings'}
          accent={stage.accent}
          time={time}
          position={[1.38, 1.24, 0.42]}
          scale={0.68}
          floatAmp={0.05}
        />
      </group>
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

  // Smooth eased camera flythrough along Z corridor
  const rawProgress = interpolate(frame, [0, mainFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const flyProgress = rawProgress * rawProgress * (3 - 2 * rawProgress) * 0.25 + rawProgress * 0.75;

  const camZ = interpolate(flyProgress, [0, 1], [5.4, -(config.scenes.length - 1) * 7.4 + 2.8]);
  const camX = Math.sin(flyProgress * Math.PI * 2) * (isPortrait ? 0.25 : 0.58);
  const camY = 0.6 + Math.cos(flyProgress * Math.PI) * 0.16;

  const captions = config.locales[locale]?.captions ?? config.locales.en.captions;
  const corridorLength = Math.max(52, config.scenes.length * 10 + 26);

  return (
    <AbsoluteFill style={{ backgroundColor: config.project.theme.bgPrimary }}>
      {/* 3D WebGL Pipeline with Full Realism Surroundings */}
      {frame < mainFrames && (
        <ThreeCanvas
          width={width}
          height={height}
          shadows="percentage"
          camera={{
            position: [camX, camY, camZ],
            fov: isPortrait ? 52 : 42,
            near: 0.1,
            far: 140,
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <CameraRig
            position={[camX, camY, camZ]}
            lookAt={[camX * 0.3, 0.28, camZ - 8.5]}
          />
          <SceneEnvironment3D
            time={t}
            camZ={camZ}
            corridorLength={corridorLength}
            accentGold={config.project.theme.accentGold}
            accentCyan={config.project.theme.accentCyan}
            bgColor={config.project.theme.bgPrimary}
          />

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
            <Bloom mipmapBlur luminanceThreshold={1.0} intensity={0.55} />
            <Vignette eskil={false} offset={0.28} darkness={0.34} />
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
        safeArea={config.safeArea[orientation]}
        colors={config.branding.colors}
        fonts={config.branding.fonts}
      />

      {/* 5-Second Signature End Card */}
      {config.endCard.enabled && (
        <Sequence from={mainFrames} durationInFrames={endCardFrames}>
          <SignatureEndCard config={config} orientation={orientation} />
        </Sequence>
      )}

      {/* Subtle Film Finishing Overlay */}
      <ShaderOverlay preset="copper-luxe" grainOpacity={0.035} vignetteStrength={0.32} />
    </AbsoluteFill>
  );
};
