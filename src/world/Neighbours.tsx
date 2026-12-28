import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, cable, frontage, Heap, rod, rnd, sheet, turned, type V3 } from '../surat/streetKit';
import { weathered } from './surfaces';

/** Sunlit through haze: the room's own reflections do not reach out here, so daylight comes from the surface itself. */
const daylit = new Map<string, THREE.Material>();
const daylight = (haze: string, power: number) => {
  const key = `${haze}${power}`;
  let m = daylit.get(key);
  if (!m) {
    const w = weathered(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.95, envMapIntensity: 0.25, side: THREE.DoubleSide }), { stain: 0.55, scale: 0.7 }), before = w.onBeforeCompile;
    const tint = { value: new THREE.Color(haze) }, k = { value: power };
    w.onBeforeCompile = (s, r) => {
      before(s, r);
      s.uniforms.uHaze = tint; s.uniforms.uDay = k;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSky;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vSky = normalize( mat3( modelMatrix ) * objectNormal );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vSky; uniform vec3 uHaze; uniform float uDay;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n vec3 up = normalize( vSky ); totalEmissiveRadiance += mix( diffuseColor.rgb, uHaze, 0.16 ) * uDay * ( 0.72 + 0.38 * up.y + 0.14 * up.x );');
    };
    w.customProgramCacheKey = () => 'neighbour-daylight';
    daylit.set(key, w); m = w;
  }
  return m;
};

/** A lived-in block of flats facing +Z: barred windows with sunshades, balconies with doors, washing, pipes, tank. */
const flats = (h: Heap, w: number, floors: number, floorH: number, depth: number, wall: string, s: number) => {
  const H = floors * floorH, bays = Math.round(w / 2.5), bay = w / bays;
  h.add('matte', wall, box(w, H, depth, [0, H / 2, -depth / 2]), box(w + 0.16, 0.1, depth + 0.16, [0, H + 0.62, -depth / 2]));
  h.add('matte', wall, box(w, 0.6, 0.14, [0, H + 0.3, -0.07]));
  for (let f = 0; f < floors; f++) {
    const y = f * floorH;
    h.add('matte', '#cfc5b0', box(w + 0.06, 0.14, 0.09, [0, y + floorH - 0.07, 0.03]));
    if (f) h.add('matte', '#b9ae98', box(w - 0.7, 0.12, 0.95, [0, y - 0.02, 0.46]));
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + bay * (i + 0.5), door = (i + f + s) % 3 === 0, ww = door ? 0.92 : 1.18, wh = door ? 2.1 : 1.25, cy = y + (door ? 1.1 : 1.6), wood = ['#5d4128', '#43566a', '#4f6350'][(i + s) % 3];
      h.add('matte', '#201f1d', box(ww, wh, 0.02, [x, cy, 0.006]));
      h.add('wood', wood, ...[-1, 1].flatMap((k) => [box(0.07, wh + 0.12, 0.09, [x + k * (ww / 2 + 0.03), cy, 0.04]), box(ww + 0.12, 0.07, 0.09, [x, cy + k * (wh / 2 + 0.03), 0.04])]));
      if (door) h.add('wood', wood, box(ww * 0.48, wh, 0.045, [x - ww * 0.26, cy, 0.05], [0, 0.0, 0]), ...[0.5, -0.5].map((k) => box(ww * 0.34, wh * 0.36, 0.02, [x - ww * 0.26, cy + k * wh * 0.46, 0.08])));
      else {
        // Panes catching the sky, one side open on a curtain, iron bars across.
        const open = rnd(i, f + s) > 0.45;
        h.add('gloss', open ? '#6f8290' : '#8fa1ab', box(ww * 0.46, wh - 0.06, 0.012, [x + ww * 0.25, cy, 0.03]));
        h.add('cloth', ['#b9835a', '#9fae9a', '#c9bd9c', '#8c5650'][(i * 3 + f + s) % 4], sheet(12, 4, (u, v) => [x - ww * 0.48 + u * ww * (open ? 0.3 : 0.46), cy + wh / 2 - v * (wh - 0.05), 0.026 + 0.012 * Math.sin(u * 24)]));
        h.add('metal', '#3a3c3d', ...Array.from({ length: 9 }, (_, k) => box(0.013, wh, 0.013, [x - ww / 2 + ((k + 0.5) * ww) / 9, cy, 0.075])), box(ww, 0.016, 0.014, [x, cy, 0.075]));
        h.add('matte', '#c4b99f', box(ww + 0.5, 0.07, 0.5, [x, cy + wh / 2 + 0.17, 0.25], [0.1, 0, 0]), box(ww + 0.24, 0.06, 0.16, [x, cy - wh / 2 - 0.09, 0.08]));
      }
    }
  }
  frontage(h, w, floors, floorH, s);
  h.place([-w * 0.24, H + 0.67, -depth * 0.5], 0, () => {
    h.add('matte', '#a99f8c', box(1.5, 0.5, 1.5, [0, 0.2, 0])).add('gloss', '#23272a', turned([[0.02, 0.45], [0.62, 0.45], [0.64, 0.5], [0.62, 0.8], [0.65, 0.84], [0.62, 0.88], [0.62, 1.25], [0.3, 1.45], [0.28, 1.52], [0.02, 1.54]], 26));
  });
  h.add('matte', wall, box(1.9, 2.3, 1.9, [w * 0.27, H + 1.7, -depth * 0.55])).add('matte', '#c4b99f', box(2.3, 0.12, 2.3, [w * 0.27, H + 2.9, -depth * 0.55]));
};

/** The street as seen from an upper room: two blocks of flats, a lower house between them, wires across. */
export const Neighbours: React.FC<{ haze: string; power?: number }> = ({ haze, power = 1 }) => {
  const meshes = useMemo(() => {
    const h = new Heap();
    h.place([-5.6, -4.6, -14.6], 0.04, () => flats(h, 8.2, 3, 3.05, 5, '#cdb78f', 3));
    h.place([5.6, -5.2, -18.6], -0.05, () => flats(h, 8.4, 4, 3.05, 5, '#b9a99a', 8));
    h.place([-0.6, -5.2, -27], 0, () => flats(h, 7.6, 3, 3, 5, '#c39d7b', 14));
    h.place([14.5, -5.2, -25], -0.1, () => flats(h, 9, 5, 3, 5, '#a9b0a6', 21)); h.place([-15.5, -5.2, -25], 0.1, () => flats(h, 9, 4, 3, 5, '#c7c0ac', 27));
    const post: V3 = [1.5, -5.2, -12.4];
    h.add('matte', '#8f8b82', rod(post, [post[0], 2.7, post[2]], 0.12, 12)).add('metal', '#565a5b', box(1.4, 0.08, 0.08, [post[0], 2.35, post[2]]), box(1.1, 0.08, 0.08, [post[0], 1.95, post[2]]));
    for (let i = 0; i < 5; i++) { const x = post[0] - 0.6 + i * 0.3, y = i % 2 ? 2.02 : 2.42; h.add('matte', '#232527', cable([-16, y + 0.5, post[2] - 0.6], [x, y, post[2]], 0.5, 0.011, 26), cable([x, y, post[2]], [17, y + 0.4, post[2] - 0.8], 0.55, 0.011, 26)); }
    return Object.values(h.build());
  }, []);
  const m = daylight(haze, power);
  return <group>{meshes.map((g, i) => <mesh key={i} geometry={g} material={m} />)}</group>;
};
