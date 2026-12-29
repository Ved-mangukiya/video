import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { VideoOrientation } from '../types';

/** Darkens the picture only where text stands. */
export const ReadabilityScrim: React.FC<{ color: string; top: number; bottom: number; orientation: VideoOrientation }> = ({ color, top, bottom, orientation }) => {
  const P = orientation === 'portrait', soft = (angle: number, alpha: number) => `linear-gradient(${angle}deg, color-mix(in srgb, ${color} ${alpha}%, transparent), color-mix(in srgb, ${color} ${alpha * 0.72}%, transparent) 48%, transparent)`;
  return (
    <AbsoluteFill style={{ zIndex: 20, pointerEvents: 'none' }}>
      {top > 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: P ? 620 : 300, opacity: top, background: soft(180, 62) }} />}
      {bottom > 0 && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: P ? 1180 : 640, opacity: bottom, background: soft(0, 78) }} />}
    </AbsoluteFill>
  );
};
