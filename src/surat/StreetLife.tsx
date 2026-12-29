import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Human } from '../humans/Human';
import { WARDROBE } from '../humans/wardrobe';
import type { SignLocale } from '../lifeInMotion/signage';
import { surface, weathered } from '../world/surfaces';
import { ImportedProps, type ModelName } from '../world/importedModels';
import { box, cable, crates, FAN, fanBlades, Heap, litter, rnd, shopBay, vegetableCart, waterDrum, waterPots, type HeapMat, type HeapMeshes, type ShopSpec, type V3 } from './streetKit';
import { createShopSignTexture } from './suratTextures';
import { onRoad } from './world/groundMesh';
import { SPEC } from './world/materials';
import { makeSignQuad, signAtlas, type SignOverrides } from './world/signSheet';
import { getFootpathElevation, getRoadElevation } from './world/worldLayout';

const store = new Map<string, THREE.Material>();
/** Time and speed of the wind for everything made of cloth on the street. */
const breeze = { value: new THREE.Vector2() };
export const setClothWind = (time: number, speedMps: number) => { breeze.value.set(time, speedMps); };
/** One material per kind of surface; colour comes from the vertices. */
const heapMaterial = (kind: HeapMat): THREE.Material => {
  let m = store.get(kind);
  if (m) return m;
  const base = { vertexColors: true, color: '#ffffff' };
  if (kind === 'metal') m = weathered(new THREE.MeshStandardMaterial({ ...base, metalness: 0.65, roughness: 0.5 }), { stain: 0.7, scale: 2.2 });
  else if (kind === 'gloss') m = weathered(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }), { stain: 0.55, scale: 2.6, porosity: SPEC['plastic-molded-hdpe'].porosity });
  else if (kind === 'cloth') {
    const c = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.95, side: THREE.DoubleSide }), { stain: 0.22, scale: 1.6, porosity: SPEC['fabric-cotton'].porosity }), before = c.onBeforeCompile;
    c.onBeforeCompile = (s, r) => {
      before(s, r); s.uniforms.uBreeze = breeze;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float pin; uniform vec2 uBreeze;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = position.x * 2.3 + position.z * 1.9; transformed += objectNormal * pin * uBreeze.y * ( 0.011 * sin( uBreeze.x * 2.3 + ph ) + 0.006 * sin( uBreeze.x * 5.1 + ph * 2.7 ) + 0.007 * sin( uBreeze.x * 0.7 + ph * 0.3 ) ); }`);
    };
    c.customProgramCacheKey = () => 'street-cloth';
    m = c;
  }
  else if (kind === 'leaf') m = new THREE.MeshStandardMaterial({ ...base, roughness: 0.62, side: THREE.DoubleSide });
  else if (kind === 'wood') {
    const w = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: SPEC['wood-weathered-teak'].roughness }), { stain: 0.45, scale: 1.8, porosity: SPEC['wood-weathered-teak'].porosity }), before = w.onBeforeCompile;
    w.onBeforeCompile = (c, r) => { // Fine grain running along the boards, with darker growth bands and worn edges.
      before(c, r);
      c.fragmentShader = c.fragmentShader.replace('#include <roughnessmap_fragment>', `float grain = an( vec3( vAge.x * 4.0 + vAge.z * 4.0, vAge.y * 95.0, ( vAge.x - vAge.z ) * 6.0 ) ), band = an( vec3( vAge.x * 1.5, vAge.y * 17.0 + an( vAge * 3.0 ) * 2.0, vAge.z * 1.5 ) );
        diffuseColor.rgb *= 0.62 + 0.42 * grain + 0.3 * band;\n#include <roughnessmap_fragment>\n roughnessFactor *= 0.85 + 0.3 * grain;`);
    };
    w.customProgramCacheKey = () => 'street-wood';
    m = w;
  } else if (kind === 'lamp') { // Each lamp glows in its own colour.
    m = new THREE.MeshStandardMaterial({ ...base, emissive: '#ffffff', emissiveIntensity: 2.2 });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor;'); };
    m.customProgramCacheKey = () => 'street-lamp';
  }
  else if (kind === 'inside') {
    // A shop is lit by its own tube light, brighter up high; daylight fades from the opening to the back wall.
    const s = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85, envMapIntensity: 0.2 }), { stain: 0.55, scale: 1.4, dry: true }), before = s.onBeforeCompile;
    s.onBeforeCompile = (c, r) => {
      before(c, r);
      c.vertexShader = c.vertexShader.replace('#include <common>', '#include <common>\n varying float vUp; varying float vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vUp = position.y; vIn = position.z;');
      c.fragmentShader = c.fragmentShader.replace('#include <common>', '#include <common>\n varying float vUp; varying float vIn;')
        .replace('#include <roughnessmap_fragment>', 'float dusk = mix( 1.0, 0.34, smoothstep( 0.0, 2.2, -vIn ) ) * mix( 0.62, 1.0, smoothstep( 0.0, 0.7, vUp ) ) * mix( 1.0, 0.72, smoothstep( 2.55, 2.95, vUp ) ); vec3 paintColour = diffuseColor.rgb; diffuseColor.rgb *= dusk;\n#include <roughnessmap_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += paintColour * vec3( 1.0, 0.88, 0.7 ) * mix( 0.03, 0.19, smoothstep( 0.1, 2.5, vUp ) ) * mix( 0.7, 1.0, smoothstep( 0.2, 1.4, -vIn ) );');
    };
    s.customProgramCacheKey = () => 'shop-inside';
    m = s;
  } else m = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.88 }), { stain: 0.4, scale: 1.3, porosity: SPEC['concrete-raw-rcc'].porosity });
  store.set(kind, m);
  return m;
};
export const HeapView: React.FC<{ meshes: HeapMeshes }> = ({ meshes }) => (
  <>{(Object.entries(meshes) as Array<[HeapMat, THREE.BufferGeometry]>).map(([k, g]) => <mesh key={k} geometry={g} material={heapMaterial(k)} castShadow={k !== 'lamp'} receiveShadow />)}</>
);

/** Shops across a ground floor, facing local +Z. The storeys above belong to the building kit. */
export const ShopRow: React.FC<{ time?: number; shopSigns?: SignOverrides; width: number; floorH: number; depth: number; shops: ShopSpec[]; seed: number; locale: SignLocale; pier: string }> = ({ time = 0, shopSigns, width, floorH, depth, shops, seed, locale, pier }) => {
  const bay = (width - 0.3) / shops.length, key = JSON.stringify([width, floorH, depth, shops, seed, pier]);
  const { meshes, signs } = useMemo(() => {
    const h = new Heap(), boards: THREE.BufferGeometry[] = [];
    shops.forEach((spec, i) => {
      const x = -width / 2 + 0.15 + bay * (i + 0.5), w = bay - 0.36, tilt = (g: THREE.BufferGeometry) => g.rotateX(0.06).translate(x, 3.02, 0.2);
      h.place([x, 0, 0], 0, () => shopBay(h, spec, bay, depth, seed * 5 + i));
      // Board with its frame and two goose-neck lamps.
      h.add('metal', '#4a4640', tilt(new THREE.BoxGeometry(w, 0.72, 0.1)), ...[-0.32, 0.32].flatMap((k) => [tilt(new THREE.ConeGeometry(0.075, 0.12, 14, 1, true).rotateX(0.5).translate(k * w, 0.44, 0.24)), tilt(cable([k * w, 0.34, 0], [k * w, 0.5, 0.24], -0.06, 0.008, 6))]));
      boards.push(tilt(makeSignQuad(spec.kind, w - 0.05, 0.67).translate(0, 0, 0.052)));
    });
    // Piers between the bays carry the building down to the footpath.
    for (let i = 0; i <= shops.length; i++) h.add('matte', pier, new THREE.BoxGeometry(0.34, floorH + 0.3, depth + 0.06).translate(-width / 2 + 0.15 + bay * i, floorH / 2 - 0.15, -depth / 2 + 0.03));
    h.add('matte', pier, new THREE.BoxGeometry(width, 0.34, depth).translate(0, floorH - 0.17, -depth / 2));
    // Bundled service cables over the boards and a meter board by the stairs.
    for (let i = 0; i < 6; i++) h.add('matte', i % 3 ? '#26282a' : '#5b4a3a', cable([-width / 2 + 0.1, floorH + 0.12 + i * 0.022, 0.07], [width / 2 - 0.1, floorH + 0.08 + i * 0.026, 0.07], 0.05 + 0.05 * rnd(i, seed), 0.007, 18));
    h.place([width / 2 - 0.17, 1.75, 0.09], 0, () => { h.add('matte', '#6b6f6c', box(0.3, 0.62, 0.1)); for (let i = 0; i < 2; i++) h.add('gloss', '#c9c7bd', box(0.17, 0.2, 0.05, [0, -0.14 + i * 0.27, 0.06])).add('matte', '#23262a', box(0.1, 0.05, 0.006, [0, -0.1 + i * 0.27, 0.087])); h.add('matte', '#2a2b2d', cable([0, 0.31, 0], [-0.06, 1.3, 0], -0.02, 0.014)); });
    return { meshes: h.build(), signs: mergeGeometries(boards) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: signAtlas(locale, shopSigns), roughness: 0.6 }), [locale, shopSigns]), blades = useMemo(fanBlades, []);
  return (
    <>
      <HeapView meshes={meshes} /><mesh geometry={signs} material={material} receiveShadow />
      {shops.map((k, i) => (k.shutter ?? 0) < 0.95 && <mesh key={i} geometry={blades} position={[-width / 2 + 0.15 + bay * (i + 0.5) + FAN[0], FAN[1], FAN[2]]} rotation={[0, seed * 5 + i + time * (5.2 + i * 0.7), 0]}><meshStandardMaterial color="#6a6558" roughness={0.6} /></mesh>)}
    </>
  );
};

const BILLS: Record<SignLocale, Array<[string, string]>> = {
  en: [['TUITION CLASSES', 'MATHS · SCIENCE · ENGLISH'], ['ROOM TO LET', 'ASK AT THE SHOP BELOW'], ['MUSIC EVENING', 'TOWN HALL · ALL WELCOME']],
  hi: [['ट्यूशन क्लासेस', 'ગણિત · વિજ્ઞાન'], ['कमरा किराये पर', 'રૂમ ભાડે આપવાનો છે'], ['संगीत संध्या', 'સંગીત સંધ્યા · ટાઉન હોલ']],
};
/** Pasted handbills, slightly crooked and curling. */
const Bills: React.FC<{ at: V3; ry: number; locale: SignLocale; seed: number }> = ({ at, ry, locale, seed }) => (
  <group position={at} rotation={[0, ry, 0]}>
    {BILLS[locale].map(([a, b], i) => {
      const tex = createShopSignTexture(a, b, ['#d8cfb4', '#c9d0c4', '#d9b8a0'][i], ['#7a2620', '#24425f', '#4a2a52'][i], '#3b3630');
      return <mesh key={a} position={[i * 0.62 - 0.6, 0.1 * Math.sin(i * 2 + seed), 0.012]} rotation={[0, 0, 0.06 * Math.sin(i * 3 + seed)]} receiveShadow><planeGeometry args={[0.56, 0.2]} /><meshStandardMaterial map={tex} roughness={0.95} /></mesh>;
    })}
  </group>
);

/** Grey-brown dirt that gathers along a kerb, fading out into the road. `u` runs from the kerb into the lane. */
const useGrime = () => useMemo(() => {
  const m = weathered(new THREE.MeshStandardMaterial({ ...surface('asphalt', [1, 1], 1), color: '#4c3f31', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { stain: 0.8, scale: 1.1 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying float vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vOut = 4.56 - abs( position.x );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vOut;').replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep( 1.0, 0.0, vOut ) * smoothstep( 0.2, 0.6, an( vAge * 1.7 ) * 0.6 + an( vAge * 6.0 ) * 0.4 ) * 0.95;\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'kerb-grime';
  const geometry = mergeGeometries([-1, 1].flatMap((s) => [[44, -23.4], [-40.7, -100]].map(([z0, z1]) => onRoad(s * 4.06, (z0 + z1) / 2, 1, z0 - z1, 0.0035, 0, 3.1))));
  return { m, geometry };
}, []);

/** Things standing on the footpaths, also read by the collision audit. */
export const LOOSE_PROPS: Array<{ id: string; x: number; z: number; yaw: number; build: (h: Heap) => void }> = [
  { id: 'VegetableCart', x: 5.55, z: -9.3, yaw: -Math.PI / 2, build: (h) => vegetableCart(h, 1) },
  { id: 'CratesCart', x: 6.15, z: -7.35, yaw: 0.25, build: (h) => crates(h, 2) },
  { id: 'CratesWest', x: -7.75, z: -17.95, yaw: 1.4, build: (h) => crates(h, 5) },
  { id: 'CratesEast', x: 7.75, z: -17.6, yaw: 0.1, build: (h) => crates(h, 9) },
  { id: 'DrumWest', x: -8.2, z: -13.4, yaw: 0, build: (h) => waterDrum(h) },
  { id: 'DrumEast', x: 8.1, z: -5.15, yaw: 0, build: (h) => waterDrum(h, '#9b3a2c') },
  { id: 'WaterPots', x: -8.15, z: -4.2, yaw: Math.PI / 2, build: (h) => waterPots(h) },
];

/** Scanned and ready-made props on the footpaths: model, place, turn, stack height and footprint. The collision audit reads them too. */
export const READY_PROPS: Array<{ id: string; model: ModelName; x: number; z: number; yaw: number; w: number; d: number; up?: number; tilt?: number }> = [
  { id: 'FoodCartWest', model: 'foodCart', x: -5.95, z: -46.2, yaw: Math.PI / 2, w: 1.3, d: 1.25 },
  { id: 'ChairTea1', model: 'monobloc', x: -7.95, z: -2.95, yaw: 1.9, w: 0.64, d: 0.63 },
  { id: 'ChairTea2', model: 'monobloc', x: -8.05, z: -9.1, yaw: 1.35, w: 0.64, d: 0.63 },
  { id: 'ChairEast', model: 'monobloc', x: 8.0, z: -12.5, yaw: -1.7, w: 0.64, d: 0.63 },
  { id: 'BenchEast', model: 'woodBench', x: 8.0, z: 3.9, yaw: -Math.PI / 2, w: 1.17, d: 0.5 },
  { id: 'CrateReady1', model: 'crate', x: 7.85, z: -16.2, yaw: -1.5, w: 0.51, d: 0.41 },
  { id: 'CrateReady2', model: 'crate', x: 7.84, z: -16.22, yaw: -1.62, w: 0.51, d: 0.41, up: 0.243 },
  { id: 'CementEast', model: 'cementBag', x: 8.1, z: -17.0, yaw: 0.1, w: 0.46, d: 0.7 },
  { id: 'CementEast2', model: 'cementBag', x: 8.08, z: -16.97, yaw: 0.24, w: 0.46, d: 0.7, up: 0.165 },
  { id: 'PlantWest', model: 'clayPlanter', x: -8.3, z: -1.7, yaw: 0, w: 0.27, d: 0.27 },
  { id: 'PlantEast', model: 'clayPlanter', x: 8.3, z: -1.9, yaw: 0.6, w: 0.27, d: 0.27 },
  { id: 'GasCylinder', model: 'lpgCylinder', x: -7.75, z: -5.45, yaw: 0.4, w: 0.41, d: 0.41 },
  { id: 'OldTyre', model: 'tyre', x: -8.1, z: -21.6, yaw: 0.3, w: 0.6, d: 0.6 },
  { id: 'OldTyre2', model: 'tyre', x: -8.08, z: -21.63, yaw: 1.2, w: 0.6, d: 0.6, up: 0.16 },
  { id: 'TrashBag', model: 'trashBag', x: -5.45, z: -12.2, yaw: 0.8, w: 0.53, d: 0.46 },
  { id: 'Jerrycan', model: 'jerrycan', x: -8.25, z: -5.55, yaw: 1.3, w: 0.27, d: 0.34 },
];
export const STREET_PROPS = Array.from(new Set(READY_PROPS.map((p) => p.model)));

/** Everything loose on the footpaths: cart, crates, drums, leaves, dirt, posters and more people. */
export const StreetLife: React.FC<{ time: number; locale: SignLocale; wet?: boolean }> = ({ time, locale, wet = false }) => {
  const grime = useGrime(), F = getFootpathElevation, on = (x: number, z: number): V3 => [x, F(x, z), z];
  const ready = useMemo(() => READY_PROPS.map((p) => ({ ...p, y: getFootpathElevation(p.x, p.z) + (p.up ?? 0), lift: p.up })), []);
  const meshes = useMemo(() => {
    const h = new Heap(), at = (x: number, z: number): V3 => [x, getFootpathElevation(x, z), z];
    LOOSE_PROPS.forEach((p) => h.place(at(p.x, p.z), p.yaw, () => p.build(h)));
    for (const [x, d] of [[-4.5, 1], [4.5, -1]] as Array<[number, 1 | -1]>) { litter(h, x, d, 12, -23.4, 46, d + 4, getRoadElevation); litter(h, x, d, -40.8, -58, 12, d + 9, getRoadElevation); }
    for (const [x, d] of [[-8.5, 1], [8.5, -1], [-5.35, 1], [5.35, -1]] as Array<[number, 1 | -1]>) litter(h, x, d, 10, -24, 17, d + 11, getFootpathElevation);
    return h.build();
  }, []);
  return (
    <group name="SuratStreetLife">
      <HeapView meshes={meshes} />
      <ImportedProps name="ReadyProps" places={ready} wetness={wet ? 0.8 : 0} />
      {!wet && <mesh geometry={grime.geometry} material={grime.m} receiveShadow />}
      <Bills at={[-10.6, 1.85, -17.17]} ry={0} locale={locale} seed={1} />
      <Bills at={[10.8, 1.9, -18.62]} ry={Math.PI} locale={locale} seed={4} />
      {/* Vegetable seller, a customer, two friends by the shops, a shopkeeper and a schoolgirl walking home */}
      <Human name="NPC_VegetableSeller" detail={1} who="man_slim" outfit={{ ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#7d8f86', placket: true } }, hair: { style: 'short', moustache: true, seed: 5 }, tone: '#6f4e38' }} action="wait" position={on(6.5, -9.0)} rotationY={-1.45} time={time} phase={1.1} />
      <Human name="NPC_CartCustomer" detail={1} who="woman_mid" outfit={{ ...WARDROBE.autoPassenger, top: { ...WARDROBE.autoPassenger.top, look: { color: '#6d2840', folds: 0.5 } }, wrap: { ...WARDROBE.autoPassenger.wrap, look: { color: '#5d7f8f', accent: '#6d2840', pattern: 'border', pleats: true } }, sashes: [{ style: 'pallu', width: 0.29, drop: 0.72, offset: 0.036, look: { color: '#5d7f8f', accent: '#6d2840' } }], hair: { style: 'bun', seed: 9 }, tone: '#7f5a42' }} action="conversation" position={on(5.35, -7.55)} rotationY={2.75} time={time} phase={2.7} />
      <Human name="NPC_Shopkeeper" detail={2} who="man_broad" outfit={{ ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#b9b3a4', placket: true } }, hair: { style: 'receding', moustache: true, seed: 3, density: 0.4 }, tone: '#8b674c' }} action="stand" position={on(8.05, -14.6)} rotationY={-1.3} time={time} phase={3.3} />
      <Human name="NPC_WalkerFar" detail={2} who="woman_young" outfit={{ ...WARDROBE.walkerEast, top: { ...WARDROBE.walkerEast.top, look: { color: '#3f6f63', accent: '#e6d3a6', pattern: 'print' } }, hair: { style: 'ponytail', seed: 2, density: 0.4 }, tone: '#936a4c' }} action="walk" speed={0.85} position={on(-6.3, -25.6 + time * 0.85)} time={time} phase={0.4} breeze={[0.3, 0, 0.2]} />
      <Human name="NPC_ManFar" detail={2} who="man_elder" outfit={{ ...WARDROBE.walkerWest, top: { ...WARDROBE.walkerWest.top, look: { color: '#8a7a5c', placket: true, folds: 1.1 } }, satchel: undefined, hair: { style: 'receding', moustache: true, seed: 8, density: 0.4 }, hairColor: '#6a6560' }} action="walk" speed={0.8} position={on(6.9, -16.4 - time * 0.8)} rotationY={Math.PI} time={time} phase={1.9} />
    </group>
  );
};
