import { clamp, DOCKET_CLOSE, STAMP } from './motion';
import { PAPER_PHASES, type PaperTransitionKind } from './phases';

/** Sounds of the paper scenes as data. Ids are files in AUDIO/METADATA/AUDIO_INDEX.md (foley and school_office). */
export type PaperSoundName = 'stampThud' | 'padPress' | 'paperFlip' | 'paperRustle' | 'ribbonPull' | 'penScratch' | 'folderOpen' | 'drawer' | 'almirah' | 'bell' | 'stapler' | 'clip' | 'chaiGlass' | 'fanHum' | 'fanSwitch' | 'clockTick' | 'pile';
export interface PaperSound { /** First choice first. */ ids: readonly string[]; gainDb: number; /** Keeps playing under the scene. */ loop?: boolean; note?: string }
export const PAPER_SOUNDS: Record<PaperSoundName, PaperSound> = {
  stampThud: { ids: ['FOL_DR_019', 'FOL_FN_004'], gainDb: -3, note: 'Rubber bump over a hollow desk knock; play both together.' },
  padPress: { ids: ['FOL_FN_010'], gainDb: -14 },
  paperFlip: { ids: ['FOL_PR_011', 'LOC_ED_016'], gainDb: -7 },
  paperRustle: { ids: ['FOL_PR_009', 'LOC_ED_007'], gainDb: -12 },
  ribbonPull: { ids: ['FOL_CL_013', 'FOL_CL_004'], gainDb: -12 },
  penScratch: { ids: ['FOL_PR_014', 'LOC_ED_006'], gainDb: -10 },
  folderOpen: { ids: ['FOL_PR_012'], gainDb: -8 },
  drawer: { ids: ['FOL_FN_005', 'FOL_DR_025'], gainDb: -9 },
  almirah: { ids: ['FOL_FN_007'], gainDb: -10 },
  bell: { ids: ['LOC_ED_028', 'LOC_ED_010'], gainDb: -12, note: 'The library has no counter bell; the small lobby bell is nearest.' },
  stapler: { ids: ['FOL_PR_015'], gainDb: -10, note: 'Nearest snap; the library has no stapler.' },
  clip: { ids: ['FOL_PR_013'], gainDb: -16 },
  chaiGlass: { ids: ['LOC_ED_025', 'FOL_PR_001'], gainDb: -12 },
  fanHum: { ids: ['LOC_ED_021'], gainDb: -22, loop: true, note: 'Steady office air; stands in for the ceiling and table fans.' },
  fanSwitch: { ids: ['FOL_PR_016'], gainDb: -14 },
  clockTick: { ids: ['FOL_PR_025'], gainDb: -20, note: 'Repeat once a second, on the clock hand.' },
  pile: { ids: ['LOC_ED_007'], gainDb: -14 },
};
export interface PaperCue { sound: PaperSoundName; id: string; /** Seconds from the start of the film. */ atSec: number; frame: number; durationSec?: number; gainDb: number; /** -1 left .. 1 right. */ pan: number }

type Beat = { sound: PaperSoundName; /** Progress of the move. */ p: number; to?: number; pan?: number; gainDb?: number };
/** The blow in the transition: PaperLayer plays 1.75 s of stamp action between 0.20 and 0.56. */
const HIT = 0.2 + 0.36 * (STAMP.impactSec / 1.75);
const BEATS: Record<PaperTransitionKind, Beat[]> = {
  'page-curl': [{ sound: 'paperRustle', p: 0.02 }, { sound: 'penScratch', p: 0.28, to: 0.49, pan: 0.25 }, { sound: 'paperFlip', p: PAPER_PHASES.opens + 0.08, pan: 0.2 }],
  'folder-open': [{ sound: 'pile', p: 0.03 }, { sound: 'ribbonPull', p: 0.33, to: 0.52 }, { sound: 'folderOpen', p: PAPER_PHASES.opens + 0.05 }],
  'stamp-through': [{ sound: 'paperRustle', p: 0.02 }, { sound: 'stampThud', p: HIT }, { sound: 'paperFlip', p: PAPER_PHASES.opens + 0.02, gainDb: -10 }],
  'split-reveal': [{ sound: 'paperRustle', p: 0.02 }, { sound: 'penScratch', p: 0.26, to: 0.51 }, { sound: 'paperFlip', p: PAPER_PHASES.opens + 0.02, pan: -0.35 }, { sound: 'paperFlip', p: PAPER_PHASES.opens + 0.035, pan: 0.35 }],
};
const cue = (sound: PaperSoundName, atSec: number, fps: number, pan = 0, gainDb?: number, durationSec?: number): PaperCue[] => (sound === 'stampThud' ? PAPER_SOUNDS[sound].ids : PAPER_SOUNDS[sound].ids.slice(0, 1)).map((id, i) => ({ sound, id, atSec, frame: Math.round(atSec * fps), pan, gainDb: (gainDb ?? PAPER_SOUNDS[sound].gainDb) - 5 * i, ...(durationSec ? { durationSec } : {}) }));

/** Every sound of one transition that starts at `startSec`, to the frame. */
export const transitionCues = (config: { kind: PaperTransitionKind; durationSec: number }, startSec: number, fps: number): PaperCue[] =>
  BEATS[config.kind].flatMap((b) => cue(b.sound, startSec + clamp(b.p) * config.durationSec, fps, b.pan, b.gainDb, b.to ? (b.to - b.p) * config.durationSec : undefined));
/** One stamp blow played in real time from `startSec`: pad, thud. */
export const stampCues = (startSec: number, fps: number, pan = 0): PaperCue[] => [...cue('padPress', startSec, fps, pan), ...cue('stampThud', startSec + STAMP.impactSec, fps, pan)];
/** Putting a docket away over `durationSec` (docketClose): the cover lands, then the ribbon is pulled tight. */
export const docketCloseCues = (startSec: number, durationSec: number, fps: number, pan = 0): PaperCue[] => [...cue('folderOpen', startSec + 0.7 * DOCKET_CLOSE.shut * durationSec, fps, pan), ...cue('ribbonPull', startSec + (DOCKET_CLOSE.tie + 0.05) * durationSec, fps, pan, undefined, 0.45 * durationSec)];
/** When the almirah drawer goes in an office scene of this length. Give OfficeSet `drawer={drawerSlide(t - officeDrawerAt(length))}` to match. */
export const officeDrawerAt = (durationSec: number) => 0.18 * durationSec;
/** Room tone and small events of the records office. */
export const officeCues = (startSec: number, durationSec: number, fps: number): PaperCue[] => [
  ...cue('fanHum', startSec, fps, 0.3, undefined, durationSec),
  ...Array.from({ length: Math.floor(durationSec) }, (_, i) => cue('clockTick', startSec + i, fps, -0.2)).flat(),
  ...([['drawer', officeDrawerAt(1), -0.45], ['chaiGlass', 0.4, 0.2], ['bell', 0.62, -0.15], ['pile', 0.8, 0.5]] as const).flatMap(([s, at, pan]) => cue(s, startSec + at * durationSec, fps, pan)),
];
