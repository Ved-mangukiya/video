import React from 'react';
import * as THREE from 'three';
import type { CommuterBikeProps, V3, WheelSpec } from './types';
import { Contact, lamp, lampBox, newKit, NumberPlate, Parts, plateFrame, settings, Shell, Steer, useKit, usePalette, useShell, type VehicleKit } from './shared/Assembly';
import { at, bar, bolts, lathe, loft, mudguard, outline, pad, plateOf, rounded, tube, type Pt } from './shared/geometryHelpers';
import { barEnd, cushion, mirrorHead, piping } from './shared/interiorParts';
import { getWheelContactDropY, lampLevels, rollAngle, solveKickstandEndpoint } from './shared/kinematics';
import { forkLeg, shock } from './shared/suspensionParts';
import { Wheel } from './shared/Wheel';

const R = 0.308, ZF = 0.618, ZR = -0.618, CROWN = 0.036;
const SPOKED: WheelSpec = { id: 'bike', outerRadius: R, tireWidth: 0.08, rimDiameter: 0.4572, rimStyle: 'spoke-wire', brakeType: 'drum', brakeRadius: 0.066, lugCount: 0, grooves: 2 };
const ALLOY: WheelSpec = { ...SPOKED, id: 'bike-alloy', rimStyle: 'alloy-5-twin', lugCount: 5 };
const PLATE: { p: V3; r: V3; size: [number, number] } = { p: [0, 0.505, -0.99], r: [-0.2, Math.PI, 0], size: [0.2, 0.1] };
/** Two slim tank stripes that sweep up towards the bars. No lettering. */
const ZONES = `{ float w = p.y - 0.735 - ( p.z - 0.1 ) * 0.16; accentK = max( fill( abs( w ) - 0.011 ), fill( abs( w - 0.021 ) - 0.0028 ) ) * step( 0.5, side ) * step( -0.06, p.z ) * step( p.z, 0.33 ); }`;

const tank = () => loft(([
  [0.392, 0.035, 0.735, 0.775, 0.8], [0.375, 0.085, 0.705, 0.77, 0.828], [0.3, 0.14, 0.68, 0.768, 0.858], [0.19, 0.158, 0.67, 0.765, 0.872], [0.07, 0.136, 0.668, 0.755, 0.86], [-0.04, 0.115, 0.672, 0.74, 0.82], [-0.1, 0.092, 0.685, 0.735, 0.79], [-0.12, 0.05, 0.7, 0.735, 0.77],
] as const).map(([z, w, b, m, t]) => ({ z, points: [[0.03, b + 0.02], [w * 0.72, b], [w * 0.96, b + (m - b) * 0.3], [w, m], [w * 0.9, m + (t - m) * 0.5], [w * 0.6, t - (t - m) * 0.14], [w * 0.25, t - 0.002], [0, t]] as Pt[] })), { ring: 4, along: 4, crease: [1] }).geometry;
/** Slim tail and side panels continue the tank line under the seat. */
const tail = () => loft(([[-0.12, 0.085, 0.665, 0.748], [-0.3, 0.108, 0.66, 0.748], [-0.55, 0.122, 0.665, 0.755], [-0.72, 0.112, 0.68, 0.768], [-0.82, 0.088, 0.695, 0.772], [-0.875, 0.06, 0.71, 0.768]] as const).map(([z, w, b, t]) => ({ z, points: [[0.05, b], [w * 0.92, b + 0.004], [w, b + (t - b) * 0.4], [w * 0.92, t - 0.012], [w * 0.7, t], [0, t]] as Pt[] })), { ring: 3, along: 3, crease: [1] }).geometry;

const drive = (o: { saree: boolean; stand: boolean; lean: number; drop: number }) => (hero: boolean): VehicleKit => {
  const k = newKit();
  // Frame.
  k.add('chassis', bar([0, 0.8, 0.408], [0, 0.665, 0.471], 0.024, 14), tube([[0, 0.765, 0.422], [0, 0.695, 0.18], [0, 0.638, -0.06]], 0.019, { seg: 14 }));
  k.pair('chassis',
    tube([[0.032, 0.68, 0.46], [0.085, 0.54, 0.365], [0.088, 0.36, 0.26], [0.085, 0.205, 0.165], [0.085, 0.195, -0.08], [0.092, 0.265, -0.165]], 0.0135, { seg: 40, ring: 9 }),
    tube([[0.088, 0.638, -0.06], [0.112, 0.668, -0.42], [0.112, 0.695, -0.82]], 0.0118, { seg: 14 }),
    tube([[0.095, 0.285, -0.175], [0.142, 0.345, -0.46], [0.112, 0.668, -0.48]], 0.0105, { seg: 18 }),
    bar([0.085, 0.638, -0.06], [0.092, 0.265, -0.165], 0.012),
    at(pad(0.026, 0.044, 0.47, 0.007, 1), [0.105, 0.297, -0.39], [0.05, 0, 0]));
  k.pair('chassis', at(plateOf(outline([[-0.05, -0.05], [0.055, -0.03], [0.01, 0.07]], 0.012), 0.007, 0.002, 4, 1).rotateY(Math.PI / 2), [0.1, 0.29, -0.16]));
  k.pair('steel', ...bolts([[0.119, 0.308, -0.618], [0.106, 0.285, -0.165]], [1, 0, 0], 0.012, 0.012), at(pad(0.008, 0.02, 0.05, 0.002, 1), [0.12, 0.308, -0.65]));
  // Engine: crankcase, domed covers, sloping finned barrel and head.
  k.add('cast', at(pad(0.17, 0.2, 0.27, 0.05, 3), [0, 0.305, 0.0]), at(pad(0.12, 0.12, 0.16, 0.04, 2), [0, 0.37, -0.1]));
  const cover = (pts: Pt[], depth: number, x: number) => at(plateOf(outline(pts, 0.045), depth, depth * 0.34, 8, 3).rotateY(-Math.PI / 2), [x, 0, 0]);
  k.add('cast', cover([[0.14, 0.24], [0.15, 0.34], [0.1, 0.405], [-0.02, 0.4], [-0.13, 0.36], [-0.13, 0.27], [-0.05, 0.215], [0.08, 0.205]], 0.05, -0.1));
  k.add('cast', cover([[0.13, 0.26], [0.12, 0.35], [0.04, 0.385], [-0.05, 0.35], [-0.07, 0.27], [0, 0.22], [0.08, 0.22]], 0.044, 0.098));
  k.add('alu', at(lathe([[0.002, 0.012], [0.045, 0.01], [0.056, 0.002], [0.058, -0.004]], 24).rotateZ(Math.PI / 2), [-0.124, 0.3, 0.055]), at(lathe([[0.002, 0.012], [0.04, 0.01], [0.05, 0.002]], 22).rotateZ(-Math.PI / 2), [0.119, 0.305, 0.035]));
  k.add('steel', bolts([[-0.125, 0.225, 0.08], [-0.125, 0.25, 0.128], [-0.125, 0.34, 0.134], [-0.125, 0.39, 0.085], [-0.125, 0.387, -0.02], [-0.125, 0.348, -0.115], [-0.125, 0.28, -0.115], [-0.125, 0.232, -0.045]], [-1, 0, 0], 0.0058), bolts([[0.12, 0.235, 0.07], [0.12, 0.27, 0.115], [0.12, 0.34, 0.108], [0.12, 0.37, 0.04], [0.12, 0.34, -0.04], [0.12, 0.275, -0.055]], [1, 0, 0], 0.0058));
  k.add('abs', at(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 10).rotateZ(Math.PI / 2), [-0.126, 0.375, -0.06]));
  const slope = 1.257, base = new THREE.Vector3(0, 0.355, 0.1), dir = new THREE.Vector3(0, Math.cos(slope), Math.sin(slope)), on = (d: number): V3 => base.clone().addScaledVector(dir, d).toArray();
  k.add('cast', at(new THREE.CylinderGeometry(0.05, 0.054, 0.2, 20), on(0.08), [slope, 0, 0]));
  for (let i = 0; i < 9; i++) k.add('alu', at(plateOf(rounded(0.142 - (i > 6 ? 0.008 : 0), 0.128, 0.024), 0.0045, 0.0012, 4, 1).rotateX(Math.PI / 2), on(0.012 + i * 0.013), [slope, 0, 0]));
  k.add('cast', at(pad(0.128, 0.05, 0.118, 0.018, 2), on(0.15), [slope, 0, 0]), at(pad(0.1, 0.03, 0.09, 0.012, 2), on(0.185), [slope, 0, 0]));
  for (let i = 0; i < (hero ? 4 : 0); i++) k.add('alu', at(plateOf(rounded(0.136, 0.124, 0.02), 0.004, 0.001, 4, 1).rotateX(Math.PI / 2), on(0.133 + i * 0.011), [slope, 0, 0]));
  k.add('white', bar([0.05, 0.42, 0.25], [0.085, 0.44, 0.262], 0.008, 8)).add('rubber', tube([[0.085, 0.44, 0.262], [0.1, 0.49, 0.24], [0.06, 0.57, 0.16], [0.02, 0.65, 0.1]], 0.0045, { seg: 18, ring: 6 }));
  // Carburettor, intake boot and air box.
  k.add('alu', at(pad(0.055, 0.075, 0.06, 0.014, 2), [0, 0.475, 0.055]), at(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 14), [0, 0.525, 0.055]));
  k.add('rubber', tube([[0, 0.43, 0.12], [0, 0.47, 0.1], [0, 0.48, 0.03]], 0.02, { seg: 10 }), at(lathe([[0.026, 0], [0.033, 0.01], [0.026, 0.02], [0.034, 0.03], [0.027, 0.04], [0.036, 0.05], [0.03, 0.062], [0.04, 0.075]], 16).rotateX(-Math.PI / 2), [0, 0.48, 0.02]));
  k.add('abs', at(pad(0.15, 0.17, 0.16, 0.03, 2), [0, 0.51, -0.14]), at(pad(0.13, 0.13, 0.09, 0.02, 1), [0, 0.515, -0.255]));
  k.pair('paint', at(plateOf(outline([[0.07, 0.62], [-0.02, 0.43], [-0.2, 0.42], [-0.34, 0.6], [-0.37, 0.68], [0.05, 0.68]], 0.04), 0.022, 0.009, 8, 3).rotateY(-Math.PI / 2), [0.118, 0, 0]));
  k.pair('accent', at(pad(0.004, 0.012, 0.15, 0.002, 1), [0.1295, 0.565, -0.14], [0.28, 0, 0]));
  // Fuel tap and line, cap.
  k.add('alu', at(pad(0.02, 0.03, 0.03, 0.005, 1), [0.06, 0.655, 0.0])).add('rubber', tube([[0.06, 0.64, 0.0], [0.07, 0.59, 0.02], [0.045, 0.54, 0.05], [0.02, 0.5, 0.06]], 0.004, { seg: 14, ring: 6 }));
  k.add('chrome', at(lathe([[0.042, -0.006], [0.043, 0.004], [0.036, 0.009], [0.022, 0.01], [0.02, 0.013], [0.002, 0.0135]], 26), [0, 0.869, 0.16], [-0.12, 0, 0])).add('steel', bolts([[0.03, 0.8805, 0.18], [-0.03, 0.8805, 0.18], [0.03, 0.8765, 0.143], [-0.03, 0.8765, 0.143]], [0, 1, -0.12], 0.0035, 0.003));
  // Exhaust on the right.
  k.add('heat', tube([[-0.02, 0.385, 0.255], [-0.03, 0.33, 0.292], [-0.07, 0.23, 0.262], [-0.105, 0.175, 0.17], [-0.115, 0.17, 0.0], [-0.125, 0.18, -0.12]], 0.016, { seg: 46, ring: 10 }));
  const pipe = (g: THREE.BufferGeometry) => at(g.rotateX(-Math.PI / 2), [-0.142, 0.212, -0.47], [0.075, 0, 0]);
  k.add('chrome', pipe(lathe([[0.016, -0.36], [0.02, -0.35], [0.04, -0.25], [0.046, -0.2], [0.046, 0.2], [0.043, 0.27], [0.036, 0.3], [0.028, 0.305], [0.026, 0.29]], 24)));
  k.add('chrome', pipe(lathe([[0.053, -0.17], [0.055, -0.165], [0.055, 0.165], [0.053, 0.17]], 12, Math.PI * 1.0, Math.PI * 0.8)));
  k.add('soot', pipe(lathe([[0.002, 0.29], [0.02, 0.29], [0.03, 0.27]], 14)));
  k.add('steel', bolts([[-0.198, 0.232, -0.35], [-0.198, 0.238, -0.58]], [-1, 0.2, 0], 0.006));
  // Enclosed chain case on the left with an inspection plug.
  k.add('chassis', at(plateOf(outline([[0.07, 0.255], [0.075, 0.34], [0.03, 0.372], [-0.5, 0.405], [-0.67, 0.405], [-0.73, 0.35], [-0.735, 0.26], [-0.67, 0.21], [-0.5, 0.222], [0.02, 0.232]], 0.05), 0.04, 0.012, 8, 2).rotateY(-Math.PI / 2), [0.078, 0, 0]));
  k.add('rubber', at(new THREE.CylinderGeometry(0.016, 0.018, 0.012, 14).rotateZ(Math.PI / 2), [0.1, 0.31, -0.3]));
  k.add('steel', bolts([[0.099, 0.35, -0.08], [0.099, 0.255, -0.12], [0.099, 0.385, -0.5], [0.099, 0.24, -0.5]], [1, 0, 0], 0.0055));
  // Pegs, gear lever, brake pedal, kick-starter.
  k.add('chassis', bar([-0.21, 0.255, 0.02], [0.21, 0.255, 0.02], 0.009, 8));
  k.pair('rubber', bar([0.15, 0.257, 0.02], [0.245, 0.262, 0.02], 0.0155, 10)).pair('rubber', bar([0.15, 0.33, -0.42], [0.235, 0.335, -0.42], 0.014, 10));
  k.add('chrome', tube([[0.145, 0.275, 0.19], [0.14, 0.262, 0.1], [0.135, 0.255, 0.03], [0.14, 0.27, -0.07]], 0.006, { seg: 16, ring: 7 })).add('rubber', bar([0.135, 0.278, 0.19], [0.18, 0.278, 0.19], 0.009, 8));
  k.add('chrome', tube([[-0.13, 0.24, -0.04], [-0.17, 0.235, 0.05], [-0.175, 0.245, 0.17]], 0.007, { seg: 12, ring: 7 })).add('rubber', at(pad(0.05, 0.012, 0.045, 0.004, 1), [-0.175, 0.252, 0.18]));
  k.add('chrome', tube([[-0.12, 0.315, -0.09], [-0.155, 0.325, -0.1], [-0.165, 0.42, -0.14], [-0.175, 0.47, -0.15]], 0.0075, { seg: 16, ring: 7 })).add('rubber', bar([-0.17, 0.472, -0.15], [-0.225, 0.474, -0.15], 0.01, 8));
  // Rear suspension.
  for (const s of [-1, 1]) shock(k, [s * 0.128, 0.325, -0.6], [s * 0.126, 0.655, -0.505], { coil: 0.026, wire: 0.0052, turns: 11, tight: 1.15, spring: 'chrome' });
  // Seat, tail, carrier.
  k.add('vinyl', at(cushion(0.25, 0.085, 0.66, { ribs: 10, crown: 0.012, seg: [16, 44], r: 0.032 }), [0, 0.752, -0.42]), at(pad(0.17, 0.055, 0.14, 0.025, 2), [0, 0.782, -0.07], [0.16, 0, 0]));
  k.add('white', at(piping(0.252, 0.662, 0.775), [0, 0, -0.42]));
  k.add('abs', at(pad(0.262, 0.012, 0.03, 0.004, 1), [0, 0.848, -0.43]), at(pad(0.22, 0.02, 0.6, 0.006, 1), [0, 0.745, -0.44]));
  k.pair('abs', at(pad(0.006, 0.07, 0.03, 0.002, 1), [0.13, 0.812, -0.43]));
  k.add('chrome', tube([[-0.128, 0.73, -0.56], [-0.135, 0.8, -0.7], [-0.11, 0.835, -0.8], [-0.1, 0.838, -0.96], [0, 0.838, -0.985], [0.1, 0.838, -0.96], [0.11, 0.835, -0.8], [0.135, 0.8, -0.7], [0.128, 0.73, -0.56]], 0.0085, { seg: 56, ring: 8 }), ...[-0.035, 0.035].map((x) => bar([x, 0.838, -0.79], [x, 0.838, -0.978], 0.0055, 6)), bar([-0.11, 0.836, -0.8], [0.11, 0.836, -0.8], 0.0065, 6));
  // Guard over the rear wheel, lamps, plate.
  k.add('chassis', at(mudguard(R + 0.026, 0.066, 1.08, 2.78, { skirt: 0.03, seg: 32 }), [0, R, ZR]));
  k.add('abs', at(pad(0.13, 0.17, 0.008, 0.003, 1), [0, 0.345, -1.025], [0.13, 0, 0]), at(pad(0.09, 0.09, 0.12, 0.015, 1), [0, 0.655, -0.88], [0.1, 0, 0]), at(pad(0.075, 0.3, 0.012, 0.004, 1), [0, 0.52, -0.965], [0.2, 0, 0]), at(pad(0.05, 0.03, 0.16, 0.008, 1), [0, 0.56, -0.9], [-0.5, 0, 0]));
  plateFrame(k, PLATE.p, PLATE.r, PLATE.size, 'white');
  lampBox(k, [0, 0.665, -0.95], [0.12, Math.PI, 0], 0.13, 0.075, 'red', 0.045);
  lampBox(k, [0, 0.4, -1.022], [0.13, Math.PI, 0], 0.055, 0.022, 'red', 0.012);
  for (const s of [-1, 1]) {
    k.add('rubber', bar([s * 0.06, 0.655, -0.91], [s * 0.13, 0.655, -0.915], 0.008, 8));
    lampBox(k, [s * 0.158, 0.655, -0.93], [0, Math.PI, 0], 0.062, 0.042, s > 0 ? 'amberL' : 'amberR', 0.032);
  }
  // Tubular guard that keeps loose clothing out of the wheel, with its foot shelf.
  if (o.saree) {
    k.add('chrome', tube([[0.13, 0.66, -0.42], [0.185, 0.645, -0.44], [0.2, 0.6, -0.45], [0.2, 0.36, -0.42], [0.2, 0.315, -0.47], [0.2, 0.31, -0.78], [0.2, 0.36, -0.83], [0.2, 0.58, -0.8], [0.185, 0.645, -0.77], [0.12, 0.69, -0.74]], 0.0085, { seg: 64, ring: 8 }), ...Array.from({ length: 6 }, (_, i) => bar([0.2, 0.312, -0.5 - i * 0.052], [0.193, 0.632 - Math.abs(i - 2.5) * 0.004, -0.49 - i * 0.052], 0.0048, 6)), bar([0.192, 0.638, -0.45], [0.19, 0.64, -0.77], 0.0075, 7));
    k.add('tread', at(pad(0.1, 0.008, 0.24, 0.003, 1), [0.215, 0.305, -0.63])).add('steel', bolts([[0.186, 0.65, -0.46], [0.186, 0.65, -0.76], [0.2, 0.31, -0.55], [0.2, 0.31, -0.72]], [0, 1, 0], 0.006));
  }
  // Stands.
  if (o.stand) {
    const f = solveKickstandEndpoint(0.27, 0.0, -o.lean, o.drop);
    k.add('chassis', tube([[0.1, 0.21, -0.03], [0.17, 0.14, -0.02], [f[0], f[1] + 0.014, f[2]]], 0.0095, { seg: 14, ring: 7 }), at(pad(0.05, 0.008, 0.036, 0.003, 1), [f[0] + 0.004, f[1] + 0.0052, f[2]], [0, 0, o.lean]));
  } else k.add('chassis', bar([0.1, 0.2, -0.03], [0.122, 0.185, -0.27], 0.0095, 8));
  k.pair('chassis', tube([[0.08, 0.2, -0.1], [0.11, 0.17, -0.24], [0.13, 0.16, -0.34]], 0.011, { seg: 12, ring: 7 }));
  return k;
};

const steering = (hero: boolean): VehicleKit => {
  const k = newKit();
  for (const s of [-1, 1]) forkLeg(k, [s * 0.078, R, ZF], [s * 0.078, 0.835, 0.39], { slider: 0.021, stanchion: 0.0145, rings: 8 });
  for (const [y, z] of [[0.69, 0.452], [0.818, 0.397]]) { k.add('cast', at(pad(0.2, 0.026, 0.055, 0.01, 2), [0, y, z], [-0.43, 0, 0])); k.pair('steel', ...bolts([[0.09, y + 0.004, z + 0.03]], [0, 0.4, 1], 0.006)); }
  k.add('steel', bar([-0.1, R, ZF], [0.1, R, ZF], 0.008, 8), at(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6), [0, 0.838, 0.39], [-0.43, 0, 0]));
  k.add('paint', at(mudguard(R + 0.022, 0.058, 0.32, 2.62, { skirt: 0.026, seg: 40 }), [0, R, ZF]));
  if (hero) k.pair('chrome', bar([0.062, 0.335, 0.63], [0.055, 0.56, 0.83], 0.0042, 6), bar([0.062, 0.335, 0.6], [0.055, 0.6, 0.45], 0.0042, 6));
  // Bars, clamps, controls and cables.
  k.add('chrome', tube([[-0.225, 0.99, 0.27], [-0.17, 0.99, 0.31], [-0.09, 0.92, 0.375], [-0.04, 0.862, 0.395], [0.04, 0.862, 0.395], [0.09, 0.92, 0.375], [0.17, 0.99, 0.31], [0.225, 0.99, 0.27]], 0.0112, { seg: 60, ring: 9 }));
  k.add('cast', ...[-0.04, 0.04].map((x) => at(pad(0.028, 0.045, 0.04, 0.008, 1), [x, 0.846, 0.394])));
  for (const s of [-1, 1]) {
    barEnd(k, [s * 0.22, 0.99, 0.273], [s * 0.35, 0.987, 0.203], s, 0.16);
    k.add('rubber', tube([[s * 0.16, 0.99, 0.34], [s * 0.13, 0.95, 0.44], [s * 0.09, 0.82, 0.5], [s * 0.05, 0.7, 0.47]], 0.0036, { seg: 26, ring: 5 }));
    k.add('rubber', bar([s * 0.09, 0.79, 0.47], [s * 0.145, 0.79, 0.475], 0.008, 8));
    lampBox(k, [s * 0.172, 0.79, 0.49], [0, 0, 0], 0.062, 0.042, s > 0 ? 'amberL' : 'amberR', 0.032);
    k.add('chrome', at(plateOf(outline([[-0.03, -0.045], [0.02, -0.05], [0.03, 0.05], [-0.02, 0.055]], 0.012), 0.005, 0.0015, 4, 1).rotateY(Math.PI / 2), [s * 0.094, 0.84, 0.455]));
  }
  if (hero) k.add('rubber', tube([[-0.075, 0.7, 0.47], [-0.1, 0.55, 0.56], [-0.085, 0.4, 0.6], [-0.06, 0.34, 0.63]], 0.0045, { seg: 22, ring: 6 }));
  // Round chrome lamp and twin dials.
  k.add('chrome', at(lathe([[0.002, -0.115], [0.03, -0.112], [0.062, -0.092], [0.084, -0.055], [0.092, -0.015], [0.093, 0.004]], 32).rotateX(Math.PI / 2), [0, 0.835, 0.53], [0.04, 0, 0]));
  lamp(k, [0, 0.835, 0.535], [0.04, 0, 0], 0.088, { depth: 0.62, seg: 32 });
  for (const s of [-1, 1]) {
    k.add('abs', at(lathe([[0.02, -0.055], [0.042, -0.045], [0.048, -0.01], [0.05, 0.006], [0.045, 0.008], [0.043, 0.003]], 24), [s * 0.052, 0.986, 0.462], [-0.72, 0, 0]));
    k.add('dial', at(new THREE.CircleGeometry(0.043, hero ? 24 : 6).rotateX(-Math.PI / 2).rotateY(Math.PI), [s * 0.052, 0.9905, 0.459], [-0.72, 0, 0]));
  }
  k.add('abs', at(pad(0.19, 0.012, 0.07, 0.005, 1), [0, 0.95, 0.455], [-0.72, 0, 0]));
  return k;
};
const mirrors = (): VehicleKit => {
  const k = newKit();
  for (const s of [-1, 1]) {
    k.add('chrome', tube([[s * 0.205, 1.0, 0.29], [s * 0.21, 1.035, 0.3], [s * 0.27, 1.1, 0.3], [s * 0.3, 1.115, 0.295]], 0.0052, { seg: 18, ring: 7 })).add('rubber', at(lathe([[0.006, 0.03], [0.0105, 0.02], [0.014, 0]], 9), [s * 0.205, 0.997, 0.29]));
    mirrorHead(k, [s * 0.312, 1.14, 0.292], [0.04, s * 0.18, s * -0.08], 0.125, 0.082, 'abs', 0.024);
  }
  return k;
};

/** Upright single-cylinder commuter motorcycle with an open frame, spoked wheels and a clothing guard. */
export const CommuterBike: React.FC<CommuterBikeProps> = (props) => {
  const { position = [0, 0, 0], rotationY = 0, steer = 0, bodyColor = '#7a1e22', accentColor = '#c8b27a', platePrefix = 'GJ 05', plateNumber = 'BK 6204', wheelStyle = 'spoke', showSareeGuard = true, kickstandDeployed = true, showContactShadow = true, lights, timeSeconds = 0, name = 'CommuterBike' } = props;
  const { hero, dust, wet, lit } = settings(props), roll = rollAngle(props.wheelAngle, props.distanceMeters, R), wheel = wheelStyle === 'spoke' ? SPOKED : ALLOY;
  const lean = props.lean ?? (kickstandDeployed ? 0.125 : 0), drop = getWheelContactDropY(lean, CROWN);
  const pal = usePalette('bike', { body: bodyColor, accent: accentColor, flake: 0.35, coatRough: 0.06, dust, wet, zones: ZONES, dial: 'bike', levels: lampLevels(lights, timeSeconds) });
  const shells = useShell('bike', () => ({ tank: tank(), tail: tail() }), hero);
  const main = useKit(`bike:${showSareeGuard}:${kickstandDeployed}:${lean.toFixed(4)}`, (h) => drive({ saree: showSareeGuard, stand: kickstandDeployed, lean, drop })(h).add('paint', shells.tail.clone()), hero, undefined, lit);
  const front = useKit('bike-front', steering, hero, undefined, lit), glass = useKit('bike-mirrors', mirrors, hero);
  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, drop, 0]} rotation={[0, 0, -lean]}>
        <Shell g={{ shell: shells.tank }} pal={pal} zones={ZONES} id="bike" />
        <Parts kit={main} pal={pal} />
        {hero && <NumberPlate prefix={platePrefix} number={plateNumber} commercial={false} at={[PLATE]} />}
        <Wheel spec={wheel} position={[0, R, ZR]} angle={roll} pal={pal} hero={hero} />
        <Steer name="Steering" pivot={[0, 0.72, 0.44]} rake={0.436} angle={THREE.MathUtils.clamp(steer || (kickstandDeployed && !props.distanceMeters ? 0.2 : 0), -0.56, 0.56)}>
          <Parts kit={front} pal={pal} />
          <group userData={{ isAccessory: true }}><Parts kit={glass} pal={pal} /></group>
          <Wheel spec={wheel} position={[0, R, ZF]} angle={roll} pal={pal} hero={hero} />
        </Steer>
      </group>
      {showContactShadow && <Contact size={[0.9, 2.2]} strength={0.62} tyres={[[0, ZF, 0.22, 0.42], [0, ZR, 0.22, 0.42]]} />}
    </group>
  );
};
