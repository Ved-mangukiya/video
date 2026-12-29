import React, { useMemo } from 'react';
import * as THREE from 'three';
import { createLicensePlateTexture, getContactShadowTexture } from '../../suratTextures';
import type { BaseVehicleProps, V3 } from '../types';
import { useCachedResource } from './disposal';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compact, simplify } from '../../../humans/simplify';
import { cutDepth, HARD, LAMPS, makeMaterial, type MatKey, type PaletteOptions } from './materials';
import { at, frameOf, isFar, join, Kit, lathe, pad, withQuality, type Loft } from './geometryHelpers';

export type VehicleKit = Kit<MatKey>;
export const newKit = (): VehicleKit => new Kit<MatKey>();
export type Built = Array<[MatKey, THREE.BufferGeometry]>;
export type Palette = (key: MatKey) => THREE.Material;

const LIT = new Set<MatKey>(['lamps', 'lens', 'shellLens', 'shellTail']);
const freeAll = (m: Map<string, THREE.Material>) => m.forEach((x) => x.dispose());
export const usePalette = (id: string, o: PaletteOptions): Palette => {
  // Lamp brightness changes many times a second; only the lamp covers are rebuilt for it.
  const { levels, ...fixed } = o, key = `mat:${id}:${JSON.stringify(fixed)}`, glow = Object.values(levels).join();
  const store = useCachedResource(key, () => new Map<string, THREE.Material>(), freeAll);
  return useMemo(() => (k: MatKey) => { const id2 = LIT.has(k) ? `${k}:${glow}` : k; let m = store.get(id2); if (!m) { m = makeMaterial(k, o); store.set(id2, m); } return m; }, [store, glow]); // eslint-disable-line react-hooks/exhaustive-deps
};
/** Packs plain materials into shared draw calls, their finish stored per vertex. */
const pack = (built: Built): Built => {
  const groups = new Map<MatKey, THREE.BufferGeometry[]>(), out: Built = [];
  const c = new THREE.Color();
  for (const [m, g] of built) {
    const h = HARD[m], l = LAMPS[m], coat = m === 'paint' || m === 'accent', to: MatKey | null = h ? 'hard' : l ? 'lamps' : coat ? 'coat' : null;
    if (!to) { out.push([m, g]); continue; }
    const n = g.getAttribute('position').count, surf = new Float32Array(n * 4), col = new Float32Array(n * 3);
    c.set(h ? h[0] : l ? l[0] : '#ffffff');
    for (let i = 0; i < n; i++) { surf.set(h ? h.slice(1) as number[] : [l ? l[1] : m === 'accent' ? 1 : 0, 0, 0, 0], i * 4); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('surf', new THREE.BufferAttribute(surf, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    groups.set(to, [...(groups.get(to) ?? []), g]);
  }
  groups.forEach((gs, m) => out.push([m, mergeGeometries(gs, false)!]));
  return out;
};
/**
 * Fewer triangles for the same shape: flat and gently curved places go first, and it stops before the shape would move by `limit` metres.
 * Every vertex that stays keeps its own normal, colour and finish; places where those change are never joined, unless `loose`, for models seen from afar.
 */
const lighten = (g: THREE.BufferGeometry, limit: number, loose = false): THREE.BufferGeometry => {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), rest = Object.keys(g.attributes).filter((k) => k !== 'position' && k !== 'normal').map((k) => g.getAttribute(k)), ids = new Map<string, number>(), pos: number[] = [], weld = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 5e4)).join(); let v = ids.get(k);
    if (v === undefined) { v = pos.length / 3; ids.set(k, v); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    weld[i] = v;
  }
  const cornerGap = (a: number, b: number) => {
    const same = n.getX(a) * n.getX(b) + n.getY(a) * n.getY(b) + n.getZ(a) * n.getZ(b);
    if (same < (loose ? 0.3 : 0.8)) return 1;
    for (const r of rest) for (let c = 0; c < r.itemSize; c++) if (Math.abs(r.getComponent(a, c) - r.getComponent(b, c)) > (r.itemSize === 2 ? 0.2 : 0.004)) return 1;
    return 0.04 * (1 - same);
  };
  const all = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i), tris: number[] = [];
  for (let i = 0; i < all.length; i += 3) { const [a, b, c] = [all[i], all[i + 1], all[i + 2]]; if (weld[a] !== weld[b] && weld[b] !== weld[c] && weld[a] !== weld[c]) tris.push(a, b, c); }
  const { ids: used, index } = compact(simplify({ pos, tris, cornerVert: weld, cornerGap, limit, target: 0 })), out = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) { const a = g.getAttribute(k), d = new Float32Array(used.length * a.itemSize); used.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) d[i * a.itemSize + c] = a.getComponent(v, c); }); out.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize)); }
  g.dispose();
  return out.setIndex(new THREE.BufferAttribute(index, 1));
};
/** From across the road these need no texture of their own. */
const FAR: Partial<Record<MatKey, MatKey>> = { tyre: 'rubber', red: 'signal', amberL: 'yellow', amberR: 'yellow', reverse: 'white', bulb: 'white', lens: 'silver', vinyl: 'abs', vinylLight: 'sage', dial: 'dark', rotor: 'steel', pvc: 'sage', canvas: 'rubber', worn: 'chassis', privacy: 'screen', beaconR: 'signal', beaconB: 'cobalt', beaconA: 'yellow', headliner: 'sage', hazard: 'yellow' };
/** Lamp covers that glow. Switched on, they stay lamps from afar too, or the lights would go out beyond the close-up range. */
const GLOWS = new Set<MatKey>(['red', 'amberL', 'amberR', 'reverse', 'bulb', 'lens', 'beaconR', 'beaconB', 'beaconA']);
/** `limit`: how far the shape may move when it is made lighter, in metres. `lit`: the vehicle has a lamp switched on. */
export const useKit = (id: string, build: (hero: boolean) => VehicleKit, hero = true, limit = hero ? 0.002 : 0.008, lit = false): Built =>
  useCachedResource(`geo:${id}:${hero}${lit && !hero ? ':lit' : ''}`, () => {
    const built = withQuality(hero ? 0.5 : 0.2, () => build(hero).build());
    return pack(hero ? built : built.map(([m, g]) => [lit && GLOWS.has(m) ? m : FAR[m] ?? m, g])).map(([m, g]) => [m, lighten(g, limit, !hero)]);
  }, (b) => b.forEach(([, g]) => g.dispose()));
export const useShell = <T extends Record<string, unknown>>(id: string, build: () => T, hero = true): T =>
  useCachedResource(`shell:${id}:${hero}`, () => {
    const made: Record<string, unknown> = withQuality(hero ? 0.62 : 0.25, build);
    // The lining is only seen through glass. From afar the body itself may be coarser too.
    for (const k of hero ? ['inner'] : ['inner', 'shell']) if (made[k] instanceof THREE.BufferGeometry) made[k] = lighten((made[k] as THREE.BufferGeometry).clone(), hero ? 0.004 : 0.008, !hero);
    return made as T;
  }, (b) => Object.values(b).forEach((g) => { if (g instanceof THREE.BufferGeometry) g.dispose(); }));

const CLEAR = new Set<MatKey>(['glass', 'privacy', 'pvc', 'lens', 'shellGlass', 'shellLens']);
/** One mesh per material for a rigid group of parts. */
export const Parts: React.FC<{ kit: Built; pal: Palette; data?: Record<string, unknown> }> = ({ kit, pal, data }) => (
  <>{kit.map(([m, g]) => <mesh key={m} geometry={g} material={pal(m)} castShadow={!CLEAR.has(m)} receiveShadow renderOrder={CLEAR.has(m) ? 4 : 0} userData={{ ...data, material: m }} />)}</>
);
/** Outer body with windows and flush lamp covers cut from the same curved surface. */
export const Shell: React.FC<{ g: Partial<Record<'shell' | 'shellGlass' | 'shellLens' | 'shellTail' | 'inner', THREE.BufferGeometry>>; pal: Palette; zones: string; id: string }> = ({ g, pal, zones, id }) => {
  const depth = useCachedResource(`depth:${id}`, () => cutDepth(zones), (m) => m.dispose());
  return (
    <>
      <mesh name="Body_Shell" geometry={g.shell} material={pal('shell')} customDepthMaterial={depth} castShadow receiveShadow userData={{ material: 'shell' }} />
      {g.inner && <mesh name="Cabin_Trim" geometry={g.inner} material={pal('shellTrim')} receiveShadow userData={{ material: 'shellTrim' }} />}
      {(['shellTail', 'shellLens', 'shellGlass'] as const).map((k) => g[k] && <mesh key={k} geometry={g[k]} material={pal(k)} renderOrder={k === 'shellTail' ? 0 : 4} receiveShadow userData={{ material: k }} />)}
    </>
  );
};

/** Lamp with a sealed housing, faceted bowl, bulb and a domed cover: four real layers. Faces +Z. */
export const lamp = (k: VehicleKit, p: V3, r: V3, radius: number, o: { lens?: MatKey; bezel?: MatKey | null; depth?: number; seg?: number } = {}): void => {
  const { lens = 'lens', bezel = 'chrome', depth = 0.75, seg = 24 } = o;
  const put = (g: THREE.BufferGeometry) => at(g.rotateX(Math.PI / 2), p, r);
  const n = isFar() ? 8 : seg, bowl = Array.from({ length: 7 }, (_, i): [number, number] => { const t = i / 6; return [radius * 0.94 * (1 - t), -radius * depth * (1 - (1 - t) * (1 - t))]; });
  k.add('reflector', put(lathe(bowl, seg)));
  k.add('abs', put(lathe([[radius * 0.2, -radius * depth - 0.004], [radius * 0.7, -radius * depth * 0.7 - 0.004], [radius * 1.0, -0.004], [radius * 1.02, 0.002]], seg)));
  k.add('bulb', put(new THREE.SphereGeometry(radius * 0.17, isFar() ? 4 : 10, isFar() ? 3 : 8).translate(0, -radius * depth * 0.5, 0)));
  k.add(lens, put(lathe([[radius * 0.97, 0.002], [radius * 0.93, radius * 0.1 + 0.002], [radius * 0.72, radius * 0.2 + 0.003], [radius * 0.38, radius * 0.27 + 0.003], [0, radius * 0.29 + 0.003]], seg)));
  if (bezel) k.add(bezel, put(new THREE.TorusGeometry(radius, radius * 0.09, isFar() ? 3 : 8, n).rotateX(Math.PI / 2).translate(0, 0.002, 0)));
};
/** Shallow cushion lens over a dark tray, for indicators and reflectors. Faces +Z. */
export const lampBox = (k: VehicleKit, p: V3, r: V3, w: number, h: number, lens: MatKey, d = 0.02): void => {
  k.add('abs', at(pad(w + 0.012, h + 0.012, d, 0.006, 1), p, r));
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)), f = new THREE.Vector3(0, 0, d * 0.62).applyMatrix4(m), b = new THREE.Vector3(0, 0, d * 0.5 + 0.001).applyMatrix4(m);
  k.add('reflector', at(new THREE.PlaneGeometry(w * 0.94, h * 0.9), [p[0] + b.x, p[1] + b.y, p[2] + b.z], r));
  k.add(lens, at(pad(w, h, d * 0.7, 0.007, 2), [p[0] + f.x, p[1] + f.y, p[2] + f.z], r));
};

/** Pressed number plate, characters on enamel, in a slim frame. Fictional registrations only. */
export const NumberPlate: React.FC<{ prefix: string; number: string; commercial: boolean; at: Array<{ p: V3; r?: V3; size?: [number, number] }> }> = ({ prefix, number, commercial, at: places }) => {
  const key = `plate:${prefix}:${number}:${commercial}`;
  const material = useCachedResource(key, () => new THREE.MeshPhysicalMaterial({ map: createLicensePlateTexture(prefix, number, commercial), roughness: 0.4, metalness: 0.15, clearcoat: 0.55, clearcoatRoughness: 0.2 }), (m) => m.dispose());
  const id = JSON.stringify(places);
  const face = useCachedResource(`${key}:${id}`, () => join(places.map(({ p, r = [0, 0, 0], size = [0.34, 0.12] }) => {
    const n = new THREE.Vector3(0, 0, 0.0055).applyEuler(new THREE.Euler(...r));
    return at(new THREE.PlaneGeometry(...size), [p[0] + n.x, p[1] + n.y, p[2] + n.z], r);
  })), (g) => g.dispose());
  return <mesh geometry={face} material={material} receiveShadow />;
};
export const plateFrame = (k: VehicleKit, p: V3, r: V3 = [0, 0, 0], size: [number, number] = [0.34, 0.12], far: MatKey = 'yellow') => {
  if (isFar()) { k.add(far, at(pad(...size, 0.012), p, r)); return; }
  k.add('abs', at(pad(size[0] + 0.004, size[1] + 0.004, 0.006, 0.002, 1), p, r), at(frameOf(size[0] + 0.02, size[1] + 0.02, 0.01, 0.01, 0.012, 0.003), p, r));
  k.add('steel', ...[-1, 1].map((s) => { const v = new THREE.Vector3(s * size[0] * 0.36, size[1] * 0.38, 0.0065).applyEuler(new THREE.Euler(...r)); return at(new THREE.CylinderGeometry(0.004, 0.004, 0.003, 6).rotateX(Math.PI / 2), [p[0] + v.x, p[1] + v.y, p[2] + v.z], r); }));
};

/** Where the sky cannot reach: a soft pool under the body and a tight one at each tyre. */
export const Contact: React.FC<{ size: [number, number]; tyres: Array<[number, number, number, number]>; z?: number; strength?: number }> = ({ size, tyres, z = 0, strength = 0.85 }) => {
  const map = useMemo(() => getContactShadowTexture(), []);
  const m = (opacity: number) => <meshBasicMaterial map={map} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />;
  return (
    <group userData={{ excludeFromBounds: true }}>
      <mesh position={[0, 0.004, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={size} />{m(strength)}</mesh>
      {tyres.map(([x, tz, w, l]) => <mesh key={`${x}${tz}`} position={[x, 0.0055, tz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={[w, l]} />{m(0.8)}</mesh>)}
    </group>
  );
};

export const settings = (p: BaseVehicleProps) => ({
  lit: Object.values(p.lights ?? {}).some(Boolean),
  detail: p.detail ?? ('hero' as const), hero: (p.detail ?? 'hero') === 'hero',
  // Rounded so many vehicles share a handful of materials.
  dust: Math.round((p.dustAmount ?? 0.32) * 8) / 8, wet: Math.round((p.wetness ?? 0) * 8) / 8,
});
export type { Loft };

/** Turns its children about an axis through `pivot`, raked back by `rake` radians. Children keep vehicle coordinates. */
export const Steer: React.FC<{ pivot: V3; rake?: number; angle: number; name?: string; children: React.ReactNode }> = ({ pivot, rake = 0, angle, name, children }) => (
  <group name={name} position={pivot} rotation={[-rake, 0, 0]}><group rotation={[0, angle, 0]}><group rotation={[rake, 0, 0]}><group position={[-pivot[0], -pivot[1], -pivot[2]]}>{children}</group></group></group></group>
);
