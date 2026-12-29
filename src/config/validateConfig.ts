import type { FontAssetSpec, FontSlot, LocalizedString, MasterSceneType, StageTransitionConfig, StudioConfig, StudioConfigInput, VideoLocale, VideoOrientation } from '../types';
import { FRAME_SIZE } from './defaults';
import { localize } from './localize';
import { paperFormsProblems } from '../paperWorld/forms';
import { PAPER_TRANSITION_KINDS } from '../paperWorld/phases';
import { resolveStudioConfig } from './resolveConfig';
import { buildTimeline, enabledStages, isBlend } from './timeline';

export interface ValidateOptions {
  locale: VideoLocale;
  /** Ask `fileExists` for every path that is not empty. */
  strictAssets: boolean;
  /** Answers for a path relative to public/. The browser asks Remotion's file list, Node asks the disk. */
  fileExists?: (path: string) => boolean;
  /** Absolute public/ folder, for the message. */
  publicDir?: string;
  /** When given, a stage may only name one of these (or "stage-default"). */
  cameraPresets?: readonly string[];
}

/** Everything that is wrong, in one message, before the first frame is drawn. */
export class StudioConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`The studio config has ${issues.length} problem${issues.length === 1 ? '' : 's'}:\n${issues.map((s) => `  - ${s}`).join('\n')}`);
    this.name = 'StudioConfigError';
  }
}

export const SCENE_TYPES: readonly MasterSceneType[] = [
  'surat-street', 'surat-wet-rain', 'life-stage-01', 'life-stage-02', 'life-stage-03', 'life-stage-04', 'life-stage-05', 'life-stage-06', 'life-stage-07', 'life-stage-08',
  'wrapper-3d', 'props-showcase', 'diagnostic-2d', 'blender-plate', 'banner-interstitial', 'end-card',
];
const TRANSITIONS: ReadonlyArray<StageTransitionConfig['type']> = ['cut', 'crossfade', 'luminance-wipe', 'whip-blur', 'dip-to-black', 'paper'];
/** Lights the two street scenes can show. Every other scene has one light of its own. */
export const STREET_MOODS = ['day', 'dawn', 'golden', 'dusk', 'rain-overcast'] as const;
/** What each part of the file may hold. The parts that always have defaults are read from those. */
const KEYS = {
  brandingExtra: ['logoAspectHint', 'logoPillBg', 'bannerFit'],
  contact: ['id', 'kind', 'label', 'value'],
  signboard: ['slotId', 'category', 'scriptPreferenceEn', 'scriptPreferenceHi', 'text', 'subtext', 'bgColorHex', 'fgColorHex'],
  title: ['tag', 'title', 'metric', 'detail'],
  stage: ['id', 'order', 'enabled', 'sceneType', 'durationSec', 'trimStartSec', 'cameraPreset', 'focalLengthMm', 'transition', 'overlay', 'lightingMood', 'signboardOverrides', 'sfxCues', 'platePath', 'imagePath'],
  transition: ['type', 'durationSec', 'paper', 'overlap'],
  overlay: ['showHeader', 'showHook', 'showCaptions', 'showStageBadge', 'stageTitleKey'],
};
const SLOTS: readonly FontSlot[] = ['body', 'serifForm', 'signageModern', 'signageCivic', 'displayRetro'];
const LOCALES: readonly VideoLocale[] = ['hi', 'gu', 'en'];
const MIN_USABLE_PX = 200, MAX_LAND_SEC = 1.5;

const byte = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)', alpha = '(?:0|1|0?\\.\\d+|1\\.0+|0\\.0+)';
const COLOR = new RegExp(`^(?:#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|rgb\\(\\s*${byte}\\s*,\\s*${byte}\\s*,\\s*${byte}\\s*\\)|rgba\\(\\s*${byte}\\s*,\\s*${byte}\\s*,\\s*${byte}\\s*,\\s*${alpha}\\s*\\))$`, 'i');
export const isColor = (v: unknown): v is string => typeof v === 'string' && COLOR.test(v.trim());

/** Null when the path stays inside public/, else what is wrong with it. */
export const pathProblem = (path: string): string | null => {
  let plain = path;
  try { plain = decodeURIComponent(path); } catch { return 'is not a readable path'; }
  if (/^(?:[a-z][a-z0-9+.-]*:|[/\\~])/i.test(plain)) return 'has to be relative to public/, not absolute or a link';
  if (plain.split(/[/\\]/).includes('..')) return 'leaves public/ with ".."';
  return plain.includes('\0') ? 'is not a readable path' : null;
};

/** File name of one picture in a numbered sequence such as "plates/a_%04d.png". */
export const platePicture = (pattern: string, n: number) => pattern.replace(/%0?(\d*)d/, (_, w: string) => String(n).padStart(Number(w) || 1, '0'));
export const isPlateSequence = (path: string) => /%0?\d*d/.test(path);
/** Where a sound effect of a stage is read from. */
export const sfxFiles = (id: string) => [`audio/sfx/${id}.wav`, `audio/sfx/${id}.m4a`];

export const validateStudioConfig = (input: StudioConfigInput, { locale, strictAssets, fileExists, publicDir = 'public', cameraPresets }: ValidateOptions): StudioConfig => {
  if (!input || typeof input !== 'object' || !input.branding || !input.timing) throw new StudioConfigError(['The file needs at least "timing" and "branding" (see config/example.client.json).']);
  const c = resolveStudioConfig(input), b = c.branding, issues: string[] = [];
  const say = (key: string, value: unknown, what: string) => issues.push(`${key} = ${typeof value === 'number' ? value : JSON.stringify(value)}: ${what}`);

  const number = (key: string, v: unknown, ok: (n: number) => boolean, want: string) => { if (typeof v !== 'number' || !Number.isFinite(v) || !ok(v)) say(key, v, `has to be ${want}.`); };
  const seconds = (key: string, v: unknown) => number(key, v, (n) => n > 0, 'more than 0 seconds');
  const color = (key: string, v: unknown) => { if (!isColor(v)) say(key, v, 'is not a colour. Use #RGB, #RRGGBB, #RRGGBBAA or rgba(r, g, b, a).'); };
  const text = (key: string, v: LocalizedString | undefined) => {
    if (v === undefined || typeof v === 'string') return;
    if (!v || typeof v !== 'object') return say(key, v, 'has to be a text, or one text per language.');
    for (const [l, s] of Object.entries(v)) if (!LOCALES.includes(l as VideoLocale) || typeof s !== 'string') say(`${key}.${l}`, s, 'has to be a text under "hi", "gu" or "en".');
    if (typeof v.hi === 'string' && /[\u0A81-\u0AFF]/.test(v.hi)) say(`${key}.hi`, v.hi, 'is written in Gujarati letters. Put the Hindi text here.');
    if (typeof v.gu === 'string' && /[\u0904-\u0963\u0966-\u097F]/.test(v.gu)) say(`${key}.gu`, v.gu, 'is written in Hindi letters. Put the Gujarati text here.');
    // Forgotten and left out on purpose must not look the same.
    if ((v[locale] ?? (locale === 'gu' ? v.hi : undefined)) === undefined && Object.values(v).some(Boolean)) say(`${key}.${locale}`, null, `has no text for the ${locale} film. Add it, or write "" to hide the element.`);
  };
  const yesNo = (key: string, v: unknown) => { if (v !== undefined && typeof v !== 'boolean') say(key, v, 'has to be true or false, without quotation marks.'); };
  const choice = (key: string, v: unknown, list: readonly string[]) => { if (v !== undefined && !list.includes(v as string)) say(key, v, `has to be one of: ${list.join(', ')}.`); };
  /** A misspelled name would change nothing in the film. Names that start with "_" are notes. */
  const known = (key: string, v: unknown, names: readonly string[]) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) if (!k.startsWith('_') && !names.includes(k)) issues.push(`${key ? `${key}.` : ''}${k}: is not a setting, so it would change nothing. Possible here: ${names.join(', ')}.`); };
  const file = (key: string, v: unknown) => {
    if (v === '') return;
    if (typeof v !== 'string') return say(key, v, 'has to be a path, or "" for none.');
    const bad = pathProblem(v);
    if (bad) return say(key, v, `${bad}. Put the file in public/ and write its path from there.`);
    if (strictAssets && fileExists && !fileExists(v)) say(key, v, `the file ${publicDir.replace(/\/$/, '')}/${v} does not exist. Copy it there, or write "" to hide it.`);
  };

  // Names
  const blank = resolveStudioConfig({} as StudioConfigInput), names = Object.keys;
  known('', input, [...names(blank), 'paperForms']);
  known('timing', c.timing, names(blank.timing));
  known('branding', b, [...names(blank.branding), ...KEYS.brandingExtra]);
  for (const k of ['header', 'colors', 'fonts', 'hook', 'cta', 'endCard'] as const) known(`branding.${k}`, b[k], names(blank.branding[k]));
  known('safeArea', input.safeArea, names(blank.safeArea));
  for (const o of ['portrait', 'landscape'] as const) known(`safeArea.${o}`, c.safeArea[o], names(blank.safeArea[o]));
  known('audioTracks', c.audioTracks, names(blank.audioTracks));
  known('masterTimeline', input.masterTimeline, names(blank.masterTimeline));

  // Timing
  number('timing.fps', c.timing.fps, (n) => Number.isInteger(n) && n >= 24 && n <= 60, 'a whole number from 24 to 60');
  seconds('timing.productionTargetSec', c.timing.productionTargetSec);
  seconds('timing.demoDurationSec', c.timing.demoDurationSec);
  number('timing.localeBufferSec', c.timing.localeBufferSec, (n) => n >= 0, '0 or more seconds');
  if (input.timing.endCardSec !== undefined && c.timing.endCardSec !== b.endCard.durationSec) say('timing.endCardSec', c.timing.endCardSec, `differs from branding.endCard.durationSec (${b.endCard.durationSec}), which the film uses. Write the same number in both, or remove this one.`);

  // Branding
  file('branding.logoImagePath', b.logoImagePath);
  file('branding.bannerImagePath', b.bannerImagePath);
  if (b.logoPillBg) color('branding.logoPillBg', b.logoPillBg);
  if (typeof b.logoFallbackText !== 'string') say('branding.logoFallbackText', b.logoFallbackText, 'has to be one short text for both films, or "" for none.');
  choice('branding.logoAspectHint', b.logoAspectHint, ['auto', 'square', 'wide', 'tall']);
  choice('branding.bannerFit', b.bannerFit, ['cover', 'contain']);
  for (const k of ['header', 'hook', 'cta', 'endCard'] as const) yesNo(`branding.${k}.enabled`, b[k].enabled);
  for (const k of ['showLogo', 'showBanner'] as const) yesNo(`branding.endCard.${k}`, b.endCard[k]);
  for (const [k, v] of Object.entries(b.colors)) color(`branding.colors.${k}`, v);
  for (const k of ['title', 'subtitle', 'badgeText'] as const) text(`branding.${k}`, b[k]);
  seconds('branding.hook.durationSec', b.hook.durationSec);
  number('branding.hook.subjectLandSec', b.hook.subjectLandSec, (n) => n > 0 && n <= MAX_LAND_SEC, `more than 0 and at most ${MAX_LAND_SEC} seconds, or viewers scroll on before they can read it`);
  for (const k of ['eyebrow', 'headline', 'subline'] as const) text(`branding.hook.${k}`, b.hook[k]);
  for (const k of ['label', 'sublabel'] as const) text(`branding.cta.${k}`, b.cta[k]);
  seconds('branding.endCard.durationSec', b.endCard.durationSec);
  for (const k of ['eyebrow', 'brandName', 'tagline', 'ctaText', 'disclaimer'] as const) text(`branding.endCard.${k}`, b.endCard[k]);
  b.endCard.contactFields.forEach((f, i) => { known(`branding.endCard.contactFields[${i}]`, f, KEYS.contact); choice(`branding.endCard.contactFields[${i}].kind`, f.kind, ['phone', 'email', 'website', 'location', 'license', 'custom']); text(`branding.endCard.contactFields[${i}].label`, f.label); text(`branding.endCard.contactFields[${i}].value`, f.value); });
  for (const [id, s] of Object.entries(b.signboards)) {
    known(`branding.signboards.${id}`, s, KEYS.signboard);
    if (s.text === undefined) say(`branding.signboards.${id}.text`, null, 'is missing. A board needs its words.');
    text(`branding.signboards.${id}.text`, s.text);
    text(`branding.signboards.${id}.subtext`, s.subtext);
    if (s.bgColorHex) color(`branding.signboards.${id}.bgColorHex`, s.bgColorHex);
    if (s.fgColorHex) color(`branding.signboards.${id}.fgColorHex`, s.fgColorHex);
  }
  for (const [id, t] of Object.entries(b.stageTitles)) known(`branding.stageTitles.${id}`, t, KEYS.title);
  for (const [id, t] of Object.entries(b.stageTitles)) for (const k of ['tag', 'title', 'metric', 'detail'] as const) text(`branding.stageTitles.${id}.${k}`, t[k]);
  if (c.endCard.enabled !== b.endCard.enabled || c.endCard.durationSec !== b.endCard.durationSec) say('endCard', c.endCard, 'differs from branding.endCard. Change both, or remove the top-level "endCard".');

  // Fonts
  const families = new Set<string>();
  const font = (key: string, f: FontAssetSpec | undefined) => {
    if (!f?.family || !f.weights?.length) return say(key, f ?? null, 'needs a family name and at least one weight.');
    families.add(f.family);
    f.weights.forEach((w, i) => { if (!w.path) say(`${key}.weights[${i}].path`, w.path, 'is empty. A font needs its file.'); else file(`${key}.weights[${i}].path`, w.path); });
    file(`${key}.licenseFile`, f.licenseFile);
  };
  for (const k of ['latin', 'devanagari', 'gujarati'] as const) font(`branding.fonts.${k}`, b.fonts[k]);
  b.fonts.extra.forEach((f, i) => font(`branding.fonts.extra[${i}]`, f));
  for (const s of SLOTS) {
    if (!b.fonts[s]?.length) say(`branding.fonts.${s}`, b.fonts[s] ?? null, 'has to name at least one family.');
    for (const f of b.fonts[s] ?? []) if (!families.has(f)) say(`branding.fonts.${s}`, f, `is not one of the font families in this file (${[...families].join(', ')}).`);
  }

  // Safe area
  for (const o of ['portrait', 'landscape'] as VideoOrientation[]) {
    const s = c.safeArea[o], { width, height } = FRAME_SIZE[o];
    for (const k of ['topPx', 'bottomPx', 'leftPx', 'rightPx'] as const) number(`safeArea.${o}.${k}`, s[k], (n) => n >= 0, '0 or more pixels');
    const w = width - s.leftPx - s.rightPx, h = height - s.topPx - s.bottomPx;
    if (w < MIN_USABLE_PX || h < MIN_USABLE_PX) say(`safeArea.${o}`, s, `leaves only ${w} x ${h} px for text. Keep at least ${MIN_USABLE_PX} px each way.`);
  }

  // Stages
  const all = c.masterTimeline.stages, ids = new Set<string>();
  all.forEach((s, i) => {
    const key = `masterTimeline.stages[${i}]`, street = s.sceneType === 'surat-street' || s.sceneType === 'surat-wet-rain';
    known(key, s, KEYS.stage);
    known(`${key}.transition`, s.transition, KEYS.transition);
    known(`${key}.overlay`, s.overlay, KEYS.overlay);
    yesNo(`${key}.enabled`, s.enabled);
    yesNo(`${key}.transition.overlap`, s.transition?.overlap);
    for (const k of ['showHeader', 'showHook', 'showCaptions', 'showStageBadge'] as const) yesNo(`${key}.overlay.${k}`, s.overlay?.[k]);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.id ?? '')) say(`${key}.id`, s.id ?? null, 'has to be small letters, digits and dashes, like "hospital-open".');
    else if (ids.has(s.id)) say(`${key}.id`, s.id, 'is used twice.');
    ids.add(s.id);
    if (!SCENE_TYPES.includes(s.sceneType)) say(`${key}.sceneType`, s.sceneType ?? null, `is not a scene. Choose one of: ${SCENE_TYPES.join(', ')}.`);
    seconds(`${key}.durationSec`, s.durationSec);
    if (locale !== 'en' && s.enabled !== false && (s.sceneType === 'wrapper-3d' || s.sceneType === 'diagnostic-2d') && !names(b.stageTitles).length) say(`${key}.sceneType`, s.sceneType, 'shows the chapter titles on cards. Without branding.stageTitles those cards would not be in the language of the film.');
    if (s.order !== undefined) number(`${key}.order`, s.order, Number.isInteger, 'a whole number');
    if (s.trimStartSec !== undefined) number(`${key}.trimStartSec`, s.trimStartSec, (n) => n >= 0, '0 or more seconds');
    if (s.focalLengthMm !== undefined) number(`${key}.focalLengthMm`, s.focalLengthMm, (n) => n >= 18 && n <= 135, 'a lens from 18 to 135 mm');
    if (s.cameraPreset !== undefined && (typeof s.cameraPreset !== 'string' || !s.cameraPreset || (cameraPresets && s.cameraPreset !== 'stage-default' && !cameraPresets.includes(s.cameraPreset)))) say(`${key}.cameraPreset`, s.cameraPreset, `is not a camera move${cameraPresets ? `. Choose one of: stage-default, ${cameraPresets.join(', ')}` : ''}.`);
    if (street) choice(`${key}.lightingMood`, s.lightingMood, STREET_MOODS);
    else if (s.lightingMood !== undefined && !(s.sceneType === 'life-stage-01' && s.lightingMood === 'interior-clinical-tense')) say(`${key}.lightingMood`, s.lightingMood, `would change nothing: "${s.sceneType}" has one light of its own. Remove it. Only surat-street and surat-wet-rain can change theirs.`);
    const t = s.transition;
    if (t) {
      if (t.paper !== undefined && !(PAPER_TRANSITION_KINDS as readonly string[]).includes(t.paper)) say(`${key}.transition.paper`, t.paper, `is not a paper move. Choose one of: ${PAPER_TRANSITION_KINDS.join(', ')}.`);
      if (!TRANSITIONS.includes(t.type)) say(`${key}.transition.type`, t.type ?? null, `is not a transition. Choose one of: ${TRANSITIONS.join(', ')}.`);
      else if (t.type !== 'cut') number(`${key}.transition.durationSec`, t.durationSec, (n) => n > 0 && n <= 4, 'more than 0 and at most 4 seconds: two scenes may be drawn during it');
      if (t.overlap && !isBlend(t.type)) say(`${key}.transition.overlap`, true, `only works with a crossfade or a luminance-wipe, not with "${t.type}".`);
    }
    const title = s.overlay?.stageTitleKey;
    if (title && !b.stageTitles[title]) say(`${key}.overlay.stageTitleKey`, title, 'is not in branding.stageTitles.');
    if (title && s.overlay?.showStageBadge === undefined) say(`${key}.overlay.stageTitleKey`, title, 'only shows with "showStageBadge": true beside it. Write false there to keep it off.');
    if (!title && s.overlay?.showStageBadge === true) say(`${key}.overlay.showStageBadge`, true, 'needs a "stageTitleKey" that names one of branding.stageTitles.');
    for (const [slot, target] of Object.entries(s.signboardOverrides ?? {})) if (!b.signboards[target]) say(`${key}.signboardOverrides.${slot}`, target, 'is not in branding.signboards.');
    if (s.imagePath !== undefined) file(`${key}.imagePath`, s.imagePath);
    if (s.sceneType === 'blender-plate' && s.enabled !== false) {
      if (!s.platePath) say(`${key}.platePath`, s.platePath ?? null, 'is empty. A blender-plate needs a video or a numbered picture sequence.');
      else if (isPlateSequence(s.platePath)) { const n = Math.round(s.durationSec * c.timing.fps); if (n > 0) { file(`${key}.platePath`, platePicture(s.platePath, 1)); file(`${key}.platePath`, platePicture(s.platePath, n)); } }
      else file(`${key}.platePath`, s.platePath);
    }
    (s.sfxCues ?? []).forEach((q, j) => {
      const at = `${key}.sfxCues[${j}]`;
      number(`${at}.offsetSec`, q.offsetSec, (n) => n >= 0 && n < s.durationSec, 'inside the stage');
      number(`${at}.gainDb`, q.gainDb, (n) => n <= 12, 'at most 12 dB');
      choice(`${at}.bus`, q.bus, ['sfx', 'ambience', 'tension']);
      if (!/^[\w-]+$/.test(q.sfxId ?? '')) say(`${at}.sfxId`, q.sfxId ?? null, 'has to be the name of a sound, without folder or ending.');
      else if (strictAssets && fileExists && !sfxFiles(q.sfxId).some(fileExists)) say(`${at}.sfxId`, q.sfxId, `needs ${publicDir}/${sfxFiles(q.sfxId)[0]} (or .m4a). Copy it there, or remove the cue.`);
    });
  });
  const on = enabledStages(all);
  if (all.length && !on.length) say('masterTimeline.stages', all.length, 'every stage is switched off.');
  on.forEach((s, i) => {
    const t = s.transition, before = on[i - 1];
    if (!t || t.type === 'cut') return;
    if (t.overlap && !before) say(`masterTimeline stage "${s.id}" transition.overlap`, true, 'the first stage has nothing to overlap with.');
    const room = Math.min(s.durationSec, before?.durationSec ?? Infinity);
    if (t.durationSec > room / 2) say(`masterTimeline stage "${s.id}" transition.durationSec`, t.durationSec, `is more than half of the shorter stage beside it (${room} s).`);
  });
  const total = on.length ? buildTimeline(all, c.timing.fps).totalFrames / c.timing.fps : c.timing.productionTargetSec;
  if (b.endCard.enabled && b.endCard.durationSec >= total) say('branding.endCard.durationSec', b.endCard.durationSec, `is as long as the whole film (${total} s).`);

  // Sound
  const a = c.audioTracks;
  if (!['sfx-only', 'sfx-plus-vo', 'mute'].includes(a.mode)) say('audioTracks.mode', a.mode, 'has to be "sfx-only", "sfx-plus-vo" or "mute".');
  choice('audioTracks.surroundLayout', a.surroundLayout, ['stereo', '7.1']);
  if (a.sampleRateHz !== 48000) say('audioTracks.sampleRateHz', a.sampleRateHz, 'has to be 48000.');
  for (const k of ['sfxBedPath', 'tensionStemPath', 'musicBedPath'] as const) file(`audioTracks.${k}`, a[k]);
  for (const k of ['sfxGainDb', 'tensionGainDb', 'voGainDb', 'musicGainDb'] as const) number(`audioTracks.${k}`, a[k], (n) => n >= -96 && n <= 12, 'from -96 to 12 dB');
  number('audioTracks.voSidechainDuckDb', a.voSidechainDuckDb, (n) => n <= 0 && n >= -96, 'from -96 to 0 dB');
  text('audioTracks.voPath', a.voPath);
  for (const l of LOCALES) { const v = localize(a.voPath, l); if (v) file(`audioTracks.voPath.${l}`, v); }
  // A Hindi text may stand in for a Gujarati one on screen, but a Hindi voice may not.
  const voice = typeof a.voPath === 'string' ? a.voPath : a.voPath?.[locale];
  if (a.mode === 'sfx-plus-vo' && !voice) say(`audioTracks.voPath.${locale}`, '', 'is empty although the mode is "sfx-plus-vo". Add the recording, or go back to "sfx-only".');

  // Captions
  for (const l of LOCALES) c.locales[l].captions.forEach((line, i) => {
    const key = `locales.${l}.captions[${i}]`;
    number(`${key}.startSec`, line.startSec, (n) => n >= 0, '0 or more seconds');
    number(`${key}.endSec`, line.endSec, (n) => n > line.startSec, 'later than startSec');
    if (typeof line.raw !== 'string') say(`${key}.raw`, line.raw ?? null, 'has to be a text.');
  });

  for (const p of paperFormsProblems(c.paperForms)) issues.push(`paperForms: ${p}`);
  if (issues.length) throw new StudioConfigError(issues);
  return c;
};

/** Sample rate written in the header of a WAV file, or null when the bytes are not a WAV header. */
export const wavSampleRate = (bytes: ArrayBuffer): number | null => {
  const v = new DataView(bytes), tag = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(o + i)));
  if (v.byteLength < 28 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  for (let o = 12; o + 16 <= v.byteLength; o += 8 + v.getUint32(o + 4, true) + (v.getUint32(o + 4, true) & 1)) if (tag(o) === 'fmt ') return v.getUint32(o + 12, true);
  return null;
};
/** Every sound file a film would play. */
export const audioPaths = (c: StudioConfig, locale: VideoLocale) => [c.audioTracks.sfxBedPath, c.audioTracks.tensionStemPath, c.audioTracks.musicBedPath, localize(c.audioTracks.voPath, locale)].filter(Boolean);
export const assertSampleRate = (path: string, head: ArrayBuffer) => {
  const hz = /\.wav$/i.test(path) ? wavSampleRate(head) : 48000;
  if (hz !== 48000) throw new StudioConfigError([`Sound file ${path}: ${hz === null ? 'is not a readable WAV file' : `is ${hz} Hz`}. Export it again as 48000 Hz WAV.`]);
};
