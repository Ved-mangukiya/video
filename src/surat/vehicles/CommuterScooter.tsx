import React from 'react';
import * as THREE from 'three';
import type { CommuterScooterProps, V3, WheelSpec } from './types';
import { Contact, lampBox, newKit, NumberPlate, Parts, plateFrame, settings, Shell, Steer, useKit, usePalette, useShell, type VehicleKit } from './shared/Assembly';
import { at, bar, bolts, isFar, joinShells, lathe, loft, mudguard, outline, pad, part, plateOf, rounded, sect, tube, upright, type LoftStation, type Pt } from './shared/geometryHelpers';
import { barEnd, mirrorHead } from './shared/interiorParts';
import { getWheelContactDropY, lampLevels, rollAngle, solveKickstandEndpoint } from './shared/kinematics';
import { forkLeg, shock } from './shared/suspensionParts';
import { Wheel } from './shared/Wheel';

const R = 0.217, ZF = 0.63, ZR = -0.63, CROWN = 0.038;
const WHEEL: WheelSpec = { id: 'scooter', outerRadius: R, tireWidth: 0.09, rimDiameter: 0.254, rimStyle: 'steel-dish', brakeType: 'drum', brakeRadius: 0.075, lugCount: 5, grooves: 2 };
const PLATE: { p: V3; r: V3; size: [number, number] } = { p: [0, 0.5, -0.905], r: [-0.16, Math.PI, 0], size: [0.2, 0.1] };
/** Shut lines, filler lid and the head lamp opening. */
const ZONES = `h = max( slab( vec2( ax, p.y ), vec2( 0.0, 0.955 ), vec2( 0.092 + ( p.y - 0.955 ) * 0.35, 0.047 ), 0.032 ), 0.5 - p.z );
  if ( p.z < 0.0 ) {
    float f = length( vec2( p.x, p.z + 0.79 ) ); if ( n.y > 0.4 ) seamK = line( f - 0.034, 0.0016 );
    seamK = max( seamK, line( p.z + 0.3 + ( p.y - 0.5 ) * 0.7, 0.0014 ) * step( p.y, 0.6 ) );
    accentK = fill( abs( p.y - 0.535 + p.z * 0.16 ) - 0.006 ) * step( -0.72, p.z ) * step( p.z, -0.12 );
  } else if ( p.y < 0.88 ) seamK = max( seamK, line( ax - 0.085 - ( p.y - 0.5 ) * 0.12, 0.0013 ) * step( 0.55, p.y ) * step( 0.3, n.z ) );`;

/** Leg shield and nose: height, front centre depth, half width. */
const APRON: Array<[number, number, number]> = [[0.255, 0.4, 0.188], [0.34, 0.405, 0.205], [0.43, 0.425, 0.216], [0.485, 0.49, 0.224], [0.525, 0.62, 0.228], [0.56, 0.705, 0.229], [0.605, 0.742, 0.228], [0.665, 0.735, 0.225], [0.74, 0.69, 0.216], [0.81, 0.62, 0.196], [0.865, 0.55, 0.15], [0.885, 0.51, 0.1]];
const apron = () => upright(loft(APRON.map(([h, c, w]) => ({ z: h, points: [[0, c], [w * 0.3, c - 0.006], [w * 0.62, c - (c - 0.38) * 0.17], [w * 0.88, c - (c - 0.38) * 0.45], [w, c - (c - 0.38) * 0.82], [w * 0.985, 0.372]] as Pt[] })), { ring: 5, along: 3, caps: false }).geometry);

const COWL: LoftStation[] = ([
  [-0.03, [[0.06, 0.27], [0.14, 0.3], [0.165, 0.42], [0.158, 0.56], [0.13, 0.68], [0.1, 0.7]]],
  [-0.06, [[0.08, 0.27], [0.18, 0.32], [0.205, 0.43], [0.19, 0.56], [0.16, 0.67], [0.12, 0.7]]],
  [-0.26, [[0.1, 0.29], [0.2, 0.38], [0.228, 0.49], [0.208, 0.62], [0.172, 0.695], [0.12, 0.715]]],
  [-0.46, [[0.11, 0.32], [0.215, 0.42], [0.236, 0.54], [0.212, 0.655], [0.168, 0.715], [0.1, 0.73]]],
  [-0.66, [[0.1, 0.4], [0.19, 0.48], [0.205, 0.59], [0.182, 0.675], [0.145, 0.72], [0.07, 0.738]]],
  [-0.79, [[0.07, 0.49], [0.14, 0.53], [0.155, 0.62], [0.138, 0.685], [0.1, 0.715], [0.0, 0.728]]],
  [-0.845, [[0.05, 0.54], [0.1, 0.56], [0.112, 0.63], [0.1, 0.68], [0.06, 0.698], [0.0, 0.703]]],
] as Array<[number, Pt[]]>).map(([z, points]) => ({ z, points }));

/** Handlebar cover, front to back. */
const HEAD: LoftStation[] = ([[0.578, 0.953, 0.07, 0.036, 0.03], [0.566, 0.953, 0.108, 0.056, 0.05], [0.53, 0.956, 0.13, 0.066, 0.06], [0.46, 0.965, 0.155, 0.068, 0.058], [0.39, 0.972, 0.17, 0.058, 0.05], [0.345, 0.976, 0.152, 0.047, 0.04], [0.328, 0.978, 0.125, 0.036, 0.03], [0.318, 0.979, 0.08, 0.02, 0.016]] as const).map(([z, cy, w, d, u]) => ({ z, points: sect(cy, w, d, u, 2.7) }));

/** Two-level seat with a crowned top. */
const seat = () => loft(([[0.0, 0.05, 0.71, 0.735], [-0.02, 0.095, 0.7, 0.754], [-0.1, 0.135, 0.69, 0.765], [-0.24, 0.162, 0.69, 0.764], [-0.34, 0.168, 0.692, 0.768], [-0.4, 0.166, 0.696, 0.792], [-0.55, 0.158, 0.7, 0.798], [-0.68, 0.128, 0.722, 0.795], [-0.75, 0.09, 0.73, 0.785], [-0.775, 0.045, 0.738, 0.77]] as const).map(([z, w, b, t]) => ({ z, points: [[0, b], [w * 0.92, b], [w, b + (t - b) * 0.35], [w * 0.93, b + (t - b) * 0.78], [w * 0.62, t - 0.003], [0, t + 0.004]] as Pt[] })), { ring: 3, along: 3, sill: 1, crease: [1] }).geometry;

const chassis = (side: boolean, centre: boolean, lean: number, drop: number) => (hero: boolean): VehicleKit => {
  const k = newKit();
  // Leg shield inside, edge bead, pocket, hook, ignition.
  const wall = outline([[-0.186, 0.25], [0.186, 0.25], [0.214, 0.43], [0.226, 0.56], [0.223, 0.68], [0.206, 0.79], [0.14, 0.868], [-0.14, 0.868], [-0.206, 0.79], [-0.223, 0.68], [-0.226, 0.56], [-0.214, 0.43]], 0.03);
  k.add('absGrey', at(plateOf(wall, 0.024, 0.006, 5, 1), [0, 0, 0.374]));
  k.add('rubber', tube([[-0.18, 0.262, 0.37], [-0.214, 0.43, 0.37], [-0.227, 0.56, 0.37], [-0.224, 0.68, 0.37], [-0.2, 0.8, 0.37], [-0.13, 0.873, 0.37], [0, 0.88, 0.37], [0.13, 0.873, 0.37], [0.2, 0.8, 0.37], [0.224, 0.68, 0.37], [0.227, 0.56, 0.37], [0.214, 0.43, 0.37], [0.18, 0.262, 0.37]], 0.0075, { seg: 80, ring: 6 }));
  if (hero) {
    k.add('abs', at(plateOf(rounded(0.3, 0.13, 0.03), 0.02, 0.006, 5, 1), [0, 0.6, 0.36]), at(plateOf(rounded(0.26, 0.02, 0.008), 0.02, 0.005, 4, 1), [0, 0.668, 0.352]));
    k.add('chrome', tube([[0, 0.74, 0.362], [0, 0.735, 0.33], [0, 0.71, 0.322], [0, 0.7, 0.335]], 0.005, { seg: 14, ring: 6 }), at(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 14).rotateX(Math.PI / 2), [-0.115, 0.78, 0.36]));
    k.add('dark', at(pad(0.003, 0.014, 0.004, 0.001, 1), [-0.115, 0.78, 0.352]));
  }
  k.add('absGrey', at(pad(0.2, 0.62, 0.034, 0.015, 2), [0, 0.57, 0.386]));
  // Floorboard with traction ribs, painted skirts, underside.
  k.add('absGrey', at(pad(0.39, 0.03, 0.46, 0.012, 2), [0, 0.253, 0.165]));
  k.add('rubber', ...Array.from({ length: hero ? 9 : 0 }, (_, i) => at(pad(0.012, 0.008, 0.36, 0.003, 1), [(i - 4) * 0.037, 0.27, 0.17])));
  k.pair('paint', at(plateOf(outline([[-0.09, 0.205], [0.39, 0.205], [0.39, 0.262], [-0.02, 0.262], [-0.09, 0.32]], 0.02), 0.026, 0.008, 5, 2).rotateY(-Math.PI / 2), [0.19, 0, 0]));
  k.add('chassis', at(pad(0.26, 0.05, 0.42, 0.015, 1), [0, 0.212, 0.16]), tube([[0, 0.24, 0.36], [0, 0.23, 0.1], [0, 0.25, -0.12], [0, 0.42, -0.3], [0, 0.6, -0.6]], 0.024, { seg: 24 }));
  // Folded pillion pegs.
  k.pair('cast', bar([0.185, 0.3, -0.13], [0.2, 0.31, -0.25], 0.012, 8));
  k.add('vinyl', seat());
  k.add('chrome', tube([[-0.165, 0.715, -0.5], [-0.17, 0.76, -0.62], [-0.15, 0.8, -0.76], [-0.075, 0.812, -0.85], [0.075, 0.812, -0.85], [0.15, 0.8, -0.76], [0.17, 0.76, -0.62], [0.165, 0.715, -0.5]], 0.0125, { seg: 54, ring: 10 }));
  k.pair('steel', ...bolts([[0.166, 0.725, -0.53], [0.171, 0.757, -0.61]], [1, 0.2, 0], 0.008));
  k.add('abs', at(pad(0.28, 0.02, 0.62, 0.008, 1), [0, 0.708, -0.36]));
  // Tail: lamp cluster, inner guard, flap, plate, reflector.
  for (const s of [-1, 1]) lampBox(k, [s * 0.098, 0.625, -0.838], [0.12, Math.PI - s * 0.5, 0], 0.05, 0.06, s > 0 ? 'amberL' : 'amberR');
  lampBox(k, [0, 0.632, -0.858], [0.12, Math.PI, 0], 0.13, 0.066, 'red');
  k.add('abs', at(mudguard(R + 0.024, 0.07, 2.05, 3.32, { skirt: 0.02, seg: 26 }), [0, R, ZR]), at(pad(0.15, 0.24, 0.016, 0.006, 1), [0, 0.47, -0.893], [0.16, 0, 0]), at(pad(0.13, 0.12, 0.007, 0.003, 1), [0, 0.3, -0.927], [0.1, 0, 0]), at(pad(0.11, 0.024, 0.036, 0.008, 2), [0, 0.57, -0.898]));
  k.add('liner', at(mudguard(R + 0.03, 0.095, 0.5, 2.2, { skirt: 0.01, seg: 18 }), [0, R, ZR]));
  plateFrame(k, PLATE.p, PLATE.r, PLATE.size, 'white');
  lampBox(k, [0, 0.39, -0.918], [0.1, Math.PI, 0], 0.05, 0.022, 'red', 0.012);
  // Belt-drive case, cooling cover and kick-starter on the left.
  const cvt = outline([[-0.7, 0.2], [-0.69, 0.155], [-0.6, 0.14], [-0.3, 0.165], [-0.17, 0.195], [-0.135, 0.27], [-0.18, 0.345], [-0.29, 0.36], [-0.56, 0.3], [-0.67, 0.27]], 0.04);
  k.add('cast', at(plateOf(cvt, 0.07, 0.014, 10, 3).rotateY(-Math.PI / 2), [0.112, 0, 0]));
  k.add('abs', at(lathe([[0.002, 0.03], [0.05, 0.028], [0.066, 0.016], [0.07, 0]], 22).rotateZ(-Math.PI / 2), [0.146, 0.265, -0.235]), at(pad(0.05, 0.1, 0.16, 0.02, 2), [0.115, 0.39, -0.36], [0.3, 0, 0]));
  k.add('steel', bolts([[0.147, 0.19, -0.19], [0.147, 0.172, -0.3], [0.147, 0.16, -0.42], [0.147, 0.153, -0.54], [0.147, 0.158, -0.64], [0.147, 0.215, -0.685], [0.147, 0.262, -0.65], [0.147, 0.288, -0.56], [0.147, 0.312, -0.46], [0.147, 0.335, -0.36]], [1, 0, 0], 0.006));
  k.add('cast', bar([0.14, 0.215, -0.5], [0.178, 0.215, -0.5], 0.014, 12));
  k.add('chrome', tube([[0.172, 0.215, -0.5], [0.178, 0.25, -0.52], [0.182, 0.33, -0.6], [0.186, 0.36, -0.625]], 0.0075, { seg: 18, ring: 7 }), bar([0.186, 0.36, -0.625], [0.232, 0.362, -0.625], 0.009, 8));
  k.add('cast', at(pad(0.17, 0.17, 0.24, 0.035, 2), [0.0, 0.27, -0.28]));
  for (let i = 0; i < (hero ? 6 : 0); i++) k.add('cast', at(plateOf(rounded(0.15, 0.1, 0.02), 0.004, 0.001, 4, 1), [-0.02, 0.31, -0.12 - i * 0.012]));
  shock(k, [0.1, 0.24, -0.66], [0.085, 0.53, -0.57], { coil: 0.024, wire: 0.005, turns: 9, spring: 'chassis' });
  // Exhaust on the right: header, upswept oval silencer, slotted shield, sooty mouth.
  k.add('heat', tube([[-0.04, 0.24, -0.1], [-0.1, 0.17, -0.12], [-0.15, 0.16, -0.24], [-0.17, 0.2, -0.36]], 0.0145, { seg: 28 }));
  const muffler = (g: THREE.BufferGeometry) => at(g.rotateX(-Math.PI / 2), [-0.17, 0.27, -0.6], [0.2, 0, 0], [0.86, 1.1, 1]);
  k.add('chassis', muffler(lathe([[0.014, -0.25], [0.036, -0.22], [0.056, -0.15], [0.06, 0.1], [0.056, 0.18], [0.04, 0.2], [0.02, 0.202]], 22)));
  k.add('steel', muffler(lathe([[0.066, -0.16], [0.069, -0.155], [0.069, 0.1], [0.066, 0.105]], 14, Math.PI * 1.05, Math.PI * 0.9)));
  k.add('soot', muffler(lathe([[0.013, 0.225], [0.015, 0.23], [0.017, 0.2]], 12)));
  k.add('steel', bolts([[-0.226, 0.3, -0.52], [-0.226, 0.33, -0.66]], [-1, 0.2, 0], 0.007));
  // Stands: the foot is solved to rest on the road when the scooter leans on it.
  if (side && !centre) {
    const foot = solveKickstandEndpoint(0.262, -0.07, -lean, drop);
    k.add('chassis', tube([[0.13, 0.205, -0.03], [0.2, 0.14, -0.055], [foot[0], foot[1] + 0.014, foot[2]]], 0.0095, { seg: 14, ring: 7 }), at(pad(0.05, 0.008, 0.036, 0.003, 1), [foot[0] + 0.004, foot[1] + 0.0052, foot[2]], [0, 0, lean]));
  } else k.add('chassis', bar([0.13, 0.195, -0.03], [0.142, 0.185, -0.26], 0.0095, 8));
  const cs: V3[] = centre ? [[0.09, 0.2, -0.17], [0.13, 0.1, -0.18], [0.175, 0.008, -0.18]] : [[0.09, 0.2, -0.17], [0.11, 0.165, -0.3], [0.13, 0.155, -0.4]];
  k.pair('chassis', tube(cs, 0.012, { seg: 12, ring: 7 })).add('chassis', bar([-cs[1][0], cs[1][1], cs[1][2]], cs[1], 0.009, 7));
  // Twin chrome strips and boomerang indicators on the nose.
  for (const s of [-1, 1]) {
    lampBox(k, [s * 0.158, 0.675, 0.652], [-0.28, s * 0.78, s * 0.35], 0.098, 0.034, s > 0 ? 'amberL' : 'amberR');
    if (hero) k.add('chrome', tube([[s * 0.02, 0.572, 0.7355], [s * 0.09, 0.582, 0.716], [s * 0.15, 0.6, 0.672]], 0.0045, { seg: 14, ring: 6 }));
  }
  return k;
};

const steering = (hero: boolean): VehicleKit => {
  const k = newKit();
  k.add('paint', at(mudguard(R + 0.024, 0.076, 0.12, 2.62, { skirt: 0.021, seg: 34 }), [0, R, ZF]));
  k.pair('abs', at(plateOf(outline([[-0.07, 0.02], [0.07, 0.02], [0.05, 0.13], [-0.05, 0.13]], 0.02), 0.006, 0.002, 4, 1).rotateY(Math.PI / 2), [0.077, R + 0.06, ZF - 0.02]));
  for (const s of [-1, 1]) forkLeg(k, [s * 0.07, R, ZF], [s * 0.07, 0.62, 0.52], { slider: 0.019, stanchion: 0.0135, rings: 5 });
  k.add('steel', bar([-0.078, R, ZF], [0.078, R, ZF], 0.008, 8));
  k.add('chassis', bar([0, 0.56, 0.545], [0, 0.92, 0.4], 0.02, 10), at(pad(0.17, 0.03, 0.05, 0.01, 1), [0, 0.6, 0.53]));
  // Bar, grips, levers, mirrors.
  for (const s of [-1, 1]) {
    k.add('chassis', bar([s * 0.12, 0.975, 0.375], [s * 0.21, 0.985, 0.345], 0.013, 8));
    barEnd(k, [s * 0.215, 0.985, 0.343], [s * 0.325, 0.988, 0.305], s, 0.14);
    k.add('chrome', tube([[s * 0.19, 0.995, 0.365], [s * 0.2, 1.03, 0.375], [s * 0.255, 1.075, 0.372], [s * 0.285, 1.09, 0.366]], 0.0055, { seg: 18, ring: 7 }));
    k.add('rubber', at(lathe([[0.0065, 0.03], [0.011, 0.02], [0.0145, 0]], 9), [s * 0.19, 0.99, 0.365]));
    mirrorHead(k, [s * 0.292, 1.113, 0.362], [0.05, s * 0.18, s * -0.1], 0.112, 0.082, 'abs', 0.03);
  }
  // Lamp bowl with a divider, bulb, smoked brow; dial under its cover.
  const wide = (g: THREE.BufferGeometry) => at(g.rotateX(Math.PI / 2), [0, 0.957, 0.548], [0, 0, 0], [1.42, 0.8, 1]);
  k.add('reflector', wide(lathe([[0.068, 0], [0.062, -0.018], [0.044, -0.036], [0.02, -0.044], [0.002, -0.046]], 24)));
  k.add('bulb', wide(new THREE.SphereGeometry(0.012, 8, 6).translate(0, -0.03, 0)));
  // Chrome bowl rim and a dark tray that closes the housing behind it.
  k.add('chrome', wide(new THREE.TorusGeometry(0.068, 0.0028, 6, hero ? 40 : 10).rotateX(Math.PI / 2))).add('abs', at(plateOf(rounded(0.26, 0.13, 0.05), 0.006, 0.002, 6, 1), [0, 0.957, 0.497]));
  k.add('abs', at(lathe([[0.066, 0], [0.064, 0.012], [0.055, 0.016], [0.052, 0.008]], 24), [0, 1.016, 0.415], [-0.42, 0, 0], [1.25, 1, 1]));
  k.add('dial', at(new THREE.CircleGeometry(0.052, hero ? 24 : 8).rotateX(-Math.PI / 2).rotateY(Math.PI), [0, 1.0245, 0.4115], [-0.42, 0, 0]));
  return k;
};

/** Step-through commuter scooter. Ground centre at the origin, nose to +Z; the rider's left is +X. */
export const CommuterScooter: React.FC<CommuterScooterProps> = (props) => {
  const { position = [0, 0, 0], rotationY = 0, steer = 0, bodyColor = '#6b7278', accentColor = '#c9ccce', platePrefix = 'GJ 05', plateNumber = 'SC 3912', kickstandDeployed = true, centerStandDeployed = false, showContactShadow = true, lights, timeSeconds = 0, name = 'CommuterScooter' } = props;
  const { hero, dust, wet, lit } = settings(props), roll = rollAngle(props.wheelAngle, props.distanceMeters, R);
  const lean = centerStandDeployed ? 0 : props.lean ?? (kickstandDeployed ? 0.125 : 0), drop = getWheelContactDropY(lean, CROWN);
  const pal = usePalette('scooter', { body: bodyColor, accent: accentColor, flake: 0.42, dust, wet, zones: ZONES, dial: 'scooter', spray: [], levels: lampLevels(lights, timeSeconds) });
  const shells = useShell('scooter', () => {
    const nose = apron(), cowl = loft(COWL, { ring: 5, along: 3, crease: [2] }).geometry, head = loft(HEAD, { ring: 4, along: 5 }).geometry;
    return { body: joinShells([nose, cowl]), inner: part(nose, () => true, -0.008, true), head, lens: part(head, (p) => p.z > 0.48, 0.0015) };
  }, hero);
  const main = useKit(`scooter:${kickstandDeployed}:${centerStandDeployed}:${lean.toFixed(4)}`, (h) => chassis(kickstandDeployed, centerStandDeployed, lean, drop)(h).add(isFar() ? 'dark' : 'liner', shells.inner.clone()), hero, undefined, lit);
  const front = useKit('scooter-front', steering, hero, undefined, lit);
  // On the centre stand the rear tyre hangs clear of the road.
  const lift = centerStandDeployed ? 0.012 / 1.26 : 0;
  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, drop, 0]} rotation={[0, 0, -lean]}>
        <group position={[0, 0, ZF]} rotation={[lift, 0, 0]}><group position={[0, 0, -ZF]}>
          <Shell g={{ shell: shells.body }} pal={pal} zones={ZONES} id="scooter" />
          <Parts kit={main} pal={pal} />
          {hero && <NumberPlate prefix={platePrefix} number={plateNumber} commercial={false} at={[PLATE]} />}
          <Wheel spec={WHEEL} position={[0, R, ZR]} angle={roll} pal={pal} hero={hero} />
          <Steer name="Steering" pivot={[0, 0.9, 0.4]} rake={0.44} angle={THREE.MathUtils.clamp(steer || (kickstandDeployed && !props.distanceMeters ? 0.16 : 0), -0.62, 0.62)}>
            <Shell g={{ shell: shells.head, ...(hero ? { shellLens: shells.lens } : {}) }} pal={pal} zones={ZONES} id="scooter" />
            <Parts kit={front} pal={pal} />
            <Wheel spec={WHEEL} position={[0, R, ZF]} angle={roll} pal={pal} hero={hero} />
          </Steer>
        </group></group>
      </group>
      {showContactShadow && <Contact size={[0.95, 2.1]} strength={0.7} tyres={[[0, ZF, 0.24, 0.36], [0, ZR, 0.24, 0.36]]} />}
    </group>
  );
};
