export type VideoOrientation = 'portrait' | 'landscape';
export type VideoLocale = 'en' | 'hi';
export type RenderTier = '2d' | '3d-wrapper';

export interface CaptionLine {
  startSec: number;
  endSec: number;
  raw: string;
}

export type Prop3DType =
  | 'portal-rings'
  | 'document-stack'
  | 'shield-emblem'
  | 'academic-crest'
  | 'arch-pavilion'
  | 'passport-compass'
  | 'growth-bars'
  | 'terrace-lamp'
  | 'server-monolith'
  | 'hourglass-chronos'
  | 'telescope-lens'
  | 'globe-telemetry';

export interface SceneStage {
  id: string;
  tag: string;
  title: string;
  metric: string;
  detail: string;
  accent: string;
  propType?: Prop3DType;
  sfxId?: string;
}

export interface StudioConfig {
  project: {
    name: string;
    version: string;
    theme: {
      bgPrimary: string;
      bgSecondary: string;
      accentGold: string;
      accentCyan: string;
      textPrimary: string;
      textMuted: string;
    };
  };
  header: {
    enabled: boolean;
    logoText: string;
    logoImagePath: string;
    title: string;
    subtitle: string;
    badgeText: string;
    accentColor: string;
  };
  timing: {
    fps: number;
    demoDurationSec: number;
    productionTargetSec: number;
    localeBufferSec: number;
    endCardSec: number;
  };
  fourthWallHook: {
    enabled: boolean;
    durationSec: number;
    eyebrow: string;
    headline: string;
    subline: string;
  };
  endCard: {
    enabled: boolean;
    durationSec: number;
    label: string;
    creatorName: string;
    role: string;
    phone: string;
    email: string;
    cta: string;
  };
  locales: Record<VideoLocale, { captions: CaptionLine[] }>;
  scenes: SceneStage[];
}

export type VideoCompositionProps = {
  orientation: VideoOrientation;
  locale: VideoLocale;
  config: StudioConfig;
};
