import React from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { CinemaSplineCamera } from '../lifeInMotion/cameraRigs';
import { Protagonist3D, ProtagonistAge } from '../lifeInMotion/characterSystem';
import { Stage01Hospital } from '../lifeInMotion/stages/Stage01Hospital';
import {
  Stage02InfancyHome,
  Stage03Childhood,
  Stage04School,
  Stage05Adolescence,
  Stage06YoungAdulthood,
  Stage07FamilyLife,
  Stage08OldAge,
} from '../lifeInMotion/stages/LifeStages02To08';
import { lensMmToFovDeg, LIFE_STAGES } from '../lifeInMotion/worldConstants';
import { SuratEnvironment } from '../surat/SuratEnvironment';
import { AmbientBird, RainAndDroplets } from '../lifeInMotion/physicsSystems';
import { SuratRoad } from '../surat/SuratRoad';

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
        fontFamily: 'Georgia, "Liberation Serif", serif',
        color: '#F2ECE0',
        textShadow: '0 2px 12px rgba(0,0,0,0.45)',
      }}
    >
      <div style={{ fontSize: 13, letterSpacing: '0.24em', textTransform: 'uppercase', opacity: 0.78, fontFamily: 'system-ui, sans-serif' }}>
        {sub}
      </div>
      <div style={{ fontSize: 32, fontWeight: 600, marginTop: 4 }}>{label}</div>
    </div>
  );
};

/** Hero Standalone Stage 01 — Controlled FPV exterior -> corridor opening (ZERO childbirth imagery) */
export const Stage01HospitalFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);

  return (
    <AbsoluteFill style={{ backgroundColor: '#CBD1CF' }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: lensMmToFovDeg(35), near: 0.15, far: 160 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.04 }}
      >
        <CinemaSplineCamera
          progress={p}
          time={t}
          bankStrength={0.18}
          keyframes={[
            { position: [2.8, 2.6, 15.8], lookAt: [0, 2.2, -3.0] },
            { position: [0.4, 1.85, 6.2], lookAt: [0, 1.75, -8.5] },
            { position: [0.1, 1.62, -4.5], lookAt: [0, 1.55, -22.0] },
            { position: [-0.15, 1.55, -14.8], lookAt: [0, 1.4, -28.0] },
          ]}
        />
        <Stage01Hospital time={t} />
      </ThreeCanvas>
      <SubtleStageCaption label="I · Birth" sub="Tapi Memorial Hospital, Surat" durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};

/** Hero Standalone Stage 08 — Quiet Old Age Finale */
export const Stage08OldAgeFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);

  return (
    <AbsoluteFill style={{ backgroundColor: '#D8C2A2' }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: lensMmToFovDeg(50), near: 0.15, far: 90 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.98 }}
      >
        <CinemaSplineCamera
          progress={p}
          time={t}
          keyframes={[
            { position: [2.4, 1.55, 2.8], lookAt: [-0.2, 1.15, -1.6] },
            { position: [1.4, 1.48, 1.4], lookAt: [0.2, 1.18, -2.0] },
          ]}
        />
        <Stage08OldAge time={t} />
      </ThreeCanvas>
      <SubtleStageCaption label="VIII · Old Age" sub="Evening Light · Surat" durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};

/** Complete 8-Stage Master Film Sequence */
export const ALifeInMotionFilm: React.FC = () => {
  const { fps } = useVideoConfig();
  let cursor = 0;

  const stageViews: React.FC<{ time: number }>[] = [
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
    [
      { position: [2.8, 2.6, 15.8], lookAt: [0, 2.2, -3.0] },
      { position: [0.2, 1.65, -4.5], lookAt: [0, 1.5, -24.0] },
      { position: [-0.15, 1.55, -14.8], lookAt: [0, 1.4, -28.0] },
    ],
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
  SceneComponent: React.FC<{ time: number }>;
}> = ({ meta, durationInFrames, keyframes, SceneComponent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);
  return (
    <AbsoluteFill>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: lensMmToFovDeg(meta.lensMm), near: 0.15, far: 160 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
      >
        <CinemaSplineCamera progress={p} time={t} keyframes={keyframes} />
        <SceneComponent time={t} />
      </ThreeCanvas>
      <SubtleStageCaption
        label={`${meta.stageNumber} · ${meta.title}`}
        sub={`${meta.ageRange} — ${meta.location}`}
        durationInFrames={durationInFrames}
      />
    </AbsoluteFill>
  );
};

/** 8-Stage Protagonist Age Progression Lineup (QA Proof Shot) */
export const CharacterLineup3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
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
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: lensMmToFovDeg(42), near: 0.1, far: 60 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.02 }}
      >
        <color attach="background" args={['#DDD4C4']} />
        <CinemaSplineCamera
          progress={0.5}
          time={t}
          keyframes={[{ position: [0, 1.35, 8.2], lookAt: [0, 0.92, 0] }, { position: [0, 1.35, 8.2], lookAt: [0, 0.92, 0] }]}
        />
        <hemisphereLight args={['#CAD8E6', '#8B7D6A', 0.92]} />
        <directionalLight position={[10, 12, 10]} intensity={2.6} color="#FFF0D4" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[28, 16]} />
          <meshStandardMaterial color="#B5AC9C" roughness={0.88} />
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
      </ThreeCanvas>
      <div style={{ position: 'absolute', bottom: 42, left: 64, fontFamily: 'system-ui, sans-serif', color: '#2B2824' }}>
        <div style={{ fontSize: 13, letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.72 }}>Character Continuity Bible</div>
        <div style={{ fontSize: 28, fontWeight: 700 }}>Arjun — 8-Stage Age Progression (0 Days → 76 Yrs)</div>
      </div>
    </AbsoluteFill>
  );
};

/** Rainy Wet-Road Surat Boulevard Proof (Cambered road, Fresnel puddles, gravity rain & birds) */
export const SuratWetRain3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const p = frame / Math.max(1, durationInFrames - 1);

  return (
    <AbsoluteFill style={{ backgroundColor: '#9BA3A8' }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: lensMmToFovDeg(35), near: 0.15, far: 220 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.96 }}
      >
        <CinemaSplineCamera
          progress={p}
          time={t}
          keyframes={[
            { position: [1.5, 1.5, 9.8], lookAt: [-1.4, 1.6, -12.0] },
            { position: [0.4, 1.45, -1.8], lookAt: [-1.6, 1.45, -22.0] },
          ]}
        />
        <SuratEnvironment time={t} />
        <SuratRoad isWet time={t} />
        <RainAndDroplets time={t} count={280} centerZ={-10} />
        <AmbientBird position={[2.8, 5.2, -11.0 + t * 1.4]} rotationY={-0.35} mode="flying" time={t} />
        <AmbientBird position={[1.6, 5.7, -12.5 + t * 1.5]} rotationY={-0.35} mode="flying" time={t} phase={1.2} />
      </ThreeCanvas>
      <SubtleStageCaption label="Monsoon Surat — Wet Road & Rain" sub="Cambered Asphalt · Fresnel Puddles · Gravity Rain" durationInFrames={durationInFrames} />
    </AbsoluteFill>
  );
};
