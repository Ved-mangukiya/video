import React from 'react';
import { AbsoluteFill } from 'remotion';

export type EffectPresetName =
  | 'clean'
  | 'copper-luxe'
  | 'tech-flash'
  | 'crt-scanline'
  | 'halftone-editorial'
  | 'film-grain';

export interface ShaderOverlayProps {
  preset?: EffectPresetName;
  grainOpacity?: number;
  vignetteStrength?: number;
}

/**
 * Deterministic CSS/SVG screen-space finishing layer compatible with headless
 * Chromium WebGL renders and 2D compositions.
 */
export const ShaderOverlay: React.FC<ShaderOverlayProps> = ({
  preset = 'copper-luxe',
  grainOpacity = 0.045,
  vignetteStrength = 0.42,
}) => {
  const showScanlines = preset === 'crt-scanline' || preset === 'tech-flash';
  const showHalftone = preset === 'halftone-editorial';

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 40 }}>
      {/* Cinematic Vignette */}
      {preset !== 'clean' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 52%, rgba(4, 9, 20, ${vignetteStrength}) 100%)`,
          }}
        />
      )}

      {/* Optional CRT / Tech Scanlines */}
      {showScanlines && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: preset === 'crt-scanline' ? 0.16 : 0.06,
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 4px)',
          }}
        />
      )}

      {/* Optional Halftone Editorial Dot Matrix */}
      {showHalftone && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.08,
            backgroundImage: 'radial-gradient(rgba(212, 175, 55, 0.7) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        />
      )}

      {/* Subtle Film Grain */}
      {grainOpacity > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: grainOpacity,
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.35) 0.5px, transparent 0.5px), radial-gradient(rgba(0,0,0,0.35) 0.5px, transparent 0.5px)',
            backgroundSize: '6px 6px',
            backgroundPosition: '0 0, 3px 3px',
          }}
        />
      )}
    </AbsoluteFill>
  );
};
