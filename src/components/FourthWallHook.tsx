import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { StudioConfig, VideoOrientation } from '../types';

interface FourthWallHookProps {
  config: StudioConfig;
  orientation: VideoOrientation;
}

/**
 * 4th-Wall Break Viewer Hook:
 * Simulates a physical lens tap + glass ripple + direct viewer callout in the
 * opening frames before pulling the camera backward into the 3D scene.
 */
export const FourthWallHook: React.FC<FourthWallHookProps> = ({ config, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!config.fourthWallHook.enabled) return null;

  const hookFrames = Math.round(config.fourthWallHook.durationSec * fps);
  if (frame >= hookFrames) return null;

  const pop = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 150 },
  });

  const tapFrame = Math.round(0.45 * fps);
  const rippleProgress = interpolate(frame, [tapFrame, tapFrame + fps * 0.9], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const exitProgress = interpolate(frame, [hookFrames - Math.round(0.45 * fps), hookFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const cardScale = interpolate(pop, [0, 1], [1.35, 1]) * interpolate(exitProgress, [0, 1], [1, 0.72]);
  const cardRotateX = interpolate(pop, [0, 1], [18, 2]);
  const cardRotateY = interpolate(frame, [0, hookFrames], [-5, 5]);
  const opacity = interpolate(exitProgress, [0, 1], [1, 0]);
  const isPortrait = orientation === 'portrait';

  return (
    <AbsoluteFill
      style={{
        zIndex: 30,
        alignItems: 'center',
        justifyContent: 'center',
        perspective: 1200,
        opacity,
        pointerEvents: 'none',
      }}
    >
      {/* Glass Tap Ripple directly on viewer lens */}
      {rippleProgress > 0 && rippleProgress < 1 && (
        <div
          style={{
            position: 'absolute',
            width: 140 + rippleProgress * (isPortrait ? 520 : 680),
            height: 140 + rippleProgress * (isPortrait ? 520 : 680),
            borderRadius: '50%',
            border: `3px solid rgba(212, 175, 55, ${1 - rippleProgress})`,
            boxShadow: `0 0 40px rgba(56, 189, 248, ${(1 - rippleProgress) * 0.5})`,
          }}
        />
      )}

      <div
        style={{
          width: isPortrait ? '84%' : '62%',
          padding: isPortrait ? '42px 34px' : '38px 46px',
          borderRadius: 24,
          background: 'linear-gradient(155deg, rgba(13, 27, 56, 0.94), rgba(7, 16, 33, 0.96))',
          border: `2px solid ${config.project.theme.accentGold}`,
          boxShadow: '0 32px 90px rgba(0, 0, 0, 0.65), 0 0 48px rgba(212, 175, 55, 0.2)',
          transform: `scale(${cardScale}) rotateX(${cardRotateX}deg) rotateY(${cardRotateY}deg)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '6px 14px',
            borderRadius: 999,
            background: 'rgba(212, 175, 55, 0.16)',
            border: `1px solid ${config.project.theme.accentGold}`,
            color: config.project.theme.accentGold,
            fontSize: isPortrait ? 15 : 14,
            fontWeight: 800,
            letterSpacing: 2,
            marginBottom: 18,
          }}
        >
          {config.fourthWallHook.eyebrow}
        </div>
        <div
          style={{
            color: '#FFFFFF',
            fontSize: isPortrait ? 48 : 50,
            fontWeight: 900,
            lineHeight: 1.12,
            letterSpacing: -0.8,
            marginBottom: 16,
          }}
        >
          {config.fourthWallHook.headline}
        </div>
        <div
          style={{
            color: '#CBD5E1',
            fontSize: isPortrait ? 22 : 22,
            fontWeight: 500,
            lineHeight: 1.4,
          }}
        >
          {config.fourthWallHook.subline}
        </div>
      </div>
    </AbsoluteFill>
  );
};
