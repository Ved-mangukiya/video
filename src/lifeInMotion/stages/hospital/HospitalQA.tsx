import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { LocaleCode } from '../../../surat/world/localizedSignage';
import { LensCamera, RenderStats, SafeZones } from '../../../surat/world/WorldQA';
import { CinemaCanvas } from '../../../world/CinemaCanvas';
import { lensMmToFovDeg } from '../../worldConstants';
import { Stage01Hospital } from '../Stage01Hospital';
import { HOSPITAL_MODELS, type V3 } from './layout';

interface HospitalShot { file: string; portrait: boolean; locale: LocaleCode; eye: V3; at: V3; lens: number; frame: number }
const CORRIDOR: Pick<HospitalShot, 'portrait' | 'locale' | 'eye' | 'at' | 'lens'> = { portrait: true, locale: 'hi', eye: [-0.15, 1.28, -9.8], at: [0, 1.45, -28], lens: 40 };
/** The tired tube dips during frames 127 to 130 (4.255 to 4.435 s with the shared seed), so the flicker set looks there. */
export const HOSPITAL_SHOTS: HospitalShot[] = [
  { file: 'hosp_ext_portico_hi', portrait: true, locale: 'hi', eye: [-0.5, 1.65, 11.5], at: [0.6, 2.8, -3], lens: 35, frame: 30 },
  { file: 'hosp_ext_portico_en', portrait: true, locale: 'en', eye: [-0.5, 1.65, 11.5], at: [0.6, 2.8, -3], lens: 35, frame: 30 },
  // From the lobby end: standing where the flicker camera is, the father would be beside the lens and out of frame.
  { ...CORRIDOR, eye: [0.32, 1.28, -4.4], at: [-0.3, 1.38, -28], file: 'hosp_corridor_tense_p', frame: 90 },
  { file: 'hosp_wing_door_closeup', portrait: true, locale: 'hi', eye: [0, 1.32, -23.4], at: [0, 1.35, -28], lens: 50, frame: 90 },
  ...[127, 128, 129, 130].map((frame): HospitalShot => ({ ...CORRIDOR, file: `hosp_flicker_f${frame}`, frame })),
  { file: 'hosp_ambulance_bay_wet', portrait: false, locale: 'hi', eye: [1.8, 0.72, 10.6], at: [5.8, 1.1, 5.8], lens: 40, frame: 36 },
  { file: 'hosp_lobby_reception', portrait: false, locale: 'hi', eye: [-2.4, 1.55, -3.8], at: [2.2, 1.2, -7.2], lens: 32, frame: 60 },
];
export const HospitalWorldQA: React.FC<{ portrait?: boolean; guides?: boolean }> = ({ portrait = true, guides = false }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), shots = HOSPITAL_SHOTS.filter((s) => s.portrait === portrait), shot = shots[Math.min(shots.length - 1, f)], fov = lensMmToFovDeg(shot.lens, portrait);
  return (
    <AbsoluteFill style={{ backgroundColor: '#A3ABAB' }}>
      <CinemaCanvas fov={fov} models={HOSPITAL_MODELS}>
        <LensCamera position={shot.eye} lookAt={shot.at} fov={fov} />
        <Stage01Hospital time={shot.frame / fps} locale={shot.locale} />
        <RenderStats label={shot.file} />
      </CinemaCanvas>
      {guides && portrait && <SafeZones />}
    </AbsoluteFill>
  );
};
