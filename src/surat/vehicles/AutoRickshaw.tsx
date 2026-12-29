import React from 'react';
import * as THREE from 'three';
import type { AutoRickshawProps, V3, WheelSpec } from './types';
import { Contact, lamp, lampBox, newKit, NumberPlate, Parts, plateFrame, settings, Shell, Steer, useKit, usePalette, useShell, type VehicleKit } from './shared/Assembly';
import { at, bar, bolts, frameOf, lathe, loft, louvres, mudguard, outline, pad, part, plateOf, rounded, tube, wheelWell, archLip, isFar, joinShells, type LoftStation, type Pt } from './shared/geometryHelpers';
import { barEnd, cushion, mirrorHead, piping, wiper } from './shared/interiorParts';
import { lampLevels, rollAngle } from './shared/kinematics';
import { shock } from './shared/suspensionParts';
import { Wheel } from './shared/Wheel';

const R = 0.21;
const WHEEL: WheelSpec = { id: 'rickshaw', outerRadius: R, tireWidth: 0.105, rimDiameter: 0.2032, rimStyle: 'steel-dish', brakeType: 'drum', brakeRadius: 0.08, lugCount: 5, grooves: 2 };
const FRONT: V3 = [0, R, 1], REAR_X = 0.575, REAR_Z = -1;
/** Green below, yellow from the waist up, engine hatch shut line on the tail. */
const ZONES = `h = max( length( p.xy - vec2( 0.0, 0.705 ) ) - 0.098, 1.1 - p.z );
  accentK = fill( 0.78 - p.y );
  if ( p.z < -1.2 ) seamK = line( slab( p.xy, vec2( 0.0, 0.6 ), vec2( 0.4, 0.2 ), 0.05 ), 0.0022 );
  if ( p.z > 0.7 ) seamK = max( seamK, line( p.y - 0.78, 0.0012 ) );`;

const NOSE: LoftStation[] = ([
  [1.275, [[0, 0.42], [0.095, 0.435], [0.165, 0.485], [0.19, 0.575], [0.185, 0.695], [0.155, 0.775], [0.09, 0.812], [0, 0.822]]],
  [1.215, [[0, 0.382], [0.135, 0.395], [0.245, 0.445], [0.298, 0.545], [0.302, 0.68], [0.275, 0.78], [0.19, 0.855], [0, 0.88]]],
  [1.1, [[0, 0.362], [0.185, 0.37], [0.33, 0.43], [0.398, 0.545], [0.402, 0.7], [0.365, 0.78], [0.27, 0.895], [0, 0.93]]],
  [0.96, [[0, 0.36], [0.22, 0.362], [0.395, 0.415], [0.468, 0.545], [0.472, 0.71], [0.445, 0.78], [0.34, 0.935], [0, 0.97]]],
  [0.81, [[0, 0.36], [0.255, 0.36], [0.455, 0.4], [0.528, 0.54], [0.532, 0.715], [0.505, 0.78], [0.405, 0.96], [0, 0.99]]],
  [0.69, [[0, 0.36], [0.28, 0.36], [0.485, 0.39], [0.548, 0.54], [0.55, 0.72], [0.53, 0.78], [0.445, 0.978], [0, 1.002]]],
] as Array<[number, Pt[]]>).map(([z, points]) => ({ z, points }));

/** Top edge of the lower body: high tail, sweep down to the step, rise into the cowl. */
const tubTop = (z: number) => {
  const s = THREE.MathUtils.smoothstep;
  return z < 0.2 ? 0.985 - 0.585 * s(z, -0.42, -0.13) : 0.4 + 0.42 * s(z, 0.42, 0.68);
};
const TUB: LoftStation[] = ([[-1.305, 0.5], [-1.292, 0.565], [-1.262, 0.61], [-1.2, 0.636], [-1.05, 0.645], [-0.8, 0.648], [-0.55, 0.648], [-0.42, 0.648], [-0.34, 0.646], [-0.27, 0.643], [-0.2, 0.638], [-0.13, 0.632], [0.1, 0.62], [0.42, 0.6], [0.52, 0.585], [0.6, 0.566], [0.7, 0.542]] as Pt[]).map(([z, w]) => {
  const t = tubTop(z), f = 0.3 + (z < -1.26 ? 0.05 : 0), h = t - f;
  return { z, points: [[0, f], [w * 0.8, f], [w * 0.95, f + 0.03], [w * 0.985, f + 0.03 + (h - 0.03) * 0.3], [w, f + 0.03 + (h - 0.03) * 0.62], [w * 0.992, t]] };
});

const BOW: Pt[] = [[0.59, 0.96], [0.592, 1.18], [0.585, 1.38], [0.562, 1.495], [0.515, 1.568], [0.435, 1.615], [0.32, 1.652], [0.18, 1.678], [0.08, 1.688], [0, 1.692]];
const BOW_Z = [0.58, 0.02, -0.58, -1.14], APEX = [1.648, 1.692, 1.692, 1.668];
/** The bow outline from height `from` up to the crown, in `n` even steps. */
const bowFrom = (from: number, n: number): Pt[] => {
  const fine: Pt[] = [];
  const c = new THREE.SplineCurve(BOW.map(([x, y]) => new THREE.Vector2(x, y)));
  for (let i = 0; i <= 200; i++) { const p = c.getPoint(i / 200); if (p.y >= from - 1e-4) fine.push([p.x, p.y]); }
  const len = [0]; for (let i = 1; i < fine.length; i++) len.push(len[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  return Array.from({ length: n + 1 }, (_, j) => {
    const want = (len[len.length - 1] * j) / n; let i = 1; while (i < fine.length - 1 && len[i] < want) i++;
    const t = (want - len[i - 1]) / (len[i] - len[i - 1]);
    return [Math.max(0, fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * t), fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * t] as Pt;
  });
};
const eave = (z: number) => 1.43 - 0.42 * THREE.MathUtils.smoothstep(-z, 0.5, 0.74);
const roofShift = (z: number) => {
  const i = z > BOW_Z[1] ? 0 : z > BOW_Z[2] ? 1 : 2, u = THREE.MathUtils.clamp((z - BOW_Z[i]) / (BOW_Z[i + 1] - BOW_Z[i]), -0.35, 1.1);
  return { lift: APEX[i] + (APEX[i + 1] - APEX[i]) * THREE.MathUtils.clamp(u, 0, 1) - 1.692, sag: u > 0 && u < 1 ? -0.014 * Math.sin(u * Math.PI) : 0 };
};

const canopy = () => {
  const zs = [0.7, 0.66, 0.58, 0.44, 0.3, 0.16, 0.02, -0.13, -0.28, -0.43, -0.5, -0.58, -0.66, -0.74, -0.86, -1.0, -1.14, -1.19, -1.225];
  return loft(zs.map((z) => {
    const { lift, sag } = roofShift(z), end = z < -1.14 ? 1 - ((-1.14 - z) / 0.085) ** 2 * 0.05 : 1, front = z > 0.58 ? (z - 0.58) * 0.35 : 0;
    return { z, points: bowFrom(eave(z), 9).map(([x, y], i) => { const k = THREE.MathUtils.smoothstep(i, 2, 7); return [x * end, y + (lift + sag - front) * k - (1 - end) * 0.5 * k] as Pt; }) };
  }), { ring: 3, along: 2, caps: false }).geometry;
};

const body = (k: VehicleKit, hero: boolean, curtain: NonNullable<AutoRickshawProps['curtainState']>, meter: boolean, phase: number) => {
  // Floor, frame rails and ribs.
  k.add('mat', at(pad(1.06, 0.012, 0.98, 0.005, 1), [0, 0.352, 0.16]));
  k.add('chassis', at(pad(1.12, 0.02, 1.0, 0.005, 1), [0, 0.338, 0.16]));
  if (hero) k.add('rubber', ...Array.from({ length: 6 }, (_, i) => at(pad(0.9, 0.006, 0.022, 0.003, 1), [0, 0.361, -0.18 + i * 0.13])));
  k.pair('chassis', at(pad(0.05, 0.07, 2.2, 0.01, 1), [0.3, 0.27, -0.2]));
  k.add('chassis', at(pad(0.7, 0.05, 0.06, 0.01, 1), [0, 0.265, 0.45]), at(pad(0.7, 0.05, 0.06, 0.01, 1), [0, 0.265, -0.45]));
  // Rolled steel lip round the open entrances.
  const rim: V3[] = [];
  for (let z = -1.24; z <= 0.67; z += 0.06) { const i = TUB.findIndex((s) => s.z >= z), a = TUB[Math.max(0, i - 1)], b = TUB[Math.max(1, i)], t = THREE.MathUtils.clamp((z - a.z) / (b.z - a.z || 1), 0, 1); rim.push([(a.points[5][0] + (b.points[5][0] - a.points[5][0]) * t), tubTop(z) + 0.002, z]); }
  k.pair('accent', tube(rim, 0.011, { seg: 90, ring: 8 }));
  // Seats, partition and grab rails.
  k.add('abs', at(pad(0.7, 0.16, 0.4, 0.02, 1), [0, 0.42, 0.24]));
  k.add('vinyl', at(cushion(0.76, 0.1, 0.44, { ribs: 6 }), [0, 0.49, 0.24]), at(cushion(0.72, 0.07, 0.24, { ribs: 4, seg: [16, 12] }), [0, 0.78, 0.01], [Math.PI / 2 - 0.12, 0, 0]));
  k.add('chrome', tube([[-0.42, 0.36, -0.03], [-0.42, 0.86, -0.045], [-0.36, 0.93, -0.05], [0.36, 0.93, -0.05], [0.42, 0.86, -0.045], [0.42, 0.36, -0.03]], 0.0125, { seg: 60, ring: 8 }));
  k.add('abs', at(pad(0.8, 0.28, 0.012, 0.005, 1), [0, 0.55, -0.045]));
  k.add('abs', at(pad(1.16, 0.2, 0.44, 0.02, 1), [0, 0.45, -0.62]));
  k.add('vinyl', at(cushion(1.18, 0.12, 0.5, { ribs: 7, crown: 0.022, seg: [26, 34] }), [0, 0.52, -0.6]), at(cushion(1.18, 0.1, 0.48, { ribs: 7, crown: 0.02, seg: [26, 34] }), [0, 0.8, -0.83], [Math.PI / 2 - 0.2, 0, 0]));
  if (hero) {
    k.add('white', at(piping(0.75, 0.43, 0.565), [0, 0, 0.24]), at(piping(1.17, 0.49, 0.612), [0, 0, -0.6]));
    k.add('white', at(piping(1.17, 0.47, 0.07), [0, 0.8, -0.83], [Math.PI / 2 - 0.2, 0, 0]));
  }
  k.add('abs', at(pad(1.2, 0.02, 0.36, 0.006, 1), [0, 0.965, -1.08]));
  // Pedal and hand brake on the driver's right.
  k.add('steel', tube([[-0.24, 0.36, 0.56], [-0.24, 0.45, 0.61], [-0.24, 0.48, 0.63]], 0.009, { seg: 12 }), bar([-0.36, 0.36, 0.4], [-0.36, 0.56, 0.3], 0.01));
  k.add('rubber', at(pad(0.075, 0.012, 0.06, 0.005, 1), [-0.24, 0.49, 0.63], [0.6, 0, 0]), bar([-0.36, 0.5, 0.33], [-0.36, 0.6, 0.28], 0.016));
  // Instrument shelf and meter pod.
  k.add('abs', at(pad(0.96, 0.03, 0.17, 0.012, 2), [0, 0.985, 0.66], [0.06, 0, 0]));
  if (meter) {
    k.add('absGrey', at(pad(0.17, 0.12, 0.1, 0.012, 2), [0.3, 1.075, 0.64], [0.2, 0, 0]));
    k.add('screen', at(pad(0.13, 0.05, 0.006, 0.003, 1), [0.3, 1.09, 0.592], [0.2, 0, 0]));
    k.add('signal', at(pad(0.09, 0.05, 0.006, 0.003, 1), [0.3, 1.18, 0.64]));
    k.add('steel', bar([0.3, 1.13, 0.64], [0.3, 1.16, 0.64], 0.005, 6));
  }
  // Windscreen frame, seal, posts and wiper.
  const tilt = -0.31, wz = 0.672, wy = 1.262;
  const ring = (g: number) => outline([[-0.55 + g, -0.285 + g], [0.55 - g, -0.285 + g], [0.52 - g, 0.285 - g], [-0.52 + g, 0.285 - g]], 0.095 - g * 0.6);
  const frame = (a: number, b: number, d: number, bev: number) => { const s = ring(a); s.holes.push(ring(b)); return at(plateOf(s, d, bev, 10), [0, wy, wz], [tilt, 0, 0]); };
  k.add('accent', frame(0, 0.034, 0.034, 0.006));
  k.add('rubber', frame(0.03, 0.05, 0.016, 0.004));
  k.add('glass', at(new THREE.ShapeGeometry(ring(0.046), 10), [0, wy, wz + 0.002], [tilt, 0, 0]));
  wiper(k, [0, 1.0, 0.792], tilt, 0.24, 0.36, 0.32, 0.9, phase);
  k.pair('accent', tube([[0.545, 0.96, 0.7], [0.56, 1.0, 0.72], [0.542, 1.24, 0.662], [0.522, 1.5, 0.59], [0.512, 1.535, 0.57]], 0.016, { seg: 26, ring: 8 }));
  // Bows, header rail, roof spines and entry posts.
  BOW_Z.forEach((z, i) => { const p = bowFrom(i < 2 ? 1.42 : 0.97, 12).map(([x, y]) => [x - 0.014, y - 0.016 + (APEX[i] - 1.692) * THREE.MathUtils.smoothstep(y, 1.42, 1.65), z] as V3); k.add('chassis', tube([...p, ...p.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q] as V3)], 0.0105, { seg: 70, ring: 7 })); });
  k.pair('chassis', bar([0.545, 1.44, 0.6], [0.572, 1.43, -0.6], 0.0105, 8), bar([0.3, 1.622, 0.58], [0.3, 1.648, 0.02], 0.009, 6), bar([0.3, 1.648, 0.02], [0.3, 1.648, -0.58], 0.009, 6), bar([0.3, 1.648, -0.58], [0.3, 1.625, -1.14], 0.009, 6));
  k.pair('chrome', tube([[0.61, 0.95, -0.4], [0.595, 1.1, -0.44], [0.585, 1.3, -0.45], [0.574, 1.43, -0.42]], 0.0125, { seg: 24 }), tube([[0.585, 0.42, -0.02], [0.575, 0.75, -0.03], [0.566, 1.1, -0.04], [0.575, 1.43, -0.02]], 0.0135, { seg: 24 }));
  k.add('chrome', bar([-0.45, 1.5, -0.06], [0.45, 1.5, -0.06], 0.011));
  // Canvas hems, seam tapes over the bows, straps and rolled side curtains.
  const hem: V3[] = []; for (let z = 0.7; z > -1.2; z -= 0.08) hem.push([bowFrom(eave(z), 1)[0][0] + 0.003, eave(z), z]);
  k.pair('canvas', tube(hem, 0.011, { seg: 70, ring: 7 }));
  BOW_Z.forEach((z, i) => { const p = bowFrom(eave(z), 14).map(([x, y]) => [x + 0.002, y + 0.002 + (APEX[i] - 1.692) * THREE.MathUtils.smoothstep(y, 1.45, 1.65), z] as V3); const g = tube([...p, ...p.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q] as V3)], 0.004, { seg: 64, ring: 4 }), a = g.getAttribute('position') as THREE.BufferAttribute; for (let j = 0; j < a.count; j++) a.setZ(j, z + (a.getZ(j) - z) * 5); k.add('canvas', g); });
  if (curtain === 'rolled-up') {
    k.pair('canvas', at(lathe([[0.004, -0.42], [0.03, -0.415], [0.036, -0.36], [0.032, -0.2], [0.037, 0], [0.032, 0.18], [0.036, 0.34], [0.03, 0.4], [0.004, 0.41]], 14).rotateX(Math.PI / 2), [0.585, 1.405, 0.1]));
    if (!isFar()) k.pair('vinyl', ...[-0.22, 0.08, 0.38].map((z) => at(new THREE.TorusGeometry(0.037, 0.004, 4, 10), [0.585, 1.405, z])));
  } else {
    const low = curtain === 'half-down' ? 1.02 : 0.56;
    k.pair('pvc', at(new THREE.PlaneGeometry(0.62, (1.42 - low) * 0.66, 8, 6).rotateY(Math.PI / 2), [0.592, low + (1.42 - low) * 0.5, 0.12]));
    k.pair('canvas', at(frameOf(0.84, 1.42 - low, 0.02, 0.09, 0.006, 0.002).rotateY(Math.PI / 2), [0.59, (1.42 + low) / 2, 0.12]));
  }
  // Rear curtain with a clouded window.
  const back = bowFrom(0.98, 16), hole = rounded(0.68, 0.24, 0.05), sh = new THREE.Shape();
  back.forEach(([x, y], i) => { const q = y + (APEX[3] - 1.692 - 0.006) * THREE.MathUtils.smoothstep(y, 1.4, 1.65); if (i) sh.lineTo(x * 0.955, q); else sh.moveTo(x * 0.955, q); });
  [...back].reverse().slice(1).forEach(([x, y]) => sh.lineTo(-x * 0.955, y + (APEX[3] - 1.692 - 0.006) * THREE.MathUtils.smoothstep(y, 1.4, 1.65)));
  sh.closePath(); sh.holes.push(new THREE.Path(hole.getPoints(8).map((p) => new THREE.Vector2(p.x, p.y + 1.33))));
  k.add('canvas', new THREE.ShapeGeometry(sh, 8).rotateY(Math.PI).translate(0, 0, -1.222), at(frameOf(0.73, 0.29, 0.06, 0.03, 0.006, 0.002), [0, 1.33, -1.226]));
  k.add('pvc', at(new THREE.PlaneGeometry(0.69, 0.25), [0, 1.33, -1.224]));
  // Head lamp, indicators and tail lamps.
  lamp(k, [0, 0.705, 1.284], [-0.05, 0, 0], 0.092, { depth: 0.7, seg: 32 });
  k.add('paint', at(lathe([[0.104, -0.09], [0.112, -0.03], [0.11, 0.004], [0.1, 0.01]], 32).rotateX(Math.PI / 2), [0, 0.705, 1.272], [-0.05, 0, 0]));
  for (const s of [-1, 1]) {
    lampBox(k, [s * 0.305, 0.735, 1.207], [0, s * 0.85, 0], 0.09, 0.055, s > 0 ? 'amberL' : 'amberR');
    lampBox(k, [s * 0.455, 0.675, -1.309], [0, Math.PI + s * 0.1, 0], 0.1, 0.075, 'red');
    lampBox(k, [s * 0.455, 0.6, -1.309], [0, Math.PI + s * 0.1, 0], 0.1, 0.045, s > 0 ? 'amberL' : 'amberR');
    if (hero) lampBox(k, [s * 0.455, 0.545, -1.307], [0, Math.PI + s * 0.1, 0], 0.1, 0.034, 'reverse');
  }
  // Horn slots, bumper, plates.
  if (hero) { k.add('dark', ...[-1, 1].flatMap((s) => [0.565, 0.6].map((y) => at(plateOf(rounded(0.075, 0.014, 0.007), 0.012, 0.003, 5, 1), [s * 0.115, y, 1.272], [0, s * 0.22, 0])))); }
  k.add('chassis', tube([[-0.53, 0.35, 1.04], [-0.5, 0.345, 1.16], [-0.36, 0.345, 1.25], [0, 0.345, 1.278], [0.36, 0.345, 1.25], [0.5, 0.345, 1.16], [0.53, 0.35, 1.04]], 0.022, { seg: 60, ring: 12 }));
  k.pair('rubber', at(new THREE.SphereGeometry(0.0235, 10, 8), [0.53, 0.35, 1.04]));
  k.pair('chassis', bar([0.3, 0.345, 1.257], [0.24, 0.44, 1.17], 0.012, 8), at(pad(0.012, 0.1, 0.07, 0.003, 1), [0.33, 0.39, 1.16], [0, -0.5, 0]));
  k.add('steel', bolts([[-0.3, 0.345, 1.281], [-0.24, 0.345, 1.286], [0.24, 0.345, 1.286], [0.3, 0.345, 1.281]], [0, 0, 1], 0.008));
  plateFrame(k, [0, 0.505, 1.279], [-0.04, 0, 0], [0.24, 0.105]);
  plateFrame(k, [0, 0.47, -1.311], [0.0, Math.PI, 0], [0.24, 0.105]);
  k.add('abs', at(pad(0.12, 0.022, 0.03, 0.008, 2), [0, 0.54, -1.318]));
  // Tail: louvre banks in a dark bay, lock handle, exhaust, bumperettes, flaps.
  for (const s of [-1, 1]) {
    k.add('dark', at(plateOf(rounded(0.25, 0.17, 0.02), 0.004, 0.001, 5, 1), [s * 0.19, 0.69, -1.306]));
    k.add('paint', louvres(7, 0.225, 0.023, 0.012).map((g) => at(g, [s * 0.19, 0.69, -1.307], [0, Math.PI / 2 * 0 + Math.PI, 0])));
    k.add('chassis', tube([[s * 0.3, 0.3, -1.28], [s * 0.34, 0.33, -1.318], [s * 0.54, 0.35, -1.295], [s * 0.6, 0.35, -1.2]], 0.017, { seg: 26, ring: 9 }));
    k.add('rubber', at(pad(0.15, 0.2, 0.008, 0.003, 1), [s * 0.575, 0.22, -1.262], [-0.08, 0, 0]));
    shock(k, [s * 0.4, 0.22, -0.93], [s * 0.36, 0.52, -0.82], { coil: 0.032, wire: 0.006, turns: 7, spring: 'chassis' });
    k.add('cast', bar([s * 0.12, 0.23, -1.0], [s * 0.5, R, -1.0], 0.02, 10));
    if (!isFar()) k.add('rubber', at(lathe([[0.022, -0.05], [0.036, -0.042], [0.028, -0.034], [0.041, -0.024], [0.031, -0.014], [0.047, -0.002], [0.036, 0.008], [0.052, 0.02], [0.05, 0.036]], 14).rotateZ(s * Math.PI / 2), [s * 0.17, 0.23, -1.0]));
    k.add('chassis', bar([s * 0.3, 0.26, -0.5], [s * 0.42, R, -0.98], 0.026, 10));
    k.add('liner', ...wheelWell({ z: REAR_Z, y: R, r: 0.258 }, s * 0.63, s * 0.16, 0.3));
  }
  k.add('cast', at(pad(0.26, 0.2, 0.3, 0.04, 2), [0, 0.27, -0.99]), at(pad(0.2, 0.18, 0.22, 0.03, 2), [0.02, 0.34, -0.76]));
  k.add('steel', at(plateOf(rounded(0.09, 0.022, 0.008), 0.014, 0.004, 5), [0, 0.775, -1.314]));
  k.add('heat', tube([[-0.18, 0.3, -0.9], [-0.33, 0.245, -1.02], [-0.34, 0.235, -1.2], [-0.34, 0.215, -1.3]], 0.019, { seg: 26 }), at(lathe([[0.02, -0.14], [0.05, -0.12], [0.052, 0.12], [0.02, 0.14]], 18).rotateX(Math.PI / 2), [-0.33, 0.25, -1.1]));
  k.add('soot', at(lathe([[0.0135, 0.03], [0.0135, 0.004], [0.0195, 0.0]], 14).rotateX(Math.PI / 2 + 0.2), [-0.34, 0.213, -1.306]));
  // Mirrors on bent stalks.
  for (const s of [-1, 1]) {
    k.add('chrome', tube([[s * 0.55, 1.02, 0.72], [s * 0.6, 1.04, 0.755], [s * 0.625, 1.12, 0.76], [s * 0.622, 1.18, 0.752]], 0.006, { seg: 22, ring: 7 }));
    k.add('rubber', at(lathe([[0.007, 0.03], [0.012, 0.02], [0.016, 0]], 10), [s * 0.553, 1.012, 0.722], [0.3, 0, -s * 1.1]));
    mirrorHead(k, [s * 0.6, 1.225, 0.75], [0, s * 0.16, 0], 0.1, 0.13);
  }
};

const steering = (hero: boolean): VehicleKit => {
  const k = newKit();
  const guard = at(mudguard(0.238, 0.078, 0.35, 2.93, { skirt: 0.026, seg: 36 }), FRONT);
  k.add(isFar() ? 'yellow' : 'accent', guard);
  // Fork leg on the left only, leading link and spring unit.
  k.add('chassis', bar([0, 0.44, 0.9], [0, 0.95, 0.8], 0.024, 14), tube([[0, 0.45, 0.9], [0.06, 0.445, 0.9], [0.1, 0.4, 0.895], [0.102, 0.24, 0.872], [0.1, 0.175, 0.862]], 0.022, { seg: 28, ring: 10 }), bar([0.1, 0.175, 0.862], [0.092, R, 1.0], 0.018, 10));
  k.add('chassis', at(plateOf(outline([[-0.05, 0], [0.05, 0], [0.012, 0.1], [-0.02, 0.1]], 0.01), 0.012, 0.003, 5, 1), [0.055, 0.45, 0.9]));
  k.add('steel', at(new THREE.CylinderGeometry(0.014, 0.014, 0.2, hero ? 12 : 6).rotateZ(Math.PI / 2), [0.02, R, 1.0]));
  shock(k, [0.118, 0.225, 0.965], [0.118, 0.44, 0.9], { coil: 0.024, wire: 0.0048, turns: 8, spring: 'signal' });
  k.add('chassis', bar([0.1, 0.44, 0.9], [0.125, 0.445, 0.9], 0.018, 8));
  if (hero) k.pair('steel', bar([0.074, 0.24, 1.0], [0.076, 0.42, 1.06], 0.004, 6), bar([0.074, 0.24, 1.0], [0.076, 0.42, 0.93], 0.004, 6));
  k.add('steel', bolts([[0.122, 0.175, 0.862], [0.118, R, 1.0]], [1, 0, 0], 0.011, 0.01));
  // Swept bar with twist-grip gear change on the left, meter pod in front of the driver.
  k.add('chrome', tube([[-0.3, 1.02, 0.55], [-0.2, 1.03, 0.6], [-0.06, 1.02, 0.66], [0.06, 1.02, 0.66], [0.2, 1.03, 0.6], [0.3, 1.02, 0.55]], 0.0125, { seg: 40 }));
  k.add('chassis', bar([0, 0.92, 0.8], [0, 1.03, 0.665], 0.022, 12));
  for (const s of [-1, 1]) { barEnd(k, [s * 0.18, 1.031, 0.61], [s * 0.29, 1.02, 0.555], s, 0.14); if (hero) k.add('rubber', tube([[s * 0.13, 1.03, 0.64], [s * 0.12, 1.07, 0.7], [s * 0.05, 1.04, 0.76], [s * 0.02, 0.94, 0.8]], 0.0035, { seg: 20, ring: 5 })); }
  k.add('white', at(new THREE.SphereGeometry(0.004, 6, 5), [0.2, 1.052, 0.603]));
  k.add('abs', at(lathe([[0.03, 0], [0.064, 0.012], [0.07, 0.05], [0.074, 0.066], [0.066, 0.068], [0.064, 0.06]], 28), [0, 1.028, 0.694], [-0.95, 0, 0]));
  k.add('dial', at(new THREE.CircleGeometry(0.064, hero ? 28 : 8).rotateX(-Math.PI / 2).rotateY(Math.PI), [0, 1.063, 0.645], [-0.95, 0, 0]));
  return k;
};

/** Three-wheeled passenger rickshaw: green and yellow, canvas hood, open sides. Ground centre at the origin, nose to +Z. */
export const AutoRickshaw: React.FC<AutoRickshawProps> = (props) => {
  const {
    position = [0, 0, 0], rotationY = 0, steer = 0, lean = 0, bodyColor = '#184b30', accentColor = '#d4a21a', platePrefix = 'GJ 05', plateNumber = 'AX 4821',
    curtainState = 'rolled-up', showFareMeter = true, showContactShadow = true, wiperPhase = 0, lights, timeSeconds = 0, name = 'AutoRickshaw',
  } = props;
  const { hero, dust, wet, lit } = settings(props), roll = rollAngle(props.wheelAngle, props.distanceMeters, R), turn = THREE.MathUtils.clamp(steer, -0.58, 0.58);
  const pal = usePalette('rickshaw', { body: bodyColor, accent: accentColor, dust, wet, zones: ZONES, dial: 'rickshaw', coatRough: 0.13, spray: [[REAR_Z, R, 0.258]], levels: lampLevels(lights, timeSeconds) });
  const shells = useShell('rickshaw', () => {
    const nose = loft(NOSE, { ring: 5, along: 4, crease: [5], sill: 2, shoulder: 4, arches: [{ z: 1, y: R, r: 0.262 }] });
    const tub = loft(TUB, { ring: 5, along: 2, sill: 2, shoulder: 5, arches: [{ z: REAR_Z, y: R, r: 0.258 }] });
    return { body: joinShells([nose.geometry, tub.geometry]), inner: part(tub.geometry, () => true, -0.012, true), lipL: archLip({ z: REAR_Z, y: R, r: 0.258 }, tub.sideX, 0.34, 0.007) , canvas: canopy() };
  }, hero);
  const main = useKit(`rickshaw:${curtainState}:${showFareMeter}:${wiperPhase.toFixed(3)}`, (h) => {
    const k = newKit(); body(k, h, curtainState, showFareMeter, wiperPhase);
    k.pair('paint', shells.lipL.clone()).add('paint', shells.inner.clone()).add('canvas', shells.canvas.clone());
    return k;
  }, hero, undefined, lit);
  const front = useKit('rickshaw-front', steering, hero);
  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      <group rotation={[0, 0, -lean]}>
        <Shell g={{ shell: shells.body }} pal={pal} zones={ZONES} id="rickshaw" />
        <Parts kit={main} pal={pal} />
        {hero && <NumberPlate prefix={platePrefix} number={plateNumber} commercial at={[{ p: [0, 0.505, 1.279], r: [-0.04, 0, 0], size: [0.24, 0.105] }, { p: [0, 0.47, -1.311], r: [0, Math.PI, 0], size: [0.24, 0.105] }]} />}
      </group>
      <Steer name="Steering" pivot={[0, 0.42, 0.9]} rake={0.19} angle={turn}>
        <Parts kit={front} pal={pal} />
        <Wheel spec={WHEEL} position={FRONT} angle={roll} pal={pal} hero={hero} />
      </Steer>
      {[1, -1].map((s) => <Wheel key={s} spec={WHEEL} position={[s * REAR_X, R, REAR_Z]} side={s as 1 | -1} angle={roll} pal={pal} hero={hero} />)}
      {showContactShadow && <Contact size={[1.9, 3.1]} tyres={[[0, 1, 0.3, 0.42], [REAR_X, REAR_Z, 0.3, 0.42], [-REAR_X, REAR_Z, 0.3, 0.42]]} />}
    </group>
  );
};
