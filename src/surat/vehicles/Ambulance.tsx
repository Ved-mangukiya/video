import React from 'react';
import * as THREE from 'three';
import type { AmbulanceProps, LocalizedSignageConfig, V3, WheelSpec } from './types';
import { Contact, lamp, lampBox, newKit, NumberPlate, Parts, plateFrame, settings, Shell, useKit, usePalette, useShell, type VehicleKit } from './shared/Assembly';
import { archLip, at, bar, bolts, few, frameOf, joinShells, lathe, loft, louvres, outline, pad, part, plateOf, rounded, tube, wheelWell, type Loft, type LoftStation, type Pt } from './shared/geometryHelpers';
import { carSeat, cushion, instruments, steeringWheel, stretcher, wiper } from './shared/interiorParts';
import { computeAckermannAngles, computeLightbarPulse, computeRampHingeTransform, lampLevels, rollAngle } from './shared/kinematics';
import { signBoard, signCopy } from './shared/localizedSignage';
import { leafSprings } from './shared/suspensionParts';
import { useCachedResource } from './shared/disposal';
import { Wheel } from './shared/Wheel';

const R = 0.352, ZF = 1.525, ZR = -1.525, T = 0.83, HINGE = { y: 0.465, z: -2.365, len: 1.62 };
/** The deck is thick: its lower edge touches the road before the middle of the tip does. */
const RAMP_EDGE = 0.0053;
const WHEEL: WheelSpec = { id: 'ambulance', outerRadius: R, tireWidth: 0.215, rimDiameter: 0.381, rimStyle: 'commercial-steel', brakeType: 'disc-ventilated', brakeRadius: 0.14, lugCount: 6, grooves: 3 };
/** Rear brakes sit out of sight behind the deep steel wheels. */
const REAR_WHEEL: WheelSpec = { ...WHEEL, id: 'ambulance-rear', brakeType: 'none' };
const FRONT = { z: ZF, y: R, r: 0.4 }, REAR = { z: ZR, y: R, r: 0.4 };
const PLATES: Array<{ p: V3; r: V3; size: [number, number] }> = [{ p: [0, 0.545, 2.492], r: [0, 0, 0], size: [0.36, 0.12] }, { p: [0.0, 0.392, -2.482], r: [0, Math.PI, 0], size: [0.34, 0.08] }];

/** Livery band and pinstripe, cab and patient windows, screen, rear opening, shut lines. */
const ZONES = `
  float rail = vMark.y;
  float gw = rmax( 0.05 - rail, max( 1.245 - p.y, p.y - 2.0 ), 0.07 );
  gw = max( gw, 1.18 - p.z );
  float gc = rmax( rmax( 1.265 - p.y, p.y - 1.86, 0.05 ), rmax( 0.79 - p.z, rail + 0.06, 0.05 ), 0.05 );
  float gp = max( slab( p.zy, vec2( -0.515, 1.61 ), vec2( 1.135, 0.29 ), 0.06 ), 0.02 - abs( p.z + 0.4 ) );
  g = side > 0.5 ? min( gc, gp ) : ( p.z > 1.1 && p.y > 1.2 ? gw : 9.0 );
  if ( side > 0.5 && gp < 0.03 ) frostK = 0.45 + 0.55 * smoothstep( 1.86, 1.74, p.y );
  t = p.z < -2.3 ? slab( p.xy, vec2( 0.0, 1.35 ), vec2( 0.872, 0.872 ), 0.07 ) : 9.0;
  h = p.z > 1.9 ? slab( vec2( ax, p.y ), vec2( 0.7, 0.865 ), vec2( 0.155, 0.095 ), 0.045 ) : 9.0;
  float band = p.y - 0.925;
  accentK = fill( abs( band ) - 0.085 ) * step( p.z, 2.36 );
  if ( side > 0.45 ) {
    seamK = line( slab( p.zy, vec2( 1.17, 1.13 ), vec2( 0.47, 0.86 ), 0.09 ), 0.0024 ) * fill( rail + 0.03 );
    if ( p.x > 0.0 ) seamK = max( seamK, line( slab( p.zy, vec2( 0.17, 1.24 ), vec2( 0.5, 0.86 ), 0.07 ), 0.0024 ) );
    trimK = fill( abs( p.y - 0.605 ) - 0.045 ) * step( -2.36, p.z ) * step( p.z, 2.05 );
  }
  if ( p.z > 1.86 && p.y > 0.98 ) seamK = max( seamK, line( max( ax - 0.8, p.z - 2.38 ), 0.0024 ) );
  trimK = max( trimK, fill( p.y - 0.33 ) );`;

const S = (z: number, hw: number, floor: number, belt: number, mid: Pt, rail: Pt, brow: Pt, top: number): LoftStation => {
  const h = belt - floor;
  return { z, points: [[0, floor], [hw * 0.86, floor], [hw * 0.965, floor + 0.014], [hw * 0.985, floor + h * 0.28], [hw, floor + h * 0.62], [hw * 0.997, belt], mid, rail, brow, [0, top]] };
};
/** Bonnet rings have no cabin above, so the upper points spread over the lid. */
const N = (z: number, hw: number, floor: number, edge: number, top: number): LoftStation => S(z, hw, floor, edge - 0.03, [hw * 0.975, edge], [hw * 0.92, edge + (top - edge) * 0.45], [hw * 0.55, edge + (top - edge) * 0.86], top);
const BODY: LoftStation[] = [
  N(2.474, 0.74, 0.34, 0.86, 0.885), N(2.462, 0.82, 0.31, 0.93, 0.96), N(2.43, 0.87, 0.285, 0.985, 1.025), N(2.37, 0.905, 0.27, 1.03, 1.08), N(2.25, 0.932, 0.255, 1.075, 1.135), N(2.05, 0.955, 0.245, 1.12, 1.19), N(1.9, 0.965, 0.24, 1.15, 1.225),
  S(1.835, 0.968, 0.238, 1.13, [0.958, 1.175], [0.9, 1.238], [0.52, 1.262], 1.27),
  S(1.79, 0.97, 0.236, 1.13, [0.958, 1.21], [0.885, 1.31], [0.52, 1.345], 1.355),
  S(1.58, 0.976, 0.232, 1.13, [0.95, 1.42], [0.862, 1.68], [0.52, 1.735], 1.75),
  S(1.37, 0.98, 0.228, 1.135, [0.946, 1.58], [0.846, 1.99], [0.52, 2.07], 2.09),
  S(1.27, 0.982, 0.226, 1.14, [0.945, 1.63], [0.848, 2.1], [0.52, 2.2], 2.222),
  S(1.12, 0.984, 0.224, 1.145, [0.95, 1.72], [0.872, 2.2], [0.54, 2.31], 2.33),
  S(0.92, 0.986, 0.222, 1.15, [0.955, 1.8], [0.9, 2.265], [0.58, 2.37], 2.388),
  S(0.7, 0.988, 0.22, 1.15, [0.957, 1.84], [0.914, 2.3], [0.62, 2.392], 2.402),
  S(0.0, 0.988, 0.22, 1.15, [0.957, 1.85], [0.916, 2.31], [0.62, 2.396], 2.405),
  S(-1.0, 0.988, 0.22, 1.15, [0.957, 1.85], [0.916, 2.31], [0.62, 2.396], 2.405),
  S(-2.1, 0.988, 0.225, 1.15, [0.957, 1.85], [0.916, 2.31], [0.62, 2.392], 2.4),
  S(-2.28, 0.982, 0.24, 1.15, [0.951, 1.85], [0.908, 2.298], [0.61, 2.376], 2.384),
  S(-2.35, 0.964, 0.26, 1.15, [0.934, 1.84], [0.89, 2.275], [0.59, 2.345], 2.352),
  S(-2.38, 0.936, 0.28, 1.15, [0.907, 1.83], [0.862, 2.245], [0.57, 2.305], 2.311),
];
const shellOf = (): Loft => loft(BODY, { ring: 5, along: 3, sill: 2, shoulder: 5, arches: [FRONT, REAR], marks: [5, 7] });

const exterior = (s: Loft, o: { steps: boolean; phase: number }) => (hero: boolean): VehicleKit => {
  const k = newKit();
  for (const x of [-1, 1]) {
    // Wheel wells, flared cladding, flaps, springs, side rail.
    for (const a of [FRONT, REAR]) {
      k.add('liner', ...wheelWell(a, x * 0.965, x * (a === FRONT ? 0.46 : 0.36), 0.24));
      const lip = archLip(a, s.sideX, 0.27, 0.016, 0.004); k.add('abs', x > 0 ? lip : at(lip, [0, 0, 0], [0, 0, 0], [-1, 1, 1]));
      k.add('rubber', at(pad(0.24, 0.28, 0.01, 0.004, 1), [x * 0.85, 0.24, a.z - 0.43], [-0.1, 0, 0]));
    }
    leafSprings(k, [x * 0.62, 0.4, ZR], 1.1, 0.14, 5);
    k.add('chassis', at(pad(0.07, 0.12, 4.3, 0.012, 1), [x * 0.42, 0.29, -0.1]));
    // Lamp units: main bowl, inner bowl, amber corner, clear cover from the body itself.
    k.add('abs', at(pad(0.36, 0.24, 0.02, 0.02, 1), [x * 0.7, 0.865, 2.385], [0, x * 0.12, 0]));
    lamp(k, [x * 0.655, 0.866, 2.444], [0, x * 0.05, 0], 0.072, { depth: 0.65, seg: 26, bezel: 'chrome', lens: 'lens' });
    lamp(k, [x * 0.785, 0.876, 2.42], [0, x * 0.2, 0], 0.046, { depth: 0.6, seg: 20, bezel: 'chrome', lens: 'lens' });
    lampBox(k, [x * 0.9, 0.865, 2.398], [0, x * 1.05, 0], 0.07, 0.13, x > 0 ? 'amberL' : 'amberR');
    lamp(k, [x * 0.66, 0.5, 2.489], [0, x * 0.08, 0], 0.046, { depth: 0.5, seg: 18, bezel: 'abs' });
    // Upright rear clusters.
    lampBox(k, [x * 0.905, 1.0, -2.372], [0, Math.PI - x * 0.35, 0], 0.075, 0.17, 'red', 0.03);
    lampBox(k, [x * 0.905, 0.86, -2.372], [0, Math.PI - x * 0.35, 0], 0.075, 0.085, x > 0 ? 'amberL' : 'amberR', 0.03);
    lampBox(k, [x * 0.905, 0.765, -2.372], [0, Math.PI - x * 0.35, 0], 0.075, 0.07, 'reverse', 0.03);
    lampBox(k, [x * 0.8, 2.27, -2.36], [0.3, Math.PI, 0], 0.07, 0.026, 'red', 0.02);
    // Two-arm tow mirrors.
    k.add('chassis', tube([[x * 0.955, 1.33, 1.6], [x * 1.05, 1.35, 1.63], [x * 1.09, 1.4, 1.63], [x * 1.09, 1.62, 1.63], [x * 1.04, 1.68, 1.62], [x * 0.93, 1.66, 1.56]], 0.0115, { seg: 40, ring: 8 }));
    k.add('abs', at(cushion(0.17, 0.05, 0.36, { r: 0.022, crown: 0.012, seg: [10, 16] }), [x * 1.095, 1.5, 1.612], [Math.PI / 2, 0, 0]));
    k.add('mirror', at(new THREE.ShapeGeometry(rounded(0.145, 0.215, 0.018), 5).rotateY(Math.PI), [x * 1.095, 1.55, 1.609]), at(new THREE.ShapeGeometry(rounded(0.145, 0.085, 0.018), 5).rotateY(Math.PI), [x * 1.095, 1.382, 1.609]));
    // Handles, hinges, drip rail, cladding edge.
    k.add('worn', tube([[x * 0.985, 1.1, 0.82], [x * 1.018, 1.095, 0.83], [x * 1.018, 1.095, 0.95], [x * 0.985, 1.1, 0.96]], 0.0095, { seg: 20, ring: 7 }));
    k.add('dark', at(pad(0.008, 0.07, 0.19, 0.003, 1), [x * 0.985, 1.095, 0.89]));
    const drip: V3[] = []; for (let z = 0.95; z > -2.3; z -= 0.2) { const p = s.point(z, 7.12); drip.push([p.x + 0.004, p.y, z]); }
    k.add('paint', x > 0 ? tube(drip, 0.0085, { seg: 30, ring: 6 }) : at(tube(drip, 0.0085, { seg: 30, ring: 6 }), [0, 0, 0], [0, 0, 0], [-1, 1, 1]));
    k.add('abs', bar([x * 0.99, 0.652, 1.05], [x * 0.99, 0.652, -1.05], 0.007, 6), bar([x * 0.99, 0.558, 1.05], [x * 0.99, 0.558, -1.05], 0.007, 6));
    k.add('paint', at(pad(0.012, 0.028, 2.75, 0.005, 1), [x * 0.99, 1.12, -0.93])).add('slate', at(pad(0.004, 0.022, 2.95, 0.0015, 1), [x * 0.988, 1.035, -0.75]));
  }
  // Sliding door on the left: handle, rail and step.
  k.add('worn', tube([[0.985, 1.16, -0.2], [1.022, 1.155, -0.2], [1.022, 0.99, -0.2], [0.985, 0.985, -0.2]], 0.011, { seg: 22, ring: 8 })).add('dark', at(pad(0.008, 0.24, 0.07, 0.003, 1), [0.985, 1.07, -0.2]));
  k.add('chassis', at(pad(0.022, 0.032, 1.45, 0.006, 1), [0.99, 1.235, -1.1])).add('dark', at(pad(0.004, 0.01, 1.4, 0.001, 1), [1.0015, 1.235, -1.1]));
  if (o.steps) {
    for (const x of [-1, 1]) {
      k.add('chrome', tube([[x * 0.9, 0.3, 0.94], [x * 1.0, 0.285, 0.95], [x * 1.012, 0.285, 1.02], [x * 1.012, 0.285, 1.05], [x * 0.9, 0.3, 1.07]], 0.02, { seg: 24, ring: 9 }));
      if (hero) k.add('rubber', at(pad(0.05, 0.008, 0.09, 0.003, 1), [x * 1.01, 0.307, 1.0]));
    }
    k.add('tread', at(pad(0.15, 0.024, 1.15, 0.008, 1), [1.0, 0.295, 0.225])).add('chassis', ...[-0.2, 0.6].map((z) => bar([0.6, 0.3, z], [0.98, 0.282, z], 0.014, 7)));
    if (hero) k.add('rubber', ...Array.from({ length: 5 }, (_, i) => at(pad(0.012, 0.006, 1.08, 0.002, 1), [0.95 + i * 0.026, 0.31, 0.225])));
    k.add('steel', ...bolts([[1.076, 0.295, -0.28], [1.076, 0.295, 0.72], [1.076, 0.295, 0.2]], [1, 0, 0], 0.008));
  }
  // Front: slatted grille over the radiator, deep bumper with a foot recess, tow eyes.
  k.add('dark', at(plateOf(outline([[-0.47, -0.12], [0.47, -0.12], [0.5, 0.14], [-0.5, 0.14]], 0.04), 0.03, 0.004, 6, 1), [0, 0.86, 2.468]));
  for (let i = 0; i < (hero ? 7 : 3); i++) k.add('abs', at(pad(0.96, 0.013, 0.024, 0.004, 1), [0, 0.758 + i * (hero ? 0.034 : 0.09), 2.484], [0.3, 0, 0]));
  k.add('abs', at(frameOf(1.04, 0.3, 0.05, 0.024, 0.026, 0.006), [0, 0.865, 2.482]));
  k.add('absGrey', at(cushion(1.66, 0.085, 0.24, { r: 0.05, crown: 0.012, seg: [26, 12] }), [0, 0.5, 2.395], [Math.PI / 2, 0, 0])).add('dark', at(pad(0.56, 0.05, 0.02, 0.012, 1), [0, 0.415, 2.478]));
  plateFrame(k, PLATES[0].p, PLATES[0].r, PLATES[0].size); plateFrame(k, PLATES[1].p, PLATES[1].r, PLATES[1].size);
  wipers(k, o.phase);
  return k;
};
const wipers = (k: VehicleKit, phase: number) => {
  k.add('abs', at(pad(1.6, 0.016, 0.09, 0.006, 1), [0, 1.244, 1.868], [0.3, 0, 0]));
  wiper(k, [-0.62, 1.262, 1.848], -0.62, 0.46, 0.6, -1.36, 1.2, phase); wiper(k, [0.08, 1.27, 1.852], -0.62, 0.46, 0.6, -1.36, 1.2, phase);
};

/** Bolt-on front guard, kept apart so the body length can be measured without it. */
const guard = (hero: boolean): VehicleKit => {
  const k = newKit();
  k.add('chrome', tube([[-0.44, 0.33, 2.4], [-0.62, 0.34, 2.46], [-0.74, 0.345, 2.54], [-0.62, 0.345, 2.575], [0, 0.345, 2.58], [0.62, 0.345, 2.575], [0.74, 0.345, 2.54], [0.62, 0.34, 2.46], [0.44, 0.33, 2.4]], 0.0255, { seg: 60, ring: 12 }));
  k.add('chrome', tube([[-0.42, 0.345, 2.577], [-0.42, 0.62, 2.577], [-0.4, 0.7, 2.575], [-0.34, 0.732, 2.572], [0.34, 0.732, 2.572], [0.4, 0.7, 2.575], [0.42, 0.62, 2.577], [0.42, 0.345, 2.577]], 0.0235, { seg: 60, ring: 12 }));
  for (const x of [-1, 1]) {
    k.add('rubber', at(cushion(0.062, 0.022, 0.26, { ribs: 8, r: 0.01, crown: 0.003, ribDepth: 0.004, seg: [6, 32] }), [x * 0.42, 0.52, 2.592], [Math.PI / 2, 0, 0]));
    k.add('chassis', at(plateOf(outline([[2.36, 0.28], [2.56, 0.33], [2.56, 0.38], [2.36, 0.42]], 0.015), 0.012, 0.003, 4, 1).rotateY(-Math.PI / 2), [x * 0.44, 0, 0]));
    if (hero) k.add('steel', bolts([[x * 0.448, 0.31, 2.41], [x * 0.448, 0.345, 2.45], [x * 0.448, 0.385, 2.41]], [x, 0, 0], 0.009));
  }
  return k;
};

const roofAndTail = (hero: boolean): VehicleKit => {
  const k = newKit();
  // Beacon bar: feet, metal spine, sirens behind louvres, reflectors inside three covers.
  const y = 2.395, z = 0.98;
  k.pair('chassis', at(pad(0.09, 0.03, 0.16, 0.01, 1), [0.46, y + 0.012, z])).pair('steel', ...bolts([[0.44, y + 0.028, z + 0.09], [0.48, y + 0.028, z - 0.09]], [0, 1, 0], 0.009));
  k.add('alu', at(pad(1.24, 0.022, 0.24, 0.01, 2), [0, y + 0.036, z])).add('abs', at(pad(0.3, 0.052, 0.2, 0.012, 2), [0, y + 0.07, z]));
  if (hero) k.add('alu', ...Array.from({ length: 6 }, (_, i) => at(pad(0.24, 0.004, 0.012, 0.001, 1), [0, y + 0.052 + i * 0.0075, z + 0.104], [0.4, 0, 0])));
  for (const x of [-1, 1]) {
    k.add('reflector', at(new THREE.CylinderGeometry(0.024, 0.03, 0.04, hero ? 10 : 5, 1, false), [x * 0.3, y + 0.064, z]), at(new THREE.CylinderGeometry(0.024, 0.03, 0.04, hero ? 10 : 5), [x * 0.5, y + 0.064, z]));
    k.add('silver', at(pad(0.36, 0.006, 0.18, 0.002, 1), [x * 0.4, y + 0.05, z]));
    k.add('bulb', at(new THREE.SphereGeometry(0.011, 7, 5), [x * 0.3, y + 0.088, z]), at(new THREE.SphereGeometry(0.011, 7, 5), [x * 0.5, y + 0.088, z]));
    k.add(x > 0 ? 'beaconR' : 'beaconB', at(cushion(0.42, 0.074, 0.235, { r: 0.034, crown: 0.004, ribs: 16, along: 'z', ribDepth: 0.0022, seg: [48, 12] }), [x * 0.4, y + 0.0465, z]));
    k.add('beaconA', at(pad(0.05, 0.034, 0.02, 0.006, 2), [x * 0.11, y + 0.075, z + 0.108]));
  }
  // Air conditioner, aerial, camera, brake light, fan vent.
  k.add('paint', at(cushion(0.84, 0.072, 0.98, { r: 0.05, crown: 0.012, seg: [22, 22] }), [0, 2.392, -0.62]));
  k.add('abs', louvres(5, 0.62, 0.012, 0.01).map((g) => at(g, [0, 2.43, -1.108], [0, Math.PI, 0]))).add('dark', at(pad(0.66, 0.05, 0.01, 0.004, 1), [0, 2.43, -1.106]));
  k.add('abs', at(lathe([[0.02, 0], [0.016, 0.02], [0.006, 0.03]], 12), [-0.6, 2.385, 0.45])).add('dark', bar([-0.6, 2.41, 0.45], [-0.6, 2.478, 0.35], 0.0026, 5));
  k.add('abs', at(pad(0.09, 0.05, 0.07, 0.015, 2), [0, 2.315, -2.345])).add('screen', at(new THREE.SphereGeometry(0.014, 10, 7), [0, 2.302, -2.38]));
  lampBox(k, [0, 2.262, -2.386], [0.15, Math.PI, 0], 0.42, 0.022, 'red', 0.016);
  k.add('dark', at(plateOf(rounded(0.3, 0.15, 0.02), 0.008, 0.002, 5, 1).rotateY(Math.PI / 2), [0.937, 2.09, -1.95], [0, 0, 0.11])).add('paint', louvres(6, 0.27, 0.021, 0.014).map((g) => at(g, [0.942, 2.09, -1.95], [0, Math.PI / 2, 0.11])));
  // Step bumper with buffers, exhaust with soot.
  k.add('tread', at(pad(1.88, 0.05, 0.115, 0.01, 1), [0, 0.415, -2.417])).add('chassis', at(pad(1.86, 0.09, 0.05, 0.012, 1), [0, 0.365, -2.44]), at(pad(0.05, 0.08, 0.26, 0.01, 1), [0.5, 0.34, -2.28]), at(pad(0.05, 0.08, 0.26, 0.01, 1), [-0.5, 0.34, -2.28]));
  if (hero) for (let i = 0; i < 26; i++) k.add('steel', at(new THREE.BoxGeometry(0.034, 0.005, 0.007), [-0.89 + i * 0.0712, 0.4415, -2.4 - (i % 2) * 0.034], [0, i % 2 ? 0.7 : -0.7, 0]));
  k.pair('rubber', at(pad(0.09, 0.12, 0.05, 0.012, 2), [0.84, 0.385, -2.452]));
  k.add('heat', tube([[-0.34, 0.24, 0.6], [-0.5, 0.23, -0.6], [-0.58, 0.28, -1.5], [-0.62, 0.26, -2.05], [-0.63, 0.21, -2.3]], 0.025, { seg: 30 }), at(lathe([[0.024, -0.3], [0.09, -0.27], [0.09, 0.27], [0.024, 0.3]], 18).rotateX(Math.PI / 2), [-0.5, 0.26, -0.75]));
  k.add('soot', at(lathe([[0.02, 0.05], [0.02, 0.004], [0.027, 0], [0.0285, 0.05]], 14).rotateX(Math.PI / 2 + 0.2), [-0.63, 0.207, -2.322]));
  // Underside, axle, tank.
  k.add('cast', bar([-0.7, R, ZR], [0.7, R, ZR], 0.042, 12), at(new THREE.SphereGeometry(0.15, few(18, 6), few(12, 4)), [0.02, R, ZR])).add('chassis', at(pad(0.42, 0.22, 0.75, 0.05, 1), [0.62, 0.32, -0.35]), at(pad(1.3, 0.05, 0.12, 0.02, 1), [0, 0.3, ZF]), bar([-0.66, 0.31, ZF], [0.66, 0.31, ZF], 0.035, 8), bar([0.02, 0.34, -1.4], [0.02, 0.38, 0.9], 0.04, 10));
  // Kerb frame of the rear opening.
  k.add('rubber', at(frameOf(1.79, 1.79, 0.08, 0.024, 0.03, 0.006), [0, 1.35, -2.372]));
  return k;
};

/** Cab: dashboard, wheel on the right, seats. Behind it a pale ward with trolley, cabinet and rails. */
const inside = (hero: boolean): VehicleKit => {
  const k = newKit();
  k.add('mat', at(pad(1.72, 0.02, 0.5, 0.008, 1), [0, 0.47, 0.85]), at(pad(0.98, 0.02, 0.8, 0.008, 1), [0, 0.47, 1.49])).add('absGrey', at(pad(1.74, 0.03, 1.78, 0.008, 1), [0, 0.45, -0.22]), at(pad(1.18, 0.03, 0.86, 0.008, 1), [0, 0.45, -1.525]), at(pad(1.74, 0.03, 0.43, 0.008, 1), [0, 0.45, -2.16]));
  k.add('abs', at(cushion(1.84, 0.3, 0.42, { r: 0.08, crown: 0.02, seg: [20, 10] }), [0, 0.98, 1.62]), at(pad(1.7, 0.24, 0.3, 0.05, 2), [0, 0.88, 1.7]), at(pad(0.96, 0.3, 0.2, 0.04, 2), [0, 0.66, 1.72])); instruments(k, [-0.44, 1.32, 1.5], 0.38, 0.055);
  k.add('screen', at(pad(0.24, 0.13, 0.016, 0.008, 1), [0, 1.19, 1.41], [0.2, 0, 0])).add('absGrey', at(pad(0.16, 0.05, 0.03, 0.008, 1), [0, 1.06, 1.42]));
  steeringWheel(k, [-0.44, 1.2, 1.36], [0.72, Math.PI, 0], 0.205, 0.016);
  k.add('grip', at(new THREE.SphereGeometry(0.026, 10, 8), [-0.08, 0.98, 1.2])).add('steel', bar([-0.08, 0.5, 1.3], [-0.08, 0.96, 1.2], 0.009, 7));
  for (const x of [-0.44, 0.46]) carSeat(k, [x, 0.48, 0.96], { w: 0.54, h: 0.36, back: 0.64, mat: 'vinyl' });
  // Bulkhead with a small window frame, cabinet, ceiling rail, trolley, bench.
  k.add('sage', at(pad(1.78, 0.98, 0.03, 0.01, 1), [0, 0.95, 0.56]), at(pad(1.7, 0.3, 0.03, 0.01, 1), [0, 2.12, 0.56]), at(pad(0.36, 1.6, 1.4, 0.03, 1), [-0.7, 1.26, -0.35]), at(pad(0.32, 0.11, 1.7, 0.02, 1), [0.7, 0.815, -1.2]), at(pad(0.32, 0.36, 0.7, 0.03, 1), [0.7, 0.65, -0.72]));
  if (hero) k.add('white', ...[0, 1, 2].flatMap((i) => [0.78, 1.24].map((y) => at(pad(0.012, 0.42, 0.42, 0.01, 1), [-0.515, y, -0.82 + i * 0.46])))).add('chrome', ...[0, 1, 2].map((i) => bar([-0.5, 1.02, -0.72 + i * 0.46], [-0.5, 1.02, -0.62 + i * 0.46], 0.006, 6)));
  k.add('vinyl', at(cushion(0.34, 0.08, 1.7, { r: 0.03, crown: 0.01, seg: [8, 24] }), [0.7, 0.87, -1.2]));
  k.add('chrome', bar([0.18, 2.1, 0.4], [0.18, 2.1, -2.2], 0.014, 8), bar([-0.3, 2.1, 0.4], [-0.3, 2.1, -2.2], 0.014, 8));
  if (hero) stretcher(k, [0.05, 0.47, -1.25]);
  return k;
};

/** One rear leaf, hung from its hinge edge at x = 0 and reaching towards the seam at -s. */
const leaf = (s: 1 | -1) => (hero: boolean): VehicleKit => {
  const k = newKit(), w = 0.866, cx = -s * (w / 2 + 0.006), y0 = 1.35;
  const sh = rounded(w, 1.726, 0.055); sh.holes.push(rounded(0.56, 0.5, 0.06).getPoints(6).reduce((q, p, i) => { if (i) q.lineTo(p.x, p.y + 0.4); else q.moveTo(p.x, p.y + 0.4); return q; }, new THREE.Path()));
  k.add('paint', at(plateOf(sh, 0.045, 0.012, 8, 2), [cx, y0, 0]));
  k.add('accent', at(new THREE.PlaneGeometry(w - 0.03, 0.17).rotateY(Math.PI), [cx, 0.925, -0.0232]));
  k.add('rubber', at(frameOf(0.6, 0.54, 0.075, 0.03, 0.02, 0.006), [cx, y0 + 0.4, -0.018]), at(pad(0.02, 1.7, 0.035, 0.006, 1), [-s * (w + 0.008), y0, 0.004]));
  k.add('privacy', at(new THREE.ShapeGeometry(rounded(0.57, 0.51, 0.06), 6).rotateY(Math.PI), [cx, y0 + 0.4, -0.012]));
  for (const y of [0.78, 1.95]) {
    k.add('steel', at(lathe([[0.004, -0.055], [0.016, -0.052], [0.016, 0.052], [0.004, 0.055]], 14), [0.002, y, -0.028]), at(plateOf(rounded(0.13, 0.07, 0.014), 0.008, 0.002, 5, 1), [-s * 0.075, y, -0.027]));
    k.add('steel', bolts([[-s * 0.05, y + 0.018, -0.032], [-s * 0.05, y - 0.018, -0.032], [-s * 0.11, y + 0.018, -0.032], [-s * 0.11, y - 0.018, -0.032]], [0, 0, -1], 0.007));
  }
  k.add('rubber', at(new THREE.CylinderGeometry(0.02, 0.024, 0.025, few(14, 6)).rotateX(Math.PI / 2), [-s * 0.08, 1.2, -0.034]));
  if (s < 0) {
    // Locking bar, keepers and paddle on the right-hand leaf beside the seam.
    const x = w - 0.075;
    k.add('steel', bar([x, 0.56, -0.044], [x, 2.12, -0.044], 0.0105, 10), ...[0.6, 0.86, 1.3, 1.75, 2.08].map((y) => at(pad(0.05, 0.03, 0.026, 0.006, 1), [x, y, -0.036])));
    k.add('worn', tube([[x, 1.05, -0.05], [x - 0.02, 1.052, -0.068], [x - 0.12, 1.05, -0.07], [x - 0.2, 1.045, -0.066]], 0.0115, { seg: 16, ring: 8 }), at(pad(0.09, 0.13, 0.014, 0.006, 1), [x - 0.16, 1.02, -0.028]));
  }
  if (hero) k.add('white', at(pad(w - 0.12, 0.74, 0.012, 0.012, 1), [cx, 0.98, 0.024])).add('chrome', tube([[cx - 0.2, 1.42, 0.022], [cx - 0.2, 1.42, 0.062], [cx + 0.2, 1.42, 0.062], [cx + 0.2, 1.42, 0.022]], 0.008, { seg: 20, ring: 8 })).add('vinyl', at(pad(w - 0.2, 0.22, 0.02, 0.012, 1), [cx, 0.86, 0.034]));
  return k;
};
const ramp = (hero: boolean): VehicleKit => {
  const k = newKit(), L = HINGE.len;
  k.add('tread', at(pad(0.98, L - 0.06, 0.016, 0.005, 1), [0, L / 2, 0]));
  k.pair('alu', at(pad(0.032, L - 0.05, 0.05, 0.008, 1), [0.505, L / 2, 0.014])).pair('hazard', at(pad(0.024, L - 0.1, 0.004, 0.001, 1), [0.505, L / 2, 0.041]));
  if (hero) for (let i = 0; i < 15; i++) for (let j = 0; j < 8; j++) k.add('steel', at(new THREE.BoxGeometry(0.05, 0.007, 0.005), [-0.42 + j * 0.12 + (i % 2) * 0.03, 0.08 + i * 0.1, 0.0095], [0, 0, (i + j) % 2 ? 0.7 : -0.7]));
  // The rubber tip tapers to the ground line at the end of the deck.
  k.add('rubber', at(pad(1.0, 0.07, 0.014, 0.005, 1), [0, L - 0.035, 0.0]));
  k.add('steel', bar([-0.53, 0, 0], [0.53, 0, 0], 0.013, 10)).pair('chrome', bar([0.47, 0.06, -0.025], [0.47, 0.52, -0.025], 0.009, 8)).pair('chassis', bar([0.47, 0.4, -0.025], [0.47, 0.72, -0.025], 0.014, 8));
  return k;
};

/** All lettering on one sheet: flank, brow, bonnet (mirrored) and the two halves for the rear leaves. */
const useSigns = (c: LocalizedSignageConfig) => {
  const id = JSON.stringify(c);
  return useCachedResource(`amb-signs:${id}`, () => {
    const t = signCopy(c), ink = '#27557c', red = '#8f2f2f';
    const rows: Array<[THREE.CanvasTexture, number, number, number, number]> = [
      [signBoard({ w: 1024, h: 320, ink: red, lines: [t.primary, t.service || t.secondary], emblem: ink }), 0, 0, 1024, 320],
      [signBoard({ w: 1024, h: 150, ink: red, lines: [t.primary] }), 0, 330, 1024, 150],
      [signBoard({ w: 1024, h: 170, ink: red, lines: [t.primary], mirror: c.mirrorHoodText !== false }), 0, 490, 1024, 170],
      [signBoard({ w: 1024, h: 170, ink: red, lines: [t.primary] }), 0, 670, 1024, 170],
      [signBoard({ w: 1024, h: 130, ink, lines: [t.secondary] }), 0, 850, 1024, 130],
    ];
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const x = cv.getContext('2d')!; rows.forEach(([b, u, v, w, h]) => x.drawImage(b.image as HTMLCanvasElement, u, v, w, h));
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 12;
    const m = new THREE.MeshPhysicalMaterial({ map, transparent: true, alphaTest: 0.02, roughness: 0.42, clearcoat: 0.72, clearcoatRoughness: 0.18, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    /** Sign panel laid on the body: corners are dropped onto the surface by `drop`. */
    const panel = (w: number, h: number, row: [number, number], span: [number, number], place: (u: number, v: number) => V3) => {
      const g = new THREE.PlaneGeometry(w, h, 12, 4), p = g.getAttribute('position'), uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = uv.getY(i); p.setXYZ(i, ...place(u - 0.5, v - 0.5)); uv.setXY(i, span[0] + (span[1] - span[0]) * u, 1 - (row[0] + (row[1] - row[0]) * (1 - v)) / 1024); }
      g.computeVertexNormals();
      return g;
    };
    return { m, panel, tex: map };
  }, (r) => { r.m.dispose(); r.tex.dispose(); });
};
const spill = () => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 128, 2, 32, 128, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.4, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.setTransform(1, 0, 0, 4, 0, -384); x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  return new THREE.CanvasTexture(c);
};

/** High-roof ambulance for a hospital forecourt. Ground centre at the origin, nose to +Z, driver on the right (-X). */
export const Ambulance: React.FC<AmbulanceProps> = (props) => {
  const {
    position = [0, 0, 0], rotationY = 0, steer = 0, bodyColor = '#ecebe6', accentColor = '#8f3434', platePrefix = 'GJ 05', plateNumber = 'AM 2048', sirenActive = false, rampDeployPhase = 0, rearDoorsOpenPhase = 0,
    signage = { locale: 'hi' }, showBullBar = true, showSideSteps = true, interiorDomeOn = true, spillIntensity = 0.65, wiperPhase = 0, showContactShadow = true, lights, timeSeconds = 0, name = 'Ambulance',
  } = props;
  const { hero, dust, wet, lit } = settings(props), roll = rollAngle(props.wheelAngle, props.distanceMeters, R), ack = computeAckermannAngles(steer, ZF - ZR, T * 2, 0.48);
  const pulse = sirenActive ? computeLightbarPulse(timeSeconds) : { red: 0, blue: 0, amber: 0 };
  const pal = usePalette('ambulance', { body: bodyColor, accent: accentColor, coat: 0.9, coatRough: 0.12, dust, wet, zones: ZONES, belt: 0.95, dial: 'ambulance', spray: [[ZF, R, 0.4], [ZR, R, 0.4]], levels: { ...lampLevels(lights, timeSeconds), red: pulse.red * 1.7, blue: pulse.blue * 2.4, amber: pulse.amber * 1.6 } });
  const shells = useShell('ambulance', () => {
    const s = shellOf(), g = s.geometry;
    return { loft: s, shell: g, glass: part(g, (p) => p.y > 1.18 && p.z > -1.8 && p.y < 2.1, -0.004), inner: part(g, (p) => p.z < 1.86 && p.z > -2.34, -0.03, true), lens: part(g, (p) => p.z > 2.2 && p.y > 0.7 && p.y < 1.05, 0.001) };
  }, hero);
  const open = THREE.MathUtils.clamp(Math.max(rearDoorsOpenPhase, rampDeployPhase > 0 ? 1 : 0), 0, 1) * THREE.MathUtils.degToRad(105), shut = open < 0.01;
  // The largest model by far, and never seen from closer than a few metres.
  const limit = hero ? 0.005 : undefined;
  const main = useKit(`ambulance:${showSideSteps}:${shut}:${wiperPhase.toFixed(3)}`, (h) => {
    const k = exterior(shells.loft, { steps: showSideSteps, phase: wiperPhase })(h).absorb(roofAndTail(h));
    if (h) k.absorb(inside(h)).add('reflector', part(shells.shell, (p) => p.z > 2.2 && p.y > 0.7 && p.y < 1.03 && Math.abs(p.x) > 0.48, -0.05));
    // Shut doors never move, so they join the body.
    if (shut) for (const s of [1, -1] as const) k.absorb(leaf(s)(h), new THREE.Matrix4().makeTranslation(s * 0.876, 0, -2.375));
    return k;
  }, hero, limit, lit || sirenActive);
  const bar0 = useKit('ambulance-guard', guard, hero, limit), left = useKit('ambulance-leaf-l', leaf(1), hero, limit), right = useKit('ambulance-leaf-r', leaf(-1), hero, limit), deck = useKit('ambulance-ramp', ramp, hero, limit);
  const signs = useSigns({ mirrorHoodText: true, ...signage });
  const letters = useCachedResource(`amb-letters:${hero}`, () => {
    const s = shells.loft, y = (z: number, x: number) => { let lo = 5, hi = 9; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (s.point(z, m).x > x) lo = m; else hi = m; } return s.point(z, lo).y; };
    const flank = (side: 1 | -1) => signs.panel(1, 1, [0, 320], [0, 1], (u, v) => { const py = 2.1 + v * 0.3, z = -0.62 - side * u * 0.96; return [side * (s.sideX(z, py) + 0.004), py, z]; });
    const roofZ = (v: number) => 1.225 - v * 0.13;
    return {
      fixed: [joinShells([flank(1), flank(-1), signs.panel(1, 1, [330, 480], [0, 1], (u, v) => [u * 1.02, y(roofZ(v), Math.abs(u) * 1.02) + 0.004, roofZ(v) + 0.004]), signs.panel(1, 1, [490, 660], [0, 1], (u, v) => { const z = 2.13 - v * 0.24; return [u * 1.16, y(z, Math.abs(u) * 1.16) + 0.004, z]; })])],
      // Each leaf carries its own half, clear of the seam.
      left: [joinShells([signs.panel(1, 1, [670, 840], [0, 0.5], (u, v) => [-0.44 - u * 0.78, 2.105 + v * 0.13, -0.026]), signs.panel(1, 1, [850, 980], [0, 1], (u, v) => [-0.41 - u * 0.62, 1.345 + v * 0.079, -0.026])])],
      right: [joinShells([signs.panel(1, 1, [670, 840], [0.5, 1], (u, v) => [0.44 - u * 0.78, 2.105 + v * 0.13, -0.026]), signs.panel(1, 1, [850, 980], [0, 1], (u, v) => [0.41 - u * 0.62, 1.345 + v * 0.079, -0.026])])],
    };
  }, (l) => [...l.fixed, ...l.left, ...l.right].forEach((g) => g.dispose()));
  const pool = useCachedResource('amb-spill', spill, (t) => t.dispose());
  const tip = computeRampHingeTransform(rampDeployPhase, HINGE.y - RAMP_EDGE, HINGE.len), showRamp = hero || rampDeployPhase > 0;
  const signMesh = (gs: THREE.BufferGeometry[]) => gs.map((g) => <mesh key={g.uuid} geometry={g} material={signs.m} receiveShadow renderOrder={3} />);
  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <Shell g={hero ? { shell: shells.shell, shellGlass: shells.glass, inner: shells.inner, shellLens: shells.lens } : { shell: shells.shell, shellGlass: shells.glass }} pal={pal} zones={ZONES} id="ambulance" />
      <Parts kit={main} pal={pal} />
      {signMesh(letters.fixed)}
      {hero && <NumberPlate prefix={platePrefix} number={plateNumber} commercial at={PLATES} />}
      {showBullBar && <group userData={{ isAccessory: true }}><Parts kit={bar0} pal={pal} /></group>}
      {([[1, left, letters.left], [-1, right, letters.right]] as const).map(([s, kit, g]) => (
        <group key={s} name={s > 0 ? 'Rear_Door_Left' : 'Rear_Door_Right'} position={[s * 0.876, 0, -2.375]} rotation={[0, s * open, 0]} userData={{ isAccessory: !shut }}>{!shut && <Parts kit={kit} pal={pal} />}{signMesh(g)}</group>
      ))}
      {showRamp && <group name="Stretcher_Ramp" position={[0, HINGE.y, HINGE.z + (rampDeployPhase > 0 ? 0 : 0.09)]} rotation={[tip.rotX, 0, 0]} userData={{ isAccessory: true }}><Parts kit={deck} pal={pal} /></group>}
      {([[T, ZF, 1, ack.left], [-T, ZF, -1, ack.right], [T, ZR, 1, 0], [-T, ZR, -1, 0]] as Array<[number, number, 1 | -1, number]>).map(([x, z, s, a]) => <Wheel key={`${x}${z}`} spec={z > 0 ? WHEEL : REAR_WHEEL} position={[x, R, z]} side={s} angle={roll} steer={a} pal={pal} hero={hero} limit={limit} />)}
      {hero && interiorDomeOn && <pointLight position={[0, 2.15, -0.9]} color="#fff0da" intensity={2.2} distance={3.2} decay={2} />}
      {sirenActive && ([['#ff2a22', pulse.red, 0.42], ['#2a6cff', pulse.blue, -0.42]] as const).map(([c, p, x]) => (
        <group key={c} userData={{ excludeFromBounds: true }}>
          <pointLight position={[x, 2.72, 0.98]} color={c} intensity={9 * p * spillIntensity} distance={9} decay={2} />
          {wet > 0.1 && <mesh position={[x * 3.4, 0.007, 2.3]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}><planeGeometry args={[1.7, 4.6]} /><meshBasicMaterial map={pool} color={c} transparent opacity={0.5 * p * wet * spillIntensity} blending={THREE.AdditiveBlending} depthWrite={false} polygonOffset polygonOffsetFactor={-3} /></mesh>}
        </group>
      ))}
      {sirenActive && wet > 0.1 && <mesh position={[0, 0.007, 3.1]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3} userData={{ excludeFromBounds: true }}><planeGeometry args={[0.8, 3]} /><meshBasicMaterial map={pool} color="#ffa026" transparent opacity={0.22 * pulse.amber * wet * spillIntensity} blending={THREE.AdditiveBlending} depthWrite={false} polygonOffset polygonOffsetFactor={-3} /></mesh>}
      {showContactShadow && <Contact size={[2.7, 5.8]} strength={1} tyres={[T, -T].flatMap((x) => [ZF, ZR].map((z) => [x, z, 0.48, 0.7] as [number, number, number, number]))} />}
    </group>
  );
};
