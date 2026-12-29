import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { StudioConfig, VideoLocale, VideoOrientation } from '../types';
import { clamp, FILM_SHADOW, fitSize, rise, useOverlay, whole } from '../utils/overlay';

/**
 * The opening line, spoken straight to the viewer. A fingertip lands on the glass; the words are written across
 * the picture from that moment and stand complete at `subjectLandSec` (at most 1.5 s).
 */
export const FourthWallHook: React.FC<{ config: StudioConfig; orientation: VideoOrientation; locale?: VideoLocale; /** False when this film leaves its captions out. */ captions?: boolean }> = ({ config, orientation, locale, captions = true }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), o = useOverlay(config, orientation, locale), h = config.branding.hook;
  const last = Math.round(h.durationSec * fps), eyebrow = o.t(h.eyebrow), headline = o.t(h.headline), subline = o.t(h.subline);
  if (!h.enabled || frame >= last || !o.ready || !(eyebrow || headline || subline)) return null;

  // Captions keep their place at the bottom; the headline moves up to make room for three lines of them.
  const lift = captions && config.locales[o.locale].captions.some((c) => c.startSec < h.durationSec) ? (o.portrait ? 246 : 184) : 0;
  const land = Math.min(1.5, h.subjectLandSec) * fps, tap = land * 0.18;
  const out = interpolate(frame, [last - 0.45 * fps, last], [1, 0], clamp);
  // Written from left to right behind a soft edge. The mask is wider than the text, so no mark is cut.
  const written = (from: number, to: number): React.CSSProperties => { const p = rise(frame, from, to) * 130; return p >= 129.9 ? {} : { maskImage: `linear-gradient(90deg, #000 ${p - 30}%, transparent ${p}%)`, WebkitMaskImage: `linear-gradient(90deg, #000 ${p - 30}%, transparent ${p}%)` }; };
  const ring = rise(frame, tap, tap + fps * 1.1), size = o.portrait ? 460 : 400;
  return (
    <AbsoluteFill style={{ zIndex: 30, opacity: out, pointerEvents: 'none' }}>
      {[0, 0.16].map((late) => { const r = Math.max(0, ring - late) / (1 - late); return r > 0 && r < 1 && (
        <div key={late} style={{ position: 'absolute', left: o.portrait ? '46%' : '62%', top: o.portrait ? '38%' : '40%', width: size, height: size, margin: -size / 2, borderRadius: '50%', transform: `scale(${0.12 + r * 0.88})`, border: `${late ? 1.5 : 3}px solid ${o.colors.textPrimary}`, opacity: (1 - r) * 0.7 }} />
      ); })}
      <div style={{ position: 'absolute', left: o.safe.leftPx, right: o.portrait ? o.safe.rightPx : Math.max(o.safe.rightPx, 640), bottom: o.safe.bottomPx + lift, padding: '0 6px', color: o.colors.textPrimary, textShadow: FILM_SHADOW }}>
        {eyebrow && <div style={{ fontFamily: o.sans, fontSize: o.portrait ? 32 : 26, fontWeight: 600, lineHeight: o.leading(1.3), marginBottom: 12, color: o.colors.accentPrimary, ...written(tap * 0.5, land * 0.75) }}>{eyebrow}</div>}
        {headline && <div style={{ fontFamily: o.serif, fontSize: fitSize(headline, o.portrait ? 92 : 84, 42), fontWeight: 600, letterSpacing: o.locale === 'en' ? '-0.015em' : 0, lineHeight: o.locale === 'en' ? 1.12 : 1.46, textWrap: 'balance', /* The mask ends at the box, so the box has to hold tails and marks. */ padding: '0.1em 0 0.22em', margin: '-0.1em 0 -0.22em', ...written(tap, land) }}>{whole(headline)}</div>}
        {subline && <div style={{ fontFamily: o.sans, fontSize: o.portrait ? 36 : 30, fontWeight: 450, lineHeight: o.leading(1.4), marginTop: headline ? (o.portrait ? 36 : 32) : 0, textWrap: 'balance', opacity: rise(frame, land * 0.7, land * 1.5) }}>{subline}</div>}
      </div>
    </AbsoluteFill>
  );
};
