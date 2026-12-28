import * as THREE from 'three';
import type { VehicleLightingState } from '../types';

/** Forward travel is +Z and the axle is +X, so a positive angle rolls the top of the wheel forwards. */
export const rollAngle = (wheelAngle: number | undefined, distance: number | undefined, radius: number) => wheelAngle ?? (distance ?? 0) / radius;

export function computeAckermannAngles(centerSteer: number, wheelbase: number, track: number, max = 0.54): { left: number; right: number } {
  const d = THREE.MathUtils.clamp(centerSteer, -max, max);
  if (Math.abs(d) < 1e-4) return { left: 0, right: 0 };
  const R = wheelbase / Math.tan(Math.abs(d)), h = track / 2, s = Math.sign(d);
  const inner = s * Math.atan(wheelbase / Math.max(0.5, R - h)), outer = s * Math.atan(wheelbase / (R + h));
  return d > 0 ? { left: inner, right: outer } : { left: outer, right: inner };
}

/**
 * Drop that keeps a round tyre crown on the road when a two-wheeler leans about the origin.
 * The lowest crown point sits at crownR below the crown centre whatever the lean, while the
 * centre itself moves from crownR to crownR * cos(lean).
 */
export const getWheelContactDropY = (lean: number, crownR: number): number => crownR * (1 - Math.cos(lean));

/** World ground point expressed in the leaning chassis, so a stand foot rests exactly on y = 0. */
export function solveKickstandEndpoint(x: number, z: number, lean: number, drop: number): [number, number, number] {
  const c = Math.cos(lean), s = Math.sin(lean), y = -drop;
  return [x * c + y * s, -x * s + y * c, z];
}

/** Ramp from upright (0) to resting with its tip on y = 0 (1). */
export function computeRampHingeTransform(phase: number, hingeY = 0.465, length = 1.62): { rotX: number; tipY: number; tipOffsetZ: number } {
  const t = THREE.MathUtils.clamp(phase, 0, 1), eased = t * t * (3 - 2 * t);
  const rotX = -eased * (Math.PI / 2 + Math.asin(THREE.MathUtils.clamp(hingeY / length, 0, 0.99)));
  return { rotX, tipY: hingeY + Math.cos(rotX) * length, tipOffsetZ: Math.sin(rotX) * length };
}

/** Two quick bursts per side, then a pause: the cadence of a real beacon rather than a sine wave. */
export function computeLightbarPulse(time: number): { red: number; blue: number; amber: number } {
  const c = ((time % 0.85) + 0.85) % 0.85;
  const burst = (a: number, b: number) => ((c >= a && c < a + 0.08) || (c >= b && c < b + 0.08) ? 1 : 0.08);
  return { red: burst(0, 0.14), blue: burst(0.42, 0.56), amber: (c >= 0.28 && c < 0.36) || (c >= 0.7 && c < 0.78) ? 0.85 : 0.06 };
}

/** Lamp brightness for the current state; indicators blink from time, never from a clock. */
export const lampLevels = (l: VehicleLightingState = {}, time = 0) => {
  const blink = Math.floor(time / 0.42) % 2 === 0 ? 2.6 : 0;
  return {
    head: l.highBeam ? 4.2 : l.headlights ? 2.8 : 0,
    tail: l.brakeLights ? 3.2 : l.headlights ? 0.95 : 0,
    left: l.leftIndicator || l.hazard ? blink : 0,
    right: l.rightIndicator || l.hazard ? blink : 0,
    reverse: l.reverseLights ? 2.1 : 0,
  };
};
