import React, { useContext, useMemo } from 'react';
import * as THREE from 'three';
import type { SignLocale } from '../../lifeInMotion/signage';
import { AgedMaterial } from '../../world/AgedMaterial';
import { box, pot, rod, turned, type ShopSpec } from '../streetKit';
import { ShopRow } from '../StreetLife';
import { getSuratPBR } from '../suratTextures';
import { hashFloat01 } from './deterministicRng';
import { addFacade, FacadeView, newFacadeSet, WALL_COLOUR, type FacadeSet } from './facadeKit';
import { SIGNS, signTexture } from './localizedSignage';
import { OPENING } from './openings';
import { SignBoards } from './signBoards';
import { FACING_YAW, HERO_PLOTS, KIOSKS, PLINTH_Y, PLOTS, SHOP_DEPTH, type Plot } from './worldLayout';
import type { SuratWorldConfig } from './worldConfig';

/** What the detailed shops near the camera sell. Neighbouring shops never repeat. */
export const HERO_SHOPS: Record<string, ShopSpec[]> = {
  TapiChaiArcade: [{ kind: 'chai' }, { kind: 'cloth', shutter: 0.42 }],
  WestModern: [{ kind: 'kirana', awning: ['#3d6b52', '#e2d9bf'] }, { kind: 'books' }],
  EastBoutique: [{ kind: 'sweets', awning: ['#b0752e', '#ecdfc0'] }, { kind: 'medical' }, { kind: 'hardware' }],
  EastResidence: [{ kind: 'cloth', awning: ['#34597d', '#dfd8c4'] }, { kind: 'footwear' }, { kind: 'tailor', shutter: 1 }],
};
const hero = (id: string) => HERO_PLOTS.find((p) => p.id === id)!;

/** Carved teak, louvred shutters and a tiled eave on the old Sheth house. */
const heritageDetail = (set: FacadeSet, p: Plot) => {
  const h = set.solid, H = p.floors * p.floorH, w = p.width, cream = '#cdc0a6', teak = '#6b4527';
  const base = new THREE.Matrix4().makeRotationY(FACING_YAW[p.face]).setPosition(p.x, PLINTH_Y, p.z);
  const pane = (x: number, y: number, ww: number, wh: number, i: number) => set.openings.push({ kind: OPENING.window, matrix: base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.015).scale(new THREE.Vector3(ww, wh, 1))), seed: 60 + i * 13, lit: hashFloat01(i, 77), colour: ['#8a5a4a', '#b59c6c', '#5d7470'][i % 3] });
  h.place([p.x, PLINTH_Y, p.z], FACING_YAW[p.face], () => {
    const window = (x: number, y: number, ww: number, wh: number, i: number, shut: boolean, hood = true) => {
      pane(x, y, ww, wh, i);
      h.add('wood', teak, box(ww + 0.18, 0.1, 0.13, [x, y + wh / 2 + 0.03, 0.065]), box(0.09, wh, 0.13, [x - ww / 2, y, 0.065]), box(0.09, wh, 0.13, [x + ww / 2, y, 0.065]), box(0.05, wh, 0.07, [x, y, 0.045]), box(ww, 0.045, 0.06, [x, y + wh * 0.22, 0.045]));
      for (let k = 0; k < 5; k++) h.add('metal', '#2c2e2f', box(0.014, wh * 0.7, 0.014, [x - ww / 2 + ((k + 1) * ww) / 6, y - wh * 0.14, 0.085]));
      h.add('matte', cream, box(ww + 0.34, 0.1, 0.22, [x, y - wh / 2 - 0.05, 0.11]), ...[-0.4, 0.4].map((q) => box(0.12, 0.14, 0.14, [x + q * ww, y - wh / 2 - 0.16, 0.07])));
      if (hood) h.add('matte', cream, box(ww + 0.5, 0.085, 0.5, [x, y + wh / 2 + 0.2, 0.25]), box(ww + 0.36, 0.06, 0.36, [x, y + wh / 2 + 0.13, 0.18]));
      if (shut) for (const e of [-1, 1]) for (let k = 0; k < 14; k++) h.add('wood', k % 13 ? '#5a6f64' : '#4c5f55', box(ww * 0.46, wh / 15.5, 0.03, [0, 0, 0], [k % 13 ? 0.5 : 0, 0, 0]).rotateY(e * -0.42).translate(x + e * ww * 0.74, y - wh / 2 + ((k + 0.5) * wh) / 14, 0.14));
    };
    // Brick plinth, moulded cornices with dentils, pilasters.
    h.add('matte', '#8a4a35', box(w + 0.04, 1.05, 0.12, [0, 0.35, 0.04])).add('matte', cream, box(w + 0.1, 0.07, 0.18, [0, 0.9, 0.06]));
    for (const [y, t] of [[p.floorH - 0.06, 0.2], [2 * p.floorH - 0.06, 0.2], [H - 0.02, 0.32]]) { h.add('matte', cream, box(w + 0.18, t, 0.3, [0, y, 0.12]), box(w + 0.1, 0.07, 0.2, [0, y - t / 2 - 0.035, 0.08])); for (let k = 0; k < 38; k++) h.add('matte', cream, box(0.12, 0.1, 0.12, [-w / 2 + 0.2 + (k * (w - 0.4)) / 37, y - t / 2 - 0.12, 0.08])); }
    for (const x of [-w / 2 + 0.22, w / 2 - 0.22]) h.add('matte', cream, box(0.42, H - 0.9, 0.12, [x, H / 2 + 0.4, 0.05]));
    // Carved double door under a painted name, stone steps, barred windows.
    h.add('wood', teak, box(2.0, 2.5, 0.1, [1.8, 1.42, 0.06]), box(0.16, 2.7, 0.2, [0.76, 1.45, 0.1]), box(0.16, 2.7, 0.2, [2.84, 1.45, 0.1]), box(2.36, 0.2, 0.24, [1.8, 2.78, 0.11]), box(0.05, 2.4, 0.05, [1.8, 1.42, 0.13]));
    for (const e of [-1, 1]) for (let k = 0; k < 4; k++) h.add('wood', '#7a5231', box(0.74, 0.46, 0.05, [1.8 + e * 0.48, 0.52 + k * 0.6, 0.12]), new THREE.CylinderGeometry(0.1, 0.13, 0.035, 8).rotateX(Math.PI / 2).translate(1.8 + e * 0.48, 0.52 + k * 0.6, 0.155));
    h.add('metal', '#a9853f', new THREE.TorusGeometry(0.055, 0.009, 7, 18).translate(1.66, 1.35, 0.17), new THREE.TorusGeometry(0.055, 0.009, 7, 18).translate(1.94, 1.35, 0.17));
    h.add('matte', '#aca08c', box(2.9, 0.17, 0.4, [1.8, 0.03, 0.62]), box(2.6, 0.17, 0.42, [1.8, 0.14, 0.32]));
    window(-2.9, 1.95, 1.4, 1.6, 0, true, false); window(4.6, 1.95, 1.1, 1.5, 1, true, false);
    // Verandah on turned posts with balusters, and rooms above.
    const y1 = p.floorH + 0.12, L = 8.8, d = 1.1;
    h.add('matte', cream, box(L, 0.16, d, [0, y1, d / 2])).add('wood', teak, box(L, 0.075, 0.1, [0, y1 + 1.04, d - 0.06]), box(L, 0.06, 0.07, [0, y1 + 0.2, d - 0.06]), ...[-1, 1].flatMap((e) => [box(0.09, 0.075, d, [e * (L / 2 - 0.05), y1 + 1.04, d / 2]), box(0.07, 0.06, d, [e * (L / 2 - 0.05), y1 + 0.2, d / 2])]));
    for (let k = 0; k < 44; k++) h.add('wood', '#74492a', turned([[0.016, 0], [0.026, 0.1], [0.014, 0.2], [0.03, 0.4], [0.014, 0.6], [0.024, 0.72], [0.016, 0.82]], 7, [-L / 2 + 0.15 + (k * (L - 0.3)) / 43, y1 + 0.22, d - 0.06]));
    for (const x of [-4.3, -1.45, 1.45, 4.3]) { h.add('wood', teak, turned([[0.07, 0], [0.075, 0.9], [0.05, 1.05], [0.07, 1.3], [0.055, 2.4], [0.085, 2.6], [0.09, 2.72]], 12, [x, y1 + 0.08, d - 0.06]), box(0.06, 0.4, 0.4, [x, y1 + 2.6, d - 0.3], [0.785, 0, 0])); h.add('wood', '#5d3a20', box(0.05, 0.06, d, [x, y1 + 2.82, d / 2])); }
    h.add('wood', teak, box(L, 0.14, 0.12, [0, y1 + 2.85, d - 0.06]));
    for (const [i, x] of [-3.4, 0, 3.4].entries()) { window(x, y1 + 1.35, i === 1 ? 1.2 : 1.35, i === 1 ? 2.2 : 1.8, 3 + i, i !== 1, false); window(x, 2 * p.floorH + 1.7, 1.25, 1.5, 7 + i, i === 1); }
    for (const x of [-3.9, -2.2, 2.4, 3.9]) pot(h, [x, y1 + 0.08, d - 0.3], Math.round(x * 7) + 40, 0.95);
    // Gate lamps.
    for (const x of [0.4, 3.2]) h.add('metal', '#3a342c', rod([x, 2.35, 0.1], [x, 2.35, 0.3], 0.012), turned([[0, 0], [0.05, 0.02], [0.07, 0.15], [0.03, 0.2], [0, 0.22]], 8, [x, 2.1, 0.3])).add('gloss', '#d8c79c', turned([[0.045, 0.03], [0.062, 0.14]], 8, [x, 2.1, 0.3]));
  });
};

/** Single-storey lock-ups with a tin roof along the gali. */
const addKiosks = (set: FacadeSet) => {
  const n = 11, w = (KIOSKS.x1 - KIOSKS.x0) / n, h = set.solid;
  for (let i = 0; i < n; i++) {
    const x = KIOSKS.x0 + w * (i + 0.5), r = (k: number) => hashFloat01(i, 600 + k), tint = ['#7f8f8a', '#a58a66', '#8a7f74', '#93705c'][Math.floor(r(1) * 4)];
    h.place([x, PLINTH_Y, KIOSKS.z1], 0, () => {
      h.add('matte', tint, box(w - 0.04, KIOSKS.height, 1.9, [0, KIOSKS.height / 2 - 0.2, -1.0])).add('metal', '#8a8f8f', ...Array.from({ length: 12 }, (_, k) => rod([-w / 2 + (k * w) / 11, KIOSKS.height - 0.05 + 0.18, -2.05], [-w / 2 + (k * w) / 11, KIOSKS.height - 0.12, 0.55], 0.035, 5))).add('metal', '#7b8080', box(w, 0.02, 2.6, [0, KIOSKS.height - 0.005, -0.75], [0.11, 0, 0]));
      h.add('matte', '#9b9284', box(w - 0.3, 0.16, 0.4, [0, 0, 0.12]));
    });
    set.openings.push({ kind: r(2) > 0.55 ? OPENING.shutter : OPENING.shop, matrix: new THREE.Matrix4().makeTranslation(x, PLINTH_Y + 1.25, KIOSKS.z1 - 0.02).scale(new THREE.Vector3(w - 0.4, 2.3, 1)), seed: 40 + i * 7, lit: r(3), colour: ['#6f8088', '#9a7f5c', '#7a8a72', '#a56a58'][Math.floor(r(4) * 4)] });
  }
};

/** Whole blocks of houses and shops on every side of the camera, grouped so whatever is out of view is skipped. */
export const TownBlocks: React.FC<{ locale: SignLocale; time?: number; signage?: SuratWorldConfig['signage'] }> = ({ locale, time = 0, signage: own }) => {
  // Boards named in the film's config come first, then those of this street.
  const boards = useContext(SignBoards), signage = useMemo((): SuratWorldConfig['signage'] => ({ ...own, shops: { ...own?.shops, ...boards }, heritageHouse: boards.heritage_house ?? own?.heritageHouse }), [own, boards]);
  const sets = useMemo(() => {
    const near = newFacadeSet(), north = newFacadeSet(), south = newFacadeSet(), southEast = newFacadeSet(), southEnd = newFacadeSet(), west = newFacadeSet(), east = newFacadeSet();
    for (const p of HERO_PLOTS) {
      if (p.id === 'KshetrapalHeritage') { addFacade(near, p, { plainFront: true, sides: [-1, 1] }); heritageDetail(near, p); }
      else addFacade(near, p, { openGround: true, shutters: true, back: p.id === 'WestModern', sides: p.id === 'WestModern' ? [-1, 1] : p.id === 'EastResidence' ? [1] : p.id === 'EastBoutique' ? [-1] : [] });
    }
    for (const p of PLOTS) {
      const cross = Math.abs(p.x) > 12, back = /^CrossSW|^Gali/.test(p.id);
      addFacade(p.z > 45 ? southEnd : p.z > 6 ? (p.x < 0 ? south : southEast) : !cross ? north : p.x < 0 ? west : east, p, { far: true, back, sides: /WestMid|EastMid|CrossSW1|EastBack1|WestBack1|Gali1|Pol1/.test(p.id) ? [-1, 1] : [] });
    }
    addKiosks(east);
    return { near, north, south, southEast, southEnd, west, east };
  }, []);
  const name = useMemo(() => signTexture(signage.heritageHouse ?? SIGNS.heritage_house, locale, 1.9 / 0.46), [locale, signage.heritageHouse]);
  const tiles = useMemo(() => getSuratPBR('mangalore-tiles', 6, 1, 256), []), house = hero('KshetrapalHeritage');
  return (
    <group name="TownBlocks">
      {(Object.keys(sets) as Array<keyof typeof sets>).map((k) => <FacadeView key={k} name={`Town_${k}`} set={sets[k]} locale={locale} shops={signage.shops} />)}
      {Object.entries(HERO_SHOPS).map(([id, shops]) => { const p = hero(id); return (
        <group key={id} name={`Building_${id}`} position={[p.x, PLINTH_Y, p.z]} rotation={[0, FACING_YAW[p.face], 0]}>
          <ShopRow time={time} shopSigns={signage.shops} width={p.width} floorH={p.floorH} depth={SHOP_DEPTH} shops={shops} seed={p.seed + 11} locale={locale} pier={WALL_COLOUR[p.wall]} />
        </group>); })}
      <group name="Building_KshetrapalHeritage" position={[house.x, PLINTH_Y, house.z]} rotation={[0, FACING_YAW.E, 0]}>
        <mesh position={[0, 3.02, 0.72]} rotation={[0.36, 0, 0]} castShadow receiveShadow><boxGeometry args={[house.width - 0.2, 0.09, 1.5]} /><AgedMaterial map={tiles.map} normalMap={tiles.normalMap} roughnessMap={tiles.roughnessMap} roughness={0.86} /></mesh>
        <mesh position={[-0.55, 2.2, 0.03]} receiveShadow><planeGeometry args={[1.9, 0.46]} /><meshStandardMaterial map={name} roughness={0.62} /></mesh>
      </group>
    </group>
  );
};

