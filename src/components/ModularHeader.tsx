import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { StudioConfig, VideoLocale, VideoOrientation } from '../types';
import { FILM_SHADOW, useOverlay } from '../utils/overlay';
import { BrandLogo } from './BrandImage';

/** Brand line at the top of the safe area: logo, name, one line about it, and a short note at the far end. */
export const ModularHeader: React.FC<{ config: StudioConfig; orientation: VideoOrientation; locale?: VideoLocale }> = ({ config, orientation, locale }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), o = useOverlay(config, orientation, locale), b = config.branding;
  const title = o.t(b.title), subtitle = o.t(b.subtitle), badge = o.t(b.badgeText);
  if (!b.header.enabled || !o.ready || !(b.logoImagePath || b.logoFallbackText || title || subtitle || badge)) return null;
  const enter = spring({ frame, fps, config: { damping: 200, stiffness: 90 } }), long = title.length > 46;
  return (
    <div style={{ position: 'absolute', zIndex: 35, top: o.safe.topPx, left: o.safe.leftPx, right: o.safe.rightPx, display: 'flex', alignItems: 'flex-start', gap: o.portrait ? 22 : 20, opacity: enter, transform: `translateY(${(enter - 1) * 14}px)`, fontFamily: o.sans, color: o.colors.textPrimary, textShadow: FILM_SHADOW, pointerEvents: 'none' }}>
      <BrandLogo image={b.logoImagePath} text={b.logoFallbackText} hint={b.logoAspectHint} backing={b.logoPillBg} height={o.portrait ? 84 : 68} color={o.colors.accentPrimary} font={o.serif} />
      {(title || subtitle) && (
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          {title && <div style={{ fontSize: (o.portrait ? 35 : 28) * (long ? 0.88 : 1), fontWeight: 650, lineHeight: o.leading(1.24), textWrap: 'balance' }}>{title}</div>}
          {subtitle && <div style={{ fontSize: o.portrait ? 25 : 20, fontWeight: 450, lineHeight: o.leading(1.36), marginTop: title ? 2 : 0, textWrap: 'pretty' }}>{subtitle}</div>}
        </div>
      )}
      {badge && <div style={{ flex: 'none', maxWidth: '30%', marginLeft: 'auto', textAlign: 'right', fontSize: o.portrait ? 24 : 20, fontWeight: 600, lineHeight: o.leading(1.24), paddingTop: o.portrait ? 7 : 5, color: o.colors.accentPrimary, fontVariantNumeric: 'tabular-nums' }}>{badge}</div>}
    </div>
  );
};
