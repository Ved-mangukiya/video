/**
 * PROJECT: A LIFE IN MOTION — Reusable Spatial Audio Architecture Components
 * Connects physical 3D scene objects directly to AUDIO/METADATA/sound_library.json
 * and scripts/spatial_audio_71.py for native 8-channel 7.1 surround + stereo fallback.
 */

export type Vec3 = [number, number, number];

export type SpatialBehavior =
  | 'moving_doppler'
  | 'moving_source'
  | 'localized_3d'
  | 'close_localized'
  | 'occluded_corridor'
  | 'surround_bed'
  | 'surround_sweep'
  | 'rear_surround'
  | 'center_lfe'
  | 'room_bed'
  | 'stereo_pan';

export interface SpatialAudioNodeConfig {
  assetId: string;
  wavPath: string;
  posStart: Vec3;
  posEnd: Vec3;
  startSec: number;
  endSec: number;
  gain: number;
  refDistM: number;
  rolloff: number;
  occlusionStart: number;
  occlusionEnd: number;
  lfeSend?: number;
  behavior: SpatialBehavior;
}

export interface RoomAcousticProfile {
  id: 'hospital_corridor' | 'open_street' | 'home_room' | 'classroom';
  tapsMs: number[];
  gains: number[];
  highDampingHz: number;
}

export const ROOM_ACOUSTIC_PROFILES: Record<RoomAcousticProfile['id'], RoomAcousticProfile> = {
  hospital_corridor: { id: 'hospital_corridor', tapsMs: [32, 74, 128, 215, 340], gains: [0.36, 0.25, 0.17, 0.11, 0.06], highDampingHz: 6500 },
  open_street: { id: 'open_street', tapsMs: [48, 130, 260], gains: [0.14, 0.07, 0.03], highDampingHz: 11000 },
  home_room: { id: 'home_room', tapsMs: [18, 42, 78, 135], gains: [0.22, 0.14, 0.08, 0.04], highDampingHz: 5200 },
  classroom: { id: 'classroom', tapsMs: [28, 66, 120, 195], gains: [0.28, 0.19, 0.12, 0.07], highDampingHz: 5800 },
};

/**
 * Deterministic variation picker preventing robotic repeated audio loops.
 * Always derives selection from an explicit seed/index (never Math.random()).
 */
export function pickNonRepeatingVariation(
  pool: string[],
  stepIndex: number,
  seedOffset = 0
): { assetId: string; pitchRatio: number; gainTrim: number } {
  const hash = Math.abs((stepIndex * 2654435761 + seedOffset * 40503) | 0);
  const idx = hash % pool.length;
  const pitchRatio = 0.94 + ((hash % 13) / 100); // subtle ±6% variation
  const gainTrim = 0.88 + (((hash >> 4) % 24) / 100); // subtle organic loudness variation
  return { assetId: pool[idx], pitchRatio, gainTrim };
}

export function VehicleAudioSource(opts: {
  assetId: string;
  wavPath: string;
  from: Vec3;
  to: Vec3;
  startSec: number;
  endSec: number;
  gain?: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: opts.from,
    posEnd: opts.to,
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: opts.gain ?? 0.62,
    refDistM: 3.2,
    rolloff: 0.7,
    occlusionStart: 0.05,
    occlusionEnd: 0.05,
    lfeSend: 0.42,
    behavior: 'moving_doppler',
  };
}

export function HumanFootstepAudio(opts: {
  assetId: string;
  wavPath: string;
  from: Vec3;
  to: Vec3;
  startSec: number;
  endSec: number;
  occluded?: boolean;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: opts.from,
    posEnd: opts.to,
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: 0.45,
    refDistM: 2.2,
    rolloff: 0.85,
    occlusionStart: opts.occluded ? 0.55 : 0.08,
    occlusionEnd: opts.occluded ? 0.25 : 0.12,
    lfeSend: 0.04,
    behavior: 'moving_source',
  };
}

export function BirdAudioSource(opts: {
  assetId: string;
  wavPath: string;
  perchPosition: Vec3;
  startSec: number;
  endSec: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: opts.perchPosition,
    posEnd: opts.perchPosition,
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: 0.34,
    refDistM: 4.0,
    rolloff: 0.55,
    occlusionStart: 0.0,
    occlusionEnd: 0.0,
    lfeSend: 0.0,
    behavior: 'localized_3d',
  };
}

export function RainAudioSystem(opts: {
  assetId: string;
  wavPath: string;
  durationSec: number;
  gain?: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: [0, 6, -4],
    posEnd: [0, 6, -4],
    startSec: 0,
    endSec: opts.durationSec,
    gain: opts.gain ?? 0.28,
    refDistM: 8.0,
    rolloff: 0.22,
    occlusionStart: 0.04,
    occlusionEnd: 0.04,
    lfeSend: 0.14,
    behavior: 'surround_bed',
  };
}

export function WindAudioSystem(opts: {
  assetId: string;
  wavPath: string;
  durationSec: number;
  gain?: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: [-4, 4, -8],
    posEnd: [4, 4, -8],
    startSec: 0,
    endSec: opts.durationSec,
    gain: opts.gain ?? 0.22,
    refDistM: 7.5,
    rolloff: 0.25,
    occlusionStart: 0.05,
    occlusionEnd: 0.05,
    lfeSend: 0.08,
    behavior: 'surround_bed',
  };
}

export function DoorFoleySystem(opts: {
  assetId: string;
  wavPath: string;
  doorPosition: Vec3;
  startSec: number;
  endSec: number;
  occlusion?: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: opts.doorPosition,
    posEnd: opts.doorPosition,
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: 0.56,
    refDistM: 2.5,
    rolloff: 0.8,
    occlusionStart: opts.occlusion ?? 0.15,
    occlusionEnd: opts.occlusion ?? 0.15,
    lfeSend: 0.2,
    behavior: 'localized_3d',
  };
}

export function CinematicImpactSystem(opts: {
  assetId: string;
  wavPath: string;
  startSec: number;
  endSec: number;
  gain?: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: [0, 1.5, -10],
    posEnd: [0, 1.5, -10],
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: opts.gain ?? 0.65,
    refDistM: 6.0,
    rolloff: 0.3,
    occlusionStart: 0.0,
    occlusionEnd: 0.0,
    lfeSend: 0.72,
    behavior: 'center_lfe',
  };
}

/** Use ONLY when a physical drone exists in-scene or narrative perspective explicitly demands it. */
export function FPVDroneAudio(opts: {
  assetId: string;
  wavPath: string;
  from: Vec3;
  to: Vec3;
  startSec: number;
  endSec: number;
}): SpatialAudioNodeConfig {
  return {
    assetId: opts.assetId,
    wavPath: opts.wavPath,
    posStart: opts.from,
    posEnd: opts.to,
    startSec: opts.startSec,
    endSec: opts.endSec,
    gain: 0.36,
    refDistM: 3.5,
    rolloff: 0.75,
    occlusionStart: 0.02,
    occlusionEnd: 0.02,
    lfeSend: 0.1,
    behavior: 'moving_doppler',
  };
}
