import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap, rod, turned } from '../../../surat/streetKit';
import { HeapView } from '../../../surat/StreetLife';
import { addFacade, FacadeView, newFacadeSet, wallBox } from '../../../surat/world/facadeKit';
import { hashFloat01 } from '../../../surat/world/deterministicRng';
import { paintBoard, SIGNS, signLines, type LocaleCode } from '../../../surat/world/localizedSignage';
import { OPENING } from '../../../surat/world/openings';
import type { Plot } from '../../../surat/world/worldLayout';
import { MirrorSurface } from '../../../world/MirrorSurface';
import { surface, weathered } from '../../../world/surfaces';
import { Tree } from '../../../world/Tree';
import { Clinic, clinicMaterial, ContactShadows, soft } from './clinicKit';
import { AMBULANCE_AT, BOLLARDS_AT, COLUMNS, FLOOR, LOBBY_HALF, RAMP, Z, type V3 } from './layout';

const GLASS_TOP = 3.65, WALL = '#d6d2c5', TRIM = '#b9b5aa', GRANITE = '#4a4c4c', STEEL = '#c8cece', CHARCOAL = '#2e3436';

/** Three storeys either side of a glazed entrance: framed ward windows with sun-breakers, condensers, parapet and plant. */
const buildBlock = () => {
  const set = newFacadeSet(), h = set.solid, H = 11.4, at = (p: V3, size: V3 = [1, 1, 1], ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(...size));
  const win = (x: number, y: number, w: number, tall: number, i: number) => {
    const z = Z.facade;
    set.openings.push({ kind: OPENING.window, matrix: at([x, y, z + 0.012], [w, tall, 1]), seed: 11 + i * 7, lit: hashFloat01(i, 77), colour: ['#b9c2bd', '#a9b3ad', '#c6c4b6'][i % 3] });
    // A deep surround stands off the wall, so the glass sits back in shade.
    h.add('matte', TRIM, box(w + 0.32, 0.12, 0.26, [x, y + tall / 2 + 0.08, z + 0.11]), box(w + 0.4, 0.1, 0.32, [x, y - tall / 2 - 0.05, z + 0.14]), ...[-1, 1].map((s) => box(0.12, tall + 0.1, 0.24, [x + s * (w / 2 + 0.07), y, z + 0.1])));
    h.add('metal', '#8d9391', box(w, 0.045, 0.05, [x, y + tall / 2 - 0.02, z + 0.035]), box(w, 0.045, 0.05, [x, y - tall / 2 + 0.02, z + 0.035]), box(w, 0.035, 0.04, [x, y + tall * 0.2, z + 0.03]), ...[-0.5, 0, 0.5].map((k) => box(0.04, tall, 0.05, [x + k * (w - 0.04), y, z + 0.035])));
    for (let k = 0; k < 3; k++) h.add('metal', '#9da29d', box(w + 0.2, 0.018, 0.17, [x, y + tall / 2 - 0.12 - k * 0.15, z + 0.2], [0.42, 0, 0]));
  };
  for (const s of [-1, 1]) {
    const cx = s * 8.9, w = 10.2;
    set.walls.push(wallBox(w, H, 24.4, [cx, H / 2, Z.facade - 12.2], WALL, 5 + s));
    h.add('matte', '#6d7670', box(w + 0.04, 0.9, 0.08, [cx, 0.45, Z.facade + 0.02]));
    for (const y of [3.85, 7.5]) h.add('matte', TRIM, box(w + 0.06, 0.22, 0.3, [cx, y, Z.facade + 0.1]));
    [2.05, 5.75, 9.4].forEach((y, f) => [-3.2, 0, 3.2].forEach((x, b) => {
      win(cx + x, y, 2, 1.6, (s > 0 ? 9 : 0) + f * 3 + b);
      if ((f + b + (s > 0 ? 1 : 0)) % 3 === 0) { set.parts.push({ part: 'ac', matrix: at([cx + x - 1.6, y - 0.3, Z.facade + 0.24]), colour: '#d3d1c8' }); h.add('matte', '#8f8a7c', box(0.09, 1.3, 0.004, [cx + x - 1.75, y - 1.3, Z.facade + 0.006])).add('matte', '#bdb9ae', rod([cx + x - 1.42, y - 0.4, Z.facade + 0.05], [cx + x - 1.42, Math.max(0.3, y - 3.2), Z.facade + 0.05], 0.018, 6)); }
    }));
    h.add('matte', '#a49f93', rod([s * 13.6, 0.1, Z.facade + 0.1], [s * 13.6, H, Z.facade + 0.1], 0.06, 9), rod([s * 4.1, 3.9, Z.facade + 0.1], [s * 4.1, H, Z.facade + 0.1], 0.06, 9));
    // Louvred screen round the roof plant, and water tanks behind it.
    for (let k = 0; k < 9; k++) h.add('metal', '#8f9595', box(4.4, 0.1, 0.03, [cx - s, H + 1.05 + k * 0.14, Z.facade - 2], [0.5, 0, 0]));
    for (const e of [-2.2, 0, 2.2]) h.add('metal', '#6d7373', box(0.07, 2.3, 0.07, [cx - s + e, H + 1.15, Z.facade - 2.05]));
    set.parts.push({ part: 'tank', matrix: at([cx + s * 2.7, H, Z.facade - 3]), colour: '#26292b' }, { part: 'tank', matrix: at([cx + s * 4, H, Z.facade - 3.4]), colour: '#c4c1b6' });
  }
  // Block over the entrance.
  set.walls.push(wallBox(7.6, H - GLASS_TOP - 0.42, 24.4, [0, (H + GLASS_TOP + 0.42) / 2, Z.facade - 12.2], '#cfcabb', 9));
  [5.75, 9.4].forEach((y, f) => [-2.3, 0, 2.3].forEach((x, b) => win(x, y, 1.75, 1.6, 20 + f * 3 + b)));
  h.add('matte', TRIM, box(7.6, 0.22, 0.24, [0, 7.5, Z.facade + 0.07]), box(28.2, 0.85, 0.2, [0, H + 0.42, Z.facade - 0.02]), box(28.4, 0.1, 0.34, [0, H + 0.88, Z.facade - 0.02]));
  return set;
};

/** Houses beyond the compound wall, from the same kit as the street. */
const NEIGHBOURS: Plot[] = ([['w1', -19.5, 3, 'E', 11, 4, 21], ['w2', -19.5, 15.5, 'E', 12, 5, 22], ['w3', -19.5, -10, 'E', 12, 5, 23], ['e1', 19.5, 1.5, 'W', 12, 5, 24], ['e2', 19.5, 14.5, 'W', 12, 4, 25], ['e3', 19.5, -11.5, 'W', 12, 6, 26]] as const)
  .map(([id, x, z, face, width, floors, seed], i): Plot => ({ id: `hosp_${id}`, x, z, face, width, depth: 9, floors, floorH: 3.15, bays: 4, seed, wall: (['plaster-ochre', 'plaster-sage', 'raw-concrete', 'plaster-sandstone', 'plaster-cream', 'plaster-sage'] as const)[i], tint: '#f2ece2', balcony: i % 2 ? 'grill' : 'cage' }));

const buildSite = () => {
  const h = new Heap(), top = FLOOR;
  // Raised drop-off floor with a chipped black and yellow kerb, broken for the ramp.
  h.add('matte', '#a39c90', box(22, top, Z.kerb - Z.facade - 0.16, [0, top / 2, (Z.kerb + Z.facade - 0.16) / 2]));
  for (let i = 0; i < 44; i++) { const x = -10.75 + i * 0.5; if (x > RAMP.x0 - 0.2 && x < RAMP.x1 + 0.2) continue; h.add('gloss', i % 2 ? '#2b2c2d' : '#c39a35', soft(0.495, top + 0.01, 0.16, [x, (top + 0.01) / 2, Z.kerb - 0.08 + 0.004 * Math.sin(i * 7)], 0.022)); }
  // Ramp, 1 in 12, with side kerbs and two heights of stainless rail.
  const { x0, x1, z0, z1 } = RAMP, w = x1 - x0, mid = (x0 + x1) / 2, ramp = new THREE.BufferGeometry();
  ramp.setAttribute('position', new THREE.Float32BufferAttribute([x0, top, z0 - 0.17, x1, top, z0 - 0.17, x0, top, z0, x1, top, z0, x0, 0.002, z1, x1, 0.002, z1], 3)); ramp.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]); ramp.computeVertexNormals();
  h.add('matte', '#9c958a', ramp);
  for (let k = 0; k < 9; k++) { const q = (k + 0.5) / 9; h.add('matte', '#7f7a70', box(w - 0.3, 0.004, 0.02, [mid, top * (1 - q) + 0.003, z0 + (z1 - z0) * q], [Math.atan2(top, z1 - z0), 0, 0])); }
  for (const x of [x0 + 0.05, x1 - 0.05]) {
    const y = (z: number) => top * Math.max(0, Math.min(1, (z1 - z) / (z1 - z0)));
    h.add('matte', '#a9a296', ...Array.from({ length: 6 }, (_, k) => { const z = z0 + ((k + 0.5) * (z1 - z0)) / 6; return box(0.1, 0.1, (z1 - z0) / 6 + 0.01, [x, y(z) + 0.03, z], [Math.atan2(top, z1 - z0), 0, 0]); }));
    for (const r of [0.76, 0.94]) h.add('metal', STEEL, rod([x, top + r, z0 - 0.25], [x, r, z1 + 0.18], 0.021, 12), rod([x, top + r, z0 - 0.25], [x, top + r, z0 - 0.42], 0.021, 12));
    h.add('metal', STEEL, ...[z0 - 0.42, (z0 + z1) / 2, z1 + 0.18].map((z) => rod([x, y(z) * (z < z0 ? 1 : 1), z], [x, y(z) + 0.94, z], 0.021, 12)), ...[z0 - 0.42, (z0 + z1) / 2, z1 + 0.18].map((z) => turned([[0, 0], [0.05, 0], [0.05, 0.012], [0.024, 0.016]], 16, [x, y(z), z])));
  }
  // Blister paving leads from the ramp to the doors.
  const strip = (cx: number, cz: number, sx: number, sz: number) => { h.add('gloss', '#b8923a', box(sx, 0.008, sz, [cx, top + 0.004, cz])); for (let a = 0.05; a < sx - 0.02; a += 0.085) for (let b = 0.05; b < sz - 0.02; b += 0.085) h.add('gloss', '#c19b42', new THREE.CylinderGeometry(0.011, 0.02, 0.006, 7).translate(cx - sx / 2 + a, top + 0.011, cz - sz / 2 + b)); };
  strip(mid, 1.85, 0.34, 0.5); strip(-1.5, 1.45, 3.34, 0.3); strip(0, 0.45, 0.34, 1.7);
  // Bollards with a dull reflective band, wheel stops for the bay.
  for (const [x, z] of BOLLARDS_AT) h.add('metal', '#9aa09f', turned([[0, 0], [0.13, 0], [0.13, 0.012], [0.078, 0.02], [0.078, 0.74], [0.066, 0.775], [0, 0.78]], 24, [x, 0, z])).add('gloss', '#b8812f', turned([[0.0795, 0.58], [0.0795, 0.66]], 24, [x, 0, z]));
  // Canopy: beam edge, metal soffit, downlights, gutter; columns with a granite foot.
  const y0 = GLASS_TOP, depth = Z.canopyFront - Z.facade, zc = (Z.canopyFront + Z.facade) / 2;
  h.add('matte', '#cdc9bd', box(10.6, 0.3, depth, [0, y0 + 0.27, zc])).add('metal', '#9aa09e', box(10.7, 0.2, 0.05, [0, y0 + 0.14, Z.canopyFront + 0.02]), ...[-1, 1].map((s) => box(0.05, 0.2, depth, [s * 5.33, y0 + 0.14, zc])));
  for (const x of [-3.2, 0, 3.2]) for (const z of [0.6, 3.4]) h.add('metal', '#8a8f8d', new THREE.TorusGeometry(0.115, 0.014, 8, 28).rotateX(Math.PI / 2).translate(x, y0 + 0.078, z)).add('lamp', '#fff0d6', new THREE.CircleGeometry(0.105, 26).rotateX(Math.PI / 2).translate(x, y0 + 0.079, z));
  for (const [x, z] of COLUMNS) h.add('matte', '#c9c4b6', soft(0.48, y0 - top + 0.1, 0.48, [x, (y0 + top + 0.1) / 2, z], 0.03)).add('gloss', GRANITE, soft(0.54, 0.9, 0.54, [x, top + 0.45, z], 0.012)).add('metal', '#8d9391', box(0.545, 0.02, 0.545, [x, top + 0.905, z])).add('matte', '#a8a294', box(0.6, 0.12, 0.6, [x, y0 + 0.03, z]));
  // Sign posts behind the name board and its lamps.
  for (const x of [-2.8, 0, 2.8]) h.add('metal', '#6b6f6e', box(0.07, 1.5, 0.07, [x, y0 + 1.1, Z.canopyFront - 0.36]), rod([x, y0 + 1.6, Z.canopyFront - 0.4], [x, y0 + 0.44, Z.canopyFront - 1.2], 0.022, 7));
  for (const x of [-2.4, -0.8, 0.8, 2.4]) h.add('metal', '#4a4f4f', rod([x, y0 + 1.93, Z.canopyFront - 0.3], [x, y0 + 2.12, Z.canopyFront + 0.05], 0.013, 7), rod([x, y0 + 2.12, Z.canopyFront + 0.05], [x, y0 + 2.06, Z.canopyFront + 0.32], 0.013, 7), new THREE.ConeGeometry(0.09, 0.15, 18, 1, true).rotateX(-0.45).translate(x, y0 + 2.0, Z.canopyFront + 0.34));
  // Bay hatching, worn, flat on the asphalt.
  const { x: ax, z: az, yaw } = AMBULANCE_AT;
  h.place([ax, 0, az], yaw, () => { const mark = (g: THREE.BufferGeometry) => h.add('matte', '#a88d4d', g); for (const s of [-1, 1]) { mark(box(0.1, 0.003, 6.2, [s * 1.45, 0.0025, 0])); mark(box(3, 0.003, 0.1, [0, 0.0025, s * 3.1])); } for (let k = 0; k < 4; k++) mark(box(0.09, 0.003, 0.9, [-0.95 + k * 0.62, 0.0025, 2.62], [0, 0.7, 0])); });
  // Compound wall with piers and a spear rail.
  for (const s of [-1, 1]) for (const [z0b, z1b] of [[24, -2.9]]) {
    const L = z0b - z1b, zm = (z0b + z1b) / 2, x = s * 15.6;
    h.add('matte', '#b3aa97', box(0.23, 1.5, L, [x, 0.75, zm])).add('matte', '#9c9486', box(0.33, 0.08, L, [x, 1.53, zm]));
    for (let k = 0; k <= 9; k++) h.add('matte', '#a79f8e', box(0.4, 2.1, 0.4, [x, 1.05, z1b + (L * k) / 9]), box(0.5, 0.08, 0.5, [x, 2.13, z1b + (L * k) / 9]));
    h.add('metal', '#3d4442', box(0.03, 0.03, L, [x, 1.72, zm]), box(0.03, 0.03, L, [x, 1.98, zm]));
    for (let z = z1b + 0.3; z < z0b - 0.2; z += 0.15) h.add('metal', '#3d4442', box(0.014, 0.52, 0.014, [x, 1.82, z]), new THREE.ConeGeometry(0.018, 0.07, 4).translate(x, 2.11, z));
  }
  // Tree beds.
  for (const [x, z, bw, bd] of BEDS) { h.add('matte', '#a49c8c', ...[-1, 1].flatMap((s) => [box(bw, 0.24, 0.16, [x, 0.12, z + s * (bd / 2 - 0.08)]), box(0.16, 0.24, bd, [x + s * (bw / 2 - 0.08), 0.12, z])])).add('matte', '#5d4c37', box(bw - 0.3, 0.02, bd - 0.3, [x, 0.17, z])); for (let i = 0; i < 90; i++) { const a = hashFloat01(i, x * 9 + 60), b = hashFloat01(i, x * 5 + 90); h.add('leaf', ['#4d6a33', '#5d7a3c', '#6e7f46'][i % 3], new THREE.ConeGeometry(0.05, 0.16 + 0.14 * b, 4, 1, true).rotateX((b - 0.5) * 1.1).rotateY(a * 6).translate(x + (a - 0.5) * (bw - 0.5), 0.25, z + (b - 0.5) * (bd - 0.5))); } }
  return h.build();
};
/** Clean painted metal ceiling of the porch. */
const soffit = (h: Heap) => { const zc = (Z.canopyFront + Z.facade) / 2, depth = Z.canopyFront - Z.facade; h.add('gloss', '#cdd0ca', box(10.5, 0.04, depth - 0.1, [0, GLASS_TOP + 0.1, zc])); for (let i = 1; i < 18; i++) h.add('matte', '#7d827f', box(0.012, 0.004, depth - 0.12, [-5.25 + i * 0.583, GLASS_TOP + 0.079, zc])); };
const BOARD = { w: 6.4, h: 1.4, words: 3.5 } as const;
/** The name sits in the middle three and a half metres, so an upright frame shows all of it. */
const fascia = (locale: LocaleCode) => {
  const c = document.createElement('canvas'), H = 360; c.height = H; c.width = Math.round((H * BOARD.w) / BOARD.h);
  paintBoard(c.getContext('2d')!, SIGNS.hospital_main_fascia, locale, c.width, H, (c.width * BOARD.words) / BOARD.w + H * 0.36, true);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
const BEDS: Array<[number, number, number, number]> = [[-10.6, 5.2, 3.4, 5], [11.8, 2.6, 3.2, 4.6]];

/** Aluminium curtain wall with sliding doors parted 1.75 m. */
const buildGlazing = () => {
  const h = new Heap(), glass: THREE.BufferGeometry[] = [], z = Z.glass, y0 = FLOOR, y1 = GLASS_TOP + 0.08, pane = (w: number, tall: number, x: number, y: number, pz: number, ry = 0) => glass.push(new THREE.PlaneGeometry(w, tall).rotateY(ry).translate(x, y, pz));
  const bar = (x: number, dz = 0) => box(0.06, y1 - y0, 0.13, [x, (y0 + y1) / 2, z + dz]);
  h.add('metal', CHARCOAL, ...[-LOBBY_HALF, -2.95, -2.1, 2.1, 2.95, LOBBY_HALF].map((x) => bar(x)), box(LOBBY_HALF * 2, 0.07, 0.13, [0, y1 - 0.03, z]), box(LOBBY_HALF * 2, 0.16, 0.2, [0, 2.58, z]), ...[-1, 1].map((s) => box(LOBBY_HALF - 2.1, 0.09, 0.13, [s * (LOBBY_HALF + 2.1) / 2, y0 + 0.045, z])), ...[-0.7, 0.7].map((x) => box(0.05, 1.05, 0.1, [x, 3.15, z])));
  for (const s of [-1, 1]) {
    pane(LOBBY_HALF - 2.1, 2.36, s * (LOBBY_HALF + 2.1) / 2, y0 + 1.22, z); pane(LOBBY_HALF, 1, s * LOBBY_HALF / 2, 3.18, z);
    // Return walls of the porch.
    pane(Z.glass - Z.facade, y1 - y0, s * LOBBY_HALF, (y0 + y1) / 2, (Z.glass + Z.facade) / 2, Math.PI / 2);
    h.add('metal', CHARCOAL, box(0.1, 0.09, 2.2, [s * LOBBY_HALF, y0 + 0.045, -1.9]), box(0.1, 0.07, 2.2, [s * LOBBY_HALF, 2.58, -1.9]), box(0.1, y1 - y0, 0.06, [s * LOBBY_HALF, (y0 + y1) / 2, -1.9]));
    // Sliding leaf: 0.875 m from the middle, partly behind its fixed neighbour.
    const cx = s * (0.875 + 0.6), dz = z - 0.09;
    h.add('metal', '#50585a', ...[-0.58, 0.58].map((k) => box(0.05, 2.32, 0.045, [cx + k, y0 + 1.17, dz])), ...[0.06, 2.3].map((k) => box(1.2, k < 1 ? 0.12 : 0.06, 0.045, [cx, y0 + k, dz])));
    h.add('metal', STEEL, rod([cx - 0.5, y0 + 1.0, dz + 0.05], [cx + 0.5, y0 + 1.0, dz + 0.05], 0.016, 10)).add('inside', '#dfe7e4', box(1.1, 0.12, 0.004, [cx, y0 + 1.3, dz + 0.004]), box(LOBBY_HALF - 2.2, 0.12, 0.004, [s * (LOBBY_HALF + 2.1) / 2, y0 + 1.3, z + 0.004]));
    pane(1.12, 2.2, cx, y0 + 1.2, dz);
  }
  // Steel threshold, ribbed mat, door gear cover.
  h.add('metal', '#a7adac', box(LOBBY_HALF * 2, 0.012, 0.1, [0, y0 + 0.006, z]), box(LOBBY_HALF * 2, 0.01, 0.08, [0, y0 + 0.005, Z.lobbyFront + 0.1])).add('matte', '#2d3132', box(2.6, 0.012, 1.5, [0, y0 + 0.006, -1.95]));
  for (let k = 0; k < 24; k++) h.add('matte', '#3c4142', box(2.56, 0.006, 0.022, [0, y0 + 0.0145, -2.66 + k * 0.0617]));
  h.add('matte', '#8d8779', box(22, 0.01, 2.2, [0, y0 + 0.001, -1.9]));
  const g = glass.map((x) => x.toNonIndexed()), merged = new THREE.BufferGeometry(), all = g.flatMap((x) => [...x.getAttribute('position').array]), nor = g.flatMap((x) => [...x.getAttribute('normal').array]);
  merged.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return { meshes: h.build(), glass: merged };
};

/** Worn floor lettering without a background. */
const stencil = (locale: LocaleCode) => {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, [a, b] = signLines(SIGNS.hospital_ambulance_floor, locale);
  c.width = 768; c.height = 256; x.fillStyle = '#cfc9ba'; x.textAlign = 'center'; x.font = '800 104px "Noto Sans","Noto Sans Devanagari","Noto Sans Gujarati",sans-serif';
  x.fillText(a, 384, b ? 128 : 160); if (b) { x.font = '700 72px "Noto Sans Gujarati",sans-serif'; x.fillText(b, 384, 224); }
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { x.globalAlpha = hashFloat01(i, 3) * 0.8; x.fillRect(hashFloat01(i, 1) * 768, hashFloat01(i, 2) * 256, 2 + 12 * hashFloat01(i, 4) ** 3, 1 + 5 * hashFloat01(i, 5) ** 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

export const HospitalExterior: React.FC<{ time: number; locale: LocaleCode; wetness: number; near: boolean }> = ({ time, locale, wetness, near }) => {
  const block = useMemo(buildBlock, []), site = useMemo(buildSite, []), glazing = useMemo(buildGlazing, []);
  const around = useMemo(() => { const s = newFacadeSet(); NEIGHBOURS.forEach((p) => addFacade(s, p, { sides: [-1, 1] })); return s; }, []);
  const yard = useMemo(() => new THREE.PlaneGeometry(44, 30, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 15), []);
  const asphalt = useMemo(() => new THREE.MeshStandardMaterial({ ...surface('asphalt', [13.75, 9.4], 1.1, 1024), color: '#a7a39c', roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6) }), []);
  const earth = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#7d7264', roughness: 1 }), { stain: 0.5, scale: 0.2 }), []);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#b9c9c8', transparent: true, opacity: 0.16, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.52, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }), []);
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ map: stencil(locale), transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), [locale]);
  const board = useMemo(() => fascia(locale), [locale]);
  const { x, z, yaw } = AMBULANCE_AT;
  return (
    <group name="HospitalExterior">
      {/* The wet mirror is only worth its second look at the scene while the yard can be seen. */}
      {near ? <MirrorSurface geometry={yard} material={asphalt} height={0} time={time} resolution={768} look={{ f0: 0.02, strength: 1, blur: 3, puddles: wetness }} /> : <mesh geometry={yard} material={asphalt} receiveShadow />}
      <mesh material={earth} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow><planeGeometry args={[220, 220]} /></mesh>
      <group name="HospitalBlock"><FacadeView name="HospitalBlockFacade" set={block} locale={locale} /></group>
      <group name="HospitalNeighbours"><FacadeView name="HospitalNeighbourFacades" set={around} locale={locale} /></group>
      <group name="HospitalSite"><HeapView meshes={site} /><Clinic build={soffit} indoor={false} shadow={false} /></group>
      <group name="EntranceGlazing">
        {Object.entries(glazing.meshes).map(([k, g]) => <mesh key={k} geometry={g} material={clinicMaterial(k as 'metal', false)} castShadow={k !== 'inside'} receiveShadow />)}
        <mesh geometry={glazing.glass} material={glass} renderOrder={3} />
      </group>
      <mesh position={[0, GLASS_TOP + 1.18, Z.canopyFront - 0.3]} castShadow><boxGeometry args={[BOARD.w + 0.08, BOARD.h + 0.08, 0.07]} /><meshStandardMaterial color="#9aa09e" metalness={0.8} roughness={0.4} /></mesh>
      <mesh position={[0, GLASS_TOP + 1.18, Z.canopyFront - 0.263]} receiveShadow><planeGeometry args={[BOARD.w, BOARD.h]} /><meshStandardMaterial map={board} roughness={0.62} /></mesh>
      <group position={[x, 0, z]} rotation={[0, yaw, 0]}><mesh position={[0, 0.004, 3.75]} rotation={[-Math.PI / 2, 0, 0]} material={paint} receiveShadow><planeGeometry args={[2.7, 0.9]} /></mesh></group>
      <ContactShadows y={0.004} spots={[...BOLLARDS_AT.map(([bx, bz]) => ({ x: bx, z: bz, w: 0.5, d: 0.5, strength: 0.5 })), ...COLUMNS.map(([cx, cz]) => ({ x: cx, z: cz, w: 1.1, d: 1.1, y: FLOOR + 0.002, strength: 0.55 }))]} />
      <Tree species="neem" position={[-10.6, 0.17, 5]} time={time} seed={1} scale={1.05} rotationY={0.6} wind={1.15} />
      <Tree species="neem" position={[11.8, 0.17, 2.4]} time={time} seed={3} scale={0.98} rotationY={2.4} wind={1.15} />
    </group>
  );
};
