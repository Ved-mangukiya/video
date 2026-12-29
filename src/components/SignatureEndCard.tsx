import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from 'remotion';
import type { StudioConfig, VideoLocale, VideoOrientation } from '../types';
import { fitSize, rise, useOverlay, whole } from '../utils/overlay';
import { assetSrc, BrandLogo } from './BrandImage';

/** One pen stroke under the name, as a signature ends. `drawn` runs from 0 to 1. */
const PenStroke: React.FC<{ drawn: number; width: number; color: string }> = ({ drawn, width, color }) => (
  <svg viewBox="0 0 520 46" width={width} height={(width * 46) / 520} fill="none" style={{ display: 'block', overflow: 'visible' }}>
    <path d="M4 30 C 92 14, 214 8, 330 14 C 408 18, 470 24, 512 17 C 470 17, 372 27, 300 40" pathLength={1} stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1.1" strokeDashoffset={1 - drawn} opacity={drawn > 0.004 ? 1 : 0} />
  </svg>
);

/** Last picture of the film: who made it and how to reach them, signed. Empty slots leave no trace. */
export const SignatureEndCard: React.FC<{ config: StudioConfig; orientation: VideoOrientation; locale?: VideoLocale }> = ({ config, orientation, locale }) => {
  const frame = useCurrentFrame(), { fps, width, height } = useVideoConfig(), o = useOverlay(config, orientation, locale), b = config.branding, e = b.endCard, c = o.colors;
  if (!e.enabled || !o.ready) return null;
  const at = (from: number, len = 0.8) => rise(frame, from * fps, (from + len) * fps), show = (p: number): React.CSSProperties => ({ opacity: p, transform: `translateY(${(1 - p) * 18}px)` });
  const name = o.t(e.brandName), tagline = o.t(e.tagline), eyebrow = o.t(e.eyebrow), disclaimer = o.t(e.disclaimer);
  const cta = o.t(e.ctaText) || (b.cta.enabled ? o.t(b.cta.label) : ''), sub = b.cta.enabled ? o.t(b.cta.sublabel) : '';
  const contacts = e.contactFields.map((f) => ({ id: f.id, label: o.t(f.label), value: o.t(f.value) })).filter((f) => f.value);
  const banner = e.showBanner && b.bannerImagePath, P = o.portrait, bannerBox = P ? { left: 0, top: 0, width, height: Math.round(height * 0.29) } : { left: 0, top: 0, width: Math.round(width * 0.36), height };

  const brand = (
    <div style={{ minWidth: 0 }}>
      {eyebrow && <div style={{ fontSize: P ? 28 : 24, fontWeight: 600, lineHeight: o.leading(1.3), color: c.accentSecondary, marginBottom: 10, ...show(at(0.05)) }}>{eyebrow}</div>}
      {name && <div style={{ fontFamily: o.serif, fontSize: fitSize(name, P ? (banner ? 80 : 100) : banner ? 78 : 96, banner ? 30 : 24), fontWeight: 600, letterSpacing: o.locale === 'en' ? '-0.02em' : 0, lineHeight: o.locale === 'en' ? 1.08 : 1.42, textWrap: 'balance', ...show(at(0.1)) }}>{whole(name)}</div>}
      {name && <div style={{ marginTop: P ? 20 : 16 }}><PenStroke drawn={at(0.55, 1.1)} width={P ? 430 : 380} color={c.accentPrimary} /></div>}
      {tagline && <div style={{ fontSize: P ? 36 : 30, fontWeight: 450, lineHeight: o.leading(1.38), marginTop: P ? 24 : 20, textWrap: 'balance', ...show(at(0.35)) }}>{tagline}</div>}
    </div>
  );
  const reach = (contacts.length > 0 || cta || sub) && (
    <div style={{ minWidth: 0 }}>
      {contacts.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: P ? 34 : 30, rowGap: P ? 14 : 12, alignItems: 'baseline', fontSize: P ? 34 : 29, lineHeight: o.leading(1.32) }}>
          {contacts.map((f, i) => { const p = show(at(0.7 + i * 0.09)); return (
            <React.Fragment key={f.id}>
              <div style={{ color: c.textMuted, fontSize: P ? 26 : 23, ...p }}>{f.label}</div>
              <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', ...p }}>{f.value}</div>
            </React.Fragment>
          ); })}
        </div>
      )}
      {cta && <div style={{ fontFamily: o.serif, fontSize: P ? 46 : 40, fontWeight: 600, lineHeight: o.locale === 'en' ? 1.24 : 1.46, color: c.accentPrimary, marginTop: contacts.length ? (P && !banner ? 48 : 32) : 0, textWrap: 'balance', ...show(at(1)) }}>{cta}</div>}
      {sub && <div style={{ fontSize: P ? 28 : 24, lineHeight: o.leading(1.4), color: c.textMuted, marginTop: 8, ...show(at(1.05)) }}>{sub}</div>}
    </div>
  );
  return (
    <AbsoluteFill style={{ zIndex: 38, opacity: rise(frame, 0, 0.5 * fps), background: `linear-gradient(${P ? 178 : 160}deg, ${c.bgPrimary} 20%, ${c.bgSecondary} 100%)`, color: c.textPrimary, fontFamily: o.sans }}>
      {banner && <Img src={assetSrc(b.bannerImagePath)} style={{ position: 'absolute', ...bannerBox, objectFit: b.bannerFit ?? 'cover' }} />}
      <div style={{ position: 'absolute', left: P || !banner ? o.safe.leftPx : bannerBox.width + 72, right: o.safe.rightPx, top: P && banner ? Math.max(o.safe.topPx, bannerBox.height + 44) : o.safe.topPx, bottom: o.safe.bottomPx, padding: P ? '0 6px' : '24px 6px 0', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
        {e.showLogo && <div style={{ display: 'flex', ...show(at(0)) }}><BrandLogo image={b.logoImagePath} text={b.logoFallbackText} hint={b.logoAspectHint} backing={b.logoPillBg} height={P && !banner ? 118 : 88} color={c.accentPrimary} font={o.serif} /></div>}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: P || banner ? 'column' : 'row', justifyContent: P || banner ? 'center' : 'space-between', alignItems: P || banner ? 'stretch' : 'center', gap: P ? (banner ? 40 : 68) : banner ? 44 : 96 }}>
          <div style={P || banner ? {} : { flex: '1.35 1 0', minWidth: 0 }}>{brand}</div>
          {reach && <div style={P || banner ? {} : { flex: '1 1 0', minWidth: 0 }}>{reach}</div>}
        </div>
        {disclaimer && <div style={{ fontSize: P ? 22 : 19, lineHeight: o.leading(1.4), color: c.textMuted, textWrap: 'pretty', opacity: at(1.1) }}>{disclaimer}</div>}
      </div>
    </AbsoluteFill>
  );
};
