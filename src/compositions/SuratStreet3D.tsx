import React from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraRig } from '../components/SceneEnvironment3D';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { VideoCompositionProps } from '../types';

/**
 * Photorealistic, Cinematic Real-World Surat 3D Film Set
 * Oppenheimer-inspired restrained natural lighting, authentic Gujarati/Surati
 * architecture, realistic vehicles, articulated 3D stick-man NPCs, and
 * stately 36mm eye-level dolly cinematography.
 */
export const SuratStreet3D: React.FC<VideoCompositionProps> = ({ orientation }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const isPortrait = orientation === 'portrait';
  const t = frame / fps;

  // Stately, natural cinema dolly push down the boulevard (zero wild swings)
  const raw = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ease = raw * raw * (3 - 2 * raw) * 0.2 + raw * 0.8;

  const camX = interpolate(ease, [0, 1], [isPortrait ? 1.15 : 1.75, isPortrait ? 0.55 : 0.4]);
  const camY = interpolate(ease, [0, 1], [1.68, 1.56]);
  const camZ = interpolate(ease, [0, 1], [10.6, -2.6]);

  // Rule-of-thirds gaze favoring sunlit West heritage facades, GJ-05 auto & chai stall
  const lookX = interpolate(ease, [0, 1], [-2.15, -2.65]);
  const lookY = interpolate(ease, [0, 1], [2.25, 2.05]);
  const lookZ = camZ - 16.5;

  return (
    <AbsoluteFill style={{ backgroundColor: '#CFC2AE' }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{
          position: [camX, camY, camZ],
          fov: isPortrait ? 48 : 38,
          near: 0.15,
          far: 240,
        }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
      >
        <CameraRig position={[camX, camY, camZ]} lookAt={[lookX, lookY, lookZ]} />
        <SuratEnvironment time={t} />
      </ThreeCanvas>

      {/* Ultra-subtle natural film vignette (no neon, no tint wash, no heavy grading) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(16,14,12,0.22) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};
