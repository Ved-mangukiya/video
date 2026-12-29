import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { VideoOrientation } from '../types';
import { placePreset } from './sceneBounds';
import { lensMmToFovDeg } from './worldConstants';

export interface SplineCameraKeyframe {
  position: [number, number, number];
  lookAt: [number, number, number];
}

/** Smooth S-curve inertia easing (never robotic linear camera starts/stops). */
export function smoothCameraEase(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Two points make a straight move. Three.js's spline reuses one scratch vector for both of its invented end
 * points, so with only two real ones it backs up before it goes forward.
 */
export const pathThrough = (points: Array<[number, number, number]>): THREE.Curve<THREE.Vector3> => {
  const at = points.map((p) => new THREE.Vector3(...p));
  return at.length === 2 ? new THREE.LineCurve3(at[0], at[1]) : new THREE.CatmullRomCurve3(at, false, 'catmullrom', 0.5);
};

/**
 * Deterministic Spline & FPV Drone Camera Rig
 * Samples Catmull-Rom position & target paths with realistic inertia and
 * velocity-coupled subtle banking roll (zero wall clipping, zero jitter).
 */
export const CinemaSplineCamera: React.FC<{
  keyframes: SplineCameraKeyframe[];
  progress: number;
  bankStrength?: number;
  microBreathAmp?: number;
  time?: number;
  /** When given, the camera takes this vertical field of view; otherwise the canvas keeps its own. */
  fovDeg?: number;
  /** When given, breathing fades to nothing at both ends of a shot this long, so cuts match exactly. */
  shotSec?: number;
}> = ({
  keyframes,
  progress,
  bankStrength = 0,
  microBreathAmp: amp = 0.008,
  time = 0,
  fovDeg,
  shotSec,
}) => {
  const camera = useThree((s) => s.camera);

  const u = smoothCameraEase(progress);
  // Scenes write their keyframes inline, so the list is new on every frame: the numbers decide, not the reference.
  const key = JSON.stringify(keyframes);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [posCurve, lookCurve] = useMemo(() => [pathThrough(keyframes.map((k) => k.position)), pathThrough(keyframes.map((k) => k.lookAt))], [key]);
  const microBreathAmp = shotSec === undefined ? amp : amp * cutEnvelope(time, shotSec);

  const pos = posCurve.getPoint(u);
  const target = lookCurve.getPoint(u);

  // Subtle operator breathing (not shaky handheld)
  pos.y += Math.sin(time * 0.9) * microBreathAmp;
  pos.x += Math.cos(time * 0.65) * microBreathAmp * 0.6;

  camera.position.copy(pos);
  camera.lookAt(target);

  // Restrained FPV banking derived from lateral curvature (horizontal delta tangent)
  if (bankStrength > 0) {
    const uPrev = Math.max(0, u - 0.025);
    const uNext = Math.min(1, u + 0.025);
    const tPrev = posCurve.getTangent(uPrev);
    const tNext = posCurve.getTangent(uNext);
    const turnRate = tNext.x * tPrev.z - tNext.z * tPrev.x;
    const bank = Math.max(-0.14, Math.min(0.14, turnRate * bankStrength));
    camera.rotateZ(bank);
  }

  if (fovDeg !== undefined && camera instanceof THREE.PerspectiveCamera && camera.fov !== fovDeg) { camera.fov = fovDeg; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  return null;
};

// ---- Lenses --------------------------------------------------------------------------------------
export type FocalLengthMm = 35 | 40 | 50 | 65;
/**
 * How a 36 x 24 mm gate fills the picture. `open-gate` is what the finished films use (the full 24 mm of height in
 * landscape); `landscape-horizontal` crops the gate to 16:9 (20.25 mm) and is about 5 degrees tighter at 35 mm.
 */
export type SensorFitMode = 'landscape-horizontal' | 'portrait-rotated-gate' | 'portrait-crop' | 'open-gate';
const deg = (sizeMm: number, focalMm: number) => (2 * Math.atan(sizeMm / (2 * focalMm)) * 180) / Math.PI;

/** Field of view of a lens, vertical first: that is the one a PerspectiveCamera takes. */
export function focalLengthToFovDeg(
  focalLengthMm: FocalLengthMm | number,
  orientation: VideoOrientation,
  sensorWidthMm = 36,
  fit: SensorFitMode = orientation === 'portrait' ? 'portrait-rotated-gate' : 'landscape-horizontal',
): { vFovDeg: number; hFovDeg: number; aspect: number } {
  if (!(focalLengthMm > 0) || !(sensorWidthMm > 0)) throw new Error(`Lens of ${focalLengthMm} mm on a ${sensorWidthMm} mm gate`);
  const portrait = orientation === 'portrait', aspect = portrait ? 9 / 16 : 16 / 9;
  // The rule the older scenes use, scaled to the gate, so there is only one definition of it.
  const h = fit === 'open-gate' ? 2 * focalLengthMm * Math.tan((lensMmToFovDeg(focalLengthMm, portrait) * Math.PI) / 360) * (sensorWidthMm / 36)
    : fit === 'portrait-rotated-gate' ? sensorWidthMm : (sensorWidthMm * 9) / 16;
  return { vFovDeg: deg(h, focalLengthMm), hFovDeg: deg(h * aspect, focalLengthMm), aspect };
}

/** Nearer than 8 cm distant walls start to flicker; beyond 400 m contact shadows and puddles lose their depth. */
export const assertDepthRange = (near: number, far: number) => { if (near < 0.08 || far > 400 || near >= far) throw new Error(`Camera depth range ${near}..${far} m is outside 0.08..400 m`); };

// ---- Timing --------------------------------------------------------------------------------------
export type CameraEasing = 'quintic' | 'hook-snap-settle' | 'tense-linear-creep' | 'slow-breath-ease';
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Share of a creep spent getting up to speed, and again coming to rest. */
const CREEP_RAMP = 0.14;
export const CAMERA_EASE: Record<CameraEasing, (x: number) => number> = {
  quintic: smoothCameraEase,
  // Most of the way is covered early; the rest is a soft settle.
  'hook-snap-settle': (x) => smoothCameraEase(1 - (1 - clamp01(x)) ** 1.35),
  // Constant speed between two soft ends.
  'tense-linear-creep': (x) => {
    const r = CREEP_RAMP, ramp = (s: number) => r * (s ** 3 - s ** 4 / 2), c = clamp01(x), at = c < r ? ramp(c / r) : c > 1 - r ? 1 - r - ramp((1 - c) / r) : c - r / 2;
    return at / (1 - r);
  },
  'slow-breath-ease': (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x)),
};

const CUT_FADE_SEC = 0.25;
/** 0 on the first and last instant of a shot, 1 a quarter second away from them. */
export const cutEnvelope = (time: number, shotSec: number) => { const e = clamp01(Math.min(time, shotSec - time) / CUT_FADE_SEC); return e * e * (3 - 2 * e); };

// ---- The eight presets ---------------------------------------------------------------------------
export type CameraPresetId =
  | 'fighter-kinetic-opener' | 'asphalt-skim-to-viewer' | 'hospital-corridor-push' | 'hospital-door-hold'
  | 'oppenheimer-atmospheric-pullback' | 'whip-tilt-to-reveal' | 'gentle-orbit' | 'golden-years-slow-push';

export interface CameraPresetSpec {
  id: CameraPresetId;
  styleFamily: 'fighter-kinetic' | 'oppenheimer-contemplative' | 'hospital-tense' | 'neutral-cinema';
  focalLengthMm: FocalLengthMm;
  apertureFStop: number;
  shutterAngleDeg: 180;
  bankStrength: number;
  microBreathAmp: number;
  easing: CameraEasing;
  /** The move is over by then and the camera holds; without it the move fills the whole shot. */
  hookLandsWithinSec?: number;
  /** Metres from the hero, who stands at the origin looking along +Z. */
  keyframes: Record<VideoOrientation, SplineCameraKeyframe[]>;
}

type P3 = [number, number, number];
const path = (positions: P3[], looks: P3[]): SplineCameraKeyframe[] => positions.map((position, i) => ({ position, lookAt: looks[Math.min(i, looks.length - 1)] }));
/** An arc of `sweep` degrees; a key every six degrees keeps the curve within a millimetre of the circle. */
const arc = (radius: number, y: number, lookY: number, sweep = 42): SplineCameraKeyframe[] => Array.from({ length: 8 }, (_, i) => { const a = ((0.5 - i / 7) * sweep * Math.PI) / 180; return { position: [radius * Math.sin(a), y, radius * Math.cos(a)], lookAt: [0, lookY, 0] }; });

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetSpec> = {
  'fighter-kinetic-opener': {
    id: 'fighter-kinetic-opener', styleFamily: 'fighter-kinetic', focalLengthMm: 35, apertureFStop: 4.5, shutterAngleDeg: 180, bankStrength: 0.16, microBreathAmp: 0.008, easing: 'hook-snap-settle', hookLandsWithinSec: 1.5,
    keyframes: {
      landscape: path([[-2.4, 0.34, 10.8], [0.65, 0.88, 5.2], [0, 1.44, 2.95]], [[0, 0.55, 0], [0, 1.15, 0], [0, 1.48, 0]]),
      portrait: path([[-1.6, 0.38, 11.8], [0.42, 0.96, 6], [-0.08, 1.46, 3.85]], [[0, 0.45, 0], [0, 1.12, 0], [0, 1.4, 0]]),
    },
  },
  'asphalt-skim-to-viewer': {
    id: 'asphalt-skim-to-viewer', styleFamily: 'fighter-kinetic', focalLengthMm: 35, apertureFStop: 4, shutterAngleDeg: 180, bankStrength: 0.12, microBreathAmp: 0.007, easing: 'hook-snap-settle', hookLandsWithinSec: 1.5,
    keyframes: {
      landscape: path([[0.2, 0.24, 9.5], [0.05, 0.92, 4.8], [0, 1.48, 2.75]], [[0, 0.35, 0], [0, 1.32, 0], [0, 1.52, 0]]),
      portrait: path([[0.1, 0.28, 10.6], [0, 0.98, 5.6], [-0.08, 1.46, 3.65]], [[0, 0.32, 0], [0, 1.24, 0], [0, 1.42, 0]]),
    },
  },
  'hospital-corridor-push': {
    id: 'hospital-corridor-push', styleFamily: 'hospital-tense', focalLengthMm: 40, apertureFStop: 2.8, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0055, easing: 'tense-linear-creep',
    keyframes: {
      landscape: path([[-0.18, 1.34, 8.2], [-0.08, 1.36, 5.4], [0, 1.38, 3.1]], [[0, 1.3, -1.5]]),
      portrait: path([[-0.14, 1.48, 9.2], [-0.06, 1.46, 6.2], [-0.04, 1.42, 3.9]], [[0, 1.18, -1.5]]),
    },
  },
  'hospital-door-hold': {
    id: 'hospital-door-hold', styleFamily: 'hospital-tense', focalLengthMm: 50, apertureFStop: 2.4, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0035, easing: 'slow-breath-ease',
    keyframes: {
      landscape: path([[0.12, 1.42, 3.25], [0.08, 1.42, 2.95]], [[0, 1.36, 0]]),
      portrait: path([[-0.08, 1.48, 4.1], [-0.06, 1.47, 3.78]], [[0, 1.24, 0]]),
    },
  },
  'oppenheimer-atmospheric-pullback': {
    id: 'oppenheimer-atmospheric-pullback', styleFamily: 'oppenheimer-contemplative', focalLengthMm: 65, apertureFStop: 2.8, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0028, easing: 'quintic',
    keyframes: {
      landscape: path([[0.1, 1.48, 2.65], [0.04, 1.62, 5.8], [0, 1.85, 9.4]], [[0, 1.36, 0], [0, 1.42, 0], [0, 1.5, 0]]),
      portrait: path([[-0.06, 1.52, 3.45], [-0.05, 1.72, 7.1], [-0.04, 1.98, 11.2]], [[0, 1.28, 0], [0, 1.34, 0], [0, 1.44, 0]]),
    },
  },
  'whip-tilt-to-reveal': {
    id: 'whip-tilt-to-reveal', styleFamily: 'neutral-cinema', focalLengthMm: 35, apertureFStop: 5.6, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0055, easing: 'quintic',
    keyframes: {
      landscape: path([[0, 0.65, 5.4], [0, 1.68, 4.9]], [[0, 0.1, 0], [0, 1.85, 0]]),
      portrait: path([[0, 0.72, 6.4], [0, 1.72, 5.75]], [[0, 0.08, 0], [0, 1.92, 0]]),
    },
  },
  'gentle-orbit': {
    id: 'gentle-orbit', styleFamily: 'neutral-cinema', focalLengthMm: 40, apertureFStop: 3.2, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0045, easing: 'quintic',
    keyframes: { landscape: arc(4.4, 1.5, 1.25), portrait: arc(5.3, 1.56, 1.18) },
  },
  'golden-years-slow-push': {
    id: 'golden-years-slow-push', styleFamily: 'oppenheimer-contemplative', focalLengthMm: 50, apertureFStop: 2.5, shutterAngleDeg: 180, bankStrength: 0, microBreathAmp: 0.0035, easing: 'quintic',
    keyframes: {
      landscape: path([[0, 1.52, 5.4], [0, 1.44, 3.75]], [[0, 1.34, 0]]),
      portrait: path([[-0.08, 1.58, 6.6], [-0.05, 1.5, 4.75]], [[0, 1.2, 0]]),
    },
  },
};
export const CAMERA_PRESET_IDS = Object.keys(CAMERA_PRESETS) as CameraPresetId[];
export const isCameraPresetId = (id: unknown): id is CameraPresetId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(CAMERA_PRESETS, id);

// ---- Running a preset ----------------------------------------------------------------------------
export interface PresetShot {
  /** Seconds since the shot began, and how long it lasts. */
  time: number; durationSec: number;
  orientation: VideoOrientation;
  /** Where the hero stands, and which way the hero faces (0 = +Z). */
  anchor?: P3; yaw?: number;
  /** Farthest the camera may get from the hero, for rooms too small for the full move. The near end stays as it is. */
  reachM?: number;
  /** A hero who walks: metres a second along x and z, and the second at which the camera stops going along. */
  follow?: { perSec: [number, number]; untilSec: number };
  /** Another lens than the preset's own. */
  focalLengthMm?: number;
  fit?: SensorFitMode;
}
export interface CameraPose {
  eye: P3; at: P3;
  /** Radians, positive leans the picture to the left. */
  roll: number;
  vFovDeg: number; focalLengthMm: number; apertureFStop: number;
  /** Metres to the point the camera looks at: the focus distance. */
  focusM: number;
  /** Blur of a far background for a depth-of-field pass, held below the size where signs grow halos. */
  bokehScale: number;
}

const curves = new Map<string, { eye: THREE.Curve<THREE.Vector3>; at: THREE.Curve<THREE.Vector3>; /** Nearest and farthest key, metres from the hero. */ span: [number, number] }>();
const curvesOf = (id: CameraPresetId, o: VideoOrientation) => {
  const key = `${id}/${o}`, kf = CAMERA_PRESETS[id].keyframes[o];
  let c = curves.get(key);
  if (!c) {
    curves.set(key, (c = { eye: pathThrough(kf.map((k) => k.position)), at: pathThrough(kf.map((k) => k.lookAt)), span: [Math.min(...kf.map(({ position: [x, , z] }) => Math.hypot(x, z))), Math.max(...kf.map(({ position: [x, , z] }) => Math.hypot(x, z)))] }));
    c.eye.arcLengthDivisions = 2000;
  }
  return c;
};
const MAX_BANK = (8 * Math.PI) / 180, MAX_BREATH = 0.012, MAX_BOKEH = 2.4, COC_MM = 0.03;

/** Where the hero is at that second. The camera goes along at the hero's pace and slows down over the last second. */
export const heroAt = ({ time, anchor = [0, 0, 0], follow }: Pick<PresetShot, 'time' | 'anchor' | 'follow'>): P3 => {
  if (!follow) return anchor;
  const left = Math.min(1, Math.max(0, follow.untilSec - time)), walked = Math.min(time, follow.untilSec) - (1 - left) ** 2 / 2;
  return [anchor[0] + follow.perSec[0] * walked, anchor[1], anchor[2] + follow.perSec[1] * walked];
};

/**
 * The camera of a preset at one moment. Depends on nothing but its arguments, so any frame can be worked out on its
 * own: the previous frame, for motion blur, is the same call one frame earlier.
 */
export const cameraPresetPose = (id: CameraPresetId, { time, durationSec, orientation, anchor = [0, 0, 0], yaw = 0, reachM = Infinity, follow, focalLengthMm, fit }: PresetShot): CameraPose => {
  const spec = CAMERA_PRESETS[id], c = curvesOf(id, orientation), moveSec = Math.min(durationSec, spec.hookLandsWithinSec ?? durationSec), ease = CAMERA_EASE[spec.easing];
  // Measured along the path, so the speed does not change where two keys lie closer together.
  const x = time / moveSec, u = c.eye.getUtoTmapping(ease(x), 0), eye = c.eye.getPoint(u), at = c.at.getPoint(u);
  const [close, wide] = c.span;
  if (wide > reachM) {
    const r = Math.hypot(eye.x, eye.z), near = Math.min(close, (close * reachM) / wide + (wide - close) * 0.2, reachM * 0.75), k = wide - close < 0.05 ? reachM / wide : (near + ((r - close) * (reachM - near)) / (wide - close)) / r;
    eye.x *= k; eye.z *= k;
  }
  let roll = 0;
  if (spec.bankStrength > 0) {
    // Lean into the bend in step with the speed, so the horizon is level at rest on both ends.
    const a = c.eye.getTangent(Math.max(0, u - 0.025)), b = c.eye.getTangent(Math.min(1, u + 0.025)), turn = (b.x * a.z - b.z * a.x) / 0.05, speed = (ease(x + 0.01) - ease(x - 0.01)) / 0.02;
    roll = MAX_BANK * Math.tanh((turn * speed * spec.bankStrength) / MAX_BANK);
  }
  const breath = Math.min(MAX_BREATH, spec.microBreathAmp) * cutEnvelope(time, durationSec);
  eye.x += breath * 0.6 * (0.7 * Math.cos(time * 0.65) + 0.3 * Math.sin(time * 1.51 + 0.4));
  eye.y += breath * (0.7 * Math.sin(time * 0.9) + 0.3 * Math.sin(time * 1.93 + 1.1));
  const [ax, ay, az] = heroAt({ time, anchor, follow }), cos = Math.cos(yaw), sin = Math.sin(yaw), world = (p: THREE.Vector3): P3 => [ax + p.x * cos + p.z * sin, ay + p.y, az - p.x * sin + p.z * cos];
  const focusM = eye.distanceTo(at), f = focalLengthMm ?? spec.focalLengthMm;
  return {
    eye: world(eye), at: world(at), roll, vFovDeg: focalLengthToFovDeg(f, orientation, 36, fit).vFovDeg, focalLengthMm: f, apertureFStop: spec.apertureFStop, focusM,
    bokehScale: Math.min(MAX_BOKEH, (f * f) / (spec.apertureFStop * (focusM * 1000 - f)) / COC_MM / 10),
  };
};

/** Films a scene with a named preset. Place it inside the canvas, beside the scene. */
export const PresetCamera: React.FC<{ preset: CameraPresetId; near?: number; far?: number } & PresetShot> = ({ preset, near = 0.1, far = 320, ...shot }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, pose = cameraPresetPose(preset, shot);
  assertDepthRange(near, far);
  camera.position.set(...pose.eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(...pose.at);
  if (pose.roll) camera.rotateZ(pose.roll);
  camera.fov = pose.vFovDeg; camera.near = near; camera.far = far;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return null;
};

/** The field of view to start a canvas with, so its first frame already has the preset's lens. */
export const presetFovDeg = (id: CameraPresetId, orientation: VideoOrientation, fit?: SensorFitMode) => focalLengthToFovDeg(CAMERA_PRESETS[id].focalLengthMm, orientation, 36, fit).vFovDeg;

/**
 * A preset for a stage of the master timeline: the scene decides where the hero is and how far the camera may go
 * (SCENE_SPOTS in sceneBounds.ts). Takes the props MasterComposition gives to an entry of its STAGE_CAMERAS.
 */
export const StagePresetCamera: React.FC<{ preset: string; sceneType: string; time: number; durationSec: number; orientation: VideoOrientation; focalLengthMm?: number }> = ({ preset, sceneType, time, durationSec, orientation, focalLengthMm }) => {
  if (!isCameraPresetId(preset)) throw new Error(`cameraPreset "${preset}" is not one of: ${CAMERA_PRESET_IDS.join(', ')}`);
  const place = placePreset(preset, sceneType);
  if (!place) throw new Error(`cameraPreset "${preset}": the scene ${sceneType} has no place for a camera preset`);
  return React.createElement(PresetCamera, { preset, time, durationSec, orientation, focalLengthMm, anchor: place.anchor, yaw: place.yaw, reachM: place.reachM, follow: place.follow });
};
/** Ready for `Object.assign(STAGE_CAMERAS, STAGE_PRESET_CAMERAS)`. */
export const STAGE_PRESET_CAMERAS = Object.fromEntries(CAMERA_PRESET_IDS.map((id) => [id, StagePresetCamera])) as Record<CameraPresetId, typeof StagePresetCamera>;
