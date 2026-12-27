import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { parseVoiceLine } from '../../libraries/audio/voiceTags';
import { CaptionLine, VideoOrientation } from '../types';

interface SubtitleOverlayProps {
  captions: CaptionLine[];
  orientation: VideoOrientation;
  accentColor: string;
}

export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({
  captions,
  orientation,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const active = captions.find((c) => t >= c.startSec && t < c.endSec);
  if (!active) return null;

  const parsed = parseVoiceLine(active.raw);
  const words = parsed.cleanText.split(/\s+/).filter(Boolean);
  const span = Math.max(0.2, active.endSec - active.startSec);
  const progress = interpolate(t, [active.startSec, active.endSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const activeWordIdx = Math.min(words.length - 1, Math.floor(progress * words.length));
  const isPortrait = orientation === 'portrait';

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isPortrait ? 130 : 48,
        left: isPortrait ? 56 : 140,
        right: isPortrait ? 56 : 140,
        zIndex: 36,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          padding: isPortrait ? '16px 24px' : '14px 28px',
          borderRadius: 16,
          background: 'rgba(7, 16, 33, 0.86)',
          border: `1px solid rgba(255, 255, 255, 0.14)`,
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
          textAlign: 'center',
          lineHeight: 1.38,
          fontSize: isPortrait ? 30 : 28,
          fontWeight: 700,
          fontFamily: "'Noto Sans', 'Noto Sans Devanagari', sans-serif",
          maxWidth: isPortrait ? 940 : 1280,
        }}
      >
        {words.map((word, idx) => {
          const isActive = idx <= activeWordIdx;
          const isCurrent = idx === activeWordIdx;
          return (
            <span
              key={`${idx}-${word}`}
              style={{
                color: isCurrent ? accentColor : isActive ? '#FFFFFF' : '#94A3B8',
                transition: 'none',
                marginRight: 8,
                display: 'inline-block',
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
