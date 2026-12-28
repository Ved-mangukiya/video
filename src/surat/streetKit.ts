import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cell, noise } from '../world/noise';

/**
 * Builds hundreds of small street objects as a handful of merged, vertex-coloured meshes.
 * Everything is placed from seeds, so every render worker gets the same street.
 */
export type V3 = [number, number, number];
export type HeapMat = 'matte' | 'gloss' | 'metal' | 'cloth' | 'inside' | 'lamp' | 'leaf' | 'wood';
export type HeapMeshes = Partial<Record<HeapMat, THREE.BufferGeometry>>;

/** Repeatable random number in 0..1. */
export const rnd = (a: number, b = 0, s = 7) => cell(Math.floor(a) & 255, Math.floor(b * 31 + a * 7) & 255, s);
const pick = <T,>(list: readonly T[], a: number, b = 0): T => list[Math.min(list.length - 1, Math.floor(rnd(a, b, 3) * list.length))];

export class Heap {
  private lists = new Map<HeapMat, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private n = 0;
  add(mat: HeapMat, colour: string, ...geos: Array<THREE.BufferGeometry | THREE.BufferGeometry[]>): this {
    for (const g of geos.flat()) {
      g.applyMatrix4(this.stack[this.stack.length - 1]);
      const count = g.getAttribute('position').count, c = new THREE.Color(colour).multiplyScalar(0.93 + 0.14 * rnd(this.n++, 5)), col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) c.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!g.getIndex()) g.setIndex(Array.from({ length: count }, (_, i) => i));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
      if (!this.lists.has(mat)) this.lists.set(mat, []);
      this.lists.get(mat)!.push(g);
    }
    return this;
  }
  /** Runs `build` in a frame placed at `p`, turned by `ry`. */
  place(p: V3, ry: number, build: () => void, k = 1): this {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(k, k, k));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); build(); this.stack.pop();
    return this;
  }
  build(): HeapMeshes {
    const out: HeapMeshes = {};
    for (const [mat, list] of this.lists) { out[mat] = mergeGeometries(list, false); list.forEach((g) => g.dispose()); }
    return out;
  }
}

export const box = (w: number, h: number, d: number, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1)));
export const rod = (a: V3, b: V3, r: number, seg = 7, r2 = r) => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  return new THREE.CylinderGeometry(r2, r, l, seg).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
};
export const turned = (profile: Array<[number, number]>, seg = 14, p: V3 = [0, 0, 0]) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(Math.max(0.0012, x), y)), seg).translate(...p);
const ball = (r: number, p: V3, seg = 7) => new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)).translate(...p);
/** Hanging line between two points. */
export const cable = (a: V3, b: V3, sag: number, r = 0.008, seg = 14) => {
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag * 2, (a[2] + b[2]) / 2];
  return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)), seg, r, 5);
};
/** Thin cloth from a function of (u across, v down); both faces are drawn by the cloth material. */
export const sheet = (nu: number, nv: number, f: (u: number, v: number) => V3) => {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i) + 0.5, 0.5 - p.getY(i)));
  g.computeVertexNormals();
  return g;
};

const CLOTHS = ['#7d1f2f', '#b5452c', '#c98a2b', '#2f5a4c', '#274a73', '#7b3c66', '#d8c9a4', '#a3344b', '#3d6b7d', '#8c6a2f', '#c4d0c8', '#5b2b45'] as const;
const PACKS = ['#c23b2c', '#d9a531', '#2f6b43', '#2b5588', '#e0d6bd', '#8e3b5e', '#d8702c', '#6e8f3b', '#4a4f57'] as const;
export type ShopKind = 'cloth' | 'kirana' | 'medical' | 'sweets' | 'hardware' | 'books' | 'tailor' | 'footwear' | 'chai';
export interface ShopSpec { kind: ShopKind; /** 0 wide open .. 1 shuttered. */ shutter?: number; awning?: [string, string]; stepColour?: string }

/** Printed names for boards. English film: name and trade; Hindi film: Hindi over Gujarati, as real boards in Surat. */
export const SHOP_SIGNS: Record<ShopKind, { en: [string, string]; hi: [string, string]; paint: [string, string, string] }> = {
  cloth: { en: ['NAVRANG SAREE CENTRE', 'SILK · COTTON · DRESS MATERIAL'], hi: ['नवरंग साड़ी सेंटर', 'નવરંગ સાડી સેન્ટર'], paint: ['#6d1f2c', '#f3e4c4', '#d8a84e'] },
  kirana: { en: ['SHREE KIRANA STORES', 'GRAINS · SPICES · DAILY NEEDS'], hi: ['श्री किराना भंडार', 'શ્રી કરિયાણા ભંડાર'], paint: ['#d9a62c', '#7a1f1b', '#3b2a1c'] },
  medical: { en: ['AROGYA MEDICAL STORE', 'MEDICINES · SURGICALS'], hi: ['आरोग्य मेडिकल स्टोर', 'આરોગ્ય મેડિકલ સ્ટોર'], paint: ['#e8e9e2', '#1c5a3c', '#a9302a'] },
  sweets: { en: ['SWAD FARSAN & SWEETS', 'FRESH EVERY MORNING'], hi: ['स्वाद फरसाण और मिठाई', 'સ્વાદ ફરસાણ અને મીઠાઈ'], paint: ['#2c4a37', '#f1e3bd', '#d99a3c'] },
  hardware: { en: ['VISHWAS HARDWARE', 'PAINTS · PIPES · TOOLS'], hi: ['विश्वास हार्डवेयर', 'વિશ્વાસ હાર્ડવેર'], paint: ['#27476b', '#eee8d8', '#dba23b'] },
  books: { en: ['VIDYA BOOK DEPOT', 'SCHOOL BOOKS · STATIONERY'], hi: ['विद्या पुस्तक भंडार', 'વિદ્યા પુસ્તક ભંડાર'], paint: ['#e6dcc2', '#22406b', '#a63a2c'] },
  tailor: { en: ['MILAN TAILORS', 'SUITS · SHIRTS · ALTERATION'], hi: ['मिलन टेलर्स', 'મિલન ટેલર્સ'], paint: ['#33383f', '#eadfc8', '#c08f4b'] },
  footwear: { en: ['PRAGATI FOOTWEAR', 'SANDALS · SCHOOL SHOES'], hi: ['प्रगति फुटवेयर', 'પ્રગતિ ફૂટવેર'], paint: ['#8b3a24', '#f0e6cf', '#e0b452'] },
  chai: { en: ['TAPI CHAI HOUSE', 'MASALA TEA · SNACKS'], hi: ['तापी चाय घर', 'તાપી ચા ઘર'], paint: ['#3f2b21', '#efe7d6', '#c89b4b'] },
};

const shelves = (h: Heap, w: number, z: number, rows: number, y0: number, gap: number, wood: string, fill: (x0: number, y: number, row: number) => void) => {
  for (let r = 0; r <= rows; r++) h.add('inside', wood, box(w, 0.025, 0.34, [0, y0 + r * gap, z]));
  for (let i = 0; i <= Math.round(w / 0.9); i++) h.add('inside', wood, box(0.03, rows * gap, 0.34, [-w / 2 + (i * w) / Math.round(w / 0.9), y0 + (rows * gap) / 2, z]));
  for (let r = 0; r < rows; r++) fill(-w / 2 + 0.05, y0 + r * gap + 0.013, r);
};
const sack = (h: Heap, x: number, z: number, grain: string, s: number) => {
  const r = 0.2 + 0.03 * rnd(s, 2), H = 0.42 + 0.1 * rnd(s, 3);
  h.add('cloth', '#b7a37c', turned([[0.02, 0], [r * 0.95, 0.02], [r * 1.08, H * 0.35], [r, H * 0.85], [r * 1.05, H], [r * 1.12, H + 0.025], [r * 1.02, H + 0.05], [r * 0.93, H + 0.02], [r * 0.9, H - 0.04]], 14, [x, 0, z]));
  h.add('matte', grain, turned([[r * 0.93, H - 0.03], [r * 0.6, H + 0.05], [r * 0.25, H + 0.1], [0, H + 0.11]], 14, [x, 0, z]));
};
const glassCounter = (h: Heap, x: number, z: number, w: number, trays: (x0: number, y: number) => void) => {
  h.add('metal', '#a9adad', box(w, 0.03, 0.55, [x, 1.05, z]), box(w, 0.05, 0.55, [x, 0.32, z]), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => box(0.025, 1.05, 0.025, [x + s * (w / 2 - 0.012), 0.525, z + q * 0.262]))));
  h.add('gloss', '#7a3a2a', box(w - 0.04, 0.3, 0.5, [x, 0.16, z]));
  for (const y of [0.36, 0.7]) { h.add('inside', '#c8ccca', box(w - 0.05, 0.012, 0.46, [x, y, z])); trays(x - w / 2 + 0.12, y + 0.008); }
};
/** One folded garment or saree on a hanger rail, with soft pleats. */
const hanging = (h: Heap, x: number, y: number, z: number, w: number, len: number, colour: string, s: number) =>
  h.add('cloth', colour, sheet(10, 6, (u, v) => [x + (u - 0.5) * w * (1 - 0.12 * v), y - v * len, z + Math.sin(u * 15 + s) * 0.022 * (0.4 + v) + 0.03 * v * Math.sin(s * 2.1)]));

const STOCK: Record<ShopKind, (h: Heap, w: number, D: number, s: number) => void> = {
  cloth: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 5, 0.55, 0.4, '#8a6a48', (x0, y, r) => { for (let c = 0; x0 + c * 0.42 < w / 2 - 0.45; c++) for (let k = 0; k < 6; k++) h.add('inside', pick(CLOTHS, c * 7 + k + s, r), box(0.34, 0.046, 0.27, [x0 + c * 0.42 + 0.18 + 0.012 * (rnd(k, c) - 0.5), y + 0.025 + k * 0.05, -D + 0.24])); });
    h.add('inside', '#e6e0d2', box(w - 0.5, 0.16, 0.95, [0, 0.42, -D + 1.0])).add('inside', '#6b4a30', box(w - 0.46, 0.34, 0.98, [0, 0.17, -D + 1.0]));
    for (let i = 0; i < 4; i++) h.add('inside', CLOTHS[(i * 5 + s) % 12], sheet(8, 4, (u, v) => [-w * 0.3 + i * 0.55 + u * 0.42, 0.52 + 0.05 * Math.sin(u * 9 + v * 4 + i) * (1 - v), -D + 0.75 + v * 0.55]));
    for (let i = 0; i < 6; i++) hanging(h, -w / 2 + 0.35 + (i * (w - 0.7)) / 5, 2.42, 0.02, 0.4, 1.15 + 0.2 * rnd(i, s), CLOTHS[(i * 3 + s) % 12], i + s);
    h.add('metal', '#8b8f90', rod([-w / 2 + 0.1, 2.44, 0.02], [w / 2 - 0.1, 2.44, 0.02], 0.012));
  },
  kirana: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 6, 0.5, 0.33, '#7e6247', (x0, y, r) => { for (let c = 0; x0 + c * 0.155 < w / 2 - 0.3; c++) { const x = x0 + 0.07 + c * 0.155, k = rnd(c + s, r); if (r === 5 || r === 2) h.add('inside', pick(['#c08a3a', '#8a4b26', '#d8c089', '#a3642d'], c, r), new THREE.CylinderGeometry(0.052, 0.052, 0.18, 9).translate(x, y + 0.09, -D + 0.26)).add('gloss', '#a8322a', new THREE.CylinderGeometry(0.056, 0.056, 0.03, 9).translate(x, y + 0.195, -D + 0.26)); else h.add('inside', pick(PACKS, c + s, r), box(0.12, 0.17 + 0.09 * k, 0.09 + 0.05 * k, [x, y + (0.17 + 0.09 * k) / 2, -D + 0.28])); } });
    h.add('wood', '#6b4b33', box(w * 0.6, 0.95, 0.5, [w * 0.12, 0.475, -0.75])).add('wood', '#a08762', box(w * 0.62, 0.035, 0.56, [w * 0.12, 0.965, -0.75]));
    ['#d9b45a', '#a34a22', '#e4dcc6', '#6d5b2f', '#c78e35'].forEach((g, i) => sack(h, -w / 2 + 0.35 + i * 0.5, 0.16 + 0.05 * (i % 2), g, i + s));
    for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++) h.add('gloss', pick(PACKS, i + s, 4), box(0.085, 0.095, 0.012, [w * 0.05 + i * 0.13, 2.38 - k * 0.105, 0.03 + 0.012 * (k % 2)], [0.1 * (rnd(i, k) - 0.5), 0.3 * (rnd(k, i) - 0.5), 0]));
  },
  medical: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 7, 0.4, 0.3, '#d9d8cf', (x0, y, r) => { for (let c = 0; x0 + c * 0.105 < w / 2 - 0.25; c++) { const k = rnd(c + s, r), H = 0.08 + 0.13 * k; h.add('inside', pick(['#e8e9e6', '#dfe6ea', '#7fae9a', '#7a9cc0', '#e6d9c0', '#c4685c'], c + s, r), box(0.088, H, 0.12, [x0 + 0.05 + c * 0.105, y + H / 2, -D + 0.29])); } });
    glassCounter(h, 0, -0.45, w - 0.5, (x0, y) => { for (let c = 0; c < (w - 0.9) / 0.15; c++) h.add('inside', pick(['#e8e9e6', '#7fae9a', '#7a9cc0', '#d9a43f'], c, y), box(0.12, 0.09 + 0.06 * rnd(c, y), 0.24, [x0 + c * 0.15, y + 0.06, -0.45])); });
  },
  sweets: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 5, 0.6, 0.37, '#b79a74', (x0, y, r) => { for (let c = 0; x0 + c * 0.2 < w / 2 - 0.35; c++) h.add('inside', pick(['#d99a35', '#c9762a', '#8f5a2a', '#dcc79a'], c + s, r), new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10).translate(x0 + 0.1 + c * 0.2, y + 0.12, -D + 0.26)).add('gloss', '#b8322a', new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10).translate(x0 + 0.1 + c * 0.2, y + 0.255, -D + 0.26)); });
    glassCounter(h, 0, -0.3, w - 0.4, (x0, y) => { for (let c = 0; c < (w - 0.8) / 0.4; c++) { const col = pick(['#d8892c', '#e9dcb4', '#a5552a', '#8da24b', '#e0b23f', '#b9572f'], c + s, y * 10); for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) for (let q = 0; q < (a > 0 && a < 4 && b > 0 && b < 3 ? 2 : 1); q++) h.add('inside', col, y < 0.5 ? ball(0.03, [x0 + c * 0.4 + a * 0.062, y + 0.03 + q * 0.045, -0.42 + b * 0.075], 6) : box(0.052, 0.034, 0.055, [x0 + c * 0.4 + a * 0.062, y + 0.018 + q * 0.036, -0.42 + b * 0.072])); } });
  },
  hardware: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 5, 0.4, 0.42, '#6d6a62', (x0, y, r) => { for (let c = 0; x0 + c * 0.21 < w / 2 - 0.35; c++) { const x = x0 + 0.1 + c * 0.21; if (r < 3) h.add('inside', pick(['#cfd1cc', '#c9c0a4', '#8fa4b5'], c, r), new THREE.CylinderGeometry(0.085, 0.085, 0.2, 12).translate(x, y + 0.1, -D + 0.27)).add('inside', pick(PACKS, c + s, r), new THREE.CylinderGeometry(0.087, 0.087, 0.1, 12).translate(x, y + 0.1, -D + 0.27)); else h.add('inside', pick(['#a98a5a', '#5c6a72', '#8b5a3a'], c, r), box(0.18, 0.2, 0.22, [x, y + 0.1, -D + 0.27])); } });
    for (let i = 0; i < 9; i++) h.add('matte', i % 3 ? '#d5d6cf' : '#87603a', rod([w / 2 - 0.2 - i * 0.06, 0, -0.2 - 0.03 * (i % 3)], [w / 2 - 0.3 - i * 0.05, 2.3, -0.45], 0.018));
    ['#b8352c', '#2b5a94', '#3b7a4c'].forEach((c, i) => { for (let k = 0; k < 3; k++) h.add('gloss', c, turned([[0.1, 0], [0.145, 0.26], [0.155, 0.265], [0.15, 0.25], [0.105, 0.01]], 14, [-w / 2 + 0.35 + i * 0.36, k * 0.05, 0.1])); });
    for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) h.add('gloss', ['#2f6b43', '#c98a2b', '#23262a'][i], new THREE.TorusGeometry(0.17, 0.013, 5, 20).translate(-w * 0.25 + i * 0.5, 2.05, 0.02 + k * 0.024));
  },
  books: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 6, 0.45, 0.34, '#8a6a48', (x0, y, r) => { let x = x0, c = 0; while (x < w / 2 - 0.25) { const t = 0.02 + 0.03 * rnd(c + s, r), H = 0.2 + 0.08 * rnd(c, r + 9); h.add('inside', pick([...PACKS, '#eee6d2', '#b9c4cc'], c + s, r), box(t, H, 0.2, [x + t / 2, y + H / 2, -D + 0.28])); x += t + 0.002; c++; } });
    h.add('wood', '#74533a', box(w - 0.8, 0.9, 0.5, [0, 0.45, -0.55]));
    for (let i = 0; i < 7; i++) for (let k = 0; k < 6 + (i % 4) * 2; k++) h.add('inside', pick([...PACKS, '#eee6d2'], i + k, 2), box(0.24, 0.028, 0.19, [-w / 2 + 0.65 + i * 0.36, 0.915 + k * 0.029, -0.55], [0, 0.18 * (rnd(i, k) - 0.5), 0]));
  },
  tailor: (h, w, D, s) => {
    h.add('metal', '#8b8f90', rod([-w / 2 + 0.2, 2.05, -D + 0.3], [w / 2 - 0.2, 2.05, -D + 0.3], 0.013));
    for (let i = 0; i < Math.floor((w - 0.5) / 0.13); i++) h.add('inside', pick(['#d9dde0', '#8ba0b8', '#5f6b52', '#c7b48b', '#463f4a', '#a4584a', '#e8e0cc'], i + s, 1), sheet(4, 5, (u, v) => [-w / 2 + 0.3 + i * 0.13 + 0.03 * Math.sin(v * 5 + i), 2.02 - v * 0.75 - 0.08 * Math.abs(u - 0.5), -D + 0.12 + u * 0.4]));
    h.add('inside', '#7b5638', box(1.1, 0.04, 0.5, [-w * 0.18, 0.76, -0.6])).add('metal', '#4a4d50', ...[-1, 1].map((q) => box(0.05, 0.74, 0.42, [-w * 0.18 + q * 0.45, 0.37, -0.6])));
    h.add('gloss', '#1c1e21', box(0.42, 0.07, 0.17, [-w * 0.18, 0.815, -0.6]), box(0.09, 0.24, 0.1, [-w * 0.18 + 0.15, 0.95, -0.6]), box(0.34, 0.08, 0.085, [-w * 0.18, 1.06, -0.6]), box(0.06, 0.2, 0.07, [-w * 0.18 - 0.14, 0.97, -0.6])).add('metal', '#b9bdbd', new THREE.TorusGeometry(0.075, 0.012, 6, 18).rotateY(Math.PI / 2).translate(-w * 0.18 + 0.21, 1.0, -0.6));
    h.add('wood', '#6b4b33', box(1.2, 0.95, 0.55, [w * 0.24, 0.475, -0.6])); for (let k = 0; k < 7; k++) h.add('inside', CLOTHS[(k * 5 + s) % 12], box(0.6, 0.05, 0.36, [w * 0.24, 0.98 + k * 0.052, -0.6], [0, 0.1 * (rnd(k, s) - 0.5), 0]));
  },
  footwear: (h, w, D, s) => {
    shelves(h, w - 0.3, -D + 0.22, 6, 0.4, 0.33, '#cfc3a8', (x0, y, r) => { for (let c = 0; x0 + c * 0.33 < w / 2 - 0.4; c++) for (let k = 0; k < 2; k++) h.add('inside', r > 3 ? pick(['#e6dcc4', '#b8453a', '#40608a'], c + k, r) : pick(['#4a2d1c', '#1f1d1c', '#8a5a34', '#6b2230', '#2c3b55'], c + s, r), r > 3 ? box(0.3, 0.11, 0.19, [x0 + 0.16 + c * 0.33, y + 0.056 + k * 0.112, -D + 0.29]) : box(0.095, 0.075, 0.25, [x0 + 0.09 + c * 0.33 + k * 0.11, y + 0.05, -D + 0.29], [0.16, 0, 0])); });
    for (let i = 0; i < 12; i++) h.add('matte', pick(['#4a2d1c', '#1f1d1c', '#8a5a34', '#2c3b55'], i, s), box(0.085, 0.05, 0.24, [-w * 0.35 + (i % 6) * 0.42 + (i > 5 ? 0.1 : 0), 0.05, 0.12], [0, 0.1 * (rnd(i, 1) - 0.5), 0]));
    h.add('inside', '#94614a', box(1.4, 0.42, 0.4, [0, 0.21, -1.0]));
  },
  chai: (h, w, D, s) => {
    shelves(h, w * 0.6, -D + 0.22, 3, 1.25, 0.38, '#5c4028', (x0, y, r) => { for (let c = 0; x0 + c * 0.19 < w * 0.3 - 0.15; c++) h.add('inside', pick(['#b9853c', '#7e4a26', '#d9c79c', '#93612f'], c + s, r), new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10).translate(x0 + 0.1 + c * 0.19, y + 0.1, -D + 0.26)).add('metal', '#b7b9b7', new THREE.CylinderGeometry(0.063, 0.063, 0.025, 10).translate(x0 + 0.1 + c * 0.19, y + 0.21, -D + 0.26)); });
    h.add('wood', '#7a5535', box(w * 0.62, 0.86, 0.55, [-w * 0.12, 0.43, -0.25])).add('metal', '#aeb2b2', box(w * 0.64, 0.035, 0.62, [-w * 0.12, 0.88, -0.25]));
    // Stove, milk pan, kettle, strainer, glasses.
    h.add('matte', '#2b2c2e', box(0.42, 0.1, 0.36, [-w * 0.24, 0.95, -0.25])).add('metal', '#8f9496', turned([[0.1, 0], [0.15, 0.02], [0.165, 0.17], [0.172, 0.172], [0.155, 0.16], [0.14, 0.03]], 18, [-w * 0.24, 1.0, -0.25])).add('inside', '#a5703f', new THREE.CircleGeometry(0.15, 18).rotateX(-Math.PI / 2).translate(-w * 0.24, 1.13, -0.25));
    h.add('metal', '#c2c6c6', turned([[0.09, 0], [0.12, 0.03], [0.115, 0.13], [0.06, 0.19], [0.03, 0.2], [0.022, 0.225], [0, 0.23]], 18, [0.05, 0.9, -0.22]), rod([0.15, 0.97, -0.22], [0.25, 1.08, -0.22], 0.018, 7, 0.01), new THREE.TorusGeometry(0.085, 0.008, 5, 14, Math.PI).translate(0.05, 1.09, -0.22));
    for (let i = 0; i < 12; i++) h.add('gloss', '#b98552', turned([[0.02, 0], [0.027, 0.07]], 9, [w * 0.12 + (i % 4) * 0.065, 0.9, -0.38 + Math.floor(i / 4) * 0.075]));
    h.add('inside', '#6b4b33', box(w * 0.24, 0.05, 0.3, [w * 0.33, 0.46, -0.9]), box(0.05, 0.45, 0.28, [w * 0.24, 0.225, -0.9]), box(0.05, 0.45, 0.28, [w * 0.42, 0.225, -0.9]));
  },
};

/** One shop bay, facing +Z. The opening lies in z = 0 and the room runs back to z = -depth. */
export const shopBay = (h: Heap, spec: ShopSpec, w: number, depth: number, s: number, opening = 2.5) => {
  const { shutter = 0 } = spec, inner = w - 0.3, wall = pick(['#8f9a86', '#a89a7c', '#86949a', '#a88f7c'], s, 9), H = 2.95;
  h.add('inside', wall, box(inner, H, 0.05, [0, H / 2, -depth]), ...[-1, 1].map((q) => box(0.05, H, depth, [q * inner / 2, H / 2, -depth / 2])));
  h.add('inside', '#c9c5b8', box(inner, 0.05, depth, [0, H, -depth / 2])).add('inside', pick(['#a08f78', '#8f8d86', '#9b7f6c'], s, 4), box(inner, 0.03, depth + 0.1, [0, 0.015, -depth / 2 + 0.03]));
  h.add('matte', spec.stepColour ?? '#a29a8c', box(w * 0.8, 0.14, 0.34, [0, -0.02, 0.16]));
  if (shutter < 0.95) {
    STOCK[spec.kind](h, inner, depth, s);
    h.add('lamp', '#fff1d6', rod([-0.55, 2.86, -depth * 0.55], [0.55, 2.86, -depth * 0.55], 0.018)).add('inside', '#d9d9d2', box(1.24, 0.03, 0.06, [0, 2.89, -depth * 0.55]));
    // Ceiling fan.
    h.add('inside', '#6a6558', rod([0, 2.95, -0.8], [0, 2.66, -0.8], 0.012), turned([[0, 0], [0.09, 0.01], [0.1, 0.05], [0.04, 0.08]], 12, [0, 2.62, -0.8]), ...[0, 1, 2].map((i) => box(0.5, 0.008, 0.12, [0.32, 0, 0], [0.14, 0, 0]).rotateY(i * 2.094 + s).translate(0, 2.65, -0.8)));
  }
  // Rolling shutter: guides, drum cover, corrugated curtain, bottom bar and lock lugs.
  const y0 = opening * (1 - shutter), slat = 0.082;
  h.add('metal', '#6f7475', ...[-1, 1].map((q) => box(0.07, opening + 0.05, 0.07, [q * inner / 2, opening / 2, 0.02]))).add('metal', '#8c8f8c', box(inner + 0.1, 0.34, 0.32, [0, opening + 0.2, -0.05]));
  if (shutter > 0.02) {
    const n = Math.max(2, Math.round((opening - y0) / slat) * 4);
    h.add('metal', pick(['#8d9698', '#7c8a96', '#9a927f', '#6f8a80'], s, 6), sheet(1, n, (u, v) => { const y = opening - v * (opening - y0); return [(u - 0.5) * (inner - 0.04), y, 0.02 + 0.013 * Math.sin((y / slat) * Math.PI * 2)]; }));
    h.add('metal', '#5d6263', box(inner - 0.03, 0.06, 0.05, [0, y0 + 0.03, 0.03]), ...[-1, 1].map((q) => box(0.12, 0.05, 0.05, [q * inner * 0.3, y0 + 0.05, 0.06])));
  }
  if (spec.awning) {
    const [a, b] = spec.awning, out = 1.35, drop = 0.42, y = opening + 0.12, n = Math.round(w / 0.24);
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + (i * w) / n, dx = w / n, c = i % 2 ? b : a, dip = (u: number, v: number) => 0.045 * Math.sin(v * Math.PI) * (0.6 + 0.4 * Math.sin((x0 + u * dx) * 5.1 + s));
      h.add('cloth', c, sheet(2, 8, (u, v) => [x0 + u * dx, y - v * drop - dip(u, v), 0.1 + v * out]));
      h.add('cloth', c, sheet(4, 2, (u, v) => [x0 + u * dx, y - drop - v * (0.13 + 0.05 * Math.sin(u * Math.PI)), 0.1 + out + 0.012 * Math.sin((x0 + u * dx) * 14)]));
    }
    h.add('metal', '#565a5c', rod([-w / 2, y - drop, 0.1 + out], [w / 2, y - drop, 0.1 + out], 0.014), ...[-1, 1].flatMap((q) => [rod([q * (w / 2 - 0.03), y - 0.01, 0.1], [q * (w / 2 - 0.03), y - drop - 0.01, 0.1 + out], 0.013), rod([q * (w / 2 - 0.03), y - 0.95, 0.08], [q * (w / 2 - 0.03), y - drop, 0.1 + out], 0.011)]));
  }
};

const acUnit = (h: Heap, p: V3, s: number) => h.place(p, 0, () => {
  h.add('matte', '#d3d0c6', box(0.82, 0.56, 0.3, [0, 0, 0.19])).add('matte', '#3a3d3f', new THREE.CircleGeometry(0.225, 24).translate(-0.12, 0, 0.343)).add('matte', '#bdbab0', ...[0.225, 0.18, 0.135, 0.09, 0.045].map((r) => new THREE.TorusGeometry(r, 0.005, 4, 24).translate(-0.12, 0, 0.347)), ...[0, 1, 2].map((i) => box(0.45, 0.01, 0.006, [0, 0, 0]).rotateZ((i * Math.PI) / 3).translate(-0.12, 0, 0.35)));
  h.add('matte', '#aaa79d', ...Array.from({ length: 7 }, (_, i) => box(0.2, 0.01, 0.006, [0.27, -0.18 + i * 0.05, 0.342])));
  h.add('metal', '#5b5f60', ...[-0.3, 0.3].flatMap((x) => [box(0.035, 0.035, 0.42, [x, -0.3, 0.2]), rod([x, -0.55, 0.01], [x, -0.31, 0.36], 0.012)]));
  h.add('matte', '#cfc9b8', cable([0.4, -0.12, 0.2], [0.62, -0.75 - 0.3 * rnd(s, 1), 0.02], 0.12, 0.022)).add('matte', '#2c2d2f', cable([0.4, -0.05, 0.2], [0.56, 0.6, 0.02], -0.04, 0.009));
});
const pot = (h: Heap, p: V3, s: number, k = 1) => h.place(p, rnd(s, 3) * 6, () => {
  h.add('matte', pick(['#a5512f', '#96482b', '#b8b2a4', '#7d8a90'], s, 1), turned([[0.02, 0], [0.095, 0], [0.13, 0.2], [0.145, 0.205], [0.145, 0.235], [0.125, 0.235], [0.118, 0.2]], 14)).add('matte', '#4a382a', new THREE.CircleGeometry(0.118, 12).rotateX(-Math.PI / 2).translate(0, 0.205, 0));
  const tall = 0.25 + 0.35 * rnd(s, 5), n = 34;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, up = 0.4 + 0.6 * rnd(i, s), out = 0.08 + 0.2 * rnd(i + 3, s), w = 0.028 + 0.03 * rnd(i, 2);
    h.add('leaf', pick(['#4d6e32', '#5f7f3a', '#3c5c2d', '#738f45'], i, s), sheet(2, 4, (u, v) => { const r = 0.03 + out * v, y = 0.2 + tall * up * v - 0.35 * out * v * v, side = (u - 0.5) * w * Math.sin(Math.min(1, v * 1.05 + 0.08) * Math.PI) * 2; return [Math.cos(a) * r - Math.sin(a) * side, y + Math.abs(u - 0.5) * 0.02, Math.sin(a) * r + Math.cos(a) * side]; }));
  }
}, k);

/** Railings, washing, plants, air conditioners, pipes, meters and dishes for a front of `w` metres, facing +Z. */
export const frontage = (h: Heap, w: number, floors: number, floorH: number, s: number, o: { rail?: number; rails?: boolean; shops?: boolean } = {}) => {
  const { rail = 0.84, rails = true } = o;
  for (let f = 1; f < floors; f++) {
    const y = f * floorH, L = w - 0.85;
    if (rails) for (let i = 0; i <= Math.round(L / 0.13); i++) h.add('metal', '#34383a', box(0.013, 0.84, 0.013, [-L / 2 + i * 0.13, y + 0.5, rail]));
    for (let i = 0; i < 4; i++) if (rnd(i + s, f) > 0.42) pot(h, [-L / 2 + 0.5 + rnd(i, f + s) * (L - 1), y + 0.08, rail - 0.2], i + f * 5 + s, 0.8 + 0.4 * rnd(i, 7));
    if (rnd(s, f + 20) > 0.35) { // Washing over the rail.
      const x0 = -L / 2 + 0.6 + rnd(s, f) * (L - 3.4);
      for (let i = 0; i < 5; i++) { const cw = 0.42 + 0.3 * rnd(i, s + f), len = 0.5 + 0.45 * rnd(i + 2, f + s); h.add('cloth', pick([...CLOTHS, '#e2ddd0', '#d8dfe4', '#b8c4cf'], i + s, f), sheet(8, 9, (u, v) => { const over = v < 0.25; return [x0 + i * 0.62 + (u - 0.5) * cw, y + 0.95 - (over ? (0.25 - v) * len * 0.9 : (v - 0.25) * len * 1.3), rail + (over ? -0.03 : 0.03) + 0.018 * Math.sin(u * 13 + i * 2) * Math.min(1, v * 2)]; })); }
    }
    if (rnd(s + f, 11) > 0.3) acUnit(h, [(rnd(f, s) - 0.5) * (w - 3), y + 2.62, 0], s + f);
  }
  // Rain pipes with brackets; bundled service cables; meter boards by the stairs.
  for (const x of [-w / 2 + 0.22, w / 2 - 0.3]) {
    h.add('matte', x < 0 ? '#8c8f8b' : '#a59d8c', rod([x, 0.1, 0.09], [x, floors * floorH, 0.09], 0.05, 10), ...Array.from({ length: floors * 2 }, (_, i) => new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10).translate(x, 0.8 + i * floorH * 0.5, 0.09)));
  }
  for (let i = 0; i < 6; i++) h.add('matte', i % 3 ? '#26282a' : '#5b4a3a', cable([-w / 2 + 0.1, floorH + 0.35 + i * 0.025, 0.05], [w / 2 - 0.1, floorH + 0.3 + i * 0.03, 0.05], 0.05 + 0.05 * rnd(i, s), 0.007, 18));
  if (o.shops) h.place([w / 2 - 0.55, 1.75, 0.03], 0, () => { h.add('matte', '#6b6f6c', box(0.5, 0.62, 0.12)); for (let i = 0; i < 4; i++) h.add('gloss', '#c9c7bd', box(0.17, 0.2, 0.05, [-0.12 + (i % 2) * 0.24, -0.14 + Math.floor(i / 2) * 0.27, 0.07])).add('matte', '#23262a', box(0.1, 0.05, 0.006, [-0.12 + (i % 2) * 0.24, -0.1 + Math.floor(i / 2) * 0.27, 0.097])); h.add('matte', '#2a2b2d', cable([0, 0.31, 0], [-0.1, 1.5, 0], -0.02, 0.016)); });
  for (let i = 0; i < 2; i++) h.place([-w * 0.3 + i * w * 0.42, floors * floorH + 0.9, -0.5 - i], 0.5 + i, () => { h.add('metal', '#8c9092', rod([0, 0, 0], [0, 0.55, 0], 0.02)); h.add('matte', '#b7b9b5', turned([[0, 0], [0.18, 0.025], [0.34, 0.1], [0.345, 0.105], [0.18, 0.035], [0, 0.012]], 22).rotateX(1.0).translate(0, 0.6, 0.06)); h.add('metal', '#6c7072', rod([0, 0.45, 0.14], [0, 0.78, 0.42], 0.01)); });
};

/** Vegetable seller's hand cart: planked deck, cycle wheels, produce heaps, scale and a tarpaulin on bamboo. */
export const vegetableCart = (h: Heap, s = 1) => {
  h.add('wood', '#7d5b3c', ...Array.from({ length: 9 }, (_, i) => box(1.9, 0.03, 0.104, [0, 0.86, -0.44 + i * 0.11], [0, 0, 0.004 * (rnd(i, 1) - 0.5)])), box(1.96, 0.09, 0.04, [0, 0.86, 0.51]), box(1.96, 0.09, 0.04, [0, 0.86, -0.51]), box(0.04, 0.09, 1.02, [0.97, 0.86, 0]), box(0.04, 0.09, 1.02, [-0.97, 0.86, 0]), ...[-0.62, 0.62].map((x) => box(0.07, 0.07, 1.0, [x, 0.8, 0])));
  for (const x of [-0.62, 0.62]) for (const z of [-0.5, 0.5]) {
    h.add('matte', '#1f1f20', new THREE.TorusGeometry(0.3, 0.02, 7, 30).translate(x, 0.32, z)).add('metal', '#9a9e9e', new THREE.TorusGeometry(0.275, 0.01, 6, 30).translate(x, 0.32, z), new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8).rotateX(Math.PI / 2).translate(x, 0.32, z), ...Array.from({ length: 18 }, (_, i) => rod([x, 0.32, z + (i % 2 ? 0.03 : -0.03)], [x + Math.cos((i / 18) * 6.283) * 0.27, 0.32 + Math.sin((i / 18) * 6.283) * 0.27, z], 0.0018, 4)));
    h.add('metal', '#4b4e50', rod([x, 0.32, z], [x, 0.8, z * 0.86], 0.014));
  }
  h.add('wood', '#8a6a42', ...[-0.4, 0.4].map((z) => rod([0.95, 0.86, z], [1.4, 0.95, z], 0.018))).add('matte', '#8a6a42', rod([1.4, 0.95, -0.42], [1.4, 0.95, 0.42], 0.018));
  const heap = (x: number, z: number, r: number, size: number, colour: string[], long = 1, k = 0) => {
    for (let i = 0; i < 46; i++) { const a = i * 2.399, d = Math.sqrt(i / 46) * r, y = 0.885 + size * 0.7 + (r - d) * 0.42; const g = new THREE.SphereGeometry(size * (0.85 + 0.3 * rnd(i, k)), 7, 5); if (long > 1) g.scale(long, 1, 1).rotateY(rnd(i, k + 1) * 6.28); h.add('gloss', pick(colour, i, k), g.translate(x + Math.cos(a) * d, y, z + Math.sin(a) * d)); }
  };
  heap(-0.72, -0.24, 0.2, 0.036, ['#b8301f', '#c4402a', '#a82a1c'], 1, 1); heap(-0.72, 0.24, 0.2, 0.036, ['#b99a5e', '#a88850', '#c4a76c'], 1.2, 2); heap(-0.24, -0.24, 0.2, 0.034, ['#8d3a55', '#a14c66', '#7a2f49'], 1, 3);
  heap(-0.24, 0.24, 0.2, 0.042, ['#3b2145', '#4a2a55', '#2f1a38'], 1.5, 4); heap(0.24, -0.24, 0.2, 0.026, ['#4e7a2c', '#5f8b38', '#3f6a24'], 2.6, 5); heap(0.24, 0.24, 0.2, 0.03, ['#d0702a', '#c4611f'], 2.4, 6); heap(0.7, -0.22, 0.2, 0.05, ['#dfe0cd', '#e8e6d6', '#cfd6b8'], 1, 7);
  for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 0.17 * Math.sqrt(i / 60); h.add('leaf', pick(['#3f6e28', '#4f8232', '#2f5a20'], i, 8), sheet(2, 3, (u, v) => [0.7 + Math.cos(a) * (r + v * 0.09) + (u - 0.5) * 0.05, 0.9 + 0.12 * (1 - r * 4) + v * 0.05 * Math.sin(v * 3), 0.24 + Math.sin(a) * (r + v * 0.09) + (u - 0.5) * 0.05])); }
  h.add('metal', '#c0a050', rod([0.25, 1.62, 0.36], [0.25, 1.9, 0.36], 0.006), rod([0.02, 1.62, 0.36], [0.48, 1.62, 0.36], 0.008), ...[0.02, 0.48].map((x) => turned([[0, 0], [0.09, 0.01], [0.11, 0.035]], 14, [x, 1.25, 0.36])), ...[0.02, 0.48].flatMap((x) => [0, 1, 2].map((i) => rod([x, 1.62, 0.36], [x + Math.cos(i * 2.09) * 0.105, 1.285, 0.36 + Math.sin(i * 2.09) * 0.105], 0.0015, 3))));
  h.add('matte', '#a08a5a', ...[-0.92, 0.92].flatMap((x) => [-0.48, 0.48].map((z) => rod([x, 0.5, z], [x * 1.02, 2.12 + (z > 0 ? -0.12 : 0), z * 1.05], 0.017))));
  h.add('cloth', '#41668f', sheet(16, 12, (u, v) => { const x = (u - 0.5) * 2.3, z = (v - 0.5) * 1.45; return [x, 2.15 - v * 0.14 - 0.1 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) - 0.09 * Math.max(0, Math.abs(z) - 0.6) * 6 * (0.6 + 0.4 * Math.sin(x * 7)) + 0.03 * noise(u * 5, v * 4, s), z]; }));
};

export const crates = (h: Heap, s: number) => {
  for (let k = 0; k < 4; k++) h.place([(k > 2 ? 0.52 : 0) + 0.02 * rnd(k, s), k > 2 ? 0 : k * 0.27, 0.02 * rnd(k, 4)], 0.12 * (rnd(k, s) - 0.5), () => {
    const c = pick(['#9f2f2a', '#2f5b8c', '#c9912e', '#3a6e49'], k, s);
    for (const [w, d, x, z] of [[0.48, 0.02, 0, 0.17], [0.48, 0.02, 0, -0.17], [0.02, 0.34, 0.23, 0], [0.02, 0.34, -0.23, 0]]) for (const y of [0.03, 0.115, 0.2]) h.add('gloss', c, box(w, 0.055, d, [x, y, z]));
    h.add('gloss', c, box(0.47, 0.012, 0.33, [0, 0.008, 0]));
  });
};
export const waterDrum = (h: Heap, colour = '#27548a') => h.add('gloss', colour, turned([[0.02, 0], [0.27, 0], [0.285, 0.04], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.58], [0.3, 0.6], [0.285, 0.62], [0.28, 0.86], [0.25, 0.9], [0.25, 0.92], [0.23, 0.92], [0.23, 0.86]], 22));
/** Matka on a folding stand: drinking water for passers-by. */
export const waterPots = (h: Heap) => { for (const x of [-0.24, 0.24]) h.add('matte', '#9c4f2d', turned([[0.02, 0.5], [0.13, 0.52], [0.21, 0.66], [0.2, 0.8], [0.1, 0.9], [0.085, 0.94], [0.12, 0.97], [0.11, 0.975], [0.07, 0.94]], 20, [x, 0, 0])).add('metal', '#b9bcb8', turned([[0, 0.985], [0.1, 0.98], [0.12, 0.975]], 14, [x, 0, 0])); h.add('metal', '#4c5052', box(1.0, 0.03, 0.4, [0, 0.49, 0]), ...[-0.46, 0.46].flatMap((x) => [-0.17, 0.17].map((z) => box(0.03, 0.49, 0.03, [x, 0.245, z])))); };
/** Concrete service pole with cross-arms, insulators, a transformer drum and untidy drops. */
export const servicePole = (h: Heap, s: number, drum = false) => {
  h.add('matte', '#a29b8d', rod([0, 0, 0], [0, 7.6, 0], 0.13, 8, 0.085)).add('metal', '#565b5d', box(1.5, 0.08, 0.08, [0, 7.1, 0]), box(1.1, 0.07, 0.07, [0, 6.55, 0]));
  for (const x of [-0.66, -0.22, 0.22, 0.66]) h.add('gloss', '#6b3a28', turned([[0.02, 0], [0.045, 0.02], [0.025, 0.05], [0.045, 0.07], [0.02, 0.11]], 10, [x, 7.14, 0]));
  for (let i = 0; i < 5; i++) h.add('matte', '#1f2123', new THREE.TorusGeometry(0.17 + 0.03 * i, 0.009, 5, 22).rotateX(0.2 * i).translate(0.1, 5.7 + 0.03 * i, 0.12));
  h.add('matte', '#4e5456', box(0.42, 0.6, 0.24, [0, 1.55, 0.2])).add('metal', '#7a7f80', box(0.44, 0.03, 0.27, [0, 1.87, 0.2])).add('matte', '#c5a32c', box(0.16, 0.14, 0.006, [0, 1.62, 0.324]));
  if (drum) h.add('metal', '#6a7476', turned([[0, 0], [0.34, 0], [0.34, 0.82], [0.3, 0.88], [0, 0.9]], 20, [0, 5.1, 0.46]), ...Array.from({ length: 10 }, (_, i) => box(0.02, 0.6, 0.09, [0, 0, 0.38]).rotateY((i / 10) * 6.283).translate(0, 5.5, 0.46)));
  return rnd(s);
};
/** Kerb-side litter: dry neem leaves and paper scraps, thicker against the kerb. */
export const litter = (h: Heap, x: number, dir: 1 | -1, z0: number, z1: number, n: number, s: number, y: number) => {
  for (let i = 0; i < n; i++) {
    const z = z0 + (z1 - z0) * rnd(i, s), d = Math.pow(rnd(i + 1, s + 1), 2.4) * 1.1, paper = rnd(i, s + 5) > 0.93, l = paper ? 0.07 + 0.06 * rnd(i, 2) : 0.035 + 0.035 * rnd(i, 2), a = rnd(i, s + 2) * 6.28, up = 0.2 + rnd(i, 9);
    h.add(paper ? 'matte' : 'leaf', paper ? pick(['#cfc8b6', '#b9b1a0', '#a34c3c'], i, s) : pick(['#8f7a33', '#7a5c2a', '#a08a45', '#66703a'], i, s), sheet(1, 2, (u, v) => { const px = (u - 0.5) * l * (paper ? 0.8 : 0.42), pz = (v - 0.5) * l; return [x + dir * d + px * Math.cos(a) - pz * Math.sin(a), y + 0.006 + 0.012 * up * Math.abs(v - 0.5) * 2, z + px * Math.sin(a) + pz * Math.cos(a)]; }));
  }
};
