import React, { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { SignLocale } from '../../lifeInMotion/signage';
import { surface, weathered } from '../../world/surfaces';
import { box, Heap, pot, rod, sheet, turned, type V3 } from '../streetKit';
import { HeapView } from '../StreetLife';
import { hashFloat01 } from './deterministicRng';
import { merged } from './groundMesh';
import { makeSignQuad, signAtlas, type SignOverrides } from './signSheet';
import { buildOpenings, OPENING, type OpeningRecord } from './openings';
import { FACING_YAW, PLINTH_Y, type Plot, type WallPreset } from './worldLayout';

export const WALL_COLOUR: Record<WallPreset, string> = { 'plaster-sage': '#a3ab97', 'plaster-sandstone': '#c49d86', 'plaster-cream': '#d3c6a9', 'plaster-ochre': '#c79f63', 'raw-concrete': '#a9a294' };
const FRAMES = ['#342c24', '#4a3423', '#3c4a48', '#5a5d5c', '#6b4a30'];
const CURTAINS = ['#8a5a4a', '#5d7470', '#b59c6c', '#75607a', '#9a8f7a', '#5a6a86', '#a56a58'];
const CLOTHS = ['#8f3a34', '#c9b98c', '#3f5f7a', '#d8d3c4', '#7a8f6a', '#a3603a', '#5a4a6a', '#b8c4cf'];
const AWNINGS: Array<[string, string]> = [['#a4483a', '#e4d6b8'], ['#34597d', '#dfd8c4'], ['#3d6b52', '#e2d9bf'], ['#8a5a34', '#d9c9a4'], ['#7d3440', '#e4d6b8']];
const SHUTTERS = ['#7f8a8c', '#5f7480', '#8a7a5c', '#6f7f6c', '#8d8f8c'];

/** Repeated railings, air-conditioners and tanks: one shape, many places. */
export type FacadePart = 'rail' | 'cage' | 'ac' | 'tank' | 'solar';
export interface FacadeInstanceRecord { part: FacadePart; matrix: THREE.Matrix4; colour: string }

export interface FacadeSet { solid: Heap; walls: THREE.BufferGeometry[]; openings: OpeningRecord[]; parts: FacadeInstanceRecord[]; signs: THREE.BufferGeometry[]; /** What rain and time leave on the walls. */ stains: THREE.BufferGeometry[] }
export const newFacadeSet = (): FacadeSet => ({ solid: new Heap(), walls: [], openings: [], parts: [], signs: [], stains: [] });

export const wallBox = (w: number, h: number, d: number, p: V3, colour: string, seed: number) => {
  const g = box(w, h, d, p), at = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute, c = new THREE.Color(colour), col = new Float32Array(at.count * 3), shift = hashFloat01(seed, 5) * 3;
  for (let i = 0; i < at.count; i++) { uv.setXY(i, ((Math.abs(n.getX(i)) > 0.5 ? at.getZ(i) : at.getX(i)) + shift) / 2.6, ((Math.abs(n.getY(i)) > 0.5 ? at.getZ(i) : at.getY(i)) + shift) / 2.6); c.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};

/** Writes one building into the set. Local frame: the front wall is at z = 0 and looks along +Z. */
export const addFacade = (set: FacadeSet, plot: Plot, o: { /** Ground floor is a separate detailed model. */ openGround?: boolean; /** Across the street from the lens or further: small plants are drawn simply. */ far?: boolean; back?: boolean; sides?: Array<-1 | 1>; plainFront?: boolean; shutters?: boolean } = {}) => {
  const { solid: h, walls, openings, parts, signs, stains } = set, { width: w, depth, floors, floorH, seed: s, bays } = plot, yaw = FACING_YAW[plot.face], H = floors * floorH, r = (i: number, k = 0) => hashFloat01(s * 31 + i, 400 + k);
  const base = new THREE.Matrix4().makeRotationY(yaw).setPosition(plot.x, PLINTH_Y, plot.z), local = new THREE.Matrix4(), wall = `#${new THREE.Color(WALL_COLOUR[plot.wall]).multiply(new THREE.Color(plot.tint)).getHexString()}`;
  const trim = `#${new THREE.Color(wall).lerp(new THREE.Color('#ddd4c2'), 0.45).getHexString()}`, dark = `#${new THREE.Color(wall).multiplyScalar(0.62).getHexString()}`, frame = FRAMES[Math.floor(r(1) * FRAMES.length)];
  const put = (p: V3, ry: number, size: V3 = [1, 1, 1]) => base.clone().multiply(local.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0, 'YXZ')), new THREE.Vector3(...size)));
  const open = (kind: OpeningRecord['kind'], p: V3, ow: number, oh: number, i: number, colour: string, ry = 0) => openings.push({ kind, matrix: put(p, ry, [ow, oh, 1]), seed: Math.floor(r(i, 7) * 997), lit: r(i, 8), colour });
  const part = (p: FacadePart, at: V3, size: V3, colour: string, ry = 0) => parts.push({ part: p, matrix: put(at, ry, size), colour });
  const solidWall = (...a: Parameters<typeof wallBox>) => walls.push(wallBox(...a).applyMatrix4(base));

  /** A stain hanging from `top`; `depthOut` keeps it clear of the plaster. */
  const stain = (kind: Stain, x: number, top: number, sw: number, sh: number, i: number) => {
    const g = new THREE.PlaneGeometry(sw, sh), uv = g.getAttribute('uv') as THREE.BufferAttribute, look = new Float32Array(4 * 4);
    for (let k = 0; k < 4; k++) look.set([STAINS.indexOf(kind), r(i, 60) * 50, sw, sh], k * 4);
    g.setAttribute('look', new THREE.BufferAttribute(look, 4)); uv.needsUpdate = true;
    stains.push(g.translate(x, top - sh / 2, 0.006).applyMatrix4(base));
  };

  const low = o.openGround ? floorH : 0;
  solidWall(w, H - low + (low ? 0 : 0.35), depth, [0, (H + low) / 2 - (low ? 0 : 0.175), -depth / 2], wall, s);
  if (low) solidWall(w, floorH + 0.35, depth - 2.3, [0, floorH / 2 - 0.175, -2.3 - (depth - 2.3) / 2], dark, s + 1);

  h.place([plot.x, PLINTH_Y, plot.z], yaw, () => {
    const window = (x: number, y: number, ww: number, wh: number, i: number, k: { hood?: boolean; shut?: boolean; back?: number } = {}) => {
      // `back` turns the window round to the rear wall.
      const z = k.back ? -k.back : 0, f = k.back ? -1 : 1, louvre = r(i, 20) > 0.88;
      open(louvre ? OPENING.louvre : OPENING.window, [x, y, z + 0.015 * f], ww, wh, i, louvre ? frame : CURTAINS[Math.floor(r(i, 9) * CURTAINS.length)], k.back ? Math.PI : 0);
      h.add('matte', frame, box(ww + 0.06, 0.06, 0.09, [x, y + wh / 2, z + 0.045 * f]), box(0.06, wh, 0.09, [x - ww / 2, y, z + 0.045 * f]), box(0.06, wh, 0.09, [x + ww / 2, y, z + 0.045 * f]), box(0.035, wh, 0.05, [x, y, z + 0.035 * f]));
      h.add('matte', trim, box(ww + 0.22, 0.07, 0.17, [x, y - wh / 2 - 0.03, z + 0.085 * f]));
      if (!k.back && r(i, 61) > 0.52) stain('runoff', x, y - wh / 2 - 0.06, ww + 0.3, 0.7 + 0.8 * r(i, 62), i);
      if (!k.back && r(i, 63) > 0.86) stain('crack', x + (r(i, 64) - 0.5) * ww, y - wh / 2 - 0.05, 0.7, 0.9, i);
      if (k.hood) h.add('matte', trim, box(ww + 0.4, 0.075, 0.5, [x, y + wh / 2 + 0.14, z + 0.25 * f]));
      if (k.shut) for (const e of [-1, 1]) h.add('wood', '#6a4a32', box(ww * 0.46, wh, 0.035, [0, 0, 0]).rotateY(e * -0.42).translate(x + e * (ww * 0.72), y, z + 0.13 * f));
    };
    if (!o.plainFront) for (let f = 1; f < floors; f++) {
      const y = f * floorH, continuous = r(f, 12) > 0.45, bw = (w - 0.5) / bays;
      h.add('matte', trim, box(w + 0.1, 0.15, 0.14, [0, y, 0.05]));
      if (plot.balcony !== 'none' && continuous) balcony(0, y, w - 0.8, f);
      for (let b = 0; b < bays; b++) {
        const x = -w / 2 + 0.25 + bw * (b + 0.5), i = f * 40 + b, door = plot.balcony !== 'none' && (continuous ? b % 2 === f % 2 : r(i, 13) > 0.62);
        if (door) {
          window(x, y + 1.16, Math.min(1.15, bw * 0.5), 2.16, i, { hood: false });
          if (!continuous) balcony(x, y, Math.min(bw - 0.25, 2.5), i);
        } else window(x, y + 1.62, Math.min(1.45, bw * 0.55), 1.42, i, { hood: true, shut: o.shutters && b % 2 === 0 && bw > 2.7 });
        if (r(i, 15) > 0.74) {
          part('ac', [x + bw * 0.4, y + (door ? 2.42 : 0.48), 0.22], [1, 1, 1], '#d6d4cb');
          stain('algae', x + bw * 0.4 - 0.3, y + (door ? 2.1 : 0.2), 0.18, 2.1, i + 9); for (const e of [-0.36, 0.36]) stain('rust', x + bw * 0.4 + e, y + (door ? 2.12 : 0.18), 0.07, 0.42, i + 11 + e);
          h.add('matte', '#c4c0b4', rod([x + bw * 0.4 - 0.3, y + 0.4, 0.05], [x + bw * 0.4 - 0.3, Math.max(0.4, y - floorH * 0.8), 0.05], 0.018, 5));
        }
      }
    }
    function balcony(x: number, y: number, bw: number, i: number) {
      const d = 0.92;
      h.add('matte', trim, box(bw, 0.13, d, [x, y - 0.005, d / 2]));
      if (plot.balcony === 'glass') h.add('gloss', '#5f7a78', box(bw - 0.06, 0.78, 0.014, [x, y + 0.5, d - 0.05]), box(0.014, 0.78, d - 0.1, [x - bw / 2 + 0.04, y + 0.5, d / 2]), box(0.014, 0.78, d - 0.1, [x + bw / 2 - 0.04, y + 0.5, d / 2])).add('metal', '#b9bdbd', rod([x - bw / 2 + 0.03, y + 0.93, d - 0.05], [x + bw / 2 - 0.03, y + 0.93, d - 0.05], 0.022, 6));
      else {
        const caged = plot.balcony === 'cage' && r(i, 16) > 0.35, kind: FacadePart = caged ? 'cage' : 'rail', height = caged ? floorH - 0.2 : 1, paint = ['#33383a', '#4a3a30', '#3f5550', '#8c8f8c'][Math.floor(r(2) * 4)], n = Math.max(1, Math.round(bw / 1.1));
        for (let k = 0; k < n; k++) part(kind, [x - bw / 2 + (bw / n) * (k + 0.5), y + 0.06, d - 0.04], [bw / n, height, 1], paint);
        for (const e of [-1, 1]) part(kind, [x + e * (bw / 2 - 0.02), y + 0.06, d / 2], [d - 0.06, height, 1], paint, Math.PI / 2);
      }
      if (r(i, 17) > 0.52) for (let k = 0; k < 4; k++) { // Washing over the rail.
        const cw = 0.4 + 0.35 * r(i + k, 18), len = 0.5 + 0.45 * r(i + k, 19), x0 = x - bw / 2 + 0.5 + ((bw - 1.4) * k) / 4;
        h.add('cloth', CLOTHS[Math.floor(r(i + k, 21) * CLOTHS.length)], sheet(4, 4, (u, v) => { const over = v < 0.25; return [x0 + (u - 0.5) * cw, y + 1.07 - (over ? (0.25 - v) * len * 0.9 : (v - 0.25) * len * 1.3), d - 0.04 + (over ? -0.04 : 0.035) + 0.016 * Math.sin(u * 13 + k * 2) * Math.min(1, v * 2)]; }));
      }
      if (r(i, 22) > 0.55) pot(h, [x + (r(i, 23) - 0.5) * (bw - 0.8), y + 0.07, d - 0.24], i + s, 0.9, o.far);
    }
    if (o.back) for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) if (r(f * 9 + b, 30) > 0.24) window(-w / 2 + 0.25 + ((w - 0.5) / bays) * (b + 0.5), f * floorH + 1.65, 1.05, 1.25, 700 + f * 40 + b, { hood: true, back: depth });
    for (const e of o.sides ?? []) for (let f = 0; f < floors; f++) for (const q of [0.3, 0.7]) if (r(f * 5 + q * 10, 31 + e) > 0.3) {
      open(OPENING.window, [e * (w / 2 + 0.012), f * floorH + 1.65, -depth * q], 1.0, 1.2, 900 + f * 8 + q * 10, CURTAINS[Math.floor(r(f, 32) * 7)], (e * Math.PI) / 2);
      const X = e * (w / 2 + 0.03), y = f * floorH + 1.65, z = -depth * q;
      h.add('matte', frame, box(0.08, 0.06, 1.08, [X, y + 0.6, z]), box(0.08, 1.2, 0.055, [X, y, z - 0.5]), box(0.08, 1.2, 0.055, [X, y, z + 0.5]), box(0.05, 1.2, 0.03, [X, y, z])).add('matte', trim, box(0.42, 0.07, 1.3, [e * (w / 2 + 0.2), y + 0.74, z]), box(0.14, 0.06, 1.16, [e * (w / 2 + 0.06), y - 0.64, z]));
    }

    // Ground floor.
    if (!o.openGround && !o.plainFront) {
      if (plot.shops) {
        const n = plot.shops.length, bw = (w - 0.3) / n;
        for (let i = 0; i <= n; i++) h.add('matte', dark, box(0.3, floorH - 0.3, 0.2, [-w / 2 + 0.15 + bw * i, (floorH - 0.3) / 2, 0.08]));
        h.add('matte', trim, box(w + 0.02, 0.2, 0.34, [0, floorH - 0.32, 0.12]), box(w, 0.16, 0.5, [0, 0.02, 0.2]));
        plot.shops.forEach((kind, i) => {
          const x = -w / 2 + 0.15 + bw * (i + 0.5), ow = bw - 0.32, shut = r(i, 40) > 0.76, tall = floorH - 0.98;
          open(shut ? OPENING.shutter : OPENING.shop, [x, 0.1 + tall / 2, 0.02], ow, tall, 300 + i, shut ? SHUTTERS[Math.floor(r(i, 41) * 5)] : CURTAINS[Math.floor(r(i, 42) * 7)]);
          h.add('metal', '#4a4640', box(ow, 0.6, 0.09, [x, floorH - 0.6, 0.2]));
          signs.push(makeSignQuad(kind, ow - 0.05, 0.56).translate(x, floorH - 0.6, 0.251).applyMatrix4(base));
          if (!shut && r(i, 43) > 0.4) {
            const [a, b] = AWNINGS[Math.floor(r(i, 44) * AWNINGS.length)], m = 9, reach = 1.25;
            for (let k = 0; k < m; k++) h.add('cloth', k % 2 ? b : a, sheet(1, 3, (u, v) => { const q = Math.min(1, v / 0.86); return [x - ow / 2 + (ow * (k + u)) / m, floorH - 0.95 - q * 0.5 - (v > 0.86 ? (v - 0.86) * 1.3 : 0) - 0.05 * Math.sin(q * Math.PI), 0.24 + q * reach]; }));
            for (const e of [-1, 1]) h.add('metal', '#5b5f60', rod([x + e * (ow / 2 - 0.05), floorH - 1.7, 0.18], [x + e * (ow / 2 - 0.05), floorH - 1.46, 0.24 + reach], 0.014, 5));
          }
          // Goods put out on the step.
          if (!shut) for (let k = 0; k < 4; k++) h.add(k % 2 ? 'gloss' : 'matte', ['#7a5a3c', '#3f6a52', '#a4552f', '#44607c', '#8a8172'][Math.floor(r(i * 4 + k, 45) * 5)], box(0.36, 0.28 + 0.3 * r(i + k, 46), 0.34, [x - ow * 0.36 + k * ow * 0.1, 0.1 + 0.17, 0.4], [0, 0.2 * (r(k, 47) - 0.5), 0]));
        });
      } else {
        const dx = (r(0, 50) - 0.5) * w * 0.3;
        h.add('wood', '#5b3a24', box(1.15, 2.2, 0.08, [dx, 1.12, 0.03])).add('matte', frame, box(1.35, 0.1, 0.13, [dx, 2.27, 0.05]), box(0.09, 2.25, 0.13, [dx - 0.63, 1.12, 0.05]), box(0.09, 2.25, 0.13, [dx + 0.63, 1.12, 0.05])).add('metal', '#a98c4a', box(0.03, 0.16, 0.05, [dx + 0.4, 1.1, 0.1]));
        for (const e of [-1, 1]) window(dx + e * w * 0.29, 1.6, 1.2, 1.35, 500 + e, { hood: true });
        stain('damp', 0, 1.25, w, 0.7, 3);
        h.add('matte', trim, box(w * 0.9, 0.42, 0.72, [0, -0.02, 0.36]), box(1.5, 0.2, 0.34, [dx, -0.1, 0.86]));
      }
      h.add('matte', dark, box(w + 0.03, 0.75, 0.05, [0, 0.2, 0.01]));
    }
    // Rain pipes, parapet and what stands on the roof.
    for (const e of [-1, 1]) h.add('matte', e < 0 ? '#8c8f8b' : '#a59d8c', rod([e * (w / 2 - 0.16), 0.24, 0.1], [e * (w / 2 - 0.16), H, 0.1], 0.05, 7), rod([e * (w / 2 - 0.16), 0.27, 0.1], [e * (w / 2 - 0.16), 0.14, 0.24], 0.05, 7), ...(o.far ? [] : Array.from({ length: Math.floor(H / 1.8) }, (_, q) => box(0.15, 0.035, 0.12, [e * (w / 2 - 0.16), 1.2 + q * 1.8, 0.055]))));
    // Spouts that carry rain off the roof.
    for (let q = 2.5; q < w - 1; q += 5.2) { h.add('matte', '#8c8f8b', rod([-w / 2 + q, H + 0.06, 0.02], [-w / 2 + q, H + 0.02, 0.29], 0.045, 7)); stain('runoff', -w / 2 + q, H - 0.02, 0.36, 1.7, 80 + q); }
    h.add('matte', trim, box(w + 0.16, 0.95, 0.14, [0, H + 0.42, 0]), box(w + 0.16, 0.95, 0.14, [0, H + 0.42, -depth]), box(0.14, 0.95, depth, [w / 2, H + 0.42, -depth / 2]), box(0.14, 0.95, depth, [-w / 2, H + 0.42, -depth / 2]), box(w + 0.3, 0.1, 0.26, [0, H + 0.92, 0.02]));
    const bx = (r(3) - 0.5) * (w - 4), tx = bx > 0 ? -w * 0.28 : w * 0.28;
    solidWall(2.7, 2.3, 2.8, [bx, H + 1.15, -depth * 0.62], trim, s + 2);
    h.add('matte', trim, box(3, 0.12, 3.1, [bx, H + 2.36, -depth * 0.62])).add('wood', '#5f4632', box(0.85, 1.9, 0.05, [bx, H + 0.96, -depth * 0.62 + 1.42]));
    for (let k = 0; k < (r(4) > 0.5 ? 2 : 1); k++) part('tank', [tx + k * 1.35 * Math.sign(-tx), H, -depth * 0.36], [1, 1, 1], ['#26292b', '#26292b', '#5d7d94', '#c4c1b6'][Math.floor(r(5, k) * 4)]);
    if (r(7) > 0.62) part('solar', [bx + (tx > 0 ? -1 : 1) * 0.2, H, -depth * 0.2], [1, 1, 1], '#ffffff', SOUTH - yaw);
    if (r(6) > 0.4) h.add('metal', '#8c9092', rod([tx, H, -1.1], [tx, H + 1.45, -1.1], 0.022, 5)).add('matte', '#b7b9b5', turned([[0, 0], [0.2, 0.03], [0.38, 0.11], [0.385, 0.118], [0.2, 0.04], [0, 0.012]], 14).rotateX(1).rotateY(SOUTH - yaw + (r(8) - 0.5) * 0.28).translate(tx, H + 1.5, -1.05));
  });
};

/** An upright bar as two crossed strips: seen from the street it cannot be told from a square one, at a third of the triangles. */
const bar = (x: number, y: number, h: number, w: number) => [0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(w, h).rotateY(a + Math.PI / 4).translate(x, y, 0));
const PARTS: Record<FacadePart, () => THREE.BufferGeometry> = {
  // Panels are one metre wide and high, standing on y = 0.
  rail: () => merged([box(1, 0.035, 0.035, [0, 0.98, 0]), box(1, 0.02, 0.02, [0, 0.08, 0]), ...Array.from({ length: 8 }, (_, i) => bar(-0.4375 + i * 0.125, 0.53, 0.9, 0.018)).flat()]),
  cage: () => merged([...[0.01, 0.34, 0.66, 0.99].map((y) => box(1, 0.01, 0.022, [0, y, 0])), ...Array.from({ length: 9 }, (_, i) => bar(-0.444 + i * 0.111, 0.5, 1, 0.017)).flat()]),
  ac: () => merged([box(0.84, 0.58, 0.3), box(0.86, 0.03, 0.34, [0, -0.32, 0.02]), new THREE.TorusGeometry(0.21, 0.012, 3, 14).translate(-0.12, 0, 0.152), new THREE.TorusGeometry(0.12, 0.008, 3, 10).translate(-0.12, 0, 0.152), box(0.44, 0.012, 0.012, [-0.12, 0, 0.152]), box(0.012, 0.44, 0.012, [-0.12, 0, 0.152])]),
  tank: () => merged([turned([[0, 0.55], [0.58, 0.55], [0.6, 0.6], [0.58, 0.72], [0.6, 0.92], [0.58, 1.12], [0.6, 1.32], [0.56, 1.5], [0.22, 1.66], [0.2, 1.74], [0, 1.75]], 11), ...[-0.4, 0.4].flatMap((a) => [-0.4, 0.4].map((b) => box(0.12, 0.56, 0.12, [a, 0.28, b]))), box(1.15, 0.08, 1.15, [0, 0.52, 0])].map((g) => { const x = g.toNonIndexed(); return x; })),
  // Glass tubes tilted 21 degrees to the noon sun of Surat, steel drum along the top edge.
  solar: () => merged([...Array.from({ length: 12 }, (_, i) => new THREE.CylinderGeometry(0.024, 0.024, 1.5, 6).rotateX(Math.PI / 2 + 0.37).translate(-0.72 + i * 0.13, 0.75, 0)), new THREE.CylinderGeometry(0.2, 0.2, 1.8, 14).rotateZ(Math.PI / 2).translate(0, 1.18, -0.76), box(1.7, 0.03, 0.03, [0, 0.5, 0.66]), ...[-0.8, 0.8].flatMap((x) => [box(0.03, 0.5, 0.03, [x, 0.25, 0.66]), box(0.03, 1.05, 0.03, [x, 0.52, -0.76])])].map((g) => (g.getIndex() ? g.toNonIndexed() : g))),
};
const partGeometry = new Map<FacadePart, THREE.BufferGeometry>();
const shape = (p: FacadePart) => { let g = partGeometry.get(p); if (!g) { g = PARTS[p](); partGeometry.set(p, g); } return g; };

type Stain = 'runoff' | 'algae' | 'rust' | 'crack' | 'damp';
const STAINS: Stain[] = ['runoff', 'algae', 'rust', 'crack', 'damp'];
/** Soot under sills, algae below air-conditioner hoses, rust from bolts, hairline cracks, damp above the plinth. */
const stainMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 look; varying vec4 vLook; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLook = look; vAt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLook; varying vec2 vAt;
      float qh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float qn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( qh( i ), qh( i + vec2( 1, 0 ) ), f.x ), mix( qh( i + vec2( 0, 1 ) ), qh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
      .replace('#include <color_fragment>', `
        { float kind = floor( vLook.x + 0.5 ), seed = vLook.y; vec2 at = vAt * vLook.zw; float side = smoothstep( 0.0, 0.16, vAt.x ) * smoothstep( 1.0, 0.84, vAt.x ), a = 0.0; vec3 c = vec3( 0.075, 0.066, 0.052 );
          float runs = qn( vec2( at.x * 13.0 + seed, at.y * 0.8 ) ) * 0.6 + qn( vec2( at.x * 37.0 + seed, at.y * 1.4 ) ) * 0.4;
          if ( kind < 0.5 ) a = smoothstep( 0.3, 0.75, runs ) * pow( vAt.y, 1.3 ) * side * 0.55;
          else if ( kind < 1.5 ) { a = ( 0.35 + 0.65 * runs ) * side * smoothstep( 0.0, 0.5, vAt.y ) * 0.6; c = vec3( 0.045, 0.062, 0.03 ); }
          else if ( kind < 2.5 ) { a = smoothstep( 0.5, 0.1, abs( vAt.x - 0.5 ) + 0.35 * ( 1.0 - vAt.y ) * qn( vec2( at.y * 9.0, seed ) ) ) * vAt.y * 0.7; c = vec3( 0.21, 0.075, 0.025 ); }
          else if ( kind < 3.5 ) { float bend = 0.5 + 0.3 * ( qn( vec2( at.y * 3.0, seed ) ) - 0.5 ) + 0.16 * ( qn( vec2( at.y * 14.0, seed + 3.0 ) ) - 0.5 ) + 0.25 * ( vAt.y - 0.5 ), off = abs( vAt.x - bend ) * vLook.z, px = fwidth( off );
            a = ( 1.0 - smoothstep( 0.0012, 0.0012 + px, off ) ) * min( 1.0, 0.0035 / px ) * smoothstep( 0.0, 0.2, vAt.y ) * smoothstep( 1.0, 0.9, vAt.y ) * 0.85; c = vec3( 0.05 ); }
          else { a = smoothstep( 0.05, 0.9, 1.0 - vAt.y + 0.5 * ( qn( vec2( at.x * 1.6, seed ) ) - 0.5 ) ) * ( 0.6 + 0.4 * qn( at * 5.0 ) ) * smoothstep( 1.0, 0.8, vAt.y ) * 0.4; c = vec3( 0.1, 0.095, 0.075 ); }
          diffuseColor = vec4( c, a ); }`);
  };
  m.customProgramCacheKey = () => 'wall-stains';
  return m;
};
/** Dishes and solar heaters all look to the southern sky, which is +Z here. */
const SOUTH = 0;

const useFacadeMaterials = (locale: SignLocale, shops?: SignOverrides) => useMemo(() => ({
  stains: stainMaterial(),
  solar: new THREE.MeshPhysicalMaterial({ color: '#23262f', metalness: 0.35, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
  wall: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...surface('plaster', [1, 1], 1.3) }), { stain: 0.62, scale: 0.42 }),
  rail: weathered(new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.55, side: THREE.DoubleSide }), { stain: 0.6, scale: 2 }),
  plastic: weathered(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { stain: 0.6, scale: 1.6 }),
  sign: weathered(new THREE.MeshStandardMaterial({ map: signAtlas(locale, shops), roughness: 0.62 }), { stain: 0.35, scale: 1.2 }),
}), [locale, shops]);

/** Draws a finished set: walls, solid details, windows with rooms behind them, railings and shop boards. */
export const FacadeView: React.FC<{ name: string; set: FacadeSet; locale: SignLocale; shops?: SignOverrides }> = ({ name, set, locale, shops }) => {
  const mats = useFacadeMaterials(locale, shops);
  const built = useMemo(() => {
    const parts = (Object.keys(PARTS) as FacadePart[]).flatMap((p) => {
      const list = set.parts.filter((x) => x.part === p);
      if (!list.length) return [];
      const m = new THREE.InstancedMesh(shape(p), p === 'rail' || p === 'cage' ? mats.rail : p === 'solar' ? mats.solar : mats.plastic, list.length), c = new THREE.Color();
      list.forEach((x, i) => { m.setMatrixAt(i, x.matrix); m.setColorAt(i, c.set(x.colour)); });
      m.castShadow = m.receiveShadow = true;
      m.computeBoundingSphere();
      return [m];
    });
    return { walls: merged(set.walls), solid: set.solid.build(), openings: set.openings.length ? buildOpenings(set.openings) : null, signs: set.signs.length ? merged(set.signs) : null, stains: set.stains.length ? merged(set.stains) : null, parts };
  }, [set, mats]);
  useLayoutEffect(() => () => { built.parts.forEach((p) => p.dispose()); built.openings?.dispose(); }, [built]);
  return (
    <group name={name}>
      <mesh geometry={built.walls} material={mats.wall} castShadow receiveShadow />
      <HeapView meshes={built.solid} />
      {built.openings && <primitive object={built.openings} />}
      {built.stains && <mesh geometry={built.stains} material={mats.stains} receiveShadow />}
      {built.signs && <mesh geometry={built.signs} material={mats.sign} receiveShadow />}
      {built.parts.map((p, i) => <primitive key={i} object={p} />)}
    </group>
  );
};
