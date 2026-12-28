import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Human } from '../humans/Human';
import { WARDROBE } from '../humans/wardrobe';
import type { SignLocale } from '../lifeInMotion/signage';
import { surface, weathered } from '../world/surfaces';
import { crates, frontage, Heap, litter, servicePole, shopBay, SHOP_SIGNS, cable, vegetableCart, waterDrum, waterPots, type HeapMat, type HeapMeshes, type ShopSpec, type V3 } from './streetKit';
import { createShopSignTexture } from './suratTextures';

const store = new Map<string, THREE.Material>();
/** One material per kind of surface; colour comes from the vertices. */
const heapMaterial = (kind: HeapMat): THREE.Material => {
  let m = store.get(kind);
  if (m) return m;
  const base = { vertexColors: true, color: '#ffffff' };
  if (kind === 'metal') m = weathered(new THREE.MeshStandardMaterial({ ...base, metalness: 0.65, roughness: 0.5 }), { stain: 0.7, scale: 2.2 });
  else if (kind === 'gloss') m = weathered(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }), { stain: 0.55, scale: 2.6 });
  else if (kind === 'cloth') m = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.95, side: THREE.DoubleSide }), { stain: 0.22, scale: 1.6 });
  else if (kind === 'leaf') m = new THREE.MeshStandardMaterial({ ...base, roughness: 0.62, side: THREE.DoubleSide });
  else if (kind === 'wood') {
    const w = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.78 }), { stain: 0.45, scale: 1.8 }), before = w.onBeforeCompile;
    w.onBeforeCompile = (c, r) => { // Fine grain running along the boards, with darker growth bands and worn edges.
      before(c, r);
      c.fragmentShader = c.fragmentShader.replace('#include <roughnessmap_fragment>', `float grain = an( vec3( vAge.x * 4.0 + vAge.z * 4.0, vAge.y * 95.0, ( vAge.x - vAge.z ) * 6.0 ) ), band = an( vec3( vAge.x * 1.5, vAge.y * 17.0 + an( vAge * 3.0 ) * 2.0, vAge.z * 1.5 ) );
        diffuseColor.rgb *= 0.62 + 0.42 * grain + 0.3 * band;\n#include <roughnessmap_fragment>\n roughnessFactor *= 0.85 + 0.3 * grain;`);
    };
    w.customProgramCacheKey = () => 'street-wood';
    m = w;
  } else if (kind === 'lamp') m = new THREE.MeshStandardMaterial({ ...base, emissive: '#ffe9c4', emissiveIntensity: 2.2 });
  else if (kind === 'inside') {
    // A shop is lit by its own tube light, brighter up high; daylight fades from the opening to the back wall.
    const s = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85, envMapIntensity: 0.2 }), { stain: 0.55, scale: 1.4 }), before = s.onBeforeCompile;
    s.onBeforeCompile = (c, r) => {
      before(c, r);
      c.vertexShader = c.vertexShader.replace('#include <common>', '#include <common>\n varying float vUp; varying float vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vUp = position.y; vIn = position.z;');
      c.fragmentShader = c.fragmentShader.replace('#include <common>', '#include <common>\n varying float vUp; varying float vIn;')
        .replace('#include <roughnessmap_fragment>', 'float dusk = mix( 1.0, 0.34, smoothstep( 0.0, 2.2, -vIn ) ) * mix( 0.62, 1.0, smoothstep( 0.0, 0.7, vUp ) ) * mix( 1.0, 0.72, smoothstep( 2.55, 2.95, vUp ) ); vec3 paintColour = diffuseColor.rgb; diffuseColor.rgb *= dusk;\n#include <roughnessmap_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += paintColour * vec3( 1.0, 0.88, 0.7 ) * mix( 0.03, 0.19, smoothstep( 0.1, 2.5, vUp ) ) * mix( 0.7, 1.0, smoothstep( 0.2, 1.4, -vIn ) );');
    };
    s.customProgramCacheKey = () => 'shop-inside';
    m = s;
  } else m = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.88 }), { stain: 0.4, scale: 1.3 });
  store.set(kind, m);
  return m;
};
export const HeapView: React.FC<{ meshes: HeapMeshes }> = ({ meshes }) => (
  <>{(Object.entries(meshes) as Array<[HeapMat, THREE.BufferGeometry]>).map(([k, g]) => <mesh key={k} geometry={g} material={heapMaterial(k)} castShadow={k !== 'lamp'} receiveShadow />)}</>
);

const Board: React.FC<{ spec: ShopSpec; x: number; y: number; w: number; locale: SignLocale }> = ({ spec, x, y, w, locale }) => {
  const s = SHOP_SIGNS[spec.kind], [a, b] = s[locale], tex = createShopSignTexture(a, b, ...s.paint);
  return (
    <group position={[x, y, 0.2]} rotation={[0.06, 0, 0]}>
      <mesh castShadow receiveShadow><boxGeometry args={[w, 0.72, 0.1]} /><meshStandardMaterial color="#4a4640" roughness={0.7} metalness={0.3} /></mesh>
      <mesh position={[0, 0, 0.052]} receiveShadow><planeGeometry args={[w - 0.05, 0.67]} /><meshStandardMaterial map={tex} roughness={0.55} /></mesh>
      {/* Goose-neck lamps over the board */}
      {[-0.32, 0.32].map((k) => <mesh key={k} position={[k * w, 0.44, 0.24]} rotation={[0.5, 0, 0]} castShadow><coneGeometry args={[0.075, 0.12, 14, 1, true]} /><meshStandardMaterial color="#3d4244" metalness={0.4} roughness={0.5} side={THREE.DoubleSide} /></mesh>)}
    </group>
  );
};

/** Shops across a ground floor, facing local +Z, with everything that grows on the front above them. */
export const ShopRow: React.FC<{ width: number; floors: number; floorH: number; depth: number; shops: ShopSpec[]; seed: number; locale: SignLocale; pier: string; rails?: boolean }> = ({ width, floors, floorH, depth, shops, seed, locale, pier, rails }) => {
  const bay = (width - 0.3) / shops.length, key = JSON.stringify([width, floors, floorH, depth, shops, seed, pier, rails]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meshes = useMemo(() => {
    const h = new Heap();
    shops.forEach((spec, i) => h.place([-width / 2 + 0.15 + bay * (i + 0.5), 0, 0], 0, () => shopBay(h, spec, bay, depth, seed * 5 + i)));
    // Piers between the bays carry the building down to the footpath.
    for (let i = 0; i <= shops.length; i++) h.add('matte', pier, new THREE.BoxGeometry(0.34, floorH, depth + 0.06).translate(-width / 2 + 0.15 + bay * i, floorH / 2, -depth / 2 + 0.03));
    h.add('matte', pier, new THREE.BoxGeometry(width, 0.34, depth).translate(0, floorH - 0.17, -depth / 2));
    frontage(h, width, floors, floorH, seed, { rails, shops: true });
    return h.build();
  }, [key]);
  return <>{<HeapView meshes={meshes} />}{shops.map((spec, i) => <Board key={i} spec={spec} x={-width / 2 + 0.15 + bay * (i + 0.5)} y={3.02} w={bay - 0.36} locale={locale} />)}</>;
};
/** Railings, washing and plants for a front without shops. */
export const FrontDetails: React.FC<{ width: number; floors: number; floorH: number; seed: number; rail?: number; rails?: boolean }> = ({ width, floors, floorH, seed, rail, rails }) => {
  const meshes = useMemo(() => { const h = new Heap(); frontage(h, width, floors, floorH, seed, { rail, rails }); return h.build(); }, [width, floors, floorH, seed, rail, rails]);
  return <HeapView meshes={meshes} />;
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

/** Grey-brown dirt that gathers along a kerb, fading out into the road. */
const useGrime = () => useMemo(() => {
  const m = weathered(new THREE.MeshStandardMaterial({ ...surface('asphalt', [1, 60], 1), color: '#4c3f31', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { stain: 0.8, scale: 1.1 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep( 0.0, 1.0, 1.0 - abs( vMapUv.x ) ) * smoothstep( 0.2, 0.6, an( vAge * 1.7 ) * 0.6 + an( vAge * 6.0 ) * 0.4 ) * 0.95;\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'kerb-grime';
  return m;
}, []);

/** Everything on the footpaths: cart, crates, drums, poles, wires, leaves, dirt, posters and more people. */
export const StreetLife: React.FC<{ time: number; locale: SignLocale; wet?: boolean }> = ({ time, locale, wet = false }) => {
  const grime = useGrime();
  const meshes = useMemo(() => {
    const h = new Heap(), F = 0.16;
    h.place([5.8, F, -9.3], -Math.PI / 2, () => vegetableCart(h, 1));
    h.place([6.1, F, -7.6], 0.25, () => crates(h, 2)); h.place([-7.9, F, -14.6], 1.4, () => crates(h, 5)); h.place([7.6, F, -17.8], 0.1, () => crates(h, 9));
    h.place([-8.2, F, -15.9], 0, () => waterDrum(h)); h.place([8.15, F, -5.6], 0, () => waterDrum(h, '#9b3a2c')); h.place([-7.7, F, -5.0], Math.PI / 2, () => waterPots(h));
    const poles: Array<[number, number, boolean]> = [[4.95, 4.8, false], [4.95, -16.5, true], [4.95, -38, false], [-4.95, -29, true]];
    poles.forEach(([x, z, drum], i) => h.place([x, F, z], x > 0 ? -Math.PI / 2 : Math.PI / 2, () => { servicePole(h, i, drum); }));
    // Mains along the poles and sagging service drops across to the house fronts.
    for (const o of [-0.66, -0.22, 0.22, 0.66]) { h.add('matte', '#1f2123', cable([4.95, 7.36, 4.8 + 0], [4.95, 7.36, -16.5], 0.42 + 0.06 * o, 0.009, 24).translate(o, 0, 0), cable([4.95, 7.36, -16.5], [4.95, 7.36, -38], 0.45 + 0.05 * o, 0.009, 24).translate(o, 0, 0), cable([4.95, 7.36, 26], [4.95, 7.36, 4.8], 0.42, 0.009, 20).translate(o, 0, 0)); }
    ([[4.95, 4.8, 8.6, 1.0], [4.95, 4.8, 8.6, 6.4], [4.95, -16.5, 8.6, -11.0], [4.95, -16.5, 8.6, -21.5], [4.95, -16.5, -8.6, -19.5], [-4.95, -29, -8.6, -25], [-4.95, -29, -8.6, -33], [-4.95, -29, 8.6, -27]] as Array<[number, number, number, number]>).forEach(([x, z, X, Z], i) => { for (let k = 0; k < 3; k++) h.add('matte', '#232527', cable([x, 6.7 + 0.05 * k, z], [X, 5.6 + 0.12 * k + 0.4 * (i % 2), Z + 0.12 * k], 0.25 + 0.12 * k, 0.007, 18)); });
    for (const [x, d] of [[-4.44, 1], [4.44, -1]] as Array<[number, 1 | -1]>) litter(h, x, d, 6, -34, 900, d + 4, 0);
    for (const [x, d] of [[-8.5, 1], [8.5, -1], [-5.35, 1], [5.35, -1]] as Array<[number, 1 | -1]>) litter(h, x, d, 6, -30, 380, d + 11, F);
    return h.build();
  }, []);
  return (
    <group name="SuratStreetLife">
      <HeapView meshes={meshes} />
      {!wet && [-1, 1].map((s) => <mesh key={s} rotation={[-Math.PI / 2, 0, s < 0 ? 0 : Math.PI]} position={[s * 3.95, 0.0035, -40]} material={grime} receiveShadow><planeGeometry args={[1, 120]} /></mesh>)}
      <Bills at={[-8.55, 1.9, -3.95]} ry={Math.PI / 2} locale={locale} seed={1} />
      <Bills at={[8.55, 1.95, -5.55]} ry={-Math.PI / 2} locale={locale} seed={4} />
      {/* Vegetable seller, a customer, two friends by the shops, a shopkeeper and a schoolgirl walking home */}
      <Human name="NPC_VegetableSeller" who="man_slim" outfit={{ ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#7d8f86', placket: true } }, hair: { style: 'short', moustache: true, seed: 5 }, tone: '#6f4e38' }} action="wait" position={[6.95, 0.16, -9.0]} rotationY={-1.45} time={time} phase={1.1} />
      <Human name="NPC_CartCustomer" who="woman_mid" outfit={{ ...WARDROBE.autoPassenger, top: { ...WARDROBE.autoPassenger.top, look: { color: '#6d2840', folds: 0.5 } }, wrap: { ...WARDROBE.autoPassenger.wrap, look: { color: '#5d7f8f', accent: '#6d2840', pattern: 'border', pleats: true } }, sashes: [{ style: 'pallu', width: 0.29, drop: 0.72, offset: 0.036, look: { color: '#5d7f8f', accent: '#6d2840' } }], hair: { style: 'bun', seed: 9 }, tone: '#7f5a42' }} action="conversation" position={[5.75, 0.16, -7.75]} rotationY={2.75} time={time} phase={2.7} />
      <Human name="NPC_Shopkeeper" who="man_broad" outfit={{ ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#b9b3a4', placket: true } }, hair: { style: 'receding', moustache: true, seed: 3, density: 0.4 }, tone: '#8b674c' }} action="stand" position={[8.1, 0.16, -14.6]} rotationY={-1.3} time={time} phase={3.3} />
      <Human name="NPC_WalkerFar" who="woman_young" outfit={{ ...WARDROBE.walkerEast, top: { ...WARDROBE.walkerEast.top, look: { color: '#3f6f63', accent: '#e6d3a6', pattern: 'print' } }, hair: { style: 'ponytail', seed: 2, density: 0.4 }, tone: '#936a4c' }} action="walk" speed={0.85} position={[-6.3, 0.16, -26 + time * 0.85]} time={time} phase={0.4} breeze={[0.3, 0, 0.2]} />
      <Human name="NPC_ManFar" who="man_elder" outfit={{ ...WARDROBE.walkerWest, top: { ...WARDROBE.walkerWest.top, look: { color: '#8a7a5c', placket: true, folds: 1.1 } }, satchel: undefined, hair: { style: 'receding', moustache: true, seed: 8, density: 0.4 }, hairColor: '#6a6560' }} action="walk" speed={0.8} position={[6.9, 0.16, -21 - time * 0.8]} rotationY={Math.PI} time={time} phase={1.9} />
    </group>
  );
};
