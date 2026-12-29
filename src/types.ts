import type { PaperFormsInput } from './paperWorld/forms';

export type VideoOrientation = 'portrait' | 'landscape';
/** The films are made in Hindi and Gujarati. English stays possible but is not in use. */
export type VideoLocale = 'en' | 'hi' | 'gu';
export type RenderTier = '2d' | '3d-wrapper';

/** One text for every film, or one per film. Without a Gujarati text the Hindi one is used. An empty string hides the element. */
export type LocalizedString = string | Partial<Record<VideoLocale, string>>;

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

/** Room kept free of text for the app's own buttons (9:16) or the screen edge (16:9). */
export interface SafeAreaMargins {
  topPx: number;
  bottomPx: number;
  leftPx: number;
  rightPx: number;
}

export interface FontAssetSpec {
  /** The CSS name the files are registered under. */
  family: string;
  /** `weight` is one weight, or "400 700" for a variable file. `path` is relative to public/. */
  weights: Array<{ weight: number | string; path: string; format: 'woff2' | 'ttf' | 'otf' }>;
  licenseFile: string;
  scripts: Array<'latin' | 'devanagari' | 'gujarati'>;
}

/** What a typeface is for. Each slot is a list of family names, tried in order for every letter. */
export type FontSlot = 'body' | 'serifForm' | 'signageModern' | 'signageCivic' | 'displayRetro';

export type FontSlots = Record<FontSlot, string[]> & {
  latin: FontAssetSpec;
  devanagari: FontAssetSpec;
  gujarati: FontAssetSpec;
  /** Further families the slots may name. */
  extra: FontAssetSpec[];
};

export interface SignboardEntry {
  slotId: string;
  category: 'hospital' | 'shop' | 'road' | 'school' | 'campus' | 'office' | 'banner' | 'plate';
  scriptPreferenceEn: 'latin';
  scriptPreferenceHi: 'devanagari' | 'gujarati' | 'bilingual-hi-gu';
  text: LocalizedString;
  subtext?: LocalizedString;
  bgColorHex?: string;
  fgColorHex?: string;
}

export interface BrandColors {
  bgPrimary: string;
  bgSecondary: string;
  surfaceGlass: string;
  accentPrimary: string;
  accentSecondary: string;
  textPrimary: string;
  textMuted: string;
  captionBg: string;
  captionActiveWord: string;
}

export interface StageTitle {
  tag: LocalizedString;
  title: LocalizedString;
  metric: LocalizedString;
  detail: LocalizedString;
}

export interface BrandingSlots {
  /** Relative to public/. "" hides the picture. */
  logoImagePath: string;
  /** Used only when there is no picture. */
  logoFallbackText: string;
  logoAspectHint?: 'square' | 'wide' | 'tall' | 'auto';
  /** Backing colour for a logo that is too dark for the film. */
  logoPillBg?: string;
  bannerImagePath: string;
  bannerFit?: 'cover' | 'contain';
  header: { enabled: boolean };
  title: LocalizedString;
  subtitle: LocalizedString;
  badgeText: LocalizedString;
  colors: BrandColors;
  fonts: FontSlots;
  hook: {
    enabled: boolean;
    durationSec: number;
    /** When the headline is fully readable. At most 1.5 s. */
    subjectLandSec: number;
    eyebrow: LocalizedString;
    headline: LocalizedString;
    subline: LocalizedString;
  };
  cta: { enabled: boolean; label: LocalizedString; sublabel: LocalizedString };
  endCard: {
    enabled: boolean;
    durationSec: number;
    showLogo: boolean;
    showBanner: boolean;
    eyebrow: LocalizedString;
    brandName: LocalizedString;
    tagline: LocalizedString;
    contactFields: Array<{
      id: string;
      kind: 'phone' | 'email' | 'website' | 'location' | 'license' | 'custom';
      label: LocalizedString;
      value: LocalizedString;
    }>;
    ctaText: LocalizedString;
    disclaimer: LocalizedString;
  };
  signboards: Record<string, SignboardEntry>;
  stageTitles: Record<string, StageTitle>;
}

export type MasterSceneType =
  | 'surat-street'
  | 'surat-wet-rain'
  | 'life-stage-01'
  | 'life-stage-02'
  | 'life-stage-03'
  | 'life-stage-04'
  | 'life-stage-05'
  | 'life-stage-06'
  | 'life-stage-07'
  | 'life-stage-08'
  | 'wrapper-3d'
  | 'props-showcase'
  | 'diagnostic-2d'
  | 'blender-plate'
  | 'banner-interstitial'
  | 'end-card';

export type StageLightingMood = 'dawn' | 'day' | 'golden' | 'dusk' | 'night' | 'rain-overcast' | 'interior-warm' | 'interior-clinical-tense';

/** How the film gets INTO a stage. */
export interface StageTransitionConfig {
  type: 'cut' | 'crossfade' | 'luminance-wipe' | 'whip-blur' | 'dip-to-black' | 'paper';
  durationSec: number;
  /** For type "paper": which paper move to play (see PAPER_TRANSITIONS in MasterComposition.tsx). */
  paper?: string;
  /** Start this stage early, under the end of the one before. Shortens the film by `durationSec`. */
  overlap?: boolean;
}

export interface MasterStage {
  id: string;
  /** Defaults to the place in the list. */
  order?: number;
  /** false leaves the stage out and closes the gap. */
  enabled?: boolean;
  sceneType: MasterSceneType;
  durationSec: number;
  /** Start this many seconds into the scene's own action. */
  trimStartSec?: number;
  /** Name of a camera move, or "stage-default". */
  cameraPreset?: string;
  focalLengthMm?: number;
  transition?: StageTransitionConfig;
  overlay?: { showHeader?: boolean; showHook?: boolean; showCaptions?: boolean; showStageBadge?: boolean; stageTitleKey?: string };
  lightingMood?: StageLightingMood;
  signboardOverrides?: Record<string, string>;
  sfxCues?: Array<{ offsetSec: number; sfxId: string; gainDb: number; bus: 'sfx' | 'ambience' | 'tension' }>;
  /** blender-plate: a video, or numbered pictures as "client/plates/a_%04d.png". Relative to public/. */
  platePath?: string;
  /** banner-interstitial: its own picture. Without one the branding banner is used. */
  imagePath?: string;
}

export interface AudioTracksConfig {
  mode: 'sfx-only' | 'sfx-plus-vo' | 'mute';
  /** One finished bed for the whole film. "" plays each scene's own mix instead. */
  sfxBedPath: string;
  sfxGainDb: number;
  tensionStemPath: string;
  tensionGainDb: number;
  /** Stays "" until the script and the recordings are approved. */
  voPath: LocalizedString;
  voGainDb: number;
  voSidechainDuckDb: number;
  musicBedPath: string;
  musicGainDb: number;
  surroundLayout: 'stereo' | '7.1';
  sampleRateHz: number;
}

export interface StudioConfig {
  /** Colours of the older compositions. The Master films use branding.colors. */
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
  timing: {
    fps: number;
    demoDurationSec: number;
    productionTargetSec: number;
    localeBufferSec: number;
    endCardSec: number;
  };
  /** Length of the end card in the older compositions. */
  endCard: { enabled: boolean; durationSec: number };
  branding: BrandingSlots;
  safeArea: Record<VideoOrientation, SafeAreaMargins>;
  masterTimeline: { stages: MasterStage[] };
  /** Own paper forms. Same shape as config/paper_forms.example.json; what is left out comes from there. */
  paperForms?: PaperFormsInput;
  audioTracks: AudioTracksConfig;
  locales: Record<VideoLocale, { captions: CaptionLine[] }>;
  scenes: SceneStage[];
}

/** What a JSON file has to hold. Everything else has a default (src/config/resolveConfig.ts). */
export type StudioConfigInput = {
  timing: Partial<StudioConfig['timing']>;
  branding: Omit<Partial<BrandingSlots>, 'fonts' | 'colors'> & { fonts?: Partial<FontSlots>; colors?: Partial<BrandColors> };
} & Partial<Omit<StudioConfig, 'timing' | 'branding' | 'audioTracks' | 'safeArea'>> & {
  audioTracks?: Partial<AudioTracksConfig>;
  safeArea?: Partial<Record<VideoOrientation, Partial<SafeAreaMargins>>>;
};

export type VideoCompositionProps = {
  orientation: VideoOrientation;
  locale: VideoLocale;
  config: StudioConfig;
};
