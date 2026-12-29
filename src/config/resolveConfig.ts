import type { StudioConfig, StudioConfigInput, VideoLocale } from '../types';
import { DEFAULT_AUDIO, DEFAULT_COLORS, DEFAULT_FONTS, DEFAULT_SAFE_AREA } from './defaults';
import { localize } from './localize';

/** Fills every slot a JSON file leaves out. Copy is never invented: missing text is "". Safe to run twice. */
export const resolveStudioConfig = (raw: StudioConfigInput): StudioConfig => {
  const b = raw.branding ?? {}, colors = { ...DEFAULT_COLORS, ...b.colors }, timing = { fps: 30, demoDurationSec: 12, productionTargetSec: 240, localeBufferSec: 20, endCardSec: 5, ...raw.timing };
  const branding: StudioConfig['branding'] = {
    logoImagePath: '', logoFallbackText: '', bannerImagePath: '', title: '', subtitle: '', badgeText: '', ...b,
    header: { enabled: true, ...b.header },
    colors,
    fonts: { ...DEFAULT_FONTS, ...b.fonts },
    hook: { enabled: false, durationSec: 3.5, subjectLandSec: 1.1, eyebrow: '', headline: '', subline: '', ...b.hook },
    cta: { enabled: false, label: '', sublabel: '', ...b.cta },
    endCard: { enabled: false, durationSec: timing.endCardSec, showLogo: true, showBanner: false, eyebrow: '', brandName: '', tagline: '', contactFields: [], ctaText: '', disclaimer: '', ...b.endCard },
    signboards: b.signboards ?? {},
    stageTitles: b.stageTitles ?? {},
  };
  const captions = (l: VideoLocale) => ({ captions: raw.locales?.[l]?.captions ?? (l === 'gu' ? raw.locales?.hi?.captions : undefined) ?? [] });
  return {
    project: raw.project ?? { name: localize(branding.title, 'hi'), version: '1.0.0', theme: { bgPrimary: colors.bgPrimary, bgSecondary: colors.bgSecondary, accentGold: colors.accentPrimary, accentCyan: colors.accentSecondary, textPrimary: colors.textPrimary, textMuted: colors.textMuted } },
    timing,
    endCard: raw.endCard ?? { enabled: branding.endCard.enabled, durationSec: branding.endCard.durationSec },
    branding,
    safeArea: { portrait: { ...DEFAULT_SAFE_AREA.portrait, ...raw.safeArea?.portrait }, landscape: { ...DEFAULT_SAFE_AREA.landscape, ...raw.safeArea?.landscape } },
    masterTimeline: { stages: raw.masterTimeline?.stages ?? [] },
    ...(raw.paperForms === undefined ? {} : { paperForms: raw.paperForms }),
    audioTracks: { ...DEFAULT_AUDIO, ...raw.audioTracks },
    locales: { en: captions('en'), hi: captions('hi'), gu: captions('gu') },
    // The older card scenes need at least one card.
    scenes: raw.scenes?.length ? raw.scenes : [{ id: 'card-01', tag: '', title: localize(branding.title, 'hi'), metric: '', detail: localize(branding.subtitle, 'hi'), accent: colors.accentPrimary }],
  };
};
