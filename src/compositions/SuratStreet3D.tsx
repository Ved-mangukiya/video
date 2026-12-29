import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { SafeAreaGuidesOverlay } from '../components/SafeAreaGuidesOverlay';
import { CameraRig } from '../components/SceneEnvironment3D';
import { DEFAULT_SAFE_AREA } from '../config/defaults';
import { SceneAudio } from '../audio/SceneAudio';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { STREET_MODELS } from '../surat/world/Vehicles';
import { DEFAULT_WORLD } from '../surat/world/worldConfig';
import { VideoCompositionProps } from '../types';

/**
 * Cinematic Real-World Surat 3D Film Set
 * Oppenheimer-inspired restrained natural lighting, authentic Gujarati/Surati
 * architecture, realistic vehicles, MakeHuman-based clothed people, and
 * stately 36mm eye-level dolly cinematography.
 */
export const SuratStreet3D: React.FC<VideoCompositionProps> = ({ orientation, locale }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isPortrait = orientation === 'portrait';
  const t = frame / fps;

  // Stately, natural cinema dolly push down the boulevard (zero wild swings)
  const raw = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ease = raw * raw * (3 - 2 * raw) * 0.2 + raw * 0.8;

  const camX = interpolate(ease, [0, 1], [isPortrait ? 0.7 : 0.9, isPortrait ? 0.1 : -0.05]);
  const camY = interpolate(ease, [0, 1], [1.68, 1.56]);
  const camZ = interpolate(ease, [0, 1], [10.6, -2.6]);

  // Rule-of-thirds gaze favoring sunlit West heritage facades, GJ-05 auto & chai stall
  const lookX = interpolate(ease, [0, 1], [-2.15, -2.65]);
  const lookY = interpolate(ease, [0, 1], [2.25, 2.05]);
  const lookZ = camZ - 16.5;

  return (
    <AbsoluteFill style={{ backgroundColor: '#CFC2AE' }}>
      <SceneAudio mix={isPortrait ? 'street-portrait' : 'street'} />
      <CinemaCanvas fov={isPortrait ? 48 : 38} models={STREET_MODELS}>
        <CameraRig position={[camX, camY, camZ]} lookAt={[lookX, lookY, lookZ]} />
        <SuratEnvironment time={t} locale={locale === 'gu' ? 'hi' : locale} />
      </CinemaCanvas>
      {DEFAULT_WORLD.showQASafeZoneGuides && <SafeAreaGuidesOverlay safeArea={DEFAULT_SAFE_AREA[orientation]} orientation={orientation} />}
    </AbsoluteFill>
  );
};
