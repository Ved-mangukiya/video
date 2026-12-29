import React, { useMemo } from 'react';
import {
  AbsoluteFill, getStaticFiles, Html5Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction,
} from 'remotion';
import type { SceneMix } from '../audio/SceneAudio';
import { assetSrc } from '../components/BrandImage';
import { FourthWallHook } from '../components/FourthWallHook';
import { ModularHeader } from '../components/ModularHeader';
import { ReadabilityScrim } from '../components/ReadabilityScrim';
import { SafeAreaGuidesOverlay } from '../components/SafeAreaGuidesOverlay';
import { SignatureEndCard } from '../components/SignatureEndCard';
import { SubtitleOverlay } from '../components/SubtitleOverlay';
import { FRAME_SIZE } from '../config/defaults';
import { localize } from '../config/localize';
import { buildTimeline, defaultPlaylist, isBlend, type TimedStage, type Timeline } from '../config/timeline';
import { assertSampleRate, audioPaths, isPlateSequence, platePicture, sfxFiles, STREET_MOODS, validateStudioConfig } from '../config/validateConfig';
import { CAMERA_PRESET_IDS, CinemaSplineCamera, STAGE_PRESET_CAMERAS, type SplineCameraKeyframe } from '../lifeInMotion/cameraRigs';
import { Stage02InfancyHome, Stage03Childhood, Stage04School, Stage05Adolescence, Stage06YoungAdulthood, Stage07FamilyLife, Stage08OldAge } from '../lifeInMotion/stages/LifeStages02To08';
import { HospitalCamera, Stage01Hospital } from '../lifeInMotion/stages/Stage01Hospital';
import { HOSPITAL_MODELS } from '../lifeInMotion/stages/hospital/layout';
import { LIFE_STAGES, lensMmToFovDeg } from '../lifeInMotion/worldConstants';
import { formsFromConfig } from '../paperWorld/forms';
import { PaperForms } from '../paperWorld/formsContext';
import { transitionCues } from '../paperWorld/paperCues';
import { PAPER_MOVES, paperTransitionForStage } from '../paperWorld/PaperTransition';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { boardsFromConfig, SignBoards } from '../surat/world/signBoards';
import { STREET_MODELS } from '../surat/world/Vehicles';
import type { SuratMood } from '../surat/world/worldConfig';
import type { LocalizedString, MasterSceneType, MasterStage, StageLightingMood, StageTransitionConfig, StudioConfig, StudioConfigInput, VideoLocale, VideoOrientation } from '../types';
import { FILM_SHADOW, clamp, rise, useOverlay, whole } from '../utils/overlay';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { DiagnosticTimeline2D } from './DiagnosticTimeline2D';
import { PropsShowcase3D } from './PropsShowcase3D';
import { WrapperScene3D } from './WrapperScene3D';

export type MasterProps = {
  orientation: VideoOrientation;
  locale: VideoLocale;
  /** File inside config/, for example "config/example.client.json". */
  configPath: string;
  /** For checking only. Never in a delivered film. */
  showSafeAreaGuides: boolean;
  /** Used instead of `configPath` when given (scripts/render_chunk.mjs sends the checked file along). */
  config?: StudioConfigInput;
};

// ---- Slots for other modules -----------------------------------------------------------------------

export interface TransitionOverlayProps {
  /** 0 on the first frame, 1 on the last. The cut itself is at 0.5: the picture has to be covered there. */
  progress: number;
  frame: number;
  durationInFrames: number;
  orientation: VideoOrientation;
  locale: VideoLocale;
  config: StudioConfig;
  /** The stages on both sides. `from` is null at the start of the film. */
  from: MasterStage | null;
  to: MasterStage;
  /** Place of `to` in the film, from 0, and the name it gives in `transition.paper`. */
  index: number;
  paper?: string;
}
/**
 * Paper moves, by the name a stage gives in `transition: { "type": "paper", "paper": "<name>" }`.
 * "default" answers for stages that name none. Drawn over the film, centred on the cut; only one scene is mounted
 * under it at any moment, so a component may bring a canvas of its own. Without an entry a plain sheet passes.
 */
export const PAPER_TRANSITIONS: Partial<Record<string, React.FC<TransitionOverlayProps>>> = { ...PAPER_MOVES };

export interface StageCameraProps {
  preset: string;
  /** One of MasterSceneType. */
  sceneType: string;
  /** Seconds since the stage began, and how long it is on screen. */
  time: number;
  durationSec: number;
  progress: number;
  orientation: VideoOrientation;
  focalLengthMm?: number;
}
/**
 * Camera moves, by the name a stage gives in `cameraPreset`. Rendered inside the scene's canvas in place of the
 * stage's own camera; it has to set position, direction and lens. A name without an entry keeps the stage's camera.
 */
export const STAGE_CAMERAS: Partial<Record<string, React.FC<StageCameraProps>>> = { ...STAGE_PRESET_CAMERAS };

// ---- Scenes ----------------------------------------------------------------------------------------

type Track = [SplineCameraKeyframe, SplineCameraKeyframe];
const track = (p0: SplineCameraKeyframe['position'], l0: SplineCameraKeyframe['lookAt'], p1: SplineCameraKeyframe['position'], l1: SplineCameraKeyframe['lookAt']): Track => [{ position: p0, lookAt: l0 }, { position: p1, lookAt: l1 }];
interface LifeShot { Scene: React.FC<{ time: number }>; landscape: Track; portrait: Track; portraitLensMm: number }

/**
 * Landscape follows the long film. Portrait is its own shot, not a crop: nearer the axis of the room, higher and
 * looking slightly down, so the people stand in the middle third, above the caption area.
 */
const LIFE_SHOTS: Partial<Record<MasterSceneType, LifeShot>> = {
  'life-stage-02': { Scene: Stage02InfancyHome, landscape: track([2.4, 1.55, 2.2], [-0.2, 0.95, -1.3], [1.4, 1.45, 1.1], [-0.35, 0.85, -1.25]), portrait: track([1.5, 1.7, 3.1], [0.05, 0.7, -1.3], [1.05, 1.62, 2.5], [0.1, 0.7, -1.25]), portraitLensMm: 35 },
  'life-stage-03': { Scene: Stage03Childhood, landscape: track([2.6, 1.45, 3.2], [0, 0.9, -1.8], [1.4, 1.38, 2.0], [0.2, 0.85, -1.4]), portrait: track([1.4, 1.5, 3.5], [0.15, 0.62, -1.8], [0.9, 1.4, 2.3], [0.25, 0.6, -1.4]), portraitLensMm: 35 },
  'life-stage-04': { Scene: Stage04School, landscape: track([2.6, 1.75, 2.8], [0, 1.15, -2.5], [1.2, 1.65, 1.8], [0, 1.1, -1.2]), portrait: track([1.5, 2.0, 3.4], [-0.45, 0.9, -2.5], [0.8, 1.85, 2.7], [-0.3, 0.88, -1.2]), portraitLensMm: 35 },
  'life-stage-05': { Scene: Stage05Adolescence, landscape: track([2.5, 1.6, 1.8], [-0.1, 1.1, -2.0], [1.4, 1.5, 0.8], [0, 1.05, -2.1]), portrait: track([1.5, 1.75, 2.4], [-0.1, 0.85, -2.0], [0.9, 1.65, 1.6], [0, 0.82, -2.1]), portraitLensMm: 35 },
  'life-stage-06': { Scene: Stage06YoungAdulthood, landscape: track([2.8, 1.65, 2.4], [0, 1.15, -1.4], [1.6, 1.55, 1.3], [0, 1.1, -1.35]), portrait: track([1.6, 1.8, 3.2], [0, 0.92, -1.4], [1.0, 1.7, 2.3], [0, 0.9, -1.35]), portraitLensMm: 35 },
  // The front wall of this room is at z = 4.4.
  'life-stage-07': { Scene: Stage07FamilyLife, landscape: track([2.9, 1.62, 2.9], [0, 1.15, -0.6], [1.7, 1.55, 2.0], [0, 1.1, -0.4]), portrait: track([1.5, 1.75, 4.0], [0.25, 0.85, -0.6], [1.05, 1.68, 3.35], [0.28, 0.84, -0.4]), portraitLensMm: 35 },
  'life-stage-08': { Scene: Stage08OldAge, landscape: track([2.4, 1.55, 2.8], [-0.2, 1.15, -1.6], [1.4, 1.48, 1.4], [0.2, 1.18, -2.0]), portrait: track([1.5, 1.7, 3.6], [-0.1, 0.92, -1.6], [0.9, 1.6, 2.5], [0.1, 0.95, -2.0]), portraitLensMm: 40 },
};
const STREET: Record<'surat-street' | 'surat-wet-rain', Record<VideoOrientation, { path: Track; fov: number }>> = {
  'surat-street': {
    landscape: { path: track([0.9, 1.68, 10.6], [-2.15, 2.25, -5.9], [-0.05, 1.56, -2.6], [-2.65, 2.05, -19.1]), fov: 38 },
    portrait: { path: track([0.7, 1.68, 10.6], [-2.15, 1.75, -5.9], [0.1, 1.56, -2.6], [-2.65, 1.6, -19.1]), fov: 48 },
  },
  'surat-wet-rain': {
    landscape: { path: track([1.5, 1.5, 9.8], [-1.4, 1.6, -12], [0.4, 1.45, -1.8], [-1.6, 1.45, -22]), fov: lensMmToFovDeg(35) },
    portrait: { path: track([1.1, 1.62, 10.4], [-1.3, 1.15, -8], [0.3, 1.5, -1.8], [-1.5, 1.1, -20]), fov: lensMmToFovDeg(35, true) },
  },
};
/** The street has three lights so far; each mood takes the nearest one. The config check refuses the moods that are not here. */
const STREET_LIGHT: Partial<Record<StageLightingMood, SuratMood>> & Record<(typeof STREET_MOODS)[number], SuratMood> = { day: 'afternoon', dawn: 'golden-hour', golden: 'golden-hour', dusk: 'golden-hour', 'rain-overcast': 'overcast-rain' };

interface SceneProps { stage: MasterStage; config: StudioConfig; locale: VideoLocale; orientation: VideoOrientation }

/** One stage's picture. Its clock starts with the stage, so stages can be moved, repeated or dropped freely. */
const StageScene: React.FC<SceneProps> = ({ stage, config, locale, orientation }) => {
  const frame = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig(), portrait = orientation === 'portrait', type = stage.sceneType;
  // The Hindi boards already carry Gujarati, so both Indian films use them.
  const signs = locale === 'en' ? 'en' : 'hi';
  const boards = useMemo(() => boardsFromConfig(config.branding.signboards, stage.signboardOverrides), [config, stage]);
  const trim = stage.trimStartSec ?? 0, seconds = frame / fps, durationSec = durationInFrames / fps, time = trim + seconds, progress = frame / Math.max(1, durationInFrames - 1);
  const Preset = stage.cameraPreset ? STAGE_CAMERAS[stage.cameraPreset] : undefined;
  const camera = (own: React.ReactNode) => (Preset ? <Preset preset={stage.cameraPreset!} sceneType={type} time={seconds} durationSec={durationSec} progress={progress} orientation={orientation} focalLengthMm={stage.focalLengthMm} /> : own);
  const chapters = useMemo(() => Object.entries(config.branding.stageTitles), [config]);
  const quiet = useMemo((): StudioConfig => ({ ...config, endCard: { ...config.endCard, enabled: false }, branding: { ...config.branding, header: { enabled: false }, hook: { ...config.branding.hook, enabled: false } }, locales: { en: { captions: [] }, hi: { captions: [] }, gu: { captions: [] } },
    // Card scenes show the film's own chapters, in its language, when there are any.
    scenes: chapters.length ? chapters.map(([id, t], i) => ({ ...config.scenes[i % config.scenes.length], id, tag: localize(t.tag, locale), title: localize(t.title, locale), metric: localize(t.metric, locale), detail: localize(t.detail, locale), accent: config.branding.colors.accentPrimary })) : config.scenes }), [config, locale, chapters]);

  if (type === 'life-stage-01') {
    // Always at walking speed. In a longer stage the camera creeps on towards the doors; a shorter one ends sooner.
    return <CinemaCanvas fov={lensMmToFovDeg(35, portrait)} models={HOSPITAL_MODELS}>{camera(<HospitalCamera time={time} portrait={portrait} durationSec={trim + durationSec} focalLengthMm={stage.focalLengthMm} />)}<SignBoards.Provider value={boards}><Stage01Hospital time={time} locale={signs} /></SignBoards.Provider></CinemaCanvas>;
  }
  const life = LIFE_SHOTS[type];
  if (life) {
    const lens = stage.focalLengthMm ?? (portrait ? life.portraitLensMm : LIFE_STAGES[Number(type.slice(-1)) - 1].lensMm);
    return <CinemaCanvas fov={lensMmToFovDeg(lens, portrait)}>{camera(<CinemaSplineCamera progress={progress} time={seconds} keyframes={life[orientation]} />)}<life.Scene time={time} /></CinemaCanvas>;
  }
  if (type === 'surat-street' || type === 'surat-wet-rain') {
    const wet = type === 'surat-wet-rain', shot = STREET[type][orientation], mood = stage.lightingMood && STREET_LIGHT[stage.lightingMood];
    return (
      <CinemaCanvas fov={stage.focalLengthMm ? lensMmToFovDeg(stage.focalLengthMm, portrait) : shot.fov} models={STREET_MODELS}>
        {camera(<CinemaSplineCamera progress={progress} time={seconds} keyframes={shot.path} />)}
        <SignBoards.Provider value={boards}><SuratEnvironment time={time} locale={signs} mood={mood} {...(wet ? { isWet: true, wetness: 0.78, rainIntensity: 0.65 } : {})} /></SignBoards.Provider>
      </CinemaCanvas>
    );
  }
  if (type === 'wrapper-3d') return <WrapperScene3D orientation={orientation} locale={locale} config={quiet} />;
  if (type === 'props-showcase') return <PropsShowcase3D orientation={orientation} locale={locale} config={quiet} />;
  if (type === 'diagnostic-2d') return <DiagnosticTimeline2D orientation={orientation} locale={locale} config={quiet} />;
  if (type === 'blender-plate' && stage.platePath) {
    const fill: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
    if (isPlateSequence(stage.platePath)) return <Img src={staticFile(platePicture(stage.platePath, 1 + Math.min(frame, Math.round(stage.durationSec * fps) - 1) + Math.round(trim * fps)))} style={fill} />;
    return <OffthreadVideo src={staticFile(stage.platePath)} trimBefore={Math.round(trim * fps)} muted style={fill} />;
  }
  if (type === 'banner-interstitial') {
    const image = stage.imagePath || config.branding.bannerImagePath, { bgPrimary, bgSecondary } = config.branding.colors;
    return <AbsoluteFill style={{ background: `linear-gradient(170deg, ${bgPrimary}, ${bgSecondary})`, overflow: 'hidden' }}>{image && <Img src={assetSrc(image)} style={{ width: '100%', height: '100%', objectFit: config.branding.bannerFit ?? 'cover', transform: `scale(${1 + 0.05 * progress * progress * (3 - 2 * progress)})` }} />}</AbsoluteFill>;
  }
  if (type === 'end-card') return <SignatureEndCard config={{ ...config, branding: { ...config.branding, endCard: { ...config.branding.endCard, enabled: true } } }} orientation={orientation} locale={locale} />;
  return null;
};

// ---- Transitions -----------------------------------------------------------------------------------

/** How a scene looks while a change passes over it. `into` is true for the scene that is arriving. */
const stageStyle = (type: StageTransitionConfig['type'], p: number, into: boolean, portrait: boolean): React.CSSProperties => {
  if (type === 'crossfade') return into ? { opacity: interpolate(p, [0, 1], [0, 1], { ...clamp, easing: (x) => x * x * (3 - 2 * x) }) } : {};
  if (type === 'luminance-wipe' && into) {
    const edge = interpolate(p, [0, 1], [-30, 130], clamp), mask = `linear-gradient(${portrait ? 172 : 98}deg, #000 ${edge - 30}%, transparent ${edge}%)`;
    return p >= 1 ? {} : { maskImage: mask, WebkitMaskImage: mask };
  }
  if (type === 'whip-blur') {
    // Fast at the cut, still at both ends. Scaled up a little so the moving picture never shows its edge.
    const speed = Math.min(1, Math.max(0, 2 * (into ? 1 - p : p))) ** 2;
    return speed > 0 ? { transform: `translateX(${(into ? 7 : -7) * speed}%) scale(${1 + 0.15 * speed})`, filter: `url(#whip-${Math.round(speed * 12)})` } : {};
  }
  return {};
};

const PlainSheet: React.FC<TransitionOverlayProps> = ({ progress: p, orientation }) => {
  // Comes up from below, covers the cut, goes on over the top.
  const ease = (x: number) => x * x * (3 - 2 * x), y = p < 0.42 ? 104 * (1 - ease(p / 0.42)) : p > 0.58 ? -104 * ease((p - 0.58) / 0.42) : 0;
  return <AbsoluteFill style={{ transform: `translateY(${y}%)`, background: `linear-gradient(${orientation === 'portrait' ? 176 : 172}deg, #E3E0D2, #D5D1C0)`, boxShadow: '0 0 90px rgba(0, 0, 0, 0.45)' }} />;
};

const Change: React.FC<Omit<TransitionOverlayProps, 'progress' | 'frame' | 'durationInFrames'> & { type: StageTransitionConfig['type']; frames: number; skipped: number }> = ({ type, frames, skipped, ...rest }) => {
  const frame = useCurrentFrame() + skipped, progress = frame / Math.max(1, frames - 1);
  if (type === 'dip-to-black') return <AbsoluteFill style={{ background: '#000', opacity: Math.min(1, 1.12 * (1 - Math.abs(progress * 2 - 1))) }} />;
  if (type !== 'paper') return null;
  const Paper = PAPER_TRANSITIONS[rest.paper ?? 'default'] ?? PAPER_TRANSITIONS.default ?? PlainSheet;
  return <Paper progress={progress} frame={frame} durationInFrames={frames} {...rest} />;
};

/** Sideways blur only, in steps, for the whip. */
const WhipFilters: React.FC = () => <svg width={0} height={0} style={{ position: 'absolute' }}>{Array.from({ length: 12 }, (_, i) => <filter key={i} id={`whip-${i + 1}`} x="-10%" width="120%" y="0" height="100%"><feGaussianBlur stdDeviation={`${(i + 1) * 7} 0`} /></filter>)}</svg>;

const MovingStage: React.FC<SceneProps & { timed: TimedStage; next?: TimedStage }> = ({ timed, next, ...scene }) => {
  const at = useCurrentFrame() + timed.from, portrait = scene.orientation === 'portrait';
  const part = (t: TimedStage['transition']) => (at - t.from) / Math.max(1, t.frames - (isBlend(t.type) ? 0 : 1));
  const arriving = timed.transition.frames > 0 && at < timed.transition.from + timed.transition.frames, leaving = next && next.transition.frames > 0 && at >= next.transition.from;
  const style = arriving ? stageStyle(timed.transition.type, part(timed.transition), true, portrait) : leaving ? stageStyle(next.transition.type, part(next.transition), false, portrait) : {};
  return <AbsoluteFill style={style}><StageScene {...scene} /></AbsoluteFill>;
};

// ---- Sound -----------------------------------------------------------------------------------------

const gain = (db: number) => 10 ** (db / 20);
/**
 * Each scene's own mix, where in that file the scene starts and how long it is, and the bed that carries on after it:
 * the place alone, without steps, doors or vehicles. Both come from scripts/audio/build_all.sh.
 * The bed rises over `riseSec` from `bedFromSec` while the mix fades. The hospital's waits for the held silence to end.
 */
interface StageMix { mix: SceneMix; startSec: number; lengthSec: number; bed: string; bedFromSec: number; riseSec: number }
const stageMix = (stage: MasterStage, orientation: VideoOrientation): StageMix | null => {
  const type = stage.sceneType, whole = (mix: SceneMix, lengthSec: number): StageMix => ({ mix, startSec: 0, lengthSec, bed: mix, bedFromSec: lengthSec - 1, riseSec: 1 });
  if (type === 'life-stage-01') return { ...whole('hospital', 12), bedFromSec: 11.6, riseSec: 2.4 };
  if (type === 'life-stage-08') return whole('old-age', 8);
  if (type === 'surat-wet-rain') return whole('street-rain', 10);
  if (type === 'surat-street') return whole(orientation === 'portrait' ? 'street-portrait' : 'street', 12);
  const n = LIFE_SHOTS[type] ? Number(type.slice(-1)) - 1 : 0;
  if (!n) return null;
  // The last half second of a scene in the long mix already holds the next one.
  // In a film the boy of stage 3 stops walking at 6.1 s (LifeStages02To08.tsx); in the long mix his steps go on.
  const lengthSec = n === 2 ? 6.6 : LIFE_STAGES[n].durationSec - 0.5;
  return { ...whole('a-life-in-motion', lengthSec), startSec: LIFE_STAGES.slice(0, n).reduce((s, x) => s + x.durationSec, 0), bed: LIFE_STAGES[n].id };
};
/** Length of every bed file (BED_SEC in scripts/audio/render_beds.py) and the overlap of two copies. */
const BED_SEC = 24, BED_FADE_SEC = 1;
/** Up and down again with equal power, so two copies that overlap are as loud as one. */
const swell = (f: number, frames: number, up: number, down: number) => Math.sin((Math.PI / 2) * Math.max(0, Math.min(1, f / Math.max(1, up), (frames - f) / Math.max(1, down))));
/** One stage's sound: its mix, then as many copies of its bed as it takes to reach the end. Frames from the start of the stage. */
export const stageSound = (stage: MasterStage, orientation: VideoOrientation, frames: number, fps: number): Array<{ file: string; from: number; frames: number; skip: number; up: number; down: number }> => {
  const m = stageMix(stage, orientation), f = (sec: number) => Math.round(sec * fps), end = Math.min(f(0.5), Math.floor(frames / 3));
  if (!m) return [];
  const trim = stage.trimStartSec ?? 0, left = f(m.lengthSec - trim), parts = [];
  if (left > 1) parts.push({ file: `audio/${m.mix}.m4a`, from: 0, frames: Math.min(frames, left), skip: f(m.startSec + trim), up: Math.min(15, Math.floor(frames / 3)), down: left < frames ? Math.min(left, f(1)) : end });
  if (left >= frames) return parts;
  const fade = f(BED_FADE_SEC);
  for (let at = Math.max(0, f(m.bedFromSec - trim)), first = true; at < frames; at += f(BED_SEC) - fade, first = false) {
    const long = Math.min(f(BED_SEC), frames - at), closing = at + long >= frames;
    parts.push({ file: `audio/beds/${m.bed}.m4a`, from: at, frames: long, skip: 0, up: first ? f(m.riseSec) : fade, down: closing ? end : fade });
    if (closing) break;
  }
  return parts;
};

const MasterSound: React.FC<{ config: StudioConfig; locale: VideoLocale; orientation: VideoOrientation; timeline: Timeline }> = ({ config, locale, orientation, timeline }) => {
  const { fps } = useVideoConfig(), a = config.audioTracks, present = useMemo(() => new Set(getStaticFiles().map((f) => f.name)), []);
  if (a.mode === 'mute') return null;
  const vo = a.mode === 'sfx-plus-vo' ? localize(a.voPath, locale) : '', speech = config.locales[locale].captions;
  /** Everything but the voice steps back while someone speaks, with a quarter second on both sides. */
  const duck = (frame: number) => {
    if (!vo) return 1;
    const t = frame / fps, inside = speech.length ? Math.max(0, ...speech.map((l) => Math.min((t - l.startSec) / 0.25 + 1, (l.endSec - t) / 0.25 + 1, 1))) : 1;
    return gain(a.voSidechainDuckDb * inside);
  };
  const bed = (path: string, db: number, ducks = true) => (path ? <Html5Audio key={path} src={staticFile(path)} volume={(f) => gain(db) * (ducks ? duck(f) : 1)} /> : null);
  return (
    <>
      {bed(a.sfxBedPath, a.sfxGainDb)}{bed(a.tensionStemPath, a.tensionGainDb)}{bed(a.musicBedPath, a.musicGainDb)}{bed(vo, a.voGainDb, false)}
      {!a.sfxBedPath && timeline.stages.flatMap((s) => stageSound(s.stage, orientation, s.until - s.from, fps).filter((p) => present.has(p.file)).map((p) => (
        <Sequence key={`${s.stage.id}-${p.from}`} from={s.from + p.from} durationInFrames={p.frames} layout="none">
          <Html5Audio src={staticFile(p.file)} trimBefore={p.skip} volume={(f) => gain(a.sfxGainDb) * duck(f + s.from + p.from) * swell(f, p.frames, p.up, p.down)} />
        </Sequence>
      )))}
      {timeline.stages.flatMap((s) => (s.stage.sfxCues ?? []).map((q, i) => {
        const file = sfxFiles(q.sfxId).find((f) => present.has(f)), from = s.from + Math.round(q.offsetSec * fps);
        return file ? <Sequence key={`${s.stage.id}-${i}`} from={from} layout="none"><Html5Audio src={staticFile(file)} volume={(f) => gain(q.gainDb + (q.bus === 'tension' ? a.tensionGainDb : a.sfxGainDb)) * duck(f + from)} /></Sequence> : null;
      }))}
      {timeline.stages.flatMap((s, i) => {
        const t = s.transition, durationSec = t.frames / fps;
        if (t.type !== 'paper' || !t.frames) return [];
        // On the first stage half of the move lies before the film, for the sound as for the picture.
        return transitionCues(paperTransitionForStage(i, 'hi', durationSec, { stageId: s.stage.id, kind: t.paper }), t.from / fps, fps).filter((q) => q.frame >= 0).map((q, k) => {
          const file = sfxFiles(q.id).find((f) => present.has(f));
          return file ? <Sequence key={`paper-${s.stage.id}-${k}`} from={q.frame} durationInFrames={q.durationSec ? Math.max(1, Math.round(q.durationSec * fps)) : undefined} layout="none"><Html5Audio src={staticFile(file)} volume={(f) => gain(q.gainDb + a.sfxGainDb) * duck(f + q.frame)} /></Sequence> : null;
        });
      })}
    </>
  );
};

// ---- Text over the picture -------------------------------------------------------------------------

/** Name of the chapter, low in the safe area, for the first seconds of a stage. */
const StageCaption: React.FC<{ config: StudioConfig; orientation: VideoOrientation; locale: VideoLocale; title: { tag: LocalizedString; title: LocalizedString; metric: LocalizedString; detail: LocalizedString }; from: number; to: number; lift: number }> = ({ config, orientation, locale, title, from, to, lift }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), o = useOverlay(config, orientation, locale), tag = o.t(title.tag), name = o.t(title.title), metric = o.t(title.metric), detail = o.t(title.detail);
  if (!o.ready || frame < from || frame >= to || !(tag || name || metric || detail)) return null;
  const show = (late: number) => rise(frame, from + late * fps, from + (late + 0.7) * fps) * interpolate(frame, [to - 0.4 * fps, to], [1, 0], clamp);
  return (
    <div style={{ position: 'absolute', zIndex: 34, left: o.safe.leftPx, right: o.safe.rightPx, bottom: o.safe.bottomPx + lift, padding: '0 6px', color: o.colors.textPrimary, textShadow: FILM_SHADOW, fontFamily: o.sans, pointerEvents: 'none' }}>
      {tag && <div style={{ fontSize: o.portrait ? 30 : 25, fontWeight: 600, color: o.colors.accentPrimary, lineHeight: o.leading(1.3), opacity: show(0) }}>{tag}</div>}
      {name && <div style={{ fontFamily: o.serif, fontSize: o.portrait ? 72 : 62, fontWeight: 600, letterSpacing: locale === 'en' ? '-0.012em' : 0, lineHeight: locale === 'en' ? 1.14 : 1.45, textWrap: 'balance', opacity: show(0) }}>{whole(name)}</div>}
      {(detail || metric) && <div style={{ fontSize: o.portrait ? 36 : 30, fontWeight: 450, lineHeight: o.leading(1.4), marginTop: 6, textWrap: 'balance', opacity: show(0.2) }}>{metric && <span style={{ fontWeight: 650, color: o.colors.accentPrimary, marginRight: detail ? '0.6em' : 0 }}>{metric}</span>}{detail}</div>}
    </div>
  );
};

/** Follows an on/off choice through the film: off just before a stage without it, on again just after one. */
const followFlag = (timeline: Timeline, frame: number, on: (s: TimedStage) => boolean) => {
  const i = Math.max(0, timeline.stages.findIndex((s) => frame < s.end)), s = timeline.stages[i], before = timeline.stages[i - 1], next = timeline.stages[i + 1];
  if (!on(s)) return 0;
  return (before && !on(before) ? interpolate(frame, [s.from, s.from + 12], [0, 1], clamp) : 1) * (next && !on(next) ? interpolate(frame, [s.end - 10, s.end], [1, 0], clamp) : 1);
};
/** The brand line steps aside while a sheet of paper fills the picture. */
const besidePaper = (timeline: Timeline, frame: number) => Math.min(1, ...timeline.stages.filter((s) => s.transition.type === 'paper').map(({ transition: t }) => interpolate((frame - t.from) / Math.max(1, t.frames), [0, 0.18, 0.82, 1], [1, 0, 0, 1], clamp)));

const TITLE_SEC = 5;

/** The whole film: a list of stages from one JSON file, any number of them, in either shape and language. */
export const MasterComposition: React.FC<MasterProps> = ({ orientation, locale, showSafeAreaGuides, config: input }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), config = input as StudioConfig;
  const timeline = useMemo(() => masterTimeline(config), [config]), { stages, totalFrames } = timeline, b = config.branding, colors = b.colors;
  const endStage = stages.some((s) => s.stage.sceneType === 'end-card');
  const endFrom = b.endCard.enabled && !endStage ? totalFrames - Math.round(b.endCard.durationSec * fps) : totalFrames;
  const captions = config.locales[locale].captions, second = frame / fps;
  const flag = (pick: (o: NonNullable<MasterStage['overlay']>) => boolean) => (s: TimedStage) => s.stage.sceneType !== 'end-card' && pick(s.stage.overlay ?? {});
  const closing = endFrom === totalFrames ? 1 : 1 - rise(frame, endFrom - 6, endFrom + 9);
  // An empty header must not leave its shade behind either.
  const hasBrandLine = b.header.enabled && !!(b.logoImagePath || b.logoFallbackText || localize(b.title, locale) || localize(b.subtitle, locale) || localize(b.badgeText, locale));
  const captionsOn = followFlag(timeline, frame, flag((o) => o.showCaptions !== false)) * closing;
  const hookOn = b.hook.enabled && !!stages[0] && flag((o) => o.showHook !== false)(stages[0]), hookEnd = Math.round(b.hook.durationSec * fps);
  // The brand line waits for the hook: the opening shot often has a lit sign in the same place. "showHeader": false on a stage hides it there.
  const header = followFlag(timeline, frame, flag((o) => o.showHeader !== false)) * besidePaper(timeline, frame) * closing * (hasBrandLine ? 1 : 0) * (hookOn ? interpolate(frame, [hookEnd, hookEnd + Math.round(0.4 * fps)], [0, 1], clamp) : 1);
  // A chapter title waits for the hook and for the change of scene to finish.
  const titles = stages.flatMap((s, i) => {
    const o = s.stage.overlay, t = o?.showStageBadge && o.stageTitleKey ? b.stageTitles[o.stageTitleKey] : undefined;
    const from = Math.max(s.from + Math.round(fps * 0.4), s.transition.from + s.transition.frames, i === 0 && hookOn ? hookEnd + 6 : 0), next = stages[i + 1], to = Math.min(from + TITLE_SEC * fps, next ? Math.min(s.end, next.transition.from) : s.end, endFrom);
    return t && to - from > fps ? [{ key: s.stage.id, t, from, to, lift: s.stage.overlay?.showCaptions !== false && captions.some((c) => c.startSec * fps < to && c.endSec * fps > from) ? (orientation === 'portrait' ? 246 : 184) : 0 }] : [];
  });
  const titleDark = titles.reduce((m, x) => Math.max(m, interpolate(frame, [x.from - 8, x.from + 12, x.to - 12, x.to + 4], [0, 1, 1, 0], clamp)), 0);
  const hookDark = hookOn ? interpolate(frame, [hookEnd - 12, hookEnd + 4], [1, 0], clamp) : 0;
  const speaking = captions.some((c) => second >= c.startSec && second < c.endSec);
  return (
    <PaperForms.Provider value={formsFromConfig(config.paperForms)}>
    <AbsoluteFill style={{ backgroundColor: colors.bgSecondary }}>
      <WhipFilters />
      <AbsoluteFill style={{ zIndex: 10, overflow: 'hidden', isolation: 'isolate' }}>
        {stages.map((s, i) => {
          // Nothing is drawn under the end card once it is opaque.
          const until = Math.min(s.until, endFrom + Math.round(0.5 * fps) + 1);
          return until > s.from && <Sequence key={s.stage.id} name={s.stage.id} from={s.from} durationInFrames={until - s.from}><MovingStage timed={s} next={stages[i + 1]} stage={s.stage} config={config} locale={locale} orientation={orientation} /></Sequence>;
        })}
        {stages.map((s, i) => {
          const t = s.transition, start = Math.max(0, t.from);
          return t.frames > 0 && !isBlend(t.type) && <Sequence key={`into-${s.stage.id}`} from={start} durationInFrames={t.from + t.frames - start}><Change type={t.type} paper={t.paper} frames={t.frames} skipped={start - t.from} from={stages[i - 1]?.stage ?? null} to={s.stage} index={i} config={config} locale={locale} orientation={orientation} /></Sequence>;
        })}
      </AbsoluteFill>
      <ReadabilityScrim color={colors.bgSecondary} orientation={orientation} top={header} bottom={Math.max(hookDark, titleDark) * closing} />
      {hookOn && <FourthWallHook config={config} orientation={orientation} locale={locale} captions={flag((o) => o.showCaptions !== false)(stages[0])} />}
      {titles.map((x) => <StageCaption key={x.key} config={config} orientation={orientation} locale={locale} title={x.t} from={x.from} to={x.to} lift={x.lift} />)}
      {header > 0 && <AbsoluteFill style={{ zIndex: 35, opacity: header, pointerEvents: 'none' }}><ModularHeader config={config} orientation={orientation} locale={locale} /></AbsoluteFill>}
      {captionsOn > 0 && speaking && <AbsoluteFill style={{ zIndex: 36, opacity: captionsOn, pointerEvents: 'none' }}><SubtitleOverlay captions={captions} orientation={orientation} accentColor={colors.captionActiveWord} safeArea={config.safeArea[orientation]} colors={colors} fonts={b.fonts} /></AbsoluteFill>}
      {endFrom < totalFrames && <Sequence from={endFrom} durationInFrames={totalFrames - endFrom} style={{ zIndex: 38 }}><SignatureEndCard config={config} orientation={orientation} locale={locale} /></Sequence>}
      <MasterSound config={config} locale={locale} orientation={orientation} timeline={timeline} />
      {showSafeAreaGuides && <SafeAreaGuidesOverlay safeArea={config.safeArea[orientation]} orientation={orientation} />}
    </AbsoluteFill>
    </PaperForms.Provider>
  );
};

// ---- Length and checks before the first frame ------------------------------------------------------

const masterTimeline = (c: StudioConfig): Timeline => {
  const { stages } = c.masterTimeline;
  return buildTimeline(stages.length ? stages : defaultPlaylist(c.timing.productionTargetSec), c.timing.fps);
};

declare const require: { context(dir: string, deep: boolean, filter: RegExp): { (id: string): StudioConfigInput; keys(): string[] } };
/** Films only: files called studio.config.json or *.client.json, and everything in the private config/client/. */
const readConfig = (path: string): StudioConfigInput => {
  const files = require.context('../../config', true, /^\.\/(?:(?:studio\.config|[^/]+\.client)\.json|client\/.+\.json)$/), id = `./${path.replace(/^\.?\/?(?:config\/)?/, '')}`;
  if (!files.keys().includes(id)) throw new Error(`configPath = "${path}": no such film config. Found: ${files.keys().map((k) => k.replace('./', 'config/')).join(', ')}. Client files belong in config/client/.`);
  return files(id);
};

export const calculateMasterMetadata: CalculateMetadataFunction<MasterProps> = async ({ props, abortSignal }) => {
  const files = new Set(getStaticFiles().map((f) => f.name));
  const config = validateStudioConfig(props.config ?? readConfig(props.configPath), { locale: props.locale, strictAssets: true, fileExists: (p) => files.has(p), cameraPresets: CAMERA_PRESET_IDS });
  for (const s of config.masterTimeline.stages) boardsFromConfig(config.branding.signboards, s.signboardOverrides);
  // Reading the start of a sound file is enough to know its sample rate.
  await Promise.all(audioPaths(config, props.locale).map(async (p) => assertSampleRate(p, await (await fetch(staticFile(p), { headers: { Range: 'bytes=0-65535' }, signal: abortSignal })).arrayBuffer())));
  const durationInFrames = masterTimeline(config).totalFrames;
  if (props.showSafeAreaGuides) console.warn('SAFE AREA GUIDES ARE ON. This film is for checking only; do not deliver it.');
  return { durationInFrames, fps: config.timing.fps, ...FRAME_SIZE[props.orientation], props: { ...props, config } };
};
