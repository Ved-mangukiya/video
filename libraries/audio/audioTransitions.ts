/**
 * Audio Transition & Reverb Shaping Profiles
 * Documents how music beds, SFX cues, and voice stems enter, rise, duck, and decay.
 */

export type AudioTransitionStyle =
  | 'ending-hall-reverb'
  | 'slowed-lowpass-rise'
  | 'reverse-cymbal-suck'
  | 'tape-stop-brake'
  | 'vo-sidechain-duck'
  | 'binaural-doppler-sweep';

export interface AudioTransitionSpec {
  id: AudioTransitionStyle;
  label: string;
  fadeInSec: number;
  fadeOutSec: number;
  reverbTailSec: number;
  filterSweepHz?: [number, number];
  tempoMultiplier?: number;
  notes: string;
}

export const AUDIO_TRANSITION_PRESETS: Record<AudioTransitionStyle, AudioTransitionSpec> = {
  'ending-hall-reverb': {
    id: 'ending-hall-reverb',
    label: 'Warm Hall Reverb Ending Tail',
    fadeInSec: 0.15,
    fadeOutSec: 1.6,
    reverbTailSec: 2.8,
    notes: 'Prevents abrupt track cutoffs by letting final chord/chime ring naturally over a 2.8s decaying hall tail.',
  },
  'slowed-lowpass-rise': {
    id: 'slowed-lowpass-rise',
    label: 'Slowed-Reverb 5s->15s Clarity Rise',
    fadeInSec: 0.8,
    fadeOutSec: 1.2,
    reverbTailSec: 2.2,
    filterSweepHz: [650, 18000],
    tempoMultiplier: 0.84,
    notes: '0-5s holds slowed muffled nostalgia (650Hz lowpass, 28% gain); 5-15s sweeps filter open and ramps level to 100%.',
  },
  'reverse-cymbal-suck': {
    id: 'reverse-cymbal-suck',
    label: 'Reverse Cymbal Suck to Sub Drop',
    fadeInSec: 1.2,
    fadeOutSec: 0.05,
    reverbTailSec: 1.4,
    notes: 'Exponential upward volume curve leading into a single dry sub impact.',
  },
  'tape-stop-brake': {
    id: 'tape-stop-brake',
    label: 'Analog Tape-Stop Brake (4th-Wall Freeze)',
    fadeInSec: 0.02,
    fadeOutSec: 0.45,
    reverbTailSec: 0.5,
    notes: 'Rapid pitch-down braking effect to freeze attention right before a direct-to-camera line.',
  },
  'vo-sidechain-duck': {
    id: 'vo-sidechain-duck',
    label: 'Voiceover Priority Sidechain Duck',
    fadeInSec: 0.02,
    fadeOutSec: 0.28,
    reverbTailSec: 0.0,
    notes: 'Compresses BGM bed under active speech with 25ms attack and 280ms release.',
  },
  'binaural-doppler-sweep': {
    id: 'binaural-doppler-sweep',
    label: '3D Binaural Doppler Pass-By',
    fadeInSec: 0.25,
    fadeOutSec: 0.45,
    reverbTailSec: 0.7,
    notes: 'Continuous L->R or R->L stereo pan synced to 3D camera flyby.',
  },
};
