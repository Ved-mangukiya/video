import type { MasterStage, StageTransitionConfig } from '../types';

/** These show two pictures at once. The others hide the change behind something, so one scene is enough. */
const BLENDS: ReadonlyArray<StageTransitionConfig['type']> = ['crossfade', 'luminance-wipe'];
export const isBlend = (t: StageTransitionConfig['type']) => BLENDS.includes(t);

export interface TimedStage {
  stage: MasterStage;
  /** First frame, and the frame after the last one that belongs to this stage. */
  from: number;
  end: number;
  /** The scene stays mounted until here, under the next stage's blend. */
  until: number;
  transition: { type: StageTransitionConfig['type']; paper?: string; from: number; frames: number };
}
export interface Timeline { stages: TimedStage[]; totalFrames: number }

/** Playlist for a config without stages: the eight life stages, sharing the target length. */
export const defaultPlaylist = (totalSec: number): MasterStage[] => {
  const opening = Math.min(12, totalSec / 8), rest = (totalSec - opening) / 7;
  return Array.from({ length: 8 }, (_, i) => ({ id: `life-stage-0${i + 1}`, sceneType: `life-stage-0${i + 1}` as MasterStage['sceneType'], durationSec: i ? rest : opening }));
};

export const enabledStages = (stages: MasterStage[]) =>
  stages.map((stage, i) => ({ stage, key: stage.order ?? i, i })).filter(({ stage }) => stage.enabled !== false).sort((a, b) => a.key - b.key || a.i - b.i).map(({ stage }) => stage);

/**
 * Frame numbers come from the running total in seconds, so rounding never adds up: the film is always
 * exactly round(total seconds * fps) long, whatever the number of stages.
 */
export const buildTimeline = (stages: MasterStage[], fps: number): Timeline => {
  let sec = 0;
  const frame = (s: number) => Math.round(s * fps + 1e-6);
  const timed = enabledStages(stages).map((stage): TimedStage => {
    const t = stage.transition ?? { type: 'cut' as const, durationSec: 0 };
    if (t.overlap) sec -= t.durationSec;
    const from = frame(sec);
    sec += stage.durationSec;
    const end = frame(sec), frames = t.type === 'cut' ? 0 : Math.max(2, frame(t.durationSec));
    // A blend starts with the stage. A covered change is centred on the cut.
    return { stage, from, end, until: end, transition: { type: t.type, paper: t.paper, frames, from: isBlend(t.type) ? from : from - Math.floor(frames / 2) } };
  });
  timed.forEach((s, i) => { const next = timed[i + 1]; if (next && isBlend(next.transition.type)) s.until = Math.max(s.end, next.from + next.transition.frames); });
  return { stages: timed, totalFrames: timed.at(-1)?.end ?? 0 };
};
