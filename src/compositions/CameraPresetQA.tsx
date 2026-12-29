import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { CAMERA_PRESET_IDS, CAMERA_PRESETS, StagePresetCamera, presetFovDeg } from '../lifeInMotion/cameraRigs';
import { PRESET_HOMES } from '../lifeInMotion/sceneBounds';
import { HOSPITAL_MODELS } from '../lifeInMotion/stages/hospital/layout';
import { Stage01Hospital } from '../lifeInMotion/stages/Stage01Hospital';
import { Stage08OldAge } from '../lifeInMotion/stages/LifeStages02To08';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { STREET_MODELS } from '../surat/world/Vehicles';
import type { VideoOrientation } from '../types';
import { CinemaCanvas } from '../world/CinemaCanvas';

/** Where in its shot a preset is looked at: before the move, halfway, or where it comes to rest. */
export type PresetMoment = 'start' | 'middle' | 'rest';
export const CAMERA_PRESET_FRAMES = CAMERA_PRESET_IDS.length;

/** One preset per frame, each in the scene it was made for, so one browser can photograph all eight. */
export const CameraPresetQA: React.FC<{ orientation: VideoOrientation; moment?: PresetMoment; guides?: boolean }> = ({ orientation, moment = 'rest', guides = false }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), portrait = orientation === 'portrait', id = CAMERA_PRESET_IDS[Math.min(CAMERA_PRESET_IDS.length - 1, f)], spec = CAMERA_PRESETS[id], { sceneType, durationSec } = PRESET_HOMES[id];
  const move = spec.hookLandsWithinSec ?? durationSec, time = moment === 'start' ? 0 : moment === 'middle' ? move / 2 : move - (spec.hookLandsWithinSec ? 0 : 1 / fps);
  const wet = sceneType === 'surat-wet-rain', street = sceneType.startsWith('surat');
  return (
    <AbsoluteFill style={{ backgroundColor: '#20252a' }}>
      <CinemaCanvas key={sceneType} fov={presetFovDeg(id, orientation)} models={street ? STREET_MODELS : sceneType === 'life-stage-01' ? HOSPITAL_MODELS : undefined}>
        <StagePresetCamera preset={id} sceneType={sceneType} time={time} durationSec={durationSec} orientation={orientation} />
        {street ? <SuratEnvironment time={time} locale="hi" {...(wet ? { isWet: true, wetness: 0.78, rainIntensity: 0.65, mood: 'overcast-rain' as const } : {})} /> : sceneType === 'life-stage-01' ? <Stage01Hospital time={time} locale="hi" /> : <Stage08OldAge time={time} />}
      </CinemaCanvas>
      {guides && portrait && <div style={{ position: 'absolute', left: 40, top: 250, right: 160, bottom: 400, border: '3px dashed #ffd166' }} />}
      {guides && <div style={{ position: 'absolute', left: 48, bottom: 48, font: '600 34px "Noto Sans", system-ui, sans-serif', color: '#fff', textShadow: '0 2px 8px #000' }}>{`${id}  ${spec.focalLengthMm} mm  ${time.toFixed(2)} s`}</div>}
    </AbsoluteFill>
  );
};
