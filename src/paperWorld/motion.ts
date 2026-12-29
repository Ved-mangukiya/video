import { cell, noise } from '../world/noise';

/** Paper, ribbon, stamp and pen moves. Every one is a pure function: same numbers in, same shape out. */
export type V3 = [number, number, number];
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** 0..1 while `v` runs from a to b. */
export const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
export const easeOut = (t: number, k = 3) => 1 - Math.pow(1 - clamp(t), k);
export const easeIn = (t: number, k = 3) => Math.pow(clamp(t), k);
/** Goes past the end by a little and comes back. */
export const settle = (t: number, over = 1.4) => { const q = clamp(t) - 1; return 1 + q * q * ((over + 1) * q + over); };
/** A sheet dropping in: picks up speed for a third of the way, then the air brakes it to a stop. */
export const arrival = (t: number) => 1 - Math.pow(1 - Math.pow(clamp(t), 1.35), 2);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface CurlPose { /** Unit direction the page rolls towards, in the sheet. */ dir: [number, number]; /** Where the page leaves the table, in metres along `dir`. */ front: number; radius: number }
/** Progress 0 flat .. 1 fully rolled off a `w` x `h` sheet. `angle` 0 rolls from the right edge to the left. */
export const curlPose = (progress: number, w: number, h: number, angle = 0.5, radius = 0.022): CurlPose => {
  const d: [number, number] = [Math.cos(angle), -Math.sin(angle)], reach = (Math.abs(d[0]) * w + Math.abs(d[1]) * h) / 2;
  return { dir: d, front: lerp(reach * 1.02, -reach * 1.12, clamp(progress)), radius: radius * (1 + 0.7 * clamp(progress)) };
};
/** Wraps a point of the flat sheet around the roll. The roll opens a little with every turn, like real paper. */
export const pageCurl = (x: number, y: number, { dir: [dx, dy], front, radius }: CurlPose): V3 => {
  const over = x * dx + y * dy - front;
  if (over <= 0) return [x, y, 0.00001 * over];
  const turn = over / radius, R = radius * (1 + 0.05 * turn), side = turn < Math.PI ? R * Math.sin(turn) : -(over - Math.PI * radius) * 0.985, up = turn < Math.PI ? R * (1 - Math.cos(turn)) : 2 * R + 0.05 * (over - Math.PI * radius), move = side - over;
  return [x + dx * move, y + dy * move, up];
};

/** Docket cover angle in radians: slow to break the seam, then a heavy swing that keeps gathering speed. */
export const folderOpen = (t: number, wide = 1.3) => wide * Math.pow(clamp(t), 1.45);

export interface RibbonPose { /** Loop size, 1 tied .. 0 gone. */ loop: number; /** Tail length. */ tail: number; /** How far the two free halves have slid off, 0..1. */ slide: number; knot: number }
/** 0 tied in a bow .. 1 lying loose at both sides. Play it backwards to tie. */
export const ribbonUntie = (t: number): RibbonPose => ({ loop: 1 - smooth(span(t, 0.08, 0.5)), tail: lerp(1, 1.9, smooth(span(t, 0, 0.45))), knot: 1 - smooth(span(t, 0.42, 0.6)), slide: smooth(span(t, 0.52, 1)) });

/** The same bow made instead of undone: 0 loose ends .. 1 tied. */
export const ribbonTie = (t: number): RibbonPose => ribbonUntie(1 - clamp(t));
/** Putting a docket away: the cover comes down first, then the ribbon is tied over it. 0 lying open .. 1 shut and tied. */
export const DOCKET_CLOSE = { shut: 0.42, tie: 0.48 } as const;
export const docketClose = (t: number): { open: number; ribbon: RibbonPose } => ({ open: 2.95 * (1 - smooth(span(t, 0, DOCKET_CLOSE.shut))), ribbon: ribbonTie(span(t, DOCKET_CLOSE.tie, 1)) });

/** Steel drawer pulled by hand: sticks for a moment, runs, knocks on its stop. 0 shut .. 1 out. `since` in seconds from its sound. */
export const DRAWER_SEC = 0.95;
export const drawerSlide = (since: number) => { const t = clamp(since / DRAWER_SEC), run = smooth(span(t, 0.06, 0.86)), knock = span(t, 0.86, 1); return 0.035 * smooth(span(t, 0, 0.06)) * (1 - run) + run - 0.018 * Math.sin(knock * Math.PI) * (1 - knock); };

export const STAMP = { liftSec: 0.55, hangSec: 0.72, impactSec: 0.88, holdSec: 0.1 } as const;
export interface StampPose {
  /** Die height over the paper, and sideways travel, in metres. */
  y: number; x: number; tilt: number;
  /** Rubber pressed flat, 0..1. */
  squash: number;
  inked: boolean;
  /** 0 fresh .. 1 dry; roughness follows it from 0.15 to 0.85. */
  dry: number; roughness: number;
  /** Seconds since the blow, for dust and shake; negative before it. */
  since: number; shake: number;
}
/** One blow: lift from the pad, hang, fall in under a fifth of a second, bite, spring back. */
export const stampStrike = (frame: number, fps: number, o: { drySec?: number; height?: number } = {}): StampPose => {
  const { drySec = 5, height = 0.11 } = o, t = frame / fps, { liftSec, hangSec, impactSec, holdSec } = STAMP, since = t - impactSec;
  const up = easeOut(t / liftSec) * height + 0.004 * Math.sin(span(t, liftSec, hangSec) * Math.PI), fall = easeIn(span(t, hangSec, impactSec), 2.6), rise = Math.max(0, since - holdSec);
  // Damped spring back to a resting height above the mark.
  const spring = 1 - Math.exp(-6.2 * rise) * (Math.cos(13 * rise) + 0.42 * Math.sin(13 * rise)), dry = smooth(span(since, 0.25, drySec));
  return {
    y: since < 0 ? up * (1 - fall) : 0.075 * spring, x: since < 0 ? 0.09 * (1 - easeOut(t / hangSec, 2)) : 0.05 * smooth(span(rise, 0.1, 1.1)), tilt: since < 0 ? 0.34 * Math.sin(clamp(t / impactSec) * Math.PI) : 0.2 * smooth(span(rise, 0, 0.7)) * spring,
    squash: since < 0 ? 0 : 1 - smooth(span(rise, 0, 0.05)), inked: since >= 0, dry, roughness: lerp(0.15, 0.85, dry), since,
    shake: since < 0 ? 0 : 0.0011 * Math.exp(-15 * since) * Math.cos(since * 78),
  };
};
/** Dust thrown out by the blow: place in metres and strength 0..1. */
export const dustPuff = (i: number, since: number, r0 = 0.02): { at: V3; size: number; alpha: number } => {
  const a = i * 2.39996 + cell(i, 3, 4), k = 0.35 + 0.65 * cell(i, 7, 2), go = 1 - Math.exp(-5.5 * Math.max(0, since)), r = r0 + 0.048 * k * go;
  return { at: [Math.cos(a) * r, 0.002 + (0.006 + 0.016 * cell(i, 9, 1)) * go * (1 + 0.4 * since), Math.sin(a) * r], size: 0.006 + 0.022 * go * k, alpha: since < 0 ? 0 : 0.6 * k * Math.exp(-3.4 * since) * Math.min(1, since * 70) };
};

/** Pen travel along a stroke: quick on the straights, slow in the turns. */
export const penStroke = (t: number, points: ReadonlyArray<readonly [number, number, number]>) => {
  const w = points.map((p, i) => (i ? 0.35 * Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) + 0.65 / points.length : 0)), all = w.reduce((a, b) => a + b, 0); let want = smooth(clamp(t)) * 0.35 * all + clamp(t) * 0.65 * all, i = 1;
  while (i < points.length - 1 && want > w[i]) want -= w[i++];
  const k = clamp(want / (w[i] || 1)), a = points[i - 1], b = points[i];
  return { count: i, tip: [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)] as V3, down: t > 0 && t < 1 };
};

/** Tired tube: mostly steady, with short dips. 0..1. */
export const tubeFlicker = (time: number) => 1 - 0.05 * noise(time * 9, 2, 8) - (cell(Math.floor(time * 11), 4, 6) > 0.93 ? 0.4 : 0);
