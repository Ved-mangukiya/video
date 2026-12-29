import type { ArtDirectionProfile } from './materials';
import type { LocaleCode, RoadDirectionalSignConfig, SignPlateConfig } from './localizedSignage';
import type { WindConfig } from './worldLayout';

export type SuratMood = 'afternoon' | 'golden-hour' | 'overcast-rain';

/** Weather and effects of one scene. Anything not needed on this street stays off by type. */
export interface EnvPhysicsConfig {
  wind: WindConfig;
  water: { enabled: boolean; mode: 'none' | 'puddle-film' | 'gerstner-river'; wetness: number };
  rain: { enabled: boolean; intensity: number; windowStreaks: boolean; roofDrips: boolean };
  hospitalDustMotes: { enabled: boolean; count: number; maxOpacity: number };
  snowIce: { enabled: false; accumulation: number };
  fireSmoke: { enabled: false; plumes: number };
  destruction: { enabled: false; cacheUrl?: string };
  subtleDryDust: { enabled: boolean; intensity: number };
}
const OFF = { snowIce: { enabled: false, accumulation: 0 }, fireSmoke: { enabled: false, plumes: 0 }, destruction: { enabled: false } } as const;
export const ENV_PRESETS: Record<'street-dry' | 'street-rain' | 'hospital-tense', EnvPhysicsConfig> = {
  'street-dry': { ...OFF, wind: { enabled: true, speedMps: 2.4, directionDeg: 35, gustiness: 0.5 }, water: { enabled: false, mode: 'none', wetness: 0 }, rain: { enabled: false, intensity: 0, windowStreaks: false, roofDrips: false }, hospitalDustMotes: { enabled: false, count: 0, maxOpacity: 0 }, subtleDryDust: { enabled: false, intensity: 0 } },
  'street-rain': { ...OFF, wind: { enabled: true, speedMps: 4.8, directionDeg: 35, gustiness: 0.6 }, water: { enabled: true, mode: 'puddle-film', wetness: 0.78 }, rain: { enabled: true, intensity: 0.65, windowStreaks: true, roofDrips: true }, hospitalDustMotes: { enabled: false, count: 0, maxOpacity: 0 }, subtleDryDust: { enabled: false, intensity: 0 } },
  'hospital-tense': { ...OFF, wind: { enabled: true, speedMps: 2.8, directionDeg: 20, gustiness: 0.45 }, water: { enabled: true, mode: 'puddle-film', wetness: 0.85 }, rain: { enabled: false, intensity: 0, windowStreaks: false, roofDrips: false }, hospitalDustMotes: { enabled: true, count: 80, maxOpacity: 0.085 }, subtleDryDust: { enabled: false, intensity: 0 } },
};

/** Everything a client version may change without touching the code. Real client data stays out of this repository. */
export interface SuratWorldConfig {
  activeProfile: ArtDirectionProfile;
  locale: LocaleCode;
  signage: { shops?: Partial<Record<string, SignPlateConfig>>; heritageHouse?: SignPlateConfig; roadSign?: RoadDirectionalSignConfig };
  vehicles: { enableMovingTraffic: boolean };
  audio: { manifestPath: string; voiceoverEnabled: false };
  physics: EnvPhysicsConfig;
  moodOverride?: SuratMood;
  /** Draws the areas that Reels and Shorts cover with their buttons over the street. For checking only. */
  showQASafeZoneGuides?: boolean;
}
export const DEFAULT_WORLD: Omit<SuratWorldConfig, 'locale' | 'physics'> = {
  activeProfile: 'photorealistic', signage: {}, vehicles: { enableMovingTraffic: true }, audio: { manifestPath: 'AUDIO/spatial_manifest.json', voiceoverEnabled: false },
};
