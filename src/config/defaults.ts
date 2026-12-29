import type { AudioTracksConfig, BrandColors, FontAssetSpec, FontSlots, SafeAreaMargins, VideoOrientation } from '../types';

/** 9:16: the app's title row, caption block and button rail cover these edges. */
export const DEFAULT_SAFE_AREA: Record<VideoOrientation, SafeAreaMargins> = {
  portrait: { topPx: 250, bottomPx: 400, leftPx: 40, rightPx: 160 },
  landscape: { topPx: 48, bottomPx: 64, leftPx: 64, rightPx: 64 },
};
export const FRAME_SIZE: Record<VideoOrientation, { width: number; height: number }> = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
};

const ttf = (file: string, weight: number | string) => ({ weight, path: `fonts/${file}.ttf`, format: 'ttf' as const });
const family = (name: string, licence: string, scripts: FontAssetSpec['scripts'], weights: FontAssetSpec['weights']): FontAssetSpec => ({ family: name, licenseFile: `fonts/OFL_${licence}.txt`, scripts, weights });

/**
 * The three Noto Sans families are registered as "Studio Sans ...": the 3D signs own the plain names
 * (src/world/scans.ts registers one bold file for weights 600 to 900). A second face under the same name
 * would make the lettering on a shop sign depend on which file finished loading first.
 */
export const DEFAULT_FONTS: FontSlots = {
  latin: family('Studio Sans', 'NotoSans', ['latin'], [ttf('NotoSans-VF', '400 700')]),
  devanagari: family('Studio Sans Devanagari', 'NotoSansDevanagari', ['devanagari'], [ttf('NotoSansDevanagari-VF', '400 700')]),
  gujarati: family('Studio Sans Gujarati', 'NotoSansGujarati', ['gujarati'], [ttf('NotoSansGujarati-Regular', 400), ttf('NotoSansGujarati-Medium', 500), ttf('NotoSansGujarati-SemiBold', 600), ttf('NotoSansGujarati-Bold', 700)]),
  extra: [
    family('Noto Serif', 'NotoSerif', ['latin'], [ttf('NotoSerif-VF', '400 700')]),
    family('Noto Serif Devanagari', 'NotoSerifDevanagari', ['devanagari'], [ttf('NotoSerifDevanagari-VF', '400 700')]),
    family('Noto Serif Gujarati', 'NotoSerifGujarati', ['gujarati'], [ttf('NotoSerifGujarati-Regular', 400), ttf('NotoSerifGujarati-SemiBold', 600), ttf('NotoSerifGujarati-Bold', 700)]),
    family('Anek Gujarati', 'AnekGujarati', ['latin', 'gujarati'], [ttf('AnekGujarati-VF', '100 800')]),
    family('Hind Vadodara', 'HindVadodara', ['latin', 'gujarati'], [ttf('HindVadodara-Regular', 400), ttf('HindVadodara-Medium', 500), ttf('HindVadodara-SemiBold', 600), ttf('HindVadodara-Bold', 700)]),
    family('Shrikhand', 'Shrikhand', ['latin', 'gujarati'], [ttf('Shrikhand-Regular', 400)]),
  ],
  body: ['Studio Sans', 'Studio Sans Devanagari', 'Studio Sans Gujarati'],
  serifForm: ['Noto Serif', 'Noto Serif Devanagari', 'Noto Serif Gujarati'],
  signageModern: ['Anek Gujarati', 'Studio Sans Devanagari'],
  signageCivic: ['Hind Vadodara', 'Studio Sans Devanagari'],
  displayRetro: ['Shrikhand', 'Noto Serif Devanagari'],
};

/** Green ledger cloth, form paper and marigold thread. */
export const DEFAULT_COLORS: BrandColors = {
  bgPrimary: '#14312B',
  bgSecondary: '#0C211D',
  surfaceGlass: 'rgba(12, 33, 29, 0.72)',
  accentPrimary: '#EDB945',
  accentSecondary: '#9CC4B2',
  textPrimary: '#F5F6EF',
  textMuted: '#C2D0C7',
  captionBg: 'rgba(9, 24, 21, 0.84)',
  captionActiveWord: '#F3C65B',
};

/** Sound effects only. The voice slot is ready but empty until the script is approved. */
export const DEFAULT_AUDIO: AudioTracksConfig = {
  mode: 'sfx-only',
  sfxBedPath: '', sfxGainDb: 0,
  tensionStemPath: '', tensionGainDb: 0,
  voPath: { hi: '', gu: '', en: '' }, voGainDb: 0, voSidechainDuckDb: -6,
  musicBedPath: '', musicGainDb: -12,
  surroundLayout: 'stereo',
  sampleRateHz: 48000,
};
