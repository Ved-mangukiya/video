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
