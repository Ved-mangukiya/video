import { hashFloat01 } from '../../surat/world/deterministicRng';

/** Ceiling fixtures of the hospital, front to back (metres along z). Only number 2 has a tired ballast. */
export const TUBE_FIXTURES_Z = [-5.5, -10.5, -15.5, -20.5, -25] as const;
export const FLICKER_FIXTURE = 2;
export const FLICKER_SEED = 101;

/**
 * Brightness (0..1) of one ceiling fitting. The picture and the ballast crackle in
 * `scripts/spatial_audio_71.py` (`compute_tube_flicker`) use the same numbers, so they stay locked.
 */
export function computeTubeFlicker(timeSec: number, fixtureIndex: number, seed = FLICKER_SEED): number {
  if (fixtureIndex !== FLICKER_FIXTURE) return 1.0;
  const cycle = (timeSec + hashFloat01(fixtureIndex, seed) * 2.0) % 6.4;
  if (cycle > 2.15 && cycle < 2.23) return 0.28;
  if (cycle >= 2.23 && cycle < 2.29) return 0.86;
  if (cycle >= 2.29 && cycle < 2.36) return 0.34;
  if (cycle >= 2.36 && cycle < 2.43) return 0.72;
  if (cycle > 4.85 && cycle < 4.91) return 0.42;
  if (cycle >= 4.91 && cycle < 4.97) return 0.92;
  if (cycle >= 4.97 && cycle < 5.03) return 0.55;
  return 0.97 + 0.03 * Math.sin(timeSec * 19.0 + fixtureIndex * 3.1);
}

/**
 * One letter of the hospital's name has a dying lamp. The whole cycle, in seconds:
 * steady, an 8 % sag, a crisp double blink, 0.45 s dead with an orange afterglow, then a crackling surge.
 * The audio cue sheet and the Blender set read the same numbers, so light and sound share each frame.
 */
export const SIGN_FLICKER = {
  period: 5.2, sag: 0.55, sagDepth: 0.08, blinks: [[0.8, 0.8667], [0.9333, 1]], dead: 1.0667, deadHold: 0.45, surge: 1.5167, settle: 0.42, afterglowTau: 0.16, dim: 0.03,
} as const;
export interface HospitalSignFlicker { /** Brightness of the letter, 1 = steady. */ level: number; /** Orange filament glow while it is dead. */ afterglow: number; /** Spark at the terminals, 0..1. */ arc: number; phase: 'steady' | 'sag' | 'blink' | 'dead' | 'surge' }

export const getHospitalSignFlicker = (frame: number, fps: number): HospitalSignFlicker => {
  const F = SIGN_FLICKER, t = (((frame / fps) % F.period) + F.period) % F.period + 1e-3, hum = 0.99 + 0.01 * Math.sin(frame * 2.39996);
  if (t < F.sag) return { level: hum, afterglow: 0, arc: 0, phase: 'steady' };
  if (t < F.blinks[0][0]) return { level: 1 - F.sagDepth * Math.min(1, (t - F.sag) / 0.1), afterglow: 0, arc: 0, phase: 'sag' };
  if (t < F.dead) { const off = F.blinks.some(([a, b]) => t >= a && t < b); return { level: off ? 0.07 : 1.08, afterglow: off ? 0.5 : 0, arc: off ? 0 : 0.5, phase: 'blink' }; }
  if (t < F.surge) return { level: F.dim, afterglow: Math.exp(-(t - F.dead) / F.afterglowTau), arc: 0, phase: 'dead' };
  const s = (t - F.surge) / F.settle;
  if (s < 1) { const crackle = 0.5 + 0.5 * Math.sin(frame * 12.9898 + 4.1); return { level: 1 + (1 - s) * (0.42 - 0.5 * crackle * (1 - s)), afterglow: 0, arc: (1 - s) * (0.55 + 0.45 * crackle), phase: 'surge' }; }
  return { level: hum, afterglow: 0, arc: 0, phase: 'steady' };
};

/** Moments a sound belongs to, between two times. */
export const signFlickerEvents = (from: number, to: number) => {
  const F = SIGN_FLICKER, out: Array<{ time: number; kind: 'sag' | 'blink' | 'dead' | 'surge' }> = [];
  for (let n = Math.floor(from / F.period); n * F.period < to; n++) for (const [at, kind] of [[F.sag, 'sag'], [F.blinks[0][0], 'blink'], [F.blinks[1][0], 'blink'], [F.dead, 'dead'], [F.surge, 'surge']] as const) { const time = n * F.period + at; if (time >= from && time < to) out.push({ time, kind }); }
  return out;
};
