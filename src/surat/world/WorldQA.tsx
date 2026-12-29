import React, { useLayoutEffect } from 'react';
import { addAfterEffect, useThree } from '@react-three/fiber';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SuratMood } from './worldConfig';
import * as THREE from 'three';
import { lensMmToFovDeg } from '../../lifeInMotion/worldConstants';
import { CinemaCanvas } from '../../world/CinemaCanvas';
import type { LocaleCode } from './localizedSignage';
import { SuratEnvironment } from './SuratStreetScene';
import { STREET_MODELS } from './Vehicles';

type P3 = [number, number, number];
export interface QAShot { file: string; portrait: boolean; wet?: boolean; mood?: SuratMood; eye: P3; at: P3; lens: number; /** Film frame the street is at. */ frame: number }
/** Fixed cameras that look at the street from every side; every one is rendered and looked at before release. */
export const STREET_SHOTS: QAShot[] = [
  { file: 'portrait_start_f000', portrait: true, eye: [-0.8, 1.65, 5.5], at: [-2.2, 2.2, -16], lens: 35, frame: 0 },
  { file: 'portrait_mid_f090', portrait: true, eye: [-0.4, 1.65, 1.2], at: [-1.8, 2.1, -22], lens: 35, frame: 90 },
  { file: 'portrait_end_f179', portrait: true, eye: [0.2, 1.7, -5], at: [-0.8, 2.5, -34], lens: 35, frame: 179 },
  { file: 'hero_low_angle', portrait: true, eye: [-3.4, 0.52, -0.8], at: [-2.4, 1.8, -14], lens: 28, frame: 45 },
  { file: 'closeup_tea_stall', portrait: true, eye: [-5.1, 1.35, -5.2], at: [-7.35, 1.05, -6.9], lens: 40, frame: 60 },
  { file: 'wet_wide_portrait', portrait: true, wet: true, eye: [-0.6, 1.65, 3.5], at: [-1.8, 2.2, -20], lens: 35, frame: 90 },
  ...[60, 61, 62, 63].map((frame): QAShot => ({ file: `shimmer_p_f0${frame}`, portrait: true, wet: true, eye: [-0.6, 1.65, 3.5], at: [-1.8, 2.2, -20], lens: 35, frame })),
  { file: 'landscape_start_f000', portrait: false, eye: [1.2, 1.85, 6.5], at: [-2, 2.6, -18], lens: 32, frame: 0 },
  { file: 'landscape_mid_f090', portrait: false, eye: [0.5, 1.75, 1.8], at: [-1.2, 2.4, -24], lens: 32, frame: 90 },
  { file: 'landscape_end_f179', portrait: false, eye: [-0.3, 1.8, -4.5], at: [0, 2.8, -36], lens: 32, frame: 179 },
  { file: 'overview_high_angle', portrait: false, eye: [0, 17.5, 14], at: [0, 1.5, -36], lens: 28, frame: 90 },
  { file: 'worldqa_look_left', portrait: false, eye: [0.5, 1.7, -15.5], at: [-28, 2.2, -15.5], lens: 28, frame: 30 },
  { file: 'worldqa_look_right', portrait: false, eye: [-0.5, 1.7, -20.5], at: [28, 2.2, -20.5], lens: 28, frame: 30 },
  { file: 'worldqa_look_behind', portrait: false, eye: [0, 1.75, -10], at: [0, 2.4, 28], lens: 28, frame: 90 },
  { file: 'crossroad_traffic', portrait: false, eye: [-1.6, 1.7, -21], at: [1.2, 1.3, -36], lens: 35, frame: 225 },
  { file: 'imported_far_side', portrait: false, eye: [0.4, 1.7, -41], at: [2.2, 1.0, -56], lens: 35, frame: 30 },
  { file: 'closeup_hatchback', portrait: false, eye: [0.7, 1.5, -13.2], at: [3.5, 0.75, -18.2], lens: 40, frame: 30 },
  { file: 'closeup_pole_insulator', portrait: false, eye: [-3.2, 6.2, -2.1], at: [-4.95, 7.15, -4.2], lens: 50, frame: 60 },
  { file: 'wet_puddle_closeup', portrait: false, wet: true, eye: [-3.5, 0.42, -3.2], at: [-3.8, 0, -10.5], lens: 50, frame: 60 },
  // The three street skies, looking up over the roofs.
  ...(['afternoon', 'golden-hour', 'overcast-rain'] as const).map((mood): QAShot => ({ file: `sky_${mood}`, portrait: false, mood, wet: mood === 'overcast-rain', eye: [0.4, 1.7, 2], at: [0.6, 5.4, -24], lens: 24, frame: 60 })),
];

/** Fixed camera whose lens can change from frame to frame. */
export const LensCamera: React.FC<{ position: P3; lookAt: P3; fov: number }> = ({ position, lookAt, fov }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.position.set(...position);
  camera.lookAt(...lookAt);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return null;
};

/** Prints how much was drawn for a frame: the plain view on its own, and everything including shadow and mirror passes. */
export const RenderStats: React.FC<{ label: string }> = ({ label }) => {
  const { gl, scene, camera } = useThree();
  gl.info.autoReset = false;
  useLayoutEffect(() => {
    let last = '';
    const inView = () => {
      const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), by = new Map<string, [number, number]>(), sum = [0, 0];
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m.frustumCulled && !view.intersectsObject(m))) return;
        const g = m.geometry, n = ((g.index?.count ?? g.getAttribute('position').count) / 3) * ((m as THREE.InstancedMesh).count ?? (g as THREE.InstancedBufferGeometry).instanceCount ?? 1), calls = Array.isArray(m.material) ? g.groups.length : 1;
        let name = '', p: THREE.Object3D | null = m;
        while (p && p.parent && p.parent !== scene) { if (p.name && !/^(SuratFilmSet|Stage01_Hospital_World|MovingTraffic|ParkedVehicles|SuratStreetLife|StreetTrees|TownBlocks)$/.test(p.name)) name = p.name; p = p.parent; }
        const e = by.get(name) ?? [0, 0]; e[0] += calls; e[1] += n; by.set(name, e); sum[0] += calls; sum[1] += n;
      });
      const top = [...by].sort((a, b) => b[1][1] - a[1][1]).slice(0, 30).map(([k, [c, t]]) => `${k || 'other'} ${c}/${Math.round(t / 1000)}k`).join(', ');
      return `view: calls ${sum[0]} triangles ${Math.round(sum[1])} | ${top}`;
    };
    return addAfterEffect(() => { const r = gl.info.render; if (r.calls) { const line = `[world-qa] ${label} all passes: calls ${r.calls} triangles ${r.triangles} | ${inView()}`; if (line !== last) { last = line; console.log(line); } } gl.info.reset(); });
  }, [gl, label, scene, camera]);
  return null;
};

/** Portrait frame guides: nothing important in the top 14 % or the bottom 20 %. */
export const SafeZones: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none' }}>
    <div style={{ position: 'absolute', inset: '0 0 auto 0', height: '14%', background: 'rgba(190,60,40,0.22)', borderBottom: '2px dashed #d9d2c0' }} />
    <div style={{ position: 'absolute', inset: 'auto 0 0 0', height: '20%', background: 'rgba(190,60,40,0.22)', borderTop: '2px dashed #d9d2c0' }} />
  </AbsoluteFill>
);

/** One shot per frame, so a single browser can render the whole set. */
export const StreetWorldQA: React.FC<{ portrait?: boolean; locale?: LocaleCode; guides?: boolean; only?: string }> = ({ portrait = true, locale = 'hi', guides = false, only }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), shots = STREET_SHOTS.filter((s) => s.portrait === portrait && (!only || only.split(',').some((o) => s.file.includes(o)))), shot = shots[Math.min(shots.length - 1, f)], time = shot.frame / fps;
  return (
    <AbsoluteFill style={{ backgroundColor: '#CFC2AE' }}>
      <CinemaCanvas key={shot.wet ? 'wet' : 'dry'} fov={lensMmToFovDeg(shot.lens, portrait)} models={STREET_MODELS}>
        <LensCamera position={shot.eye} lookAt={shot.at} fov={lensMmToFovDeg(shot.lens, portrait)} />
        <SuratEnvironment time={time} locale={locale} isWet={shot.wet} mood={shot.mood} />
        <RenderStats label={shot.file} />
      </CinemaCanvas>
      {guides && portrait && <SafeZones />}
    </AbsoluteFill>
  );
};
