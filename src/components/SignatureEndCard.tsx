import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { StudioConfig, VideoOrientation } from '../types';

interface SignatureEndCardProps {
  config: StudioConfig;
  orientation: VideoOrientation;
}

export const SignatureEndCard: React.FC<SignatureEndCardProps> = ({ config, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!config.endCard.enabled) return null;

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 110 },
  });
  const scale = interpolate(enter, [0, 1], [0.92, 1]);
  const isPortrait = orientation === 'portrait';

  return (
    <AbsoluteFill
      style={{
        zIndex: 38,
        background: 'radial-gradient(circle at 50% 35%, #132242 0%, #071021 75%)',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: enter,
      }}
    >
      <div
        style={{
          width: isPortrait ? '82%' : '56%',
          padding: isPortrait ? '48px 36px' : '44px 52px',
          borderRadius: 24,
          background: 'rgba(11, 22, 44, 0.92)',
          border: `2px solid ${config.project.theme.accentGold}`,
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.65)',
          transform: `scale(${scale})`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 2.2,
            color: config.project.theme.accentGold,
            marginBottom: 14,
          }}
        >
          {config.endCard.label}
        </div>
        <div
          style={{
            fontSize: isPortrait ? 44 : 48,
            fontWeight: 900,
            color: '#FFFFFF',
            letterSpacing: -0.6,
            marginBottom: 8,
          }}
        >
          {config.endCard.creatorName}
        </div>
        <div
          style={{
            fontSize: isPortrait ? 20 : 20,
            color: '#CBD5E1',
            marginBottom: 28,
          }}
        >
          {config.endCard.role}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: isPortrait ? 'column' : 'row',
            justifyContent: 'center',
            gap: 14,
            marginBottom: 22,
          }}
        >
          <div
            style={{
              padding: '12px 22px',
              borderRadius: 12,
              background: 'rgba(212, 175, 55, 0.14)',
              border: `1px solid ${config.project.theme.accentGold}88`,
              color: '#F8FAFC',
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            {config.endCard.phone}
          </div>
          <div
            style={{
              padding: '12px 22px',
              borderRadius: 12,
              background: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              color: '#F8FAFC',
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            {config.endCard.email}
          </div>
        </div>

        <div style={{ fontSize: 15, color: '#94A3B8', fontWeight: 600 }}>
          {config.endCard.cta}
        </div>
      </div>
    </AbsoluteFill>
  );
};
