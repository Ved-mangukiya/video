import React from 'react';
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { StudioConfig, VideoOrientation } from '../types';

interface ModularHeaderProps {
  config: StudioConfig;
  orientation: VideoOrientation;
}

export const ModularHeader: React.FC<ModularHeaderProps> = ({ config, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!config.header.enabled) {
    return null;
  }

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  const translateY = interpolate(enter, [0, 1], [-40, 0]);
  const isPortrait = orientation === 'portrait';

  return (
    <div
      style={{
        position: 'absolute',
        top: isPortrait ? 52 : 28,
        left: isPortrait ? 44 : 56,
        right: isPortrait ? 44 : 56,
        zIndex: 35,
        transform: `translateY(${translateY}px)`,
        opacity: enter,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: isPortrait ? '16px 22px' : '12px 22px',
        borderRadius: 16,
        background: 'rgba(11, 22, 44, 0.82)',
        border: `1.5px solid ${config.header.accentColor}66`,
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.38)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div
          style={{
            width: isPortrait ? 48 : 42,
            height: isPortrait ? 48 : 42,
            borderRadius: 12,
            background: `linear-gradient(135deg, ${config.header.accentColor}, #F4E6C3)`,
            color: '#071021',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 900,
            fontSize: isPortrait ? 17 : 15,
            letterSpacing: 0.8,
            overflow: 'hidden',
          }}
        >
          {config.header.logoImagePath ? (
            <Img
              src={staticFile(config.header.logoImagePath)}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : (
            config.header.logoText
          )}
        </div>
        <div>
          <div
            style={{
              color: '#F8FAFC',
              fontSize: isPortrait ? 24 : 20,
              fontWeight: 800,
              letterSpacing: -0.3,
              lineHeight: 1.1,
            }}
          >
            {config.header.title}
          </div>
          <div
            style={{
              color: '#CBD5E1',
              fontSize: isPortrait ? 14 : 13,
              fontWeight: 500,
              marginTop: 2,
            }}
          >
            {config.header.subtitle}
          </div>
        </div>
      </div>

      {config.header.badgeText && (
        <div
          style={{
            padding: '6px 14px',
            borderRadius: 999,
            border: `1px solid ${config.header.accentColor}`,
            background: `${config.header.accentColor}1F`,
            color: config.header.accentColor,
            fontSize: isPortrait ? 13 : 12,
            fontWeight: 800,
            letterSpacing: 1.2,
          }}
        >
          {config.header.badgeText}
        </div>
      )}
    </div>
  );
};
