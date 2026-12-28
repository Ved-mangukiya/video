import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, cable, Heap, rod, sheet, turned } from '../../../surat/streetKit';
import { Clinic, ClinicView, glowTexture, soft } from './clinicKit';
import { BENCH, BENCH_A, BENCH_B, BIN, CEILING, COUNTER, DRIP_STANDS, FLOOR, GURNEY, HALF, LOBBY_HALF, type V3 } from './layout';

const STEEL = '#c8cece', DARK = '#2b2f30', RUBBER = '#1c1d1e';

/** The same sheet seen from its other side. */
const reversed = (g: THREE.BufferGeometry) => {
  const i = g.getIndex()!, n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k));
  return g;
};
/** Three-place perforated steel bench, seat 0.44 m. Faces local +Z. */
const bench = (h: Heap, at: V3, ry: number) => h.place(at, ry, () => {
  const profile = new THREE.CatmullRomCurve3([[0.28, 0.405], [0.265, 0.435], [0.12, 0.437], [-0.08, 0.428], [-0.16, 0.45], [-0.2, 0.54], [-0.245, 0.74], [-0.27, 0.84], [-0.29, 0.845]].map(([z, y]) => new THREE.Vector3(0, y, z)));
  for (const x of [-0.59, 0, 0.59]) {
    const w = 0.53, shell = (lift: number) => sheet(10, 30, (u, v) => { const p = profile.getPoint(v), q = profile.getTangent(v), dish = 0.012 * (1 - (2 * u - 1) ** 2); return [x + (u - 0.5) * w, p.y - dish * Math.abs(q.z) - lift * Math.abs(q.z), p.z - dish * Math.abs(q.y) - lift * Math.abs(q.y)]; });
    h.add('metal', '#aeb5b4', shell(0), reversed(shell(0.004)));
    // Punched rows, seat and back.
    const hole = (v: number, u: number) => { const p = profile.getPoint(v), t = profile.getTangent(v); return new THREE.CircleGeometry(0.0062, 8).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), t.clone().negate(), new THREE.Vector3(1, 0, 0).cross(t.clone().negate())).setPosition(x + u * w, p.y + 0.0016 * Math.abs(t.z) - 0.01 * Math.abs(t.z) * (1 - 4 * u * u), p.z + 0.0016 * Math.abs(t.y) - 0.01 * Math.abs(t.y) * (1 - 4 * u * u))); };
    for (let r = 0; r < 7; r++) for (let c = -7; c <= 7; c++) { h.add('matte', '#22272a', hole(0.14 + r * 0.035, c * 0.055)); h.add('matte', '#22272a', hole(0.62 + r * 0.035, c * 0.055)); }
    h.add('metal', '#9aa1a0', ...[-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(profile.getPoints(18).map((p) => p.clone().setX(x + (s * w) / 2))), 26, 0.007, 7)));
  }
  h.add('metal', DARK, box(1.72, 0.05, 0.05, [0, 0.37, 0]), box(1.72, 0.012, 0.11, [0, 0.396, 0]));
  for (const x of [-0.72, 0.72]) h.add('metal', DARK, box(0.05, 0.37, 0.05, [x, 0.2, 0]), soft(0.06, 0.035, 0.54, [x, 0.03, 0], 0.012)).add('matte', RUBBER, ...[-0.25, 0.25].map((z) => new THREE.CylinderGeometry(0.024, 0.028, 0.02, 12).translate(x, 0.01, z)));
  for (const x of [-0.89, -0.295, 0.295, 0.89]) h.add('metal', DARK, rod([x, 0.39, 0.16], [x, 0.61, 0.17], 0.011, 8), rod([x, 0.39, -0.1], [x, 0.61, -0.12], 0.011, 8)).add('gloss', RUBBER, soft(0.045, 0.026, 0.36, [x, 0.622, 0.03], 0.012));
});

/** Reception counter with a lowered wheelchair wing, slatted front, stone top and frosted screen. */
const reception = (h: Heap) => {
  const { x0, x1, z0, z1, height, low, split, depth } = COUNTER, L = split - z1, zm = (split + z1) / 2;
  h.place([0, FLOOR, 0], 0, () => {
    h.add('metal', '#8f9695', box(depth - 0.12, 0.1, L - 0.06, [x0 + depth / 2 + 0.03, 0.05, zm]), box(x1 - x0 - 0.12, 0.1, z0 - split - 0.1, [(x0 + x1) / 2, 0.05, (z0 + split) / 2]));
    h.add('wood', '#5a4433', box(depth - 0.06, height - 0.14, L - 0.02, [x0 + depth / 2 + 0.02, 0.1 + (height - 0.14) / 2, zm]), box(x1 - x0 - 0.06, low - 0.14, z0 - split - 0.04, [(x0 + x1) / 2 + 0.02, 0.1 + (low - 0.14) / 2, (z0 + split) / 2]));
    for (let z = z1 + 0.05; z < split; z += 0.062) h.add('wood', '#76583f', box(0.018, height - 0.16, 0.036, [x0 + 0.045, 0.1 + (height - 0.16) / 2, z]));
    for (let x = x0 + 0.05; x < x1 - 0.02; x += 0.062) h.add('wood', '#76583f', box(0.036, low - 0.16, 0.018, [x, 0.1 + (low - 0.16) / 2, z0 - 0.02]));
    for (let z = split + 0.04; z < z0 - 0.02; z += 0.062) h.add('wood', '#76583f', box(0.018, low - 0.16, 0.036, [x0 + 0.045, 0.1 + (low - 0.16) / 2, z]));
    h.add('gloss', '#4a4d4e', soft(depth + 0.06, 0.04, L + 0.06, [x0 + depth / 2, height - 0.02, zm], 0.008), soft(x1 - x0 + 0.04, 0.04, z0 - split + 0.02, [(x0 + x1) / 2, low - 0.02, (z0 + split) / 2 + 0.01], 0.008));
    // Screen on stand-offs, with a gap at the bottom to pass papers through.
    for (const [a, b] of [[split - 0.1, zm + 0.16], [zm - 0.16, z1 + 0.1]]) h.add('inside', '#dce6e3', box(0.008, 0.52, a - b, [x0 + 0.16, height + 0.31, (a + b) / 2])).add('metal', STEEL, ...[a - 0.12, b + 0.12].flatMap((z) => [rod([x0 + 0.16, height, z], [x0 + 0.16, height + 0.1, z], 0.012, 12), turned([[0, 0], [0.03, 0], [0.03, 0.006]], 16, [x0 + 0.16, height, z])]));
    h.add('inside', '#dce6e3', box(0.008, 0.3, 0.32, [x0 + 0.16, height + 0.42, zm]));
    // Two monitors seen from behind and from the side, keyboard trays, telephone, bell, pens, blank clipboards.
    for (const [z, a] of [[-6.15, -1.25], [-7.2, -1.05]]) h.place([x0 + 0.44, height, z], a, () => { h.add('gloss', '#33393b', soft(0.52, 0.32, 0.03, [0, 0.29, 0], 0.01), soft(0.2, 0.012, 0.16, [0, 0.006, 0.02], 0.005), box(0.05, 0.16, 0.02, [0, 0.1, 0.02])).add('gloss', '#1c2c2e', box(0.49, 0.28, 0.003, [0, 0.292, -0.016])); });
    h.place([x0 + 0.42, height, -6.68], -1.2, () => h.add('gloss', '#2f3437', soft(0.17, 0.05, 0.2, [0, 0.03, 0], 0.012), soft(0.05, 0.035, 0.21, [-0.055, 0.075, 0], 0.014)).add('matte', '#202325', cable([-0.055, 0.06, 0.1], [0.04, 0.03, 0.1], 0.05, 0.004)));
    h.add('metal', '#c9c2a8', turned([[0, 0], [0.04, 0], [0.042, 0.008], [0.034, 0.026], [0.014, 0.036], [0.005, 0.037], [0.005, 0.046], [0, 0.046]], 24, [x0 + 0.08, height, zm + 0.02]));
    h.add('inside', '#c8d4d2', turned([[0, 0], [0.034, 0], [0.036, 0.1], [0.033, 0.1], [0.031, 0.006]], 20, [x0 + 0.1, height, -7.5])).add('gloss', '#27466b', rod([x0 + 0.1, height + 0.01, -7.5], [x0 + 0.12, height + 0.15, -7.49], 0.004, 6)).add('gloss', '#7a2a26', rod([x0 + 0.1, height + 0.01, -7.5], [x0 + 0.08, height + 0.148, -7.51], 0.004, 6));
    ['#9fb3b0', '#c9b896', '#a9b7c4'].forEach((c, i) => h.add('gloss', c, soft(0.23, 0.006, 0.31, [x0 + 0.42, height + 0.004 + i * 0.007, -5.85], 0.003, [0, 0.12 * i, 0])));
    h.add('gloss', '#8f8a78', soft(0.32, 0.03, 0.24, [2.8, low + 0.015, -5.2], 0.004)).add('matte', '#e6e4d8', box(0.3, 0.012, 0.21, [2.8, low + 0.035, -5.2]));
    // Low cupboards against the back wall, files on top, an office chair behind the counter.
    h.add('wood', '#6b5442', box(0.36, 0.86, 2.4, [LOBBY_HALF - 0.23, 0.43, -6.5])).add('matte', '#3b3a36', ...[-7.1, -6.5, -5.9].map((z) => box(0.004, 0.76, 0.006, [LOBBY_HALF - 0.412, 0.43, z])));
    for (let i = 0; i < 17; i++) h.add('gloss', ['#6d7f7c', '#8a7a5e', '#566a78', '#9a8f7a'][i % 4], box(0.24, 0.27 + 0.03 * ((i * 7) % 3), 0.05, [LOBBY_HALF - 0.2, 1.0, -5.6 - i * 0.057], [0, 0, i % 6 === 5 ? 0.12 : 0]));
    h.place([3.12, 0, -6.75], 0.9, () => { h.add('cloth', '#39474a', soft(0.46, 0.07, 0.44, [0, 0.47, 0], 0.03), soft(0.42, 0.46, 0.06, [0, 0.78, -0.21], 0.03)).add('metal', '#8b9290', rod([0, 0.1, 0], [0, 0.44, 0], 0.024, 12), rod([0, 0.48, -0.18], [0, 0.62, -0.23], 0.018, 8), ...Array.from({ length: 5 }, (_, i) => rod([0, 0.1, 0], [Math.sin(i * 1.2566) * 0.27, 0.06, Math.cos(i * 1.2566) * 0.27], 0.014, 8))).add('matte', RUBBER, ...Array.from({ length: 5 }, (_, i) => new THREE.SphereGeometry(0.03, 12, 8).translate(Math.sin(i * 1.2566) * 0.27, 0.03, Math.cos(i * 1.2566) * 0.27))); });
  });
};

const wallThings = (h: Heap) => {
  /** Runs `make` in a frame on a corridor wall: +Z points into the room. */
  const onWall = (s: -1 | 1, y: number, z: number, make: () => void, half = HALF) => h.place([s * half, y, z], (-s * Math.PI) / 2, make);
  const notices = (s: -1 | 1, z: number, half = HALF) => onWall(s, 1.86, z, () => {
    h.add('matte', '#a58a63', box(1.0, 0.67, 0.012, [0, 0, 0.012])).add('metal', '#b4bab8', ...[-1, 1].flatMap((e) => [box(1.05, 0.026, 0.03, [0, e * 0.347, 0.015]), box(0.026, 0.72, 0.03, [e * 0.512, 0, 0.015])]));
    ([[-0.33, 0.1, 0.25, 0.34, '#d6dcd2'], [-0.02, 0.06, 0.28, 0.38, '#dcd3bd'], [0.31, 0.13, 0.24, 0.3, '#c6d3d8'], [0.3, -0.2, 0.26, 0.19, '#dfd9cd']] as const).forEach(([x, y, w, t, c], i) => {
      h.add('matte', c, box(w, t, 0.002, [x, y, 0.021], [0, 0, 0.02 * Math.sin(i * 5 + z)])).add('gloss', ['#7a2f2a', '#28506a', '#3c6a4a', '#a07a2c'][i], new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10).rotateX(Math.PI / 2).translate(x, y + t / 2 - 0.02, 0.026));
      for (let k = 0; k < Math.floor(t / 0.035) - 2; k++) h.add('matte', '#8e938e', box((w - 0.06) * (0.55 + 0.4 * Math.abs(Math.sin(k * 3.7 + i))), 0.006, 0.0006, [x - 0.01, y + t / 2 - 0.07 - k * 0.032, 0.0224]));
    });
    h.add('inside', '#e8efed', box(1.0, 0.67, 0.002, [0, 0, 0.03]));
  }, half);
  notices(1, -10.1); notices(-1, -14.45); notices(-1, -4.6, LOBBY_HALF);
  // Hand gel by every ward door, tray under the nozzle.
  for (const [s, z] of [[-1, -12.45], [1, -11.75], [1, -16.95], [-1, -21.65], [1, -21.65]] as Array<[-1 | 1, number]>) onWall(s, 1.5, z, () => h.add('gloss', '#dfe2dd', soft(0.12, 0.24, 0.1, [0, 0, 0.052], 0.02)).add('gloss', '#79a3a6', box(0.055, 0.1, 0.004, [0, 0.03, 0.103])).add('gloss', '#3a4344', soft(0.075, 0.03, 0.06, [0, -0.125, 0.075], 0.008)).add('metal', STEEL, box(0.1, 0.006, 0.1, [0, -0.22, 0.055]), box(0.012, 0.1, 0.006, [0, -0.17, 0.004])));
  // Extinguisher behind glass, set flush in the east wall.
  onWall(1, 1.15, -16.35, () => {
    h.add('matte', '#1d1f1f', box(0.36, 0.72, 0.01, [0, 0, 0.01])).add('gloss', '#8d2f2b', ...[-1, 1].flatMap((e) => [box(0.44, 0.04, 0.12, [0, e * 0.38, 0.06]), box(0.04, 0.8, 0.12, [e * 0.2, 0, 0.06])]));
    h.add('gloss', '#8e2220', turned([[0, -0.33], [0.066, -0.33], [0.07, -0.32], [0.07, 0.08], [0.056, 0.13], [0.022, 0.155], [0.02, 0.19], [0, 0.19]], 28, [0, 0, 0.09])).add('matte', '#191a1a', box(0.03, 0.045, 0.09, [0, 0.21, 0.09]), cable([0.02, 0.19, 0.1], [0.085, -0.16, 0.1], 0.02, 0.008)).add('metal', '#b59a55', new THREE.CylinderGeometry(0.014, 0.014, 0.02, 12).rotateX(Math.PI / 2).translate(0, 0.17, 0.125)).add('gloss', '#d9d3c2', box(0.07, 0.13, 0.002, [0, -0.08, 0.16]));
    h.add('inside', '#dfe8e6', box(0.36, 0.72, 0.003, [0, 0, 0.119])).add('metal', STEEL, box(0.012, 0.07, 0.012, [0.15, 0, 0.126]));
  });
  // Switch panel with conduits that run right into the ceiling.
  onWall(-1, 1.54, -20.6, () => {
    h.add('metal', '#8f9698', soft(0.52, 0.68, 0.16, [0, 0, 0.08], 0.008)).add('metal', '#7f8688', box(0.46, 0.62, 0.006, [0, 0, 0.162])).add('metal', STEEL, turned([[0, 0], [0.014, 0], [0.014, 0.01], [0, 0.012]], 14).rotateX(Math.PI / 2).translate(0.19, 0, 0.165), ...[-0.22, 0.22].map((y) => rod([-0.245, y - 0.04, 0.165], [-0.245, y + 0.04, 0.165], 0.007, 8)));
    const tri = new THREE.Shape([new THREE.Vector2(-0.055, -0.045), new THREE.Vector2(0.055, -0.045), new THREE.Vector2(0, 0.05)]);
    h.add('gloss', '#c9a02f', new THREE.ShapeGeometry(tri).translate(0, 0.12, 0.166)).add('matte', '#23262a', box(0.008, 0.035, 0.001, [0.002, 0.118, 0.1665], [0, 0, -0.35]), box(0.008, 0.03, 0.001, [-0.002, 0.1, 0.1665], [0, 0, -0.35]));
    for (const x of [-0.14, 0, 0.14]) h.add('metal', '#a9afae', rod([x, 0.34, 0.06], [x, CEILING.corridor - 1.54 + 0.01, 0.06], 0.014, 10), box(0.05, 0.02, 0.03, [x, 0.85, 0.03]));
  });
  // Paper bin and a snake plant on the lobby wall.
  h.add('metal', '#b9c0bf', turned([[0, 0], [0.13, 0], [0.135, 0.01], [0.135, 0.5], [0.128, 0.52], [0.06, 0.6], [0, 0.61]], 30, BIN)).add('matte', '#1b1d1e', box(0.13, 0.05, 0.02, [BIN[0], BIN[1] + 0.53, BIN[2] + 0.115], [-0.4, 0, 0]));
  onWall(-1, 1.55, -8.25, () => {
    h.add('gloss', '#c8bda6', soft(0.44, 0.2, 0.17, [0, 0, 0.09], 0.03)).add('matte', '#3a2d22', box(0.4, 0.01, 0.13, [0, 0.092, 0.09]));
    for (let i = 0; i < 13; i++) { const x = -0.17 + i * 0.0285, tall = 0.24 + 0.22 * Math.abs(Math.sin(i * 2.3)), lean = 0.18 * Math.sin(i * 4.1), tw = i * 1.9; h.add('leaf', i % 3 ? '#4c6a45' : '#6c7f4c', sheet(2, 8, (u, v) => { const w = 0.026 * Math.sin(Math.PI * Math.min(1, 0.22 + v * 0.8)), a = tw + v * 0.7; return [x + (u - 0.5) * 2 * w * Math.cos(a) + lean * v * v * 0.4, 0.095 + tall * v, 0.09 + (u - 0.5) * 2 * w * Math.sin(a) + 0.03 * v * v]; })); }
  }, LOBBY_HALF);
};

/** Emergency trolley, made up and empty, brakes on. Head end towards the doors. */
const gurney = (h: Heap) => {
  const L = GURNEY.length, W = GURNEY.width, deck = 0.7;
  h.add('metal', '#4a5355', box(W - 0.06, 0.035, L - 0.12, [0, deck, 0]), ...[-1, 1].map((s) => rod([s * (W / 2 - 0.05), 0.2, -L / 2 + 0.2], [s * (W / 2 - 0.05), 0.2, L / 2 - 0.2], 0.018, 10)), ...[-0.7, 0.7].map((z) => rod([-W / 2 + 0.05, 0.2, z], [W / 2 - 0.05, 0.2, z], 0.018, 10)));
  // Crossed legs and lifting strut.
  for (const s of [-1, 1]) h.add('metal', '#59635f', rod([s * 0.24, 0.21, -0.68], [s * 0.24, deck - 0.02, 0.5], 0.016, 9), rod([s * 0.21, 0.21, 0.68], [s * 0.21, deck - 0.02, -0.5], 0.016, 9));
  h.add('metal', STEEL, rod([0, 0.24, 0.45], [0, 0.5, 0.05], 0.014, 12)).add('metal', '#2d3334', rod([0, 0.2, 0.52], [0, 0.36, 0.27], 0.024, 12));
  for (const x of [-1, 1]) for (const z of [-1, 1]) h.place([x * (W / 2 - 0.06), 0, z * (L / 2 - 0.22)], 0.35 * x * z, () => { h.add('matte', RUBBER, new THREE.TorusGeometry(0.056, 0.019, 10, 28).rotateY(Math.PI / 2).translate(0, 0.075, -0.02)).add('metal', '#8b9392', new THREE.CylinderGeometry(0.045, 0.045, 0.026, 20).rotateZ(Math.PI / 2).translate(0, 0.075, -0.02), box(0.05, 0.02, 0.07, [0, 0.16, 0]), ...[-1, 1].map((e) => box(0.004, 0.1, 0.035, [e * 0.024, 0.115, -0.012]))).add('gloss', '#8d2f2b', box(0.04, 0.012, 0.06, [0, 0.135, 0.055], [0.3, 0, 0])); });
  // Mattress with piped seams and a slight dip, sheet folded back over it, pillow.
  const pad = (u: number, v: number): V3 => { const x = (u - 0.5) * (W - 0.05), z = (v - 0.5) * (L - 0.1), edge = Math.min(1, 14 * Math.min(u, 1 - u, (v * L) / W, ((1 - v) * L) / W)); return [x, deck + 0.02 + 0.085 * Math.sqrt(Math.max(0, 1 - (1 - edge) ** 2)) - 0.012 * Math.exp(-((v - 0.45) ** 2) / 0.05) * Math.sin(Math.PI * u) + 0.0025 * Math.sin(v * 31 + u * 9), z]; };
  h.add('gloss', '#7b8e92', sheet(20, 48, (u, v) => pad(1 - u, v)), soft(W - 0.05, 0.07, L - 0.1, [0, deck + 0.045, 0], 0.03));
  for (const s of [-1, 1]) h.add('gloss', '#5d7075', rod([s * (W / 2 - 0.028), deck + 0.082, -L / 2 + 0.07], [s * (W / 2 - 0.028), deck + 0.082, L / 2 - 0.07], 0.004, 6));
  h.add('cloth', '#d4d8d5', sheet(24, 34, (u, v) => { const q = 0.36 + v * 0.62, p = pad(Math.min(0.995, Math.max(0.005, u)), q), side = Math.max(0, Math.abs(u - 0.5) * 2 - 0.94) / 0.06; return [p[0] * (1 + 0.035 * side), p[1] + 0.006 + 0.004 * Math.sin(u * 21 + v * 5) * Math.sin(v * 17) - 0.1 * side, p[2]]; }));
  h.add('cloth', '#e2e5e1', soft(W - 0.07, 0.022, 0.26, [0, deck + 0.118, -0.24], 0.01, [0, 0.01, 0]));
  h.add('cloth', '#dfe2de', (() => { const g = new THREE.SphereGeometry(1, 34, 22), p = g.getAttribute('position'), sp = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dent = 1 - 0.35 * Math.exp(-(x * x + z * z) * 5); p.setXYZ(i, sp(x, 0.55) * 0.25, y * 0.062 * dent + 0.004 * Math.sin(x * 11 + z * 7), sp(z, 0.55) * 0.17); } g.computeVertexNormals(); return g.translate(0, deck + 0.15, -0.76); })());
  // Folding side rails.
  for (const s of [-1, 1]) { const x = s * (W / 2 + 0.012); h.add('metal', STEEL, rod([x, deck + 0.3, -0.55], [x, deck + 0.3, 0.62], 0.012, 12), rod([x, deck + 0.05, -0.62], [x, deck + 0.05, 0.69], 0.01, 10), ...Array.from({ length: 6 }, (_, i) => rod([x, deck + 0.05, -0.6 + i * 0.25], [x, deck + 0.3, -0.53 + i * 0.226], 0.007, 8))); }
  // Oxygen bottle in its cradle, valve, gauge.
  h.add('gloss', '#26292b', new THREE.CapsuleGeometry(0.055, 0.42, 6, 22).rotateX(Math.PI / 2).translate(0.02, 0.3, -0.25)).add('gloss', '#e0e2dd', new THREE.CylinderGeometry(0.0565, 0.0565, 0.07, 24).rotateX(Math.PI / 2).translate(0.02, 0.3, -0.41)).add('metal', '#b49a58', new THREE.CylinderGeometry(0.015, 0.018, 0.06, 12).rotateX(Math.PI / 2).translate(0.02, 0.3, -0.55), new THREE.TorusGeometry(0.02, 0.005, 6, 16).translate(0.02, 0.3, -0.585)).add('gloss', '#d8dcd8', new THREE.CylinderGeometry(0.022, 0.022, 0.016, 18).rotateZ(Math.PI / 2).translate(0.05, 0.3, -0.545)).add('metal', '#59635f', ...[-0.4, -0.08].map((z) => box(0.16, 0.012, 0.03, [0.02, 0.24, z])));
};
export const EmergencyGurney: React.FC<{ position: V3; rotationY: number }> = ({ position, rotationY }) => <group position={position} rotation={[0, rotationY, 0]}><Clinic build={gurney} /></group>;

const drip = (h: Heap) => {
  h.add('metal', STEEL, rod([0, 0.08, 0], [0, 1.1, 0], 0.0125, 14), rod([0, 1.08, 0], [0, 1.82, 0], 0.0095, 14), turned([[0.0125, 0], [0.024, 0.004], [0.024, 0.05], [0.0125, 0.055]], 18, [0, 1.06, 0]), turned([[0, 0.05], [0.045, 0.052], [0.045, 0.085], [0.016, 0.1]], 22));
  h.add('gloss', RUBBER, new THREE.SphereGeometry(0.014, 12, 8).translate(0.035, 1.085, 0));
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, x = Math.sin(a) * 0.28, z = Math.cos(a) * 0.28; h.add('metal', STEEL, rod([0, 0.075, 0], [x, 0.062, z], 0.011, 10)).add('matte', RUBBER, ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.024, 0.024, 0.012, 16).rotateZ(Math.PI / 2).rotateY(a).translate(x + s * 0.01 * Math.cos(a), 0.024, z - s * 0.01 * Math.sin(a)))).add('metal', '#8b9392', rod([x, 0.03, z], [x, 0.064, z], 0.007, 8)); }
  for (const s of [-1, 1]) h.add('metal', STEEL, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 1.8, 0], [s * 0.05, 1.84, 0], [s * 0.115, 1.835, 0], [s * 0.13, 1.8, 0], [s * 0.115, 1.785, 0], [s * 0.1, 1.795, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 26, 0.0045, 8));
  // Bag: flat pouch, clear above the liquid; chamber and tube loop back to the clamp.
  const pouch = (y0: number, y1: number, k: number) => sheet(14, 12, (u, v) => { const a = u * Math.PI * 2, y = y0 + (y1 - y0) * v, full = 0.018 * Math.sin(Math.PI * Math.min(1, Math.max(0.05, (y - 1.42) / 0.3))) ** 0.6 * k; return [0.115 + 0.052 * k * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, y, full * Math.sin(a)]; });
  h.add('inside', '#e6efec', pouch(1.42, 1.72, 1)).add('inside', '#c9d8c4', pouch(1.425, 1.6, 0.93)).add('inside', '#e6efec', box(0.03, 0.05, 0.002, [0.115, 1.745, 0]));
  h.add('inside', '#dfe9e6', turned([[0.004, 0], [0.011, 0.012], [0.011, 0.06], [0.006, 0.07]], 14, [0.115, 1.33, 0])).add('inside', '#d3dfdb', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.115, 1.42, 0], [0.115, 1.33, 0], [0.118, 1.05, 0.02], [0.09, 0.82, 0.05], [0.03, 0.86, 0.05], [0.02, 1.0, 0.02], [0.018, 1.08, 0.0]].map((p) => new THREE.Vector3(...(p as V3)))), 60, 0.0026, 6));
};
export const DripStand: React.FC<{ position: V3; rotationY?: number }> = ({ position, rotationY = 0 }) => <group position={position} rotation={[0, rotationY, 0]}><Clinic build={drip} /></group>;

/** 68 beats a minute rising to 78 between 3.2 s and 10.2 s; the monitor tone in the sound cue sheet counts the same beats. */
export const heartPhase = (time: number) => { const t = time - 3.2, r = Math.min(7, Math.max(0, t)); return (t * 68) / 60 + (r * r * 10) / (120 * 7) + (t > 7 ? ((t - 7) * 10) / 60 : 0); };
/** Small wall monitor on an arm, turned to the middle of the corridor. The trace is only a shape: no names, no numbers. */
export const PatientMonitor: React.FC<{ position: V3; time: number }> = ({ position, time }) => {
  const meshes = useMemo(() => {
    const h = new Heap();
    h.add('gloss', '#2c3234', soft(0.38, 0.28, 0.08, [0, 0, 0], 0.018)).add('gloss', '#3c4446', ...[-0.1, -0.06, -0.02, 0.02].map((y) => new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12).rotateX(Math.PI / 2).translate(0.172, y, 0.042))).add('metal', '#8f9695', rod([0, 0, -0.04], [0.02, 0, -0.12], 0.02, 12), rod([0.02, 0.02, -0.12], [-0.07, 0.02, -0.23], 0.014, 10), box(0.09, 0.14, 0.012, [-0.08, 0.02, -0.235], [0, 0.6, 0]));
    h.add('matte', '#23282a', cable([-0.12, -0.14, 0], [-0.08, -0.34, -0.16], 0.08, 0.004), cable([-0.09, -0.14, 0], [-0.05, -0.3, -0.17], 0.12, 0.004));
    return h.build();
  }, []);
  const screen = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uT; varying vec2 vUv;
      float phase( float time ) { float t = time - 3.2, r = clamp( t, 0.0, 7.0 ); return t * 68.0 / 60.0 + r * r * 10.0 / 840.0 + max( 0.0, t - 7.0 ) / 6.0; }
      float g( float x, float c, float w ) { float d = ( x - c ) / w; return exp( - d * d ); }
      float beat( float p ) { float f = fract( p + 0.35 ) - 0.35; return 0.13 * g( f, -0.19, 0.035 ) - 0.12 * g( f, -0.032, 0.011 ) + g( f, 0.0, 0.013 ) - 0.24 * g( f, 0.03, 0.013 ) + 0.22 * g( f, 0.25, 0.055 ); }
      void main() {
        float sweep = 3.0, head = fract( uT / sweep ), behind = fract( head - vUv.x + 1.0 ), at = uT - behind * sweep;
        vec3 col = vec3( 0.0045, 0.0085, 0.009 );
        vec2 cell = abs( fract( vUv * vec2( 12.0, 8.0 ) ) - 0.5 );
        col += vec3( 0.02, 0.05, 0.05 ) * 0.5 * smoothstep( 0.47, 0.5, max( cell.x, cell.y ) );
        float y = 0.52 + 0.3 * beat( phase( at ) ), e = 0.004, slope = abs( beat( phase( at + e ) ) - beat( phase( at - e ) ) ) * 0.3 / ( 2.0 * e / sweep );
        float line = smoothstep( 0.024, 0.006, abs( vUv.y - y ) / sqrt( 1.0 + slope * slope * 0.55 ) );
        float slow = 0.17 + 0.05 * sin( at * 1.7 ) , line2 = smoothstep( 0.02, 0.005, abs( vUv.y - slow ) );
        float fade = smoothstep( 1.0, 0.55, behind ) * smoothstep( 0.0, 0.004, behind );
        col += vec3( 0.078, 0.577, 0.456 ) * line * fade * 0.9 + vec3( 0.26, 0.33, 0.2 ) * line2 * fade * 0.35;
        float puls = exp( - fract( phase( uT ) ) * 5.0 );
        col += vec3( 0.078, 0.577, 0.456 ) * smoothstep( 0.024, 0.014, length( ( vUv - vec2( 0.92, 0.88 ) ) * vec2( 1.36, 1.0 ) ) ) * puls * 0.9;
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), []);
  screen.uniforms.uT.value = time;
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#4ec8b4', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  return (
    <group position={position} rotation={[0, -Math.PI / 2 + 0.75, 0]}>
      <ClinicView meshes={meshes} />
      <mesh position={[-0.02, 0.008, 0.0405]} material={screen}><planeGeometry args={[0.31, 0.225]} /></mesh>
      <mesh position={[-0.02, 0, 0.06]} material={glow} renderOrder={4}><planeGeometry args={[0.7, 0.6]} /></mesh>
    </group>
  );
};

/** Benches, reception and everything fixed to the walls, in one go. */
export const Furnishings: React.FC = () => <Clinic build={(h) => { bench(h, BENCH_A, Math.PI / 2); bench(h, BENCH_B, Math.PI / 2); reception(h); wallThings(h); }} />;
export const FURNITURE_SHADOWS = [
  { x: BENCH_A[0], z: BENCH_A[2], w: 0.95, d: 2.2, strength: 0.6 }, { x: BENCH_B[0], z: BENCH_B[2], w: 0.95, d: 2.2, strength: 0.65 }, { x: BIN[0], z: BIN[2], w: 0.5, d: 0.5, strength: 0.6 },
  { x: GURNEY.at[0], z: GURNEY.at[2], w: 1.05, d: 2.5, yaw: GURNEY.yaw, strength: 0.7 }, ...DRIP_STANDS.map((p) => ({ x: p[0], z: p[2], w: 0.8, d: 0.8, strength: 0.42 })),
  { x: COUNTER.x0 + 0.05, z: (COUNTER.z0 + COUNTER.z1) / 2, w: 0.7, d: 3.4, strength: 0.6 }, { x: 3.12, z: -6.75, w: 0.8, d: 0.8, strength: 0.45 },
];
export const BENCH_SEAT = BENCH.seat;
