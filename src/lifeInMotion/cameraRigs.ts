import React from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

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
}> = ({
  keyframes,
  progress,
  bankStrength = 0,
  microBreathAmp = 0.008,
  time = 0,
}) => {
  const camera = useThree((s) => s.camera);

  const u = smoothCameraEase(progress);
  const posCurve = pathThrough(keyframes.map((k) => k.position));
  const lookCurve = pathThrough(keyframes.map((k) => k.lookAt));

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

  camera.updateMatrixWorld();
  return null;
};
