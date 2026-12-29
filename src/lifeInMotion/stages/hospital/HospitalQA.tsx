import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ARCHETYPES, npcOf } from '../../../characters/archetypes';
import { HumanFigure } from '../../../characters/HumanFigure';
import type { LocaleCode } from '../../../surat/world/localizedSignage';
import { LensCamera, RenderStats, SafeZones } from '../../../surat/world/WorldQA';
import { CinemaCanvas } from '../../../world/CinemaCanvas';
import { lensMmToFovDeg } from '../../worldConstants';
import { Stage01Hospital } from '../Stage01Hospital';
import { BENCH, FATHER, FLOOR, HOSPITAL_MODELS, type V3 } from './layout';

interface HospitalShot { file: string; portrait: boolean; locale: LocaleCode; eye: V3; at: V3; lens: number; frame: number; /** Adds the doctor coming the other way and a relative beside the father, who are not in the film's own shot. */ staff?: boolean }
const RELATIVE = npcOf('WaitingRelative', 4, [], true);
const CORRIDOR: Pick<HospitalShot, 'portrait' | 'locale' | 'eye' | 'at' | 'lens'> = { portrait: true, locale: 'hi', eye: [-0.15, 1.28, -9.8], at: [0, 1.45, -28], lens: 40 };
/** The tired tube dips during frames 127 to 130 (4.255 to 4.435 s with the shared seed), so the flicker set looks there. */
export const HOSPITAL_SHOTS: HospitalShot[] = [
  { file: 'hosp_ext_portico_hi', portrait: true, locale: 'hi', eye: [-0.5, 1.65, 11.5], at: [0.6, 2.8, -3], lens: 35, frame: 30 },
  { file: 'hosp_ext_portico_en', portrait: true, locale: 'en', eye: [-0.5, 1.65, 11.5], at: [0.6, 2.8, -3], lens: 35, frame: 30 },
  // From the lobby end: standing where the flicker camera is, the father would be beside the lens and out of frame.
  { ...CORRIDOR, eye: [0.32, 1.28, -4.4], at: [-0.3, 1.38, -28], file: 'hosp_corridor_tense_p', frame: 90 },
  { file: 'hosp_corridor_group_p', portrait: true, locale: 'hi', eye: [0.85, 1.5, -6.3], at: [-0.18, 1.02, -12], lens: 35, frame: 150, staff: true },
  { file: 'hosp_wing_door_closeup', portrait: true, locale: 'hi', eye: [0, 1.32, -23.4], at: [0, 1.35, -28], lens: 50, frame: 90 },
  ...[127, 128, 129, 130].map((frame): HospitalShot => ({ ...CORRIDOR, file: `hosp_flicker_f${frame}`, frame })),
  { file: 'hosp_ambulance_bay_wet', portrait: false, locale: 'hi', eye: [1.8, 0.72, 10.6], at: [5.8, 1.1, 5.8], lens: 40, frame: 36 },
  // The name board: whole front, then one still for each part of the dying letter's cycle.
  { file: 'hosp_night_wide_hi', portrait: false, locale: 'hi', eye: [0.9, 1.35, 14.6], at: [0.9, 2.7, 0], lens: 28, frame: 6 },
  { file: 'hosp_night_wide_en', portrait: false, locale: 'en', eye: [-3.2, 1.2, 12.6], at: [1.6, 2.7, 1], lens: 30, frame: 6 },
  ...([['steady', 6], ['sag', 21], ['blink', 24], ['dead', 34], ['surge', 46]] as const).map(([k, frame]): HospitalShot => ({ file: `hosp_sign_${k}`, portrait: false, locale: 'en', eye: [-0.6, 1.7, 9.6], at: [0.3, 4.55, 4.7], lens: 50, frame })),
  { file: 'hosp_sign_hi_dead', portrait: false, locale: 'hi', eye: [-0.6, 1.7, 9.6], at: [0.3, 4.55, 4.7], lens: 50, frame: 34 },
  { file: 'hosp_lobby_reception', portrait: false, locale: 'hi', eye: [-2.4, 1.55, -3.8], at: [2.2, 1.2, -7.2], lens: 32, frame: 60 },
];
export const HospitalWorldQA: React.FC<{ portrait?: boolean; guides?: boolean }> = ({ portrait = true, guides = false }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), shots = HOSPITAL_SHOTS.filter((s) => s.portrait === portrait), shot = shots[Math.min(shots.length - 1, f)], fov = lensMmToFovDeg(shot.lens, portrait);
  return (
    <AbsoluteFill style={{ backgroundColor: '#A3ABAB' }}>
      <CinemaCanvas fov={fov} models={HOSPITAL_MODELS}>
        <LensCamera position={shot.eye} lookAt={shot.at} fov={fov} />
        <Stage01Hospital time={shot.frame / fps} locale={shot.locale} />
        {shot.staff && <>
          <HumanFigure name="Doctor" as={ARCHETYPES.Doctor} detail={0} action="calm-walk" speed={1.05} position={[0.98, FLOOR, -13.6]} rotationY={0.08} time={shot.frame / fps} phase={0.9} />
          <HumanFigure name="Relative" as={RELATIVE} detail={0} action="sit" seat={BENCH.seat} cushion={0.008} position={[FATHER[0], FLOOR, FATHER[2] - 0.58]} rotationY={Math.PI / 2} time={shot.frame / fps} phase={2.6} />
        </>}
        <RenderStats label={shot.file} />
      </CinemaCanvas>
      {guides && portrait && <SafeZones />}
    </AbsoluteFill>
  );
};
