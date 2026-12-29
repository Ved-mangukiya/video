import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { PresetCamera, focalLengthToFovDeg, type CameraPresetId, type FocalLengthMm } from '../../lifeInMotion/cameraRigs';
import { hashFloat01 as h } from '../../surat/world/deterministicRng';
import type { VideoOrientation } from '../../types';
import { Backdrop, Outdoors, Sun, type SkyLook, Indoors, type RoomLook } from '../../world/Atmosphere';
import { CinemaCanvas } from '../../world/CinemaCanvas';
import { noise } from '../../world/noise';
import { scanMaps, type ScanName } from '../../world/scans';
import { coated, ContactPatches, DiyaFlame, FallingLeaves, flameLevel, LightShafts, Motes, Smoke, Snowfall, SplitTone, Stream, Waterfall, type Coat } from './acceptanceFx';
import { alpineGround, alpinePines, alpineStones, FOREST_HALF, forestFerns, forestGrass, forestGround, forestStones, forestTrees, HALL, HERO_STONE, HERO_TREE, LEDGE_UP, LEDGE_Z, streamHalf, streamMiddle, templeLamps, templePillars, treeLod, WATER_Y, type Spot } from './layouts';

type V3 = [number, number, number];
const clock = { value: 0 };
const surface = (scan: ScanName, repeat: [number, number], colour: number[], coat: Coat, more: THREE.MeshStandardMaterialParameters = {}) =>
  coated(new THREE.MeshStandardMaterial({ ...(scanMaps(scan, repeat, colour, { hue: 0.5, contrast: 1.1 }) ?? { color: new THREE.Color(...(colour as V3)) }), metalness: 0, roughness: 1, ...more }), coat, clock);

/** Ground as one mesh, finer where the camera is. Its texture is laid in metres. */
const terrain = (half: number, steps: number, height: (x: number, z: number) => number, middleZ = 0, metres = 1) => {
  const g = new THREE.PlaneGeometry(1, 1, steps, steps).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, bend = (t: number) => Math.sign(t) * (0.22 * Math.abs(t) + 0.78 * Math.abs(t) ** 2.4) * half;
  for (let i = 0; i < p.count; i++) { const x = bend(p.getX(i) * 2), z = middleZ + bend(p.getZ(i) * 2); p.setXYZ(i, x, height(x, z), z); uv.setXY(i, x / metres, z / metres); }
  g.computeVertexNormals();
  return g;
};
/** The same shape many times. */
const Many: React.FC<{ name: string; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; spots: Spot[]; tint?: (i: number, c: THREE.Color) => void; pose?: (s: Spot, i: number, o: THREE.Object3D) => void; shadow?: boolean }> = ({ name, geometry, material, spots, tint, pose, shadow = true }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!, o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach((s, i) => { o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, 0); o.scale.setScalar(s.size); pose?.(s, i, o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (tint) { tint(i, c); m.setColorAt(i, c); } });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
  }, [spots, tint, pose]);
  return <instancedMesh name={name} ref={ref} args={[geometry, material as THREE.Material, spots.length]} castShadow={shadow} receiveShadow />;
};
const merge = (parts: THREE.BufferGeometry[]) => {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of parts) { const at = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); (g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i)).forEach((i) => idx.push(i + at)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
};
/** Rounded, uneven stone about one metre across, sitting on y = 0. */
const boulder = (seed: number, detail = 24) => {
  const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i), flat = Math.max(Math.abs(v.x) * 0.95, Math.abs(v.y) * 1.05, Math.abs(v.z), 0.74);
    v.multiplyScalar((0.62 + 0.38 / flat * 0.8) * (0.86 + 0.34 * noise(v.x * 1.7 + 9 + seed, v.z * 1.7 + v.y * 1.3 + 9, seed) + 0.08 * noise(v.x * 6 + 30, v.z * 6 + v.y * 5 + 30, seed)));
    p.setXYZ(i, v.x, v.y * 0.66, v.z);
  }
  g.computeVertexNormals();
  // The first and last column of a sphere are the same line in space; one normal for both hides the seam.
  const n = g.attributes.normal, row = detail + 1;
  for (let j = 0; j < n.count / row; j++) { const a = j * row, b = a + detail, v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
};
const card = (draw: (x: CanvasRenderingContext2D, n: number) => void, n = 256) => {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d')!, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
/** Prints what one frame costs onto a hidden element, for the gates of the tests. */
const Cost: React.FC<{ show: boolean }> = ({ show }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    if (!show) return;
    scene.onAfterRender = () => { const e = document.getElementById('cost'); if (e) e.textContent = `${gl.info.render.calls} draw calls  ${Math.round(gl.info.render.triangles / 1000)}k triangles`; };
    return () => { scene.onAfterRender = () => undefined; };
  }, [gl, scene, show]);
  return null;
};

// ==== Test 5: dense forest ==========================================================================
const FOREST_SUN: V3 = [-9, 10, -11];
const FOREST: SkyLook = {
  zenith: '#6f97a8', mid: '#a9c0b4', horizon: '#dfe2c2', ground: '#3c4022', sun: '#ffe2ab', sunDir: FOREST_SUN, sunIntensity: 7.5, cloud: 0.2, cloudLit: '#fff6e0', cloudShade: '#b9c4b4',
  haze: '#a9b795', hazeNear: 8, hazeFar: 90, density: 0.034, ambient: 0.62, fill: 0.5,
};
/** Tall trunk with a flared foot. Its first ring lies under the ground, so no tree floats on a slope. */
const trunk = (sides: number, rings: number, high: number, foot: number, top: number, roots: number) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const t = (j / rings) ** 1.7, y = -0.5 + t * (high + 0.5), up = Math.max(0, y);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2, lobe = roots * Math.exp(-up * 2.1) * (0.5 + 0.5 * Math.cos(a * 5 + 0.9 * Math.sin(a * 2 + 1))) ** 1.6, bump = 1 + 0.05 * Math.sin(a * 3 + y * 0.8) + 0.03 * Math.sin(a * 7 + y * 1.7);
      const r = (foot + (top - foot) * Math.min(1, up / high) ** 0.8) * bump + lobe + 0.25 * foot * Math.exp(-up * 3);
      pos.push(Math.cos(a) * r + 0.25 * Math.sin(y * 0.22) * (up / high), y, Math.sin(a) * r + 0.2 * Math.sin(y * 0.3 + 1) * (up / high)); uv.push((i / sides) * Math.max(1, Math.round(foot * 7)), y / 1.1);
      if (i < sides && j < rings) { const k = j * (sides + 1) + i; idx.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
/** Leaf clusters of one crown: crossed cards round a few limbs. `share` thins them for trees far away. */
const crown = (cards: number, seed: number, big: number) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cards; i++) {
    const a = h(i, seed) * 6.283, y = 5.2 + 8.5 * h(i, seed + 1) ** 0.9, r = (0.5 + 2.6 * Math.sqrt(h(i, seed + 2))) * (1 - 0.45 * Math.max(0, (y - 9) / 5)), s = big * (0.8 + 0.5 * h(i, seed + 3));
    const g = new THREE.PlaneGeometry(s, s); g.rotateX(-0.9 + 1.4 * h(i, seed + 4)); g.rotateY(h(i, seed + 5) * 6.283); g.translate(Math.cos(a) * r, y, Math.sin(a) * r);
    // Lit like a round crown, not like single cards.
    const n = g.attributes.normal, out = new THREE.Vector3(Math.cos(a) * r, (y - 7.5) * 0.9 + 1.2, Math.sin(a) * r).normalize(); for (let k = 0; k < n.count; k++) n.setXYZ(k, out.x, out.y, out.z);
    parts.push(g);
  }
  return merge(parts);
};
/** Seven arching fronds from one root. */
const fern = () => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], segs = 6;
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * 6.283 + 0.5 * h(f, 301), long = 0.62 + 0.3 * h(f, 302), lift = 0.95 + 0.35 * h(f, 303), base = pos.length / 3;
    for (let j = 0; j <= segs; j++) {
      const t = j / segs, out = long * (0.12 * t + 0.88 * Math.sin(t * 1.35)), y = long * lift * (Math.sin(t * 2.1) * 0.78 - 0.18 * t * t), w = 0.17 * long * (0.35 + 1.2 * Math.sin(Math.min(1, t + 0.18) * 2.5));
      for (const s of [-1, 1]) { pos.push(Math.cos(a) * out - Math.sin(a) * s * w, y - 0.035 * (1 - t), Math.sin(a) * out + Math.cos(a) * s * w); uv.push(s < 0 ? 0 : 1, t); }
      if (j < segs) { const k = base + j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 0.9 : pos[i] * 0.5)), 3));
  return g;
};
const tuft = () => {
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let b = 0; b < 9; b++) {
    const a = h(b, 311) * 6.283, tall = 0.12 + 0.17 * h(b, 312), lean = 0.05 + 0.13 * h(b, 313), at = 0.07 * h(b, 314), w = 0.0055, k = pos.length / 3, dx = Math.cos(a), dz = Math.sin(a);
    pos.push(dx * at - dz * w, -0.02, dz * at + dx * w, dx * at + dz * w, -0.02, dz * at - dx * w, dx * (at + lean * 0.4) - dz * w * 0.8, tall * 0.62, dz * (at + lean * 0.4) + dx * w * 0.8, dx * (at + lean * 0.4) + dz * w * 0.8, tall * 0.62, dz * (at + lean * 0.4) - dx * w * 0.8, dx * (at + lean), tall, dz * (at + lean));
    uv.push(0, 0, 1, 0, 0, 0.6, 1, 0.6, 0.5, 1); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  return g;
};
const leafCluster = () => card((x, n) => {
  for (let i = 0; i < 74; i++) {
    const a = h(i, 321) * 6.283, r = n * 0.4 * Math.sqrt(h(i, 322)), L = n * (0.1 + 0.05 * h(i, 323)), g = 92 + 70 * h(i, 324);
    x.save(); x.translate(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r); x.rotate(a + 1.6 * (h(i, 325) - 0.5));
    x.fillStyle = `rgb(${(g * 0.72) | 0},${g | 0},${(g * 0.34) | 0})`; x.beginPath(); x.moveTo(-L / 2, 0); x.quadraticCurveTo(0, -L * 0.34, L / 2, 0); x.quadraticCurveTo(0, L * 0.34, -L / 2, 0); x.fill();
    x.strokeStyle = 'rgba(220,225,150,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-L / 2, 0); x.lineTo(L / 2, 0); x.stroke(); x.restore();
  }
}, 256);
const frond = () => card((x, n) => {
  x.strokeStyle = '#6d7b35'; x.lineWidth = 5; x.beginPath(); x.moveTo(n / 2, n); x.lineTo(n / 2, 6); x.stroke();
  for (let i = 0; i < 21; i++) for (const s of [-1, 1]) {
    const y = n - 8 - (i / 21) * (n - 14), t = i / 21, L = n * 0.47 * Math.min(1, 0.45 + t * 3) * (1 - t * 0.55), g = 104 + 44 * h(i * 2 + (s > 0 ? 1 : 0), 331);
    x.fillStyle = `rgb(${(g * 0.66) | 0},${g | 0},${(g * 0.32) | 0})`; x.beginPath(); x.moveTo(n / 2, y); x.quadraticCurveTo(n / 2 + s * L * 0.5, y - 13, n / 2 + s * L, y - 11); x.quadraticCurveTo(n / 2 + s * L * 0.5, y + 6, n / 2, y + 4); x.fill();
  }
}, 256);

const Forest: React.FC<{ time: number }> = ({ time }) => {
  const ground = useMemo(() => terrain(FOREST_HALF, 150, forestGround, 0, 1.7), []);
  const lods = useMemo(() => [0, 1, 2].map((l) => forestTrees.filter((t) => treeLod(t) === l)), []);
  const shapes = useMemo(() => ({
    trunks: [trunk(18, 16, 15, 0.21, 0.1, 0.24), trunk(9, 7, 15, 0.21, 0.1, 0.18), trunk(5, 3, 15, 0.22, 0.1, 0)], crowns: [crown(110, 341, 1.5), crown(38, 351, 2.5), crown(11, 361, 4.2)], hero: trunk(72, 60, 15, 0.52, 0.3, 0.62), heroCrown: crown(90, 371, 1.7),
    fern: fern(), tuft: tuft(), stone: boulder(3), log: new THREE.CylinderGeometry(0.17, 0.21, 3.1, 18, 8),
  }), []);
  const stuff = useMemo(() => {
    const leaf = leafCluster(), leaves = coated(new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, emissive: '#6d8a2c', emissiveMap: leaf, emissiveIntensity: 0.16 }), { sway: 0.0004, rough: [0.6, 0.9] }, clock);
    const green = frond();
    return {
      soil: surface('soil', [1, 1], [0.2, 0.15, 0.1], { moss: 0.92, mossColor: '#46581f', dapple: 0.9, rough: [0.78, 0.92] }),
      bark: surface('bark', [1, 1], [0.31, 0.25, 0.19], { moss: 0.42, mossColor: '#4d5e28', dapple: 0.55, rough: [0.78, 0.92] }), old: surface('bark', [1, 1], [0.3, 0.24, 0.18], { moss: 0.8, mossColor: '#52661f', dapple: 0.7, relief: 0.5, rough: [0.78, 0.92] }, { normalScale: new THREE.Vector2(1.6, 1.6) }),
      stone: surface('concrete', [2, 1], [0.3, 0.3, 0.27], { moss: 0.95, mossColor: '#4d6122', dapple: 0.8, relief: 0.6, rough: [0.78, 0.92] }), leaves,
      fern: coated(new THREE.MeshStandardMaterial({ map: green, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7, emissive: '#5f7f2a', emissiveMap: green, emissiveIntensity: 0.1 }), { sway: 0.035, dapple: 0.75, rough: [0.55, 0.85] }, clock),
      grass: coated(new THREE.MeshStandardMaterial({ color: '#6b8236', side: THREE.DoubleSide, roughness: 0.75 }), { sway: 0.3, dapple: 0.8, rough: [0.6, 0.9] }, clock),
    };
  }, []);
  const tints = useMemo(() => ({ bark: (i: number, c: THREE.Color) => { c.setHSL(0.08, 0.12 * h(i, 381), 0.62 + 0.38 * h(i, 382)); }, green: (i: number, c: THREE.Color) => { c.setHSL(0.17 + 0.09 * h(i, 383), 0.35, 0.52 + 0.3 * h(i, 384)); }, stand: (s: Spot, i: number, o: THREE.Object3D) => { o.rotation.set(0.05 * (h(i, 385) - 0.5), s.yaw, 0.05 * (h(i, 386) - 0.5)); } }), []);
  const shafts = useMemo<V3[]>(() => Array.from({ length: 15 }, (_, i) => [-7.5 + 13 * h(i, 391), 3.6 + 1.4 * h(i, 392), -9.5 + 9.5 * h(i, 393)]), []);
  return (
    <>
      <Outdoors look={FOREST} time={time} range={13} ahead={7} wet={0.25} />
      <mesh name="ForestGround" geometry={ground} material={stuff.soil} receiveShadow />
      {lods.map((spots, l) => <React.Fragment key={l}><Many name={`Trunks${l}`} geometry={shapes.trunks[l]} material={stuff.bark} spots={spots} tint={tints.bark} pose={tints.stand} shadow={l === 0} /><Many name={`Crowns${l}`} geometry={shapes.crowns[l]} material={stuff.leaves} spots={spots} tint={tints.green} pose={tints.stand} shadow={l === 0} /></React.Fragment>)}
      <mesh name="OldTree" geometry={shapes.hero} material={stuff.old} rotation={[0, HERO_TREE.yaw, 0]} castShadow receiveShadow />
      <mesh name="OldCrown" geometry={shapes.heroCrown} material={stuff.leaves} castShadow />
      <mesh name="FallenLog" geometry={shapes.log} material={stuff.old} position={[2.15, 0.13, 0.95]} rotation={[0.06, 0.75, Math.PI / 2 - 0.03]} castShadow receiveShadow />
      <Many name="Ferns" geometry={shapes.fern} material={stuff.fern} spots={forestFerns} tint={tints.green} />
      <Many name="Grass" geometry={shapes.tuft} material={stuff.grass} spots={forestGrass} tint={tints.green} shadow={false} />
      <Many name="Stones" geometry={shapes.stone} material={stuff.stone} spots={forestStones} />
      <ContactPatches spots={lods[0]} grow={5} /><ContactPatches spots={[HERO_TREE]} grow={5.4} strength={0.9} />
      <LightShafts at={shafts} dir={FOREST_SUN} length={11} width={0.62} color="#ffe6a8" strength={0.17} time={time} />
      <Motes spots={[[0, 1.6, 2], [-1.6, 1.9, 0.6], [1.8, 1.5, 1.2]]} count={90} spread={[3.4, 2.4, 3]} color="#ffe9b8" strength={0.5} time={time} />
      <FallingLeaves count={60} center={[0, 0, 1]} size={[8, 6, 7]} floor={0.02} colors={['#8a7a2c', '#a5702a', '#6f7d30', '#b08a3a']} time={time} />
    </>
  );
};

// ==== Test 6: stream and snow =======================================================================
const ALPINE_SUN: V3 = [10, 8, 5];
const ALPINE: SkyLook = {
  zenith: '#476a94', mid: '#8ba6bd', horizon: '#cdd3d6', ground: '#7a8490', sun: '#ffe3c0', sunDir: ALPINE_SUN, sunIntensity: 2.7, cloud: 0.62, cloudLit: '#e9e6e2', cloudShade: '#8f9aa8',
  haze: '#aebac6', hazeNear: 14, hazeFar: 130, density: 0.017, ambient: 0.62, fill: 0.2,
};
const streamSurface = () => {
  const pos: number[] = [], deep: number[] = [], idx: number[] = [], across = 56, along = 150, z0 = LEDGE_Z + 0.1, z1 = 26;
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
    const z = z0 + (z1 - z0) * (j / along) ** 1.25, x = streamMiddle(z) + (i / across - 0.5) * 2 * (streamHalf(z) + 1.1);
    pos.push(x, WATER_Y, z); deep.push(WATER_Y - alpineGround(x, z));
    if (i < across && j < along) { const k = j * (across + 1) + i; idx.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(deep, 1)); g.setIndex(idx);
  return g;
};
/** Spruce: tiers of hanging boughs with ragged rims. Snow finds the upper sides by itself. */
const spruce = (sides: number) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) {
    const y = 1 + k * 0.72, r = 1.75 * (1 - k / 9.6), g = new THREE.ConeGeometry(r, 1.25, sides, 3, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), low = 0.5 - p.getY(i) / 1.25, rag = 1 + low * (0.2 * Math.sin(a * 7 + k * 2.1) + 0.08 * Math.sin(a * 11 + k)); p.setXYZ(i, p.getX(i) * rag, p.getY(i) + y + 0.5 - low * low * 0.32 + 0.1 * low * Math.sin(a * 7 + k * 2.1), p.getZ(i) * rag); }
    g.computeVertexNormals(); parts.push(g);
  }
  return merge(parts);
};
/** Where the ledge breaks off at this x: a hand below its top edge. */
const lip = (x: number) => { let z = LEDGE_Z - 0.9; const top = alpineGround(x, z); while (z < LEDGE_Z + 1 && alpineGround(x, z) > top - 0.22) z += 0.02; return { y: alpineGround(x, z) + 0.04, z: z + 0.05 }; };
const Alpine: React.FC<{ time: number }> = ({ time }) => {
  const shapes = useMemo(() => {
    const ice: Spot[] = [], cliff: Spot[] = [];
    for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, x = streamMiddle(LEDGE_Z) + s * (1.0 + 1.9 * h(i, 401)), size = 0.35 + 0.9 * h(i, 402); ice.push({ x, ...lip(x), yaw: h(i, 405) * 6, size, radius: 0.05 }); }
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; cliff.push({ x: s * (1.55 + 4.2 * h(i, 411)), y: -0.4 + 2.9 * h(i, 412), z: LEDGE_Z - 0.15 + 0.35 * h(i, 413), yaw: h(i, 414) * 6, size: 0.7 + 0.6 * h(i, 415), radius: 0.8 }); }
    return { ground: terrain(62, 210, alpineGround, -2, 2), water: streamSurface(), stone: boulder(5), hero: boulder(8, 64), pine: spruce(52), stem: new THREE.CylinderGeometry(0.1, 0.17, 2.4, 9).translate(0, 0.7, 0), icicle: new THREE.CylinderGeometry(0.075, 0.004, 1, 9, 5).translate(0, -0.5, 0), ice, cliff };
  }, []);
  const stuff = useMemo(() => ({
    ground: surface('concrete', [1, 1], [0.27, 0.26, 0.26], { snow: 1, relief: 0.8, rough: [0.62, 0.92] }), stone: surface('concrete', [2, 1], [0.24, 0.235, 0.235], { snow: 1, relief: 0.9, rough: [0.5, 0.9] }),
    pine: coated(new THREE.MeshStandardMaterial({ color: '#23372a', roughness: 0.9, side: THREE.DoubleSide }), { snow: 0.85, relief: 1.2, rough: [0.8, 0.95] }, clock), stem: surface('bark', [1, 2], [0.2, 0.16, 0.13], {}),
    ice: new THREE.MeshPhysicalMaterial({ color: '#b9d3e2', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.72, ior: 1.31 }),
  }), []);
  const pose = useMemo(() => ({ ice: (s: Spot, i: number, o: THREE.Object3D) => { o.scale.set(0.7 + 0.8 * h(i, 421), s.size, 0.7 + 0.8 * h(i, 421)); /* Leans out with the rock face. */ o.rotation.set(-0.2, 0, 0); }, cliff: (s: Spot, i: number, o: THREE.Object3D) => { o.scale.set(s.size * 1.2, s.size * (1 + 0.6 * h(i, 422)), s.size * 0.8); o.rotation.set(0.3 * h(i, 423), s.yaw, 0.3 * h(i, 424)); } }), []);
  const foot = useMemo<V3[]>(() => [-0.8, -0.25, 0.35, 0.9].map((x) => [streamMiddle(LEDGE_Z) + x, WATER_Y + 0.05, LEDGE_Z + 0.95]), []);
  return (
    <>
      <Outdoors look={ALPINE} time={time} range={12} ahead={7} wet={0} />
      <mesh name="AlpineGround" geometry={shapes.ground} material={stuff.ground} castShadow receiveShadow />
      <Many name="Cliff" geometry={shapes.stone} material={stuff.stone} spots={shapes.cliff} pose={pose.cliff} />
      <Many name="StreamStones" geometry={shapes.stone} material={stuff.stone} spots={alpineStones} />
      <mesh name="HeroStone" geometry={shapes.hero} material={stuff.stone} position={[HERO_STONE.x, HERO_STONE.y, HERO_STONE.z]} rotation={[0, HERO_STONE.yaw, 0]} scale={HERO_STONE.size} castShadow receiveShadow />
      <Many name="SpruceStems" geometry={shapes.stem} material={stuff.stem} spots={alpinePines} />
      <Many name="Spruces" geometry={shapes.pine} material={stuff.pine} spots={alpinePines} />
      <Many name="Icicles" geometry={shapes.icicle} material={stuff.ice} spots={shapes.ice} pose={pose.ice} />
      <Stream geometry={shapes.water} time={time} sky={ALPINE.zenith} horizon="#93a3b0" sun="#ffe3c0" sunDir={ALPINE_SUN} haze={ALPINE.haze} />
      <Waterfall at={[streamMiddle(LEDGE_Z), WATER_Y + (LEDGE_UP - 0.1) / 2, LEDGE_Z + 0.42]} width={2.5} height={LEDGE_UP - 0.1} time={time} light="#a9b9c4" shade="#3f5a68" />
      <Smoke from={foot} puffs={9} high={1.3} start={0.5} end={2.1} lifeSec={3.4} color="#b4c2cc" strength={0.2} drift={[0.1, 0, 0.32]} time={time} />
      <Snowfall count={1500} center={[0, 3.2, 3]} size={[17, 8, 19]} time={time} />
    </>
  );
};

// ==== Test 7: rock-cut hall =========================================================================
const TEMPLE: RoomLook = { wall: '#5a4634', ceiling: '#33281f', floor: '#6b5743', window: '#ffe0b0', windowPower: 5, windowSide: [0.6, 0.5, 1], ambient: 0.42 };
const TEMPLE_SUN: V3 = [7.2, 6.4, 3.4];
/** A pillar cut from one block: square foot, eight sides, fluted round shaft, cushion and a square bracket. */
const pillar = () => {
  type Cut = [y: number, r: number, corner: number, flute: number];
  const cuts: Cut[] = [[0, 0.36, 1, 0], [0.62, 0.36, 1, 0], [0.64, 0.33, 1, 0], [0.7, 0.33, 0.9, 0], [0.74, 0.3, 0.35, 0], [1.02, 0.3, 0.35, 0], [1.05, 0.335, 0, 0], [1.1, 0.345, 0, 0], [1.15, 0.335, 0, 0], [1.18, 0.275, 0, 0], [1.22, 0.27, 0, 0.022], [2.3, 0.255, 0, 0.022], [2.34, 0.26, 0, 0], [2.37, 0.3, 0, 0], [2.42, 0.31, 0, 0], [2.47, 0.3, 0, 0], [2.5, 0.262, 0, 0], [2.58, 0.27, 0, 0.012], [2.72, 0.37, 0, 0.03], [2.86, 0.41, 0, 0.035], [2.98, 0.37, 0, 0.03], [3.06, 0.29, 0, 0], [3.1, 0.3, 0.6, 0], [3.13, 0.42, 1, 0], [3.38, 0.42, 1, 0], [3.4, 0.47, 1, 0], [3.62, 0.47, 1, 0]];
  const sides = 96, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const rows = cuts.flatMap((c, i) => (i && c[0] - cuts[i - 1][0] > 0.3 ? [0.33, 0.66, 1].map((t) => c.map((v, k) => cuts[i - 1][k] + (v - cuts[i - 1][k]) * t) as Cut) : [c]));
  rows.forEach(([y, r, corner, flute], j) => { for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2, box = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), eight = 1 / Math.cos(((a + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8);
    const k = r * (corner > 0.5 ? 1 + (Math.min(box, 1.36) - 1) * corner : corner > 0 ? eight : 1) - flute * (0.5 + 0.5 * Math.cos(a * 16)) + 0.004 * noise(i * 0.4, y * 9, 21);
    pos.push(Math.cos(a) * k, y, Math.sin(a) * k); uv.push((i / sides) * 2, y * 0.9);
    if (i < sides && j < rows.length - 1) { const q = j * (sides + 1) + i; idx.push(q, q + sides + 1, q + 1, q + 1, q + sides + 1, q + sides + 2); }
  } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
const block = (w: number, hi: number, d: number, at: V3, steps = 1) => { const g = new THREE.BoxGeometry(w, hi, d, steps, steps, steps).translate(...at), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); uv.setXY(i, (nx > 0.5 ? p.getZ(i) : p.getX(i)) / 1.6, (ny > 0.5 ? p.getZ(i) : p.getY(i)) / 1.6); } return g; };
const revolve = (points: Array<[number, number]>, sides = 40) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
/** Eight petals round a boss, seen from the front: the motif over the door and along the beam. */
const rosette = () => merge([...Array.from({ length: 8 }, (_, i) => { const g = new THREE.SphereGeometry(1, 12, 8).scale(0.2, 0.4, 0.1).translate(0, 0.52, 0); return g.rotateZ((i / 8) * Math.PI * 2); }), new THREE.SphereGeometry(0.22, 16, 10).scale(1, 1, 0.7), new THREE.TorusGeometry(0.98, 0.06, 8, 40)]);
const Temple: React.FC<{ time: number }> = ({ time }) => {
  const { halfWidth: w, height, front, back } = HALL;
  const shapes = useMemo(() => {
    const long = front - back, middle = (front + back) / 2, door = 0.95, high = 2.9, shell: THREE.BufferGeometry[] = [];
    shell.push(block(w * 2 + 1.2, 0.4, long + 0.4, [0, height + 0.2, middle]), block(0.6, height, long, [-w - 0.3, height / 2, middle]));
    // Right wall with an opening for the carved screen.
    shell.push(block(0.6, height, back + 3.4 + 4.2, [w + 0.3, height / 2, back + (back + 3.4 + 4.2) / 2]), block(0.6, height, front - 3.2, [w + 0.3, height / 2, (front + 3.2) / 2]), block(0.6, 0.9, 2.4, [w + 0.3, 0.45, 2]), block(0.6, height - 3.1, 2.4, [w + 0.3, (height + 3.1) / 2, 2]));
    // Back wall round the shrine door, the small room behind it, and beams that rest on the pillars.
    for (const s of [-1, 1]) shell.push(block(w - door, height, 0.6, [s * (door + (w - door) / 2), height / 2, back - 0.3]), block(0.4, 3.4, 2.4, [s * 1.75, 1.7, back - 1.8]), block(0.6, 0.34, long, [s * 1.95, 3.79, middle]));
    shell.push(block(door * 2, height - high, 0.6, [0, (height + high) / 2, back - 0.3]), block(3.9, 3.4, 0.4, [0, 1.7, back - 3.1]), block(3.9, 0.3, 2.8, [0, 3.45, back - 1.8]));
    for (const p of [6.9, 4.3, 1.7, -0.9]) shell.push(block(w * 2, 0.34, 0.5, [0, 4.12, p]));
    // Frame of the door in three set-back bands, a sill and a deep eave above.
    for (let k = 0; k < 3; k++) { const e = door + 0.06 + k * 0.15, y = high + 0.06 + k * 0.15, z = back + 0.13 - k * 0.045; for (const s of [-1, 1]) shell.push(block(0.12, y, 0.26, [s * e, y / 2, z])); shell.push(block(e * 2 + 0.12, 0.12, 0.26, [0, y, z])); }
    shell.push(block(3.3, 0.1, 0.62, [0, 3.52, back + 0.28]), block(3.1, 0.07, 0.5, [0, 3.44, back + 0.22]));
    // Three steps up to the shrine and its plinth.
    for (let k = 0; k < 3; k++) shell.push(block(3.3 - k * 0.22, 0.18, 1.95 - k * 0.3 + 0.05, [0, 0.09 + k * 0.18, back + (1.95 - k * 0.3) / 2]));
    shell.push(block(1.9, 0.54, 2.6, [0, 0.27, back - 1.6]), block(1.3, 0.42, 1, [0, 0.75, back - 1.7]), block(1.1, 0.1, 0.86, [0, 1.01, back - 1.7]));
    const screen: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= 8; i++) screen.push(block(0.12, 2.24, 0.055, [w + 0.12, 2, 0.82 + i * 0.295]));
    for (let j = 0; j <= 7; j++) screen.push(block(0.12, 0.055, 2.42, [w + 0.12, 0.9 + j * 0.315, 2]));
    for (let i = 0; i < 8; i++) for (let j = 0; j < 7; j++) screen.push(new THREE.TorusGeometry(0.105, 0.024, 6, 16).rotateY(Math.PI / 2).translate(w + 0.12, 1.057 + j * 0.315, 0.967 + i * 0.295));
    const roses: Spot[] = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => ({ x: i * 0.34, y: 3.78, z: back + 0.02, yaw: 0, size: 0.14, radius: 0 })).concat([-1, 1].flatMap((s) => [0.95, 1.55, 2.15, 2.75].map((y) => ({ x: s * 1.6, y, z: back + 0.02, yaw: 0, size: 0.19, radius: 0 }))));
    return {
      shell: merge(shell), floor: block(w * 2, 0.2, long, [0, -0.1, middle], 1), pillar: pillar(), screen: merge(screen), rose: rosette(), roses,
      lamp: revolve([[0, 0], [0.034, 0], [0.036, 0.006], [0.02, 0.012], [0.03, 0.02], [0.05, 0.034], [0.054, 0.04], [0.048, 0.038], [0.03, 0.026], [0, 0.024]], 24),
      pot: revolve([[0, 0], [0.13, 0], [0.14, 0.02], [0.09, 0.05], [0.16, 0.12], [0.215, 0.22], [0.2, 0.32], [0.12, 0.39], [0.085, 0.42], [0.09, 0.45], [0.15, 0.49], [0.155, 0.505], [0.14, 0.5], [0.07, 0.46], [0, 0.46]]),
      bud: revolve([[0, 0], [0.07, 0.03], [0.105, 0.09], [0.1, 0.15], [0.055, 0.23], [0, 0.29]], 24),
      stand: revolve([[0, 0], [0.17, 0], [0.175, 0.02], [0.12, 0.04], [0.05, 0.08], [0.026, 0.13], [0.026, 0.3], [0.045, 0.33], [0.026, 0.36], [0.022, 0.72], [0.045, 0.76], [0.024, 0.8], [0.022, 1.02], [0.05, 1.05], [0.13, 1.08], [0.135, 1.095], [0.05, 1.085], [0.018, 1.1], [0.018, 1.2], [0.03, 1.23], [0, 1.28]], 32),
    };
  }, [w, height, front, back]);
  const stuff = useMemo(() => {
    const maps = { rough: [0.72, 0.92] as [number, number] };
    return { stone: surface('concrete', [1, 1], [0.44, 0.35, 0.265], { relief: 1, ...maps }), floor: surface('concrete', [1, 1], [0.36, 0.295, 0.23], { relief: 0.5, ...maps }), carved: surface('concrete', [1, 1], [0.47, 0.375, 0.285], { relief: 0.7, ...maps }), brass: new THREE.MeshStandardMaterial({ color: '#b8873a', metalness: 1, roughness: 0.32 }), leaf: new THREE.MeshStandardMaterial({ color: '#8c3b22', roughness: 0.7 }) };
  }, []);
  const lit = useMemo(() => {
    const stands: Spot[] = [-1, 1].map((s) => ({ x: s * 1.18, y: 0, z: -0.55, yaw: 0, size: 1, radius: 0.17 }));
    const flames: V3[] = [...templeLamps.map((l): V3 => [l.x + 0.03 * Math.cos(l.yaw), l.y + 0.062, l.z + 0.03 * Math.sin(l.yaw)]), ...stands.flatMap((s) => [0, 1, 2, 3, 4].map((k): V3 => [s.x + 0.115 * Math.cos(k * 1.257), 1.12, s.z + 0.115 * Math.sin(k * 1.257)]))];
    return { stands, flames };
  }, []);
  const glow = (i: number, power: number) => power * flameLevel(time, i);
  return (
    <>
      <Indoors look={TEMPLE} backdrop="#d9c6a4" />
      <Backdrop color="#4a3a2a" near={9} far={34} />
      <Sun dir={TEMPLE_SUN} color="#ffd9a0" intensity={9} range={7.5} ahead={4} softness={1.6} />
      <mesh name="TempleShell" geometry={shapes.shell} material={stuff.stone} castShadow receiveShadow />
      <mesh name="TempleFloor" geometry={shapes.floor} material={stuff.floor} receiveShadow />
      <mesh name="JaliScreen" geometry={shapes.screen} material={stuff.carved} castShadow receiveShadow />
      <Many name="Pillars" geometry={shapes.pillar} material={stuff.carved} spots={templePillars} />
      <Many name="Rosettes" geometry={shapes.rose} material={stuff.carved} spots={shapes.roses} />
      <Many name="Diyas" geometry={shapes.lamp} material={stuff.brass} spots={templeLamps} />
      <Many name="LampStands" geometry={shapes.stand} material={stuff.brass} spots={lit.stands} />
      <mesh name="BrassPot" geometry={shapes.pot} material={stuff.brass} position={[0, 1.06, back - 1.7]} castShadow receiveShadow />
      <mesh name="PotBud" geometry={shapes.bud} material={stuff.leaf} position={[0, 1.5, back - 1.7]} castShadow />
      <ContactPatches spots={templePillars} grow={3.6} strength={0.9} /><ContactPatches spots={[...templeLamps, ...lit.stands]} grow={3.2} lift={0.006} />
      <DiyaFlame at={lit.flames} time={time} />
      <pointLight position={[0, 0.5, 0.2]} color="#ffb476" intensity={glow(1, 3)} distance={6} decay={2} />
      <pointLight position={[-1.05, 1.35, -0.4]} color="#ffb476" intensity={glow(14, 3.2)} distance={6.5} decay={2} />
      <pointLight position={[1.05, 1.35, -0.4]} color="#ffb476" intensity={glow(19, 3.2)} distance={6.5} decay={2} />
      <pointLight position={[0, 2.2, back - 1]} color="#ffbd80" intensity={glow(16, 7)} distance={6} decay={2} />
      <LightShafts at={Array.from({ length: 7 }, (_, i): V3 => [1.7, 1.55 + 0.1 * (i % 3), 0.75 + i * 0.22])} dir={TEMPLE_SUN} length={5.6} width={0.26} color="#ffd9a0" strength={0.12} time={time} />
      <Smoke from={[[-1.18, 1.18, -0.55], [0.42, 1.12, back - 1.35]]} puffs={16} high={2} start={0.035} end={0.42} lifeSec={6.5} color="#b8a488" strength={0.16} time={time} />
      <Motes spots={[[1.4, 1.6, 1.6], [0.4, 1.1, 1.3]]} count={70} spread={[2.2, 1.9, 1.8]} color="#ffe0ac" strength={0.6} time={time} />
      <Motes spots={[[0, 0.12, 0], [-1.18, 1.2, -0.55], [1.18, 1.2, -0.55]]} count={36} spread={[0.7, 0.05, 0.5]} color="#ff9a3c" strength={0.9} size={0.005} rise={0.9} time={time} />
      <FallingLeaves count={90} center={[0, 0, 0.5]} size={[3.2, 3.4, 3.4]} floor={0.004} colors={['#c8641c', '#d98a1f', '#b8421a', '#e0a83a']} length={0.034} time={time} />
    </>
  );
};

// ==== The three compositions ========================================================================
export type AcceptanceId = 'test-05-forest' | 'test-06-water-snow' | 'test-07-rock-cut-temple';
export const ACCEPTANCE: Record<AcceptanceId, { preset: CameraPresetId; lens: FocalLengthMm; orientation: VideoOrientation; durationSec: number; exposure: number; warm: number; scene: React.FC<{ time: number }> }> = {
  'test-05-forest': { preset: 'gentle-orbit', lens: 35, orientation: 'landscape', durationSec: 6, exposure: 1.05, warm: 0.4, scene: Forest },
  'test-06-water-snow': { preset: 'oppenheimer-atmospheric-pullback', lens: 40, orientation: 'landscape', durationSec: 6, exposure: 0.95, warm: 0.35, scene: Alpine },
  'test-07-rock-cut-temple': { preset: 'whip-tilt-to-reveal', lens: 35, orientation: 'portrait', durationSec: 6, exposure: 1.15, warm: 0.5, scene: Temple },
};
export const AcceptanceScene: React.FC<{ id: AcceptanceId; cost?: boolean }> = ({ id, cost = false }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), t = ACCEPTANCE[id], time = frame / fps, Scene = t.scene;
  clock.value = time;
  return (
    <AbsoluteFill style={{ backgroundColor: '#1a1a18' }}>
      <SplitTone amount={t.warm}>
        <CinemaCanvas fov={focalLengthToFovDeg(t.lens, t.orientation).vFovDeg} exposure={t.exposure} contrast={1.06} saturation={1.08}>
          <PresetCamera preset={t.preset} focalLengthMm={t.lens} time={time} durationSec={t.durationSec} orientation={t.orientation} />
          <Scene time={time} /><Cost show={cost} />
        </CinemaCanvas>
      </SplitTone>
      {cost && <div id="cost" style={{ position: 'absolute', left: 40, top: 40, font: '600 30px "Noto Sans", system-ui, sans-serif', color: '#fff', textShadow: '0 2px 6px #000' }} />}
    </AbsoluteFill>
  );
};
