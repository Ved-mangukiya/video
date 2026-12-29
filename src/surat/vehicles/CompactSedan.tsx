import React from 'react';
import * as THREE from 'three';
import type { CompactSedanProps, V3, WheelSpec } from './types';
import { Contact, newKit, NumberPlate, Parts, plateFrame, settings, Shell, useKit, usePalette, useShell, type VehicleKit } from './shared/Assembly';
import { archLip, at, bar, isFar, lathe, loft, outline, pad, part, plateOf, tube, wheelWell, type Loft, type LoftStation, type Pt } from './shared/geometryHelpers';
import { carSeat, cushion, instruments, mirrorHead, steeringWheel, wiper } from './shared/interiorParts';
import { computeAckermannAngles, lampLevels, rollAngle } from './shared/kinematics';
import { Wheel } from './shared/Wheel';

const R = 0.31, ZF = 1.225, ZR = -1.225, TF = 0.76, TR = 0.765;
const WHEEL: WheelSpec = { id: 'sedan', outerRadius: R, tireWidth: 0.185, rimDiameter: 0.3556, rimStyle: 'alloy-5-twin', brakeType: 'disc-ventilated', brakeRadius: 0.128, lugCount: 5, grooves: 3 };
const FRONT_ARCH = { z: ZF, y: R, r: 0.346 }, REAR_ARCH = { z: ZR, y: R, r: 0.346 };
const PLATES: Array<{ p: V3; r: V3; size: [number, number] }> = [{ p: [0, 0.395, 2.003], r: [0, 0, 0], size: [0.4, 0.1] }, { p: [0, 0.79, -1.978], r: [0.12, Math.PI, 0], size: [0.4, 0.1] }];

/** Side windows, screens, lamps, shut lines, blacked-out centre post and sill. Distances in metres. */
const ZONES = `
  float up = vMark.x, rail = vMark.y;
  float cab = max( p.z - 0.79, -1.16 + ( p.y - 0.97 ) * 0.62 - p.z );
  float gs = rmax( rmax( 0.02 - up, rail + 0.05, 0.03 ), cab, 0.045 );
  gs = max( gs, 0.036 - abs( p.z + 0.075 - ( p.y - 1.0 ) * 0.06 ) );
  gs = max( gs, 0.013 - abs( p.z + 0.83 - ( p.y - 1.0 ) * 0.3 ) );
  float wide = 0.045 - rail;
  float gw = rmax( wide, abs( p.z - 0.665 ) - 0.222, 0.06 );
  float gr = rmax( wide + 0.02, abs( p.z + 1.27 ) - 0.205, 0.07 );
  g = p.y > 0.93 ? min( gs, min( gw, gr ) ) : 9.0;
  float wrap = ax - abs( p.z );
  h = p.z > 0.0 ? slab( vec2( wrap, p.y - ( wrap + 1.1 ) * 0.1 ), vec2( -1.09, 0.672 ), vec2( 0.3, 0.052 ), 0.04 ) : 9.0;
  t = p.z < 0.0 ? slab( vec2( wrap, p.y - ( wrap + 1.1 ) * 0.05 ), vec2( -1.07, 0.835 ), vec2( 0.25, 0.066 ), 0.045 ) : 9.0;
  if ( side > 0.45 && p.y < 1.02 ) {
    float d1 = slab( p.zy, vec2( 0.31, 0.61 ), vec2( 0.385, 0.365 ), 0.07 ), d2 = slab( p.zy, vec2( -0.46, 0.61 ), vec2( 0.38, 0.365 ), 0.07 );
    d2 = max( d2, 0.372 - length( p.zy - vec2( -1.225, 0.31 ) ) );
    seamK = max( line( d1, 0.0022 ), line( d2, 0.0022 ) );
    if ( p.x > 0.0 ) seamK = max( seamK, line( slab( p.zy, vec2( -1.36, 0.865 ), vec2( 0.07, 0.062 ), 0.022 ), 0.0016 ) );
    seamK = max( seamK, line( p.z - 1.63 - ( p.y - 0.5 ) * 0.12, 0.0018 ) * step( p.y, 0.64 ) );
    seamK = max( seamK, line( p.z + 1.66, 0.0018 ) * step( p.y, 0.72 ) );
    trimK = fill( p.y - 0.212 );
    trimK = max( trimK, fill( abs( p.z + 0.075 - ( p.y - 1.0 ) * 0.06 ) - 0.052 ) * fill( 0.012 - up ) * fill( rail + 0.035 ) );
  }
  if ( p.y > 0.7 && p.z > 0.93 ) seamK = max( seamK, line( max( ax - 0.735 + ( p.z - 1.0 ) * 0.09, p.z - 1.845 ), 0.0022 ) * step( side, 0.75 ) );
  if ( p.z < -1.5 && p.y > 0.6 ) seamK = max( seamK, line( rmax( ax - 0.655, 0.665 - p.y, 0.05 ), 0.0022 ) );
  if ( p.z < -1.5 ) seamK = max( seamK, line( p.y - 0.655, 0.0018 ) * step( 0.655, ax + 0.0 ) );`;

/** One ring of the body: flank points follow the half width, roof points follow the cabin or bonnet. */
const ring = (z: number, hw: number, floor: number, shoulder: number, belt: Pt, a: Pt, b: Pt, c: Pt, top: number): LoftStation => {
  const h = shoulder - floor;
  return { z, points: [[0, floor], [hw * 0.8, floor], [hw * 0.925, floor + 0.012], [hw * 0.95, floor + h * 0.12], [hw * 0.985, floor + h * 0.41], [hw, floor + h * 0.67], [hw * 0.98, shoulder], belt, a, b, c, [0, top]] };
};
const hood = (z: number, hw: number, floor: number, edge: number, top: number): LoftStation => ring(z, hw, floor, edge - 0.03, [hw * 0.95, edge - 0.005], [hw * 0.9, edge + (top - edge) * 0.25], [hw * 0.8, edge + (top - edge) * 0.52], [hw * 0.45, edge + (top - edge) * 0.88], top);
const BODY: LoftStation[] = [
  hood(1.997, 0.47, 0.27, 0.5, 0.52), hood(1.988, 0.6, 0.235, 0.56, 0.585), hood(1.96, 0.69, 0.205, 0.63, 0.665), hood(1.915, 0.755, 0.185, 0.69, 0.73), hood(1.85, 0.8, 0.175, 0.735, 0.78), hood(1.74, 0.835, 0.17, 0.775, 0.822), hood(1.52, 0.856, 0.165, 0.82, 0.866), hood(1.225, 0.866, 0.163, 0.86, 0.906), hood(1.02, 0.861, 0.163, 0.892, 0.932),
  ring(0.925, 0.858, 0.163, 0.852, [0.815, 0.922], [0.775, 0.938], [0.722, 0.944], [0.42, 0.952], 0.956),
  ring(0.88, 0.858, 0.163, 0.85, [0.815, 0.928], [0.772, 0.962], [0.72, 0.985], [0.43, 0.997], 1.002),
  ring(0.66, 0.859, 0.163, 0.845, [0.815, 0.938], [0.765, 1.085], [0.692, 1.222], [0.43, 1.262], 1.274),
  ring(0.46, 0.86, 0.163, 0.84, [0.815, 0.946], [0.752, 1.18], [0.664, 1.392], [0.42, 1.448], 1.462),
  ring(0.38, 0.861, 0.163, 0.838, [0.815, 0.95], [0.749, 1.195], [0.658, 1.42], [0.42, 1.475], 1.488),
  ring(0.05, 0.862, 0.163, 0.835, [0.815, 0.955], [0.746, 1.21], [0.652, 1.44], [0.42, 1.497], 1.511),
  ring(-0.3, 0.862, 0.163, 0.84, [0.815, 0.966], [0.746, 1.213], [0.65, 1.438], [0.42, 1.498], 1.514),
  ring(-0.6, 0.864, 0.163, 0.85, [0.817, 0.978], [0.746, 1.212], [0.648, 1.427], [0.42, 1.488], 1.506),
  ring(-0.92, 0.866, 0.165, 0.862, [0.819, 0.986], [0.744, 1.2], [0.642, 1.395], [0.41, 1.456], 1.474),
  ring(-1.04, 0.867, 0.167, 0.866, [0.819, 0.988], [0.744, 1.19], [0.638, 1.375], [0.41, 1.432], 1.45),
  ring(-1.225, 0.867, 0.17, 0.872, [0.819, 0.99], [0.746, 1.12], [0.648, 1.255], [0.41, 1.297], 1.31),
  ring(-1.44, 0.862, 0.18, 0.885, [0.812, 0.985], [0.758, 1.022], [0.678, 1.06], [0.42, 1.08], 1.087),
  ring(-1.5, 0.859, 0.183, 0.89, [0.806, 0.98], [0.757, 0.997], [0.68, 1.01], [0.42, 1.024], 1.03),
  hood(-1.58, 0.853, 0.188, 0.977, 1.012), hood(-1.74, 0.832, 0.198, 0.972, 1.008), hood(-1.86, 0.8, 0.21, 0.966, 1.012), hood(-1.905, 0.775, 0.217, 0.95, 1.0), hood(-1.935, 0.745, 0.225, 0.915, 0.955), hood(-1.965, 0.7, 0.24, 0.8, 0.835), hood(-1.985, 0.65, 0.255, 0.66, 0.68), hood(-1.997, 0.56, 0.28, 0.6, 0.615),
];
const shellOf = (): Loft => loft(BODY, { ring: 4, along: 3, crease: [6], sill: 2, shoulder: 6, arches: [FRONT_ARCH, REAR_ARCH], marks: [7, 9] });

const fixtures = (s: Loft, antenna: 'short-whip' | 'shark-fin', phase: number) => (hero: boolean): VehicleKit => {
  const k = newKit();
  // Lamp housings follow the body a few centimetres in.
  const near = (z: number, y0: number, y1: number) => (p: THREE.Vector3) => (z > 0 ? p.z > z : p.z < z) && p.y > y0 && p.y < y1 && Math.abs(p.x) > 0.3;
  k.add('abs', part(s.geometry, near(1.45, 0.5, 0.86), -0.06)).add('reflector', part(s.geometry, near(-1.4, 0.66, 1.0), -0.03));
  for (const x of [-1, 1]) {
    // Projector, high-beam bowl, light strip.
    k.add('reflector', at(lathe([[0.052, 0], [0.046, -0.02], [0.03, -0.036], [0.002, -0.042]], 22).rotateX(Math.PI / 2), [x * 0.65, 0.668, 1.872], [0, x * 0.3, 0]), at(lathe([[0.04, 0], [0.034, -0.018], [0.002, -0.03]], 20).rotateX(Math.PI / 2), [x * 0.745, 0.678, 1.79], [0, x * 0.7, 0]));
    k.add('screen', at(new THREE.SphereGeometry(0.031, hero ? 16 : 6, hero ? 10 : 4), [x * 0.65, 0.668, 1.862]));
    k.add('chrome', at(new THREE.TorusGeometry(0.05, 0.0045, 5, hero ? 24 : 8), [x * 0.65, 0.668, 1.876], [0, x * 0.3, 0]));
    k.add('bulb', at(new THREE.SphereGeometry(hero ? 0.009 : 0.02, 8, 6), [x * 0.745, 0.678, 1.784]));
    k.add('white', tube([[x * 0.53, 0.713, 1.905], [x * 0.64, 0.724, 1.872], [x * 0.745, 0.735, 1.79], [x * 0.79, 0.742, 1.7]], 0.006, { seg: 18, ring: 6 }));
    k.add(x > 0 ? 'amberL' : 'amberR', at(pad(0.03, 0.05, 0.09, 0.01, 1), [x * 0.785, 0.69, 1.69], [0, x * 0.2, 0]));
    // Tail light guides.
    if (hero) k.add('red', tube([[x * 0.52, 0.875, -1.915], [x * 0.66, 0.88, -1.88], [x * 0.755, 0.878, -1.79], [x * 0.755, 0.812, -1.795], [x * 0.66, 0.8, -1.89], [x * 0.52, 0.8, -1.925]], 0.008, { seg: 34, ring: 6 }));
    // Fog lamps in dark pods, bumper reflectors, flaps.
    k.add('abs', at(plateOf(outline([[-0.09, -0.05], [0.075, -0.06], [0.1, 0.03], [-0.05, 0.055]], 0.02), 0.03, 0.006, 5, 1), [x * 0.6, 0.36, 1.968], [0, x * 0.42, 0]));
    if (hero) k.add('reflector', at(lathe([[0.034, 0], [0.026, -0.014], [0.002, -0.02]], 18).rotateX(Math.PI / 2), [x * 0.6, 0.358, 1.99], [0, x * 0.42, 0])).add('lens', at(lathe([[0.036, 0], [0.026, 0.008], [0.002, 0.011]], 18).rotateX(Math.PI / 2), [x * 0.6, 0.358, 1.991], [0, x * 0.42, 0]));
    k.add('red', at(pad(0.12, 0.024, 0.012, 0.005, 1), [x * 0.57, 0.42, -1.988], [0, -x * 0.28, 0]));
    k.add('rubber', at(pad(0.17, 0.17, 0.008, 0.003, 1), [x * 0.755, 0.2, -1.575], [-0.08, 0, 0]));
    // Pull handles over finger cups.
    for (const z of [0.05, -0.69]) {
      const w = s.sideX(z, 0.81);
      if (hero) k.add('dark', at(new THREE.SphereGeometry(1, 12, 8), [x * (w - 0.004), 0.81, z + 0.01], [0, 0, 0], [0.006, 0.024, 0.055]));
      k.add('paint', at(cushion(0.034, 0.02, 0.17, { crown: 0.003, r: 0.009, seg: [6, 14] }), [x * (w + 0.008), 0.818, z], [0, 0, -x * Math.PI / 2]));
    }
    // Rubbing strip along the doors, bright waist moulding under the glass.
    const strip = (z0: number, z1: number, y0: number, y1: number, off: number): V3[] => Array.from({ length: 13 }, (_, i) => { const t = i / 12, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t; return [x * (s.sideX(z, y) + off), y, z]; });
    k.add('abs', tube(strip(0.66, -0.84, 0.535, 0.545, 0.002), 0.0135, { seg: 30, ring: 8 }));
    // Mirrors on a painted arm.
    k.add('abs', at(plateOf(outline([[0.79, 0.945], [0.655, 0.945], [0.68, 1.03]], 0.015), 0.016, 0.004, 4, 1).rotateY(-Math.PI / 2), [x * 0.806, 0, 0]));
    k.add('abs', at(pad(0.1, 0.03, 0.06, 0.012, 2), [x * 0.855, 0.985, 0.7], [0, 0, x * 0.12]));
    mirrorHead(k, [x * 0.945, 1.035, 0.7], [0, x * 0.1, 0], 0.19, 0.125, 'paint', 0.035);
    k.add(x > 0 ? 'amberL' : 'amberR', at(pad(0.07, 0.01, 0.012, 0.004, 1), [x * 0.985, 1.02, 0.737], [0, x * 0.5, 0]));
    // Wheel wells, rolled lips, suspension.
    for (const a of [FRONT_ARCH, REAR_ARCH]) { k.add('liner', ...wheelWell(a, x * 0.85, x * (a === FRONT_ARCH ? 0.36 : 0.3), 0.18)); k.add('paint', x > 0 ? archLip(a, s.sideX, 0.2, 0.0065, 0.001) : at(archLip(a, s.sideX, 0.2, 0.0065, 0.001), [0, 0, 0], [0, 0, 0], [-1, 1, 1])); }
    k.add('chassis', bar([x * 0.3, 0.24, ZF - 0.05], [x * 0.66, 0.25, ZF], 0.022, 8), bar([x * 0.5, 0.26, ZR + 0.4], [x * 0.64, 0.28, ZR], 0.026, 8));
  }
  if (isFar()) k.add('piano', at(pad(1.36, 0.04, 0.012), [0, 0.9, 0.955]));
  // Grille with slats over a dark core, chrome lip, lower intake, plates.
  const nose = (w: number, h: number, r: number, y: number, z: number, d: number, m: 'dark' | 'abs' | 'piano') => k.add(m, at(plateOf(outline([[-w / 2, h * 0.12], [-w / 2 + 0.07, -h / 2], [w / 2 - 0.07, -h / 2], [w / 2, h * 0.12], [w / 2 - 0.02, h / 2], [-w / 2 + 0.02, h / 2]], r), d, 0.004, 6, 1), [0, y, z]));
  nose(0.92, 0.12, 0.03, 0.57, 1.984, 0.03, 'dark'); nose(1.0, 0.13, 0.03, 0.262, 1.985, 0.03, 'dark');
  for (let i = 0; i < 4; i++) k.add('piano', at(pad(0.86 - Math.abs(i - 2) * 0.03, 0.009, 0.018, 0.003, 1), [0, 0.528 + i * 0.027, 1.999], [0.25, 0, 0]));
  k.add('chrome', tube([[-0.46, 0.585, 1.985], [-0.4, 0.512, 1.999], [0, 0.506, 2.004], [0.4, 0.512, 1.999], [0.46, 0.585, 1.985]], 0.0065, { seg: 34, ring: 6 }));
  if (hero) for (let i = 0; i < 3; i++) k.add('abs', at(pad(0.9 - i * 0.04, 0.008, 0.02, 0.003, 1), [0, 0.225 + i * 0.034, 1.998]));
  k.add('abs', at(pad(0.46, 0.13, 0.02, 0.01, 1), [0, 0.395, 1.991]), at(pad(0.62, 0.155, 0.02, 0.012, 1), [0, 0.79, -1.962], [-0.12, 0, 0]), at(plateOf(outline([[-0.52, -0.05], [0.52, -0.05], [0.44, 0.05], [-0.44, 0.05]], 0.02), 0.03, 0.006, 5, 1), [0, 0.3, -1.99]));
  k.add('chrome', at(pad(0.68, 0.02, 0.022, 0.006, 1), [0, 0.882, -1.957]));
  if (hero) k.add('abs', ...[-0.13, 0.13].map((x) => at(pad(0.07, 0.014, 0.03, 0.005, 1), [x, 0.858, -1.968])), ...[-0.26, 0, 0.26].map((x) => at(pad(0.012, 0.075, 0.034, 0.003, 1), [x, 0.3, -1.992])));
  plateFrame(k, PLATES[0].p, PLATES[0].r, PLATES[0].size, 'white'); plateFrame(k, PLATES[1].p, PLATES[1].r, PLATES[1].size, 'white');
  // Exhaust, underside.
  k.add('chassis', at(pad(1.3, 0.03, 1.72, 0.01, 1), [0, 0.185, 0.0]), at(pad(0.94, 0.14, 0.9, 0.04, 1), [0, 0.3, 1.2]), at(pad(0.9, 0.16, 0.5, 0.05, 1), [0, 0.3, -1.62]));
  k.add('heat', tube([[-0.2, 0.17, 0.8], [-0.22, 0.165, -0.4], [-0.42, 0.2, -1.1], [-0.46, 0.22, -1.5]], 0.024, { seg: 22 }), at(lathe([[0.02, -0.2], [0.08, -0.18], [0.08, 0.18], [0.02, 0.2]], 16).rotateZ(Math.PI / 2), [-0.42, 0.25, -1.72]));
  k.add('chrome', at(lathe([[0.02, -0.03], [0.021, 0.055], [0.0255, 0.06], [0.0265, -0.05]].map(([a, b]) => [a, b] as Pt), 18).rotateX(-Math.PI / 2), [-0.46, 0.225, -1.955])).add('soot', at(new THREE.CircleGeometry(0.02, 12).rotateY(Math.PI), [-0.46, 0.225, -1.975]));
  // Scuttle and wipers.
  k.add('abs', at(pad(1.34, 0.014, 0.075, 0.006, 1), [0, 0.948, 0.935], [0.16, 0, 0]));
  if (hero) k.add('dark', ...Array.from({ length: 7 }, (_, i) => at(pad(1.2, 0.002, 0.004, 0.001, 1), [0, 0.957 - i * 0.0012, 0.91 + i * 0.008], [0.16, 0, 0])));
  wiper(k, [-0.5, 0.972, 0.912], -0.95, 0.42, 0.56, -1.32, 1.25, phase); wiper(k, [0.08, 0.972, 0.915], -0.95, 0.38, 0.46, -1.38, 1.25, phase);
  // Roof gutters and aerial.
  const gutter: V3[] = []; for (let z = 0.36; z >= -1.0; z -= 0.14) { const p = s.point(z, 9.42); gutter.push([p.x, p.y + 0.001, z]); }
  if (hero) k.pair('rubber', tube(gutter, 0.006, { seg: 30, ring: 6 }));
  if (antenna === 'shark-fin') k.add('paint', at(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 1.462, -0.93], [0.12, 0, 0], [0.022, 0.05, 0.085]));
  else k.add('abs', at(lathe([[0.018, 0], [0.014, 0.014], [0.005, 0.02]], 14), [0, 1.462, -0.93]), bar([0, 1.475, -0.93], [0, 1.512, -1.06], 0.0028, 6));
  return k;
};

const cabin = (hero: boolean): VehicleKit => {
  const k = newKit();
  k.add('mat', at(pad(1.45, 0.02, 1.72, 0.008, 1), [0, 0.27, 0]), at(pad(1.04, 0.02, 0.14, 0.008, 1), [0, 0.27, 0.92]));
  // Dashboard, screen, vents, binnacle on the right.
  k.add('abs', at(cushion(1.57, 0.24, 0.44, { crown: 0.02, r: 0.07, seg: [18, 10] }), [0, 0.69, 0.72]), at(pad(1.4, 0.2, 0.3, 0.05, 2), [0, 0.6, 0.76]), at(pad(0.24, 0.34, 0.4, 0.04, 2), [0, 0.5, 0.52]));
  instruments(k, [-0.35, 0.945, 0.57], 0.32, 0.047);
  k.add('screen', at(pad(0.23, 0.14, 0.014, 0.008, 1), [0.02, 0.985, 0.53], [0.2, 0, 0])).add('abs', at(pad(0.255, 0.165, 0.016, 0.01, 1), [0.02, 0.982, 0.54], [0.2, 0, 0]));
  if (hero) for (const x of [-0.62, -0.15, 0.15, 0.62]) for (let i = 0; i < 4; i++) k.add('piano', at(pad(0.11, 0.006, 0.02, 0.002, 1), [x, 0.8 + i * 0.016, 0.495], [0.4, 0, 0]));
  steeringWheel(k, [-0.35, 0.85, 0.43], [0.42, Math.PI, 0], 0.18, 0.0145);
  // Console, gear lever, hand brake.
  k.add('abs', at(pad(0.19, 0.2, 0.85, 0.03, 2), [0, 0.36, 0.12])).add('grip', at(lathe([[0.045, 0], [0.03, 0.03], [0.012, 0.05]], 14), [0, 0.46, 0.3]), at(new THREE.SphereGeometry(0.022, 12, 8), [0, 0.59, 0.28])).add('steel', bar([0, 0.5, 0.3], [0, 0.58, 0.282], 0.006, 7)).add('grip', bar([0.045, 0.47, 0.02], [0.045, 0.56, 0.2], 0.013, 8));
  for (const x of [-0.36, 0.36]) carSeat(k, [x, 0.27, 0.0], { w: 0.5, h: 0.27, back: 0.56 });
  // Rear bench and rests, parcel shelf, belts, mirror.
  k.add('vinylLight', at(cushion(1.3, 0.15, 0.5, { ribs: 6, crown: 0.02, r: 0.05 }), [0, 0.44, -0.72]), at(cushion(1.28, 0.13, 0.58, { ribs: 6, crown: 0.01, r: 0.05 }), [0, 0.86, -1.0], [Math.PI / 2 - 0.3, 0, 0]), ...[-0.42, 0.42].map((x) => at(pad(0.26, 0.14, 0.09, 0.04, 2), [x, 1.14, -1.09], [-0.25, 0, 0])));
  k.add('abs', at(pad(1.3, 0.02, 0.4, 0.008, 1), [0, 0.985, -1.29]));
  k.pair('grip', bar([0.665, 1.32, -0.07], [0.7, 0.5, -0.09], 0.012, 5));
  k.add('abs', at(pad(0.21, 0.06, 0.022, 0.012, 2), [0, 1.335, 0.5], [0.12, 0, 0]), bar([0, 1.35, 0.51], [0, 1.41, 0.5], 0.007, 6)).add('mirror', at(new THREE.PlaneGeometry(0.19, 0.045).rotateY(Math.PI), [0, 1.335, 0.4875], [0.12, 0, 0]));
  return k;
};

/** Four-door compact saloon, right-hand drive. Ground centre at the origin, nose to +Z. */
export const CompactSedan: React.FC<CompactSedanProps> = (props) => {
  const { position = [0, 0, 0], rotationY = 0, steer = 0, lean = 0, bodyColor = '#9da1a4', accentColor = '#9da1a4', platePrefix = 'GJ 05', plateNumber = 'CR 7104', antennaStyle = 'shark-fin', suspensionBounce = 0, wiperPhase = 0, showContactShadow = true, lights, timeSeconds = 0, name = 'CompactSedan' } = props;
  const { hero, dust, wet, lit } = settings(props), roll = rollAngle(props.wheelAngle, props.distanceMeters, R), ack = computeAckermannAngles(steer, ZF - ZR, TF * 2);
  const pal = usePalette('sedan', { body: bodyColor, accent: accentColor, flake: 0.5, coatRough: 0.05, dust, wet, zones: ZONES, belt: 0.93, dial: 'sedan', spray: [[ZF, R, 0.346], [ZR, R, 0.346]], levels: lampLevels(lights, timeSeconds) });
  const shells = useShell('sedan', () => {
    const s = shellOf(), g = s.geometry, inCabin = (p: THREE.Vector3) => p.y > 0.915 && p.z < 1.0 && p.z > -1.56;
    return { loft: s, shell: g, glass: part(g, inCabin, -0.004), inner: part(g, (p) => p.z < 0.95 && p.z > -1.52, -0.028, true), lens: part(g, (p) => p.z > 1.35 && p.y > 0.55, 0.001), tail: part(g, (p) => p.z < -1.35 && p.y > 0.7, 0.001) };
  }, hero);
  const main = useKit(`sedan:${antennaStyle}:${wiperPhase.toFixed(3)}`, fixtures(shells.loft, antennaStyle, wiperPhase), hero, undefined, lit);
  const inside = useKit('sedan-cabin', cabin, hero);
  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, suspensionBounce, 0]} rotation={[0, 0, -lean]}>
        <Shell g={hero ? { shell: shells.shell, shellGlass: shells.glass, inner: shells.inner, shellLens: shells.lens, shellTail: shells.tail } : { shell: shells.shell, shellGlass: shells.glass, shellTail: shells.tail }} pal={pal} zones={ZONES} id="sedan" />
        <Parts kit={main} pal={pal} />
        <Parts kit={inside} pal={pal} />
        {hero && <NumberPlate prefix={platePrefix} number={plateNumber} commercial={false} at={PLATES} />}
      </group>
      {([[TF, ZF, 1, ack.left], [-TF, ZF, -1, ack.right], [TR, ZR, 1, 0], [-TR, ZR, -1, 0]] as Array<[number, number, 1 | -1, number]>).map(([x, z, s, a]) => <Wheel key={`${x}${z}`} spec={WHEEL} position={[x, R, z]} side={s} angle={roll} steer={a} pal={pal} hero={hero} />)}
      {showContactShadow && <Contact size={[2.5, 4.7]} strength={0.95} tyres={[TF, -TF].flatMap((x) => [ZF, ZR].map((z) => [x, z, 0.42, 0.62] as [number, number, number, number]))} />}
    </group>
  );
};
