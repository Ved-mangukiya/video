import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useRoadSign } from './signBoards';
import type { SignLocale } from '../../lifeInMotion/signage';
import { box, cable, Heap, rod, turned, type V3 } from '../streetKit';
import { HeapView } from '../StreetLife';
import { hashFloat01 } from './deterministicRng';
import { merged } from './groundMesh';
import { ROAD_SIGN_PRIMARY, roadSignTexture, type RoadDirectionalSignConfig } from './localizedSignage';
import { BOLLARDS, DUSTBIN, getFootpathElevation, HV_ARM_Y, HV_OFFSETS, INSULATOR_H, LAMP_HEIGHT, LAMP_POLES, LV_ARM_Y, LV_OFFSETS, PSC_HEIGHT, PSC_POLES, sampleCatenary, TRANSFORMER_YARD, WIRE_ANCHORS, WIRE_SPANS, type WindConfig } from './worldLayout';

const GLAZE = '#5b3829';
/** Brown glazed pin insulator: three sheds and a groove at the very top, where the wire is tied. */
const insulator = (h: Heap, p: V3, k = 1) => h.add('metal', '#80858a', rod([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + 0.02, p[2]], 0.011, 6)).add('gloss', GLAZE, turned([[0, 0], [0.03, 0], [0.055, 0.018], [0.034, 0.034], [0.05, 0.052], [0.03, 0.068], [0.04, 0.084], [0.024, 0.1], [0.029, 0.112], [0.019, 0.122], [0.026, 0.132], [0.012, 0.142], [0, 0.143]].map(([r, y]) => [r * k, y * k] as [number, number]), 10, p)).add('metal', '#b7a58a', new THREE.TorusGeometry(0.022 * k, 0.0045, 3, 8).rotateX(Math.PI / 2).translate(p[0], p[1] + 0.122 * k, p[2]));

/** Pre-stressed concrete pole with steel cross-arms, stays, ties, a coil of spare cable and a meter box. */
const pscPole = (h: Heap, i: number) => {
  const taper = new THREE.CylinderGeometry(0.105, 0.175, PSC_HEIGHT, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.78).translate(0, PSC_HEIGHT / 2, 0);
  h.add('matte', '#a8a194', taper.toNonIndexed());
  // Real poles are cast with open slots up the middle.
  for (let k = 0; k < 9; k++) h.add('matte', '#4e4a44', box(0.055, 0.34, 0.215 - k * 0.009, [0, 1.6 + k * 0.6, 0]));
  for (const [y, w, xs] of [[HV_ARM_Y, 1.62, HV_OFFSETS], [LV_ARM_Y, 1.14, LV_OFFSETS]] as Array<[number, number, number[]]>) {
    h.add('metal', '#6c7174', box(w, 0.075, 0.008, [0, y, 0.12]), box(w, 0.008, 0.06, [0, y + 0.0375, 0.09]), box(0.2, 0.02, 0.26, [0, y, 0]), ...[-1, 1].map((e) => rod([e * w * 0.36, y - 0.01, 0.115], [0, y - 0.42, 0.105], 0.012, 5)));
    for (const x of xs) h.add('metal', '#6c7174', box(0.05, 0.012, 0.14, [x, y + 0.044, 0.05])), insulator(h, [x, y + 0.05, 0], y === HV_ARM_Y ? INSULATOR_H / 0.13 : 0.7);
  }
  for (let k = 0; k < 5; k++) h.add('matte', '#1f2123', new THREE.TorusGeometry(0.16 + 0.025 * k, 0.009, 3, 18).rotateX(0.2 * k).translate(0.08, 5.35 + 0.03 * k, 0.17));
  h.add('matte', '#56605f', box(0.36, 0.52, 0.2, [0, 1.62, 0.24])).add('metal', '#7a7f80', box(0.39, 0.03, 0.23, [0, 1.9, 0.24]), box(0.03, 0.62, 0.02, [0.1, 1.62, 0.135])).add('matte', '#c5a32c', box(0.13, 0.11, 0.006, [0, 1.7, 0.344])).add('matte', '#2a2c2e', cable([0.1, 1.9, 0.2], [0.1, 5.3, 0.14], -0.01, 0.012, 10));
  h.add('matte', '#8f887a', turned([[0, 0], [0.34, 0], [0.32, 0.07], [0.2, 0.09]], 4, [0, -0.015, 0]).rotateY(Math.PI / 4)).add('metal', '#8d6b3a', rod([0.2, 0, -0.12], [0.13, 2.4, -0.06], 0.006, 4));
  if (i % 2) h.add('matte', '#b0452f', box(0.24, 0.16, 0.005, [0, 2.5, 0.15]));
};

const lampPole = (h: Heap, arm: 1 | -1, on: boolean) => {
  const H = LAMP_HEIGHT, c = '#7d8386', curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, H - 0.3, 0), new THREE.Vector3(arm * 0.12, H + 0.12, 0), new THREE.Vector3(arm * 0.7, H + 0.42, 0), new THREE.Vector3(arm * 1.5, H + 0.5, 0)]);
  h.add('metal', c, turned([[0.115, 0], [0.115, 0.55], [0.085, 0.66], [0.058, H], [0, H]], 14), new THREE.TubeGeometry(curve, 16, 0.031, 8), box(0.34, 0.025, 0.34, [0, 0.012, 0]), ...[0, 1, 2, 3].map((k) => new THREE.CylinderGeometry(0.016, 0.016, 0.06, 6).translate(k % 2 ? 0.13 : -0.13, 0.045, k > 1 ? 0.13 : -0.13)));
  h.add('matte', '#3a3e40', box(0.1, 0.28, 0.012, [0, 0.95, 0.088])).add('metal', '#54595c', turned([[0, 0], [0.13, 0.01], [0.15, 0.05], [0.1, 0.1], [0, 0.115]], 14).scale(1.9, 1, 1).translate(arm * 1.72, H + 0.45, 0)).add(on ? 'lamp' : 'gloss', on ? '#ffc98a' : '#d9d4c2', new THREE.CylinderGeometry(0.115, 0.115, 0.012, 14).scale(1.8, 1, 1).translate(arm * 1.72, H + 0.448, 0));
};

/** Fenced double-pole transformer: finned tank, bushings, conservator, gravel bed and a warning plate. */
const transformer = (h: Heap) => {
  const { x, z, w, d } = TRANSFORMER_YARD, y = 0.24;
  h.place([x, y, z], 0, () => {
    h.add('matte', '#8f8a80', box(1.7, 0.42, 1.2, [0.35, 0.18, 0]), box(w, 0.2, 0.12, [0, 0.05, d / 2]), box(0.12, 0.2, d, [-w / 2, 0.05, 0]), box(0.12, 0.2, d, [w / 2, 0.05, 0]));
    for (let i = 0; i < 90; i++) h.add('matte', ['#8a857b', '#777269', '#9a9488'][i % 3], new THREE.IcosahedronGeometry(0.035 + 0.03 * hashFloat01(i, 1), 0).translate((hashFloat01(i, 2) - 0.5) * (w - 0.3), 0.02, (hashFloat01(i, 3) - 0.5) * (d - 0.3)));
    h.add('metal', '#6d7a78', box(1.05, 1.05, 0.62, [0.35, 0.95, 0]), box(1.15, 0.05, 0.72, [0.35, 1.5, 0]), ...Array.from({ length: 9 }, (_, i) => [-1, 1].map((e) => box(0.022, 0.86, 0.19, [-0.09 + i * 0.11, 0.95, e * 0.4]))).flat(), ...[-0.3, 0.3].map((q) => box(0.1, 0.1, 0.9, [0.35 + q, 0.41, 0])));
    h.add('metal', '#77837f', new THREE.CylinderGeometry(0.14, 0.14, 0.8, 18).rotateZ(Math.PI / 2).translate(0.35, 1.86, -0.2), rod([0.1, 1.5, -0.2], [0.1, 1.74, -0.2], 0.024), rod([0.6, 1.5, -0.2], [0.6, 1.74, -0.2], 0.024));
    for (const q of [-0.3, 0, 0.3]) insulator(h, [0.35 + q, 1.53, 0.16], 1.9), insulator(h, [0.35 + q * 0.7, 1.53, 0.3], 1.1);
    // Two steel poles with the drop-out fuses, wires falling to the bushings.
    for (const e of [-0.95, 0.95]) h.add('metal', '#747a7c', rod([-1.4, 0, e], [-1.4, 7.05, e], 0.08, 10, 0.065));
    for (const q of [2.9, 4.9, 6.75]) h.add('metal', '#666c6f', box(0.08, 0.1, 2.3, [-1.4, q, 0]));
    HV_OFFSETS.forEach((o, i) => { insulator(h, [-1.4, 6.8, o]); insulator(h, [-1.4, 4.95, o]); h.add('gloss', GLAZE, rod([-1.27, 5.1, o], [-1.2, 5.55, o], 0.022, 8)).add('matte', '#232527', cable([-1.4, 6.93, o], [-1.2, 5.55, o], 0.02, 0.008, 8), cable([-1.27, 5.1, o], [0.35 + (i - 1) * 0.3, 1.8, 0.16], 0.35, 0.008, 16)); });
    h.add('metal', '#6f7678', box(0.5, 0.95, 0.3, [-0.95, 1.1, 0.45]), box(0.54, 0.03, 0.34, [-0.95, 1.6, 0.45])).add('matte', '#c9a52e', box(0.3, 0.24, 0.006, [-0.95, 1.2, 0.605])).add('matte', '#8f2a22', box(0.2, 0.05, 0.008, [-0.95, 1.2, 0.609]));
    // Chain-link fence with a gate.
    const F = 1.95, post = (px: number, pz: number) => h.add('metal', '#81878a', rod([px, 0, pz], [px, F, pz], 0.026, 7));
    for (let k = 0; k <= 4; k++) post(-w / 2 + (k * w) / 4, d / 2);
    post(-w / 2, 0); post(w / 2, 0); post(-w / 2, -d / 2); post(w / 2, -d / 2);
    const side = (a: V3, b: V3) => { const n = 26, L = Math.hypot(b[0] - a[0], b[2] - a[2]); h.add('metal', '#81878a', rod([a[0], F, a[2]], [b[0], F, b[2]], 0.018, 5), rod([a[0], 0.15, a[2]], [b[0], 0.15, b[2]], 0.012, 4)); for (let k = 0; k < n * (L / 4); k++) for (const s of [-1, 1]) { const u0 = k / (n * (L / 4)), u1 = Math.min(1, Math.max(0, u0 + (s * 1.75) / L)), t = Math.abs(u1 - u0) * L / 1.75, at = (u: number, yy: number): V3 => [a[0] + (b[0] - a[0]) * u, yy, a[2] + (b[2] - a[2]) * u]; if (t > 0.05) h.add('metal', '#8d9395', rod(at(u0, 0.16), at(u1, 0.16 + 1.78 * t), 0.0028, 3)); } };
    side([-w / 2, 0, d / 2], [w / 2, 0, d / 2]); side([-w / 2, 0, -d / 2], [-w / 2, 0, d / 2]); side([w / 2, 0, -d / 2], [w / 2, 0, d / 2]);
    h.add('matte', '#c9a52e', box(0.42, 0.3, 0.01, [0.5, 1.35, d / 2 + 0.03])).add('matte', '#26282a', ...[[0, 0.07, 0.6], [0.0, -0.02, -0.6], [0, -0.1, 0.6]].map(([a, b, t]) => box(0.03, 0.12, 0.004, [0.5 + a, 1.36 + b, d / 2 + 0.037], [0, 0, t])));
  });
};

/** Overhead lines swing by their middle while both ends stay tied. `uv.x` runs along each span. */
const wireMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ color: '#232527', roughness: 0.88 }), sway = { value: new THREE.Vector2() };
  m.onBeforeCompile = (s) => {
    s.uniforms.uSway = sway;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform vec2 uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float hang = sin( uv.x * 3.14159265 ), ph = position.y * 3.1; transformed.xz += vec2( 0.7, 0.45 ) * hang * uSway.y * ( 0.009 * sin( uSway.x * 1.5 + ph ) + 0.004 * sin( uSway.x * 3.9 + ph * 2.0 ) ); }`);
  };
  m.customProgramCacheKey = () => 'street-wires';
  return { m, sway };
};

/** Every pole, insulator, wire, bollard and bin in the street, as one set of merged meshes. */
export const StreetFurniture: React.FC<{ time?: number; wind?: WindConfig; /** Dusk and rain: warm 3000 K lamps are lit. */ lampsOn?: boolean }> = ({ time = 0, wind, lampsOn = false }) => {
  const wires = useMemo(() => merged(WIRE_SPANS.map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sampleCatenary(s.from.worldPos, s.to.worldPos, s.sag, 20)), 20, s.radius * 1.08, 3))), []);
  const line = useMemo(wireMaterial, []);
  line.sway.value.set(time, wind?.enabled ? wind.speedMps : 0);
  const meshes = useMemo(() => {
    const h = new Heap(), F = getFootpathElevation;
    PSC_POLES.forEach((p, i) => h.place([p.x, F(p.x, p.z), p.z], p.yaw, () => pscPole(h, i)));
    LAMP_POLES.forEach((p) => h.place([p.x, F(p.x, p.z), p.z], 0, () => lampPole(h, p.arm, lampsOn)));
    transformer(h);
    // Brackets on the walls, one end of each service drop.
    for (const a of WIRE_ANCHORS) if (a.kind === 'building-bracket') { const p = a.worldPos, s = Math.sign(p.x); h.add('metal', '#6c7174', box(0.18, 0.03, 0.05, [p.x + s * 0.08, p.y - 0.1, p.z]), box(0.02, 0.2, 0.09, [p.x + s * 0.15, p.y - 0.08, p.z])); insulator(h, [p.x, p.y - 0.085, p.z], 0.7); h.add('matte', '#26282a', cable([p.x, p.y, p.z], [p.x + s * 0.15, p.y - 0.75, p.z + 0.05], 0.1, 0.009, 8)); }
    BOLLARDS.forEach(([x, z]) => h.place([x, F(x, z), z], 0, () => h.add('matte', '#a59d8f', turned([[0.1, 0], [0.095, 0.7], [0.075, 0.78], [0, 0.8]], 14)).add('matte', '#b8973f', new THREE.CylinderGeometry(0.0985, 0.099, 0.12, 14).translate(0, 0.56, 0)).add('matte', '#33322f', new THREE.CylinderGeometry(0.099, 0.0995, 0.12, 14).translate(0, 0.44, 0))));
    // Two bins on one frame: dry and wet waste.
    ['#3a4d41', '#48545a'].forEach((paint, k) => h.place([DUSTBIN[0], F(...DUSTBIN), DUSTBIN[1] + (k - 0.5) * 0.46], 0, () => h.add('metal', paint, turned([[0, 0.06], [0.16, 0.06], [0.185, 0.78], [0.2, 0.79], [0.2, 0.82], [0.17, 0.81], [0.15, 0.1]], 20)).add('metal', '#5b6061', ...[-1, 1].flatMap((e) => [rod([e * 0.24, 0, 0], [e * 0.24, 0.95, 0], 0.016), rod([e * 0.24, 0.6, 0], [e * 0.18, 0.6, 0], 0.012)]), rod([-0.24, 0.95, 0], [0.24, 0.95, 0], 0.016)).add('matte', '#cfc8b6', new THREE.IcosahedronGeometry(0.07, 0).translate(0.03, 0.76, 0.02), box(0.12, 0.005, 0.09, [-0.05, 0.8, -0.03], [0.4, 0.3, 0.2]))));
    return h.build();
  }, [lampsOn]);
  return <group name="StreetFurniture"><HeapView meshes={meshes} /><mesh geometry={wires} material={line.m} castShadow /></group>;
};

/** Authentic Green IRC Directional Road Sign */
export const SuratRoadSign: React.FC<{ position: [number, number, number]; locale: SignLocale; config?: RoadDirectionalSignConfig }> = ({ position, locale, config: own }) => {
  const config = useRoadSign(own);
  const signTex = useMemo(() => roadSignTexture(config ?? ROAD_SIGN_PRIMARY, locale), [locale, config]);
  const frame = useMemo(() => new Heap().add('metal', '#74797c', ...[-0.65, 0.65].flatMap((x) => [rod([x, 0, 0], [x, 3.86, 0], 0.044, 12), box(0.14, 0.012, 0.14, [x, 0.006, 0]), ...[2.85, 3.25, 3.65].map((y) => box(0.11, 0.045, 0.13, [x, y, 0.02]))])).add('metal', '#8b9092', box(1.95, 1.14, 0.03, [0, 3.25, 0.07])).build(), []);
  return (
    <group name="RoadSign_GhodDod" position={position}>
      <HeapView meshes={frame} />
      <mesh position={[0, 3.25, 0.088]}>
        <planeGeometry args={[1.9, 1.1]} />
        <meshStandardMaterial map={signTex} roughness={0.52} />
      </mesh>
    </group>
  );
};
