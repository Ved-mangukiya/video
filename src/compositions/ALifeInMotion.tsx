import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { CinemaSplineCamera } from '../lifeInMotion/cameraRigs';
import { Protagonist3D, ProtagonistAge } from '../lifeInMotion/characterSystem';
import { HospitalCamera, Stage01Hospital } from '../lifeInMotion/stages/Stage01Hospital';
import { HOSPITAL_MODELS } from '../lifeInMotion/stages/hospital/layout';
import {
  Stage02InfancyHome,
  Stage03Childhood,
  Stage04School,
  Stage05Adolescence,
  Stage06YoungAdulthood,
  Stage07FamilyLife,
  Stage08OldAge,
} from '../lifeInMotion/stages/LifeStages02To08';
import type { SignLocale } from '../lifeInMotion/signage';
import { SceneAudio } from '../audio/SceneAudio';
import { lensMmToFovDeg, LIFE_STAGES } from '../lifeInMotion/worldConstants';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { AmbientBird } from '../lifeInMotion/physicsSystems';
import { AgedMaterial } from '../world/AgedMaterial';
import { Outdoors, SKY } from '../world/Atmosphere';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { surface } from '../world/surfaces';

/** Corner titles: Hindi, with Gujarati above it. The film has no English text. */
const TITLES: Record<string, [hi: string, gu: string]> = {
  '01-birth-hospital': ['जन्म', 'જન્મ · તાપી મેમોરિયલ હોસ્પિટલ, સુરત'],
  '02-infancy-home': ['शैशव', 'શૈશવ · પહેલું ઘર'],
  '03-early-childhood': ['बचपन', 'બાળપણ · ઘરનું આંગણું'],
  '04-school-years': ['स्कूल के दिन', 'શાળાના દિવસો'],
  '05-adolescence': ['किशोरावस्था', 'કિશોરાવસ્થા · ભણવાનો ઓરડો'],
  '06-young-adulthood': ['युवावस्था', 'યુવાની · કામની શરૂઆત'],
  '07-family-life': ['पारिवारिक जीवन', 'પારિવારિક જીવન'],
  '08-old-age': ['वृद्धावस्था', 'વૃદ્ધાવસ્થા · સાંજનો પ્રકાશ'],
};

/** Subtle restrained corner stage title (never loud HUD clutter) */
const SubtleStageCaption: React.FC<{ label: string; sub: string; durationInFrames: number }> = ({
  label,
  sub,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [8, 28, Math.max(30, durationInFrames - 28), durationInFrames],
    [0, 0.9, 0.9, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 54,
        left: 64,
        opacity,
        pointerEvents: 'none',
        fontFamily: '"Noto Sans Devanagari", "Noto Sans Gujarati", "Noto Sans", sans-serif',
        color: '#F2ECE0',
        textShadow: '0 2px 12px rgba(0,0,0,0.45)',
      }}
    >
      <div style={{ fontSize: 17, fontWeight: 600, opacity: 0.82, lineHeight: 1.5 }}>
        {sub}
      </div>
      <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.45 }}>{label}</div>
    </div>
  );
};

/** Hero Standalone Stage 01 — Controlled FPV exterior -> corridor opening (ZERO childbirth imagery) */
export const Stage01HospitalFilm: React.FC<{ locale?: SignLocale; portrait?: boolean }> = ({ locale, portrait = false }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;

  return (
    <AbsoluteFill style={{ backgroundColor: '#A3ABAB' }}>
      <CinemaCanvas fov={lensMmToFovDeg(35, portrait)} models={HOSPITAL_MODELS}>
        <HospitalCamera time={t} portrait={portrait} />
        <Stage01Hospital time={t} locale={locale} />
      </CinemaCanvas>
      <SceneAudio mix="hospital" />
      <SubtleStageCaption label={TITLES['01-birth-hospital'][0]} sub={TITLES['01-birth-hospital'][1]} durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};

/** Hero Standalone Stage 08 — Quiet Old Age Finale */
export const Stage08OldAgeFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);

  return (
    <AbsoluteFill style={{ backgroundColor: '#D8C2A2' }}>
      <CinemaCanvas fov={lensMmToFovDeg(50)}>
        <CinemaSplineCamera
          progress={p}
          time={t}
          keyframes={[
            { position: [2.4, 1.55, 2.8], lookAt: [-0.2, 1.15, -1.6] },
            { position: [1.4, 1.48, 1.4], lookAt: [0.2, 1.18, -2.0] },
          ]}
        />
        <Stage08OldAge time={t} walkOn />
      </CinemaCanvas>
      <SceneAudio mix="old-age" />
      <SubtleStageCaption label={TITLES['08-old-age'][0]} sub={TITLES['08-old-age'][1]} durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};

/** Complete 8-Stage Master Film Sequence */
export const ALifeInMotionFilm: React.FC<{ locale?: SignLocale }> = ({ locale }) => {
  const { fps } = useVideoConfig();
  let cursor = 0;

  const stageViews: React.FC<{ time: number; locale?: SignLocale; walkOn?: boolean }>[] = [
    Stage01Hospital,
    Stage02InfancyHome,
    Stage03Childhood,
    Stage04School,
    Stage05Adolescence,
    Stage06YoungAdulthood,
    Stage07FamilyLife,
    Stage08OldAge,
  ];

  const cameras: Array<Array<{ position: [number, number, number]; lookAt: [number, number, number] }>> = [
    [], // The hospital has its own camera.
    [{ position: [2.4, 1.55, 2.2], lookAt: [-0.2, 0.95, -1.3] }, { position: [1.4, 1.45, 1.1], lookAt: [-0.35, 0.85, -1.25] }],
    [{ position: [2.6, 1.45, 3.2], lookAt: [0, 0.9, -1.8] }, { position: [1.4, 1.38, 2.0], lookAt: [0.2, 0.85, -1.4] }],
    [{ position: [2.6, 1.75, 2.8], lookAt: [0, 1.15, -2.5] }, { position: [1.2, 1.65, 1.8], lookAt: [0, 1.1, -1.2] }],
    [{ position: [2.5, 1.6, 1.8], lookAt: [-0.1, 1.1, -2.0] }, { position: [1.4, 1.5, 0.8], lookAt: [0, 1.05, -2.1] }],
    [{ position: [2.8, 1.65, 2.4], lookAt: [0, 1.15, -1.4] }, { position: [1.6, 1.55, 1.3], lookAt: [0, 1.1, -1.35] }],
    [{ position: [2.9, 1.62, 2.9], lookAt: [0, 1.15, -0.6] }, { position: [1.7, 1.55, 2.0], lookAt: [0, 1.1, -0.4] }],
    [{ position: [2.4, 1.55, 2.8], lookAt: [-0.2, 1.15, -1.6] }, { position: [1.4, 1.48, 1.4], lookAt: [0.2, 1.18, -2.0] }],
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: '#1A1815' }}>
      <SceneAudio mix="a-life-in-motion" />
      {LIFE_STAGES.map((stage, idx) => {
        const durFrames = Math.round(stage.durationSec * fps);
        const from = cursor;
        cursor += durFrames;
        const Comp = stageViews[idx];
        const kf = cameras[idx];
        return (
          <Sequence key={stage.id} from={from} durationInFrames={durFrames}>
            <StageRunner
              meta={stage}
              durationInFrames={durFrames}
              keyframes={kf}
              SceneComponent={Comp}
              locale={locale}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const StageRunner: React.FC<{
  meta: (typeof LIFE_STAGES)[number];
  durationInFrames: number;
  keyframes: Array<{ position: [number, number, number]; lookAt: [number, number, number] }>;
  SceneComponent: React.FC<{ time: number; locale?: SignLocale; walkOn?: boolean }>;
  locale?: SignLocale;
}> = ({ meta, durationInFrames, keyframes, SceneComponent, locale }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);
  return (
    <AbsoluteFill>
      <CinemaCanvas fov={lensMmToFovDeg(meta.lensMm)} models={SceneComponent === Stage01Hospital ? HOSPITAL_MODELS : undefined}>
        {SceneComponent === Stage01Hospital ? <HospitalCamera time={12 * p} /> : <CinemaSplineCamera progress={p} time={t} keyframes={keyframes} />}
        <SceneComponent time={t} locale={locale} walkOn />
      </CinemaCanvas>
      <SubtleStageCaption
        label={(TITLES[meta.id] ?? [meta.title])[0]}
        sub={TITLES[meta.id]?.[1] ?? ''}
        durationInFrames={durationInFrames}
      />
    </AbsoluteFill>
  );
};

/** 8-Stage Protagonist Age Progression Lineup (QA Proof Shot) */
export const CharacterLineup3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const floor = useMemo(() => surface('plaster', [24, 24], 0.8), []);
  const ages: ProtagonistAge[] = [
    'newborn',
    'infancy',
    'early-childhood',
    'school-years',
    'adolescence',
    'young-adulthood',
    'family-life',
    'old-age',
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: '#DDD4C4' }}>
      <CinemaCanvas fov={lensMmToFovDeg(42)}>
        <CinemaSplineCamera
          progress={0.5}
          time={t}
          keyframes={[{ position: [0, 1.35, 8.2], lookAt: [0, 0.92, 0] }, { position: [0, 1.35, 8.2], lookAt: [0, 0.92, 0] }]}
        />
        <Outdoors look={SKY.morning} time={t} range={7} ahead={8} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <AgedMaterial {...floor} color="#cfc4b0" roughness={1} stain={0.35} />
        </mesh>
        {ages.map((age, idx) => (
          <Protagonist3D
            key={age}
            age={age}
            position={[-3.5 + idx * 1.0, 0, 0]}
            rotationY={0.12}
            pose={age === 'old-age' ? 'cane-walk' : age === 'newborn' ? 'sleep' : 'stand'}
            time={t}
            phase={idx * 0.5}
          />
        ))}
      </CinemaCanvas>
      <div style={{ position: 'absolute', bottom: 42, left: 64, fontFamily: 'system-ui, sans-serif', color: '#2B2824' }}>
        <div style={{ fontSize: 13, letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.72 }}>Character Continuity Bible</div>
        <div style={{ fontSize: 28, fontWeight: 700 }}>Arjun — 8-Stage Age Progression (0 Days → 76 Yrs)</div>
      </div>
    </AbsoluteFill>
  );
};

/** Rainy Wet-Road Surat Boulevard Proof (Cambered road, Fresnel puddles, gravity rain & birds) */
export const SuratWetRain3D: React.FC<{ locale?: 'en' | 'hi' }> = ({ locale = 'hi' }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);

  return (
    <AbsoluteFill style={{ backgroundColor: '#9BA3A8' }}>
      <CinemaCanvas fov={lensMmToFovDeg(35)}>
        <CinemaSplineCamera
          progress={p}
          time={t}
          keyframes={[
            { position: [1.5, 1.5, 9.8], lookAt: [-1.4, 1.6, -12.0] },
            { position: [0.4, 1.45, -1.8], lookAt: [-1.6, 1.45, -22.0] },
          ]}
        />
        <SuratEnvironment time={t} isWet wetness={0.78} rainIntensity={0.65} mood="overcast-rain" locale={locale} />
        <AmbientBird position={[2.8, 5.2, -11.0 + t * 1.4]} rotationY={-0.35} mode="flying" time={t} />
        <AmbientBird position={[1.6, 5.7, -12.5 + t * 1.5]} rotationY={-0.35} mode="flying" time={t} phase={1.2} />
      </CinemaCanvas>
      <SceneAudio mix="street-rain" />
      <SubtleStageCaption label="सूरत की बारिश" sub="સુરતનો વરસાદ · ઘોડદોડ રોડ" durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};
