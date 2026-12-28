import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CeilingFan } from '../lifeInMotion/physicsSystems';
import { getContactShadowTexture } from '../surat/suratTextures';
import { Indoors, SKY, SkyDome, Sun, type RoomLook, type SkyLook } from './Atmosphere';
import { Curtain } from './Curtain';
import { MirrorSurface } from './MirrorSurface';
import { cell } from './noise';
import { Neighbours } from './Neighbours';
import { surface, weathered, type SurfaceName } from './surfaces';
import { Tree } from './Tree';

export type V3 = [number, number, number];

const materials = new Map<string, THREE.Material>();
const once = <M extends THREE.Material>(key: string, make: () => M): M => { let m = materials.get(key); if (!m) { m = make(); materials.set(key, m); } return m as M; };

/** Polished timber. Blocks and rods lay it at true size with the grain along their length; `across` turns it on other shapes. */
export const timber = (name: 'teak' | 'darkwood' | 'planks' = 'teak', across = false, tint = '#ffffff') => once(`t${name}${across}${tint}`, () => {
  const maps = surface(name, [1, 1], 0.5, 512);
  return new THREE.MeshPhysicalMaterial({ ...maps, color: tint, roughness: 0.85, clearcoat: 0.16, clearcoatRoughness: 0.4, normalScale: new THREE.Vector2(0.35, 0.35), userData: { grain: name === 'teak' ? 0.8 : 1.1, across } });
});
export const wallPaint = (color: string, stain = 0.1) => once(`w${color}${stain}`, () => weathered(new THREE.MeshStandardMaterial({ ...surface('plaster', [1, 1], 0.6, 512), color, roughness: 1, normalScale: new THREE.Vector2(0.3, 0.3), userData: { metres: 1.9 } }), { stain, scale: 0.7, damp: 0.1 }));
export const fabric = (color: string, repeat = 1) => once(`f${color}${repeat}`, () => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(color) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vF;').replace('#include <color_fragment>', `#include <color_fragment>
      { float k = 1.0 - smoothstep( 0.0005, 0.0025, length( fwidth( vF ) ) ); vec3 q = vF * 1800.0; diffuseColor.rgb *= 1.0 + 0.1 * k * ( sin( q.x ) * sin( q.y ) + sin( q.y ) * sin( q.z ) + sin( q.x ) * sin( q.z ) ); }`);
  };
  m.customProgramCacheKey = () => 'fabric';
  return m;
});
export const metal = (color = '#b9bdbd', roughness = 0.3) => once(`m${color}${roughness}`, () => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness }));
export const plain = (color: string, roughness = 0.6) => once(`p${color}${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }));

/** Box whose texture keeps its real size on every face, however long the wall is. */
const metricBox = (w: number, h: number, d: number, metres: number) => {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < 24; i++) { const f = Math.floor(i / 4), [a, b] = f < 2 ? [d, h] : f < 4 ? [w, d] : [w, h]; uv.setXY(i, (uv.getX(i) * a) / metres, (uv.getY(i) * b) / metres); }
  return g;
};
/** Lays timber along the longest side of a part (texture V follows the grain), each part cut from another piece of the board. */
const grained = (g: THREE.BufferGeometry, size: V3, metres: number, seed: number) => {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2), long = size.indexOf(Math.max(...size));
  const du = cell(Math.floor(seed * 97) & 255, 3, 5), dv = cell(Math.floor(seed * 41) & 255, 9, 5);
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], face = a.indexOf(Math.max(...a));
    const rest = [0, 1, 2].filter((k) => k !== face), v = rest.includes(long) ? long : rest[0], u = rest.find((k) => k !== v)!;
    uv[i * 2] = q[u] / metres + du; uv[i * 2 + 1] = q[v] / metres + dv;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};
const seedOf = (a: V3, b: V3) => Math.abs(a[0] * 3.7 + a[1] * 5.3 + a[2] * 7.9 + b[0] * 1.3 + b[1] * 2.1 + b[2] * 0.7) % 50;
const Board: React.FC<{ at: V3; size: V3; m: THREE.Material; rot?: V3; round?: number }> = ({ at, size: [w, h, d], m, rot, round }) => {
  const seed = seedOf(at, [w, h, d]);
  const g = useMemo(() => grained(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), [w, h, d], m.userData.grain, seed), [w, h, d, m, round, seed]);
  return <mesh geometry={g} position={at} rotation={rot} material={m} castShadow receiveShadow />;
};
const Wall: React.FC<{ at: V3; size: V3; m: THREE.Material; rot?: V3 }> = ({ at, size: [w, h, d], m, rot }) => {
  const g = useMemo(() => metricBox(w, h, d, m.userData.metres), [w, h, d, m]);
  return <mesh geometry={g} position={at} rotation={rot} material={m} castShadow receiveShadow />;
};
export const Block: React.FC<{ at: V3; size: V3; m: THREE.Material; rot?: V3; round?: number }> = ({ at, size, m, rot, round }) => m.userData.metres ? <Wall at={at} size={size} m={m} rot={rot} /> : m.userData.grain ? <Board at={at} size={size} m={m} rot={rot} round={round} /> : round
  ? <RoundedBox args={size} radius={round} smoothness={4} position={at} rotation={rot} castShadow receiveShadow><primitive object={m} attach="material" /></RoundedBox>
  : <mesh position={at} rotation={rot} material={m} castShadow receiveShadow><boxGeometry args={size} /></mesh>;
export const Rod: React.FC<{ a: V3; b: V3; r: number; m: THREE.Material }> = ({ a, b, r, m }) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), grain = m.userData.grain as number | undefined, seed = seedOf(a, b);
  const g = useMemo(() => {
    const c = new THREE.CylinderGeometry(r, r, L, 14), uv = c.getAttribute('uv') as THREE.BufferAttribute;
    if (grain) for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * r) / grain + cell(Math.floor(seed * 97) & 255, 3, 5), (uv.getY(i) * L) / grain + cell(Math.floor(seed * 41) & 255, 9, 5));
    return c;
  }, [r, L, grain, seed]);
  return <mesh castShadow receiveShadow geometry={g} material={m} position={A.clone().add(B).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())} />;
};

/** Darkening where furniture meets the floor. */
export const Grounding: React.FC<{ at?: [number, number]; size: [number, number]; y?: number; strength?: number }> = ({ at = [0, 0], size, y = 0.006, strength = 0.6 }) => (
  <mesh position={[at[0], y, at[1]]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={size} /><meshBasicMaterial map={getContactShadowTexture()} transparent opacity={strength} depthWrite={false} /></mesh>
);

const rugs = new Map<string, THREE.CanvasTexture>();
/** Hand-woven dhurrie: border bands, diamonds, uneven yarn and a cotton fringe. */
export const Rug: React.FC<{ at: [number, number]; size: [number, number]; color: string; accent: string }> = ({ at, size: [w, d], color, accent }) => {
  const map = useMemo(() => {
    const key = color + accent, hit = rugs.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas'); c.width = 768; c.height = 512;
    const x = c.getContext('2d')!;
    x.fillStyle = color; x.fillRect(0, 0, 768, 512); x.strokeStyle = accent; x.fillStyle = accent;
    for (const [i, t] of [[26, 10], [48, 4], [86, 4]]) { x.lineWidth = t; x.strokeRect(i, i, 768 - i * 2, 512 - i * 2); }
    for (let i = 0; i < 26; i++) for (const y of [67, 445]) { const cx = 78 + i * 24.5; x.beginPath(); x.moveTo(cx - 8, y); x.lineTo(cx, y - 9); x.lineTo(cx + 8, y); x.lineTo(cx, y + 9); x.fill(); }
    x.lineWidth = 5; for (let i = 0; i < 5; i++) for (const k of [1, 0.55]) { const cx = 384 + (i - 2) * 112; x.beginPath(); x.moveTo(cx - 50 * k, 256); x.lineTo(cx, 256 - 100 * k); x.lineTo(cx + 50 * k, 256); x.lineTo(cx, 256 + 100 * k); x.closePath(); x.stroke(); }
    for (let y = 0; y < 512; y += 2) { x.fillStyle = `rgba(${cell(y, 3, 6) > 0.5 ? '255,240,215' : '0,0,0'},${0.03 + 0.09 * cell(y, 9, 6)})`; x.fillRect(0, y, 768, 1.4); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; rugs.set(key, t);
    return t;
  }, [color, accent]);
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.0055, 0]} receiveShadow castShadow><boxGeometry args={[w, 0.009, d]} /><meshStandardMaterial map={map} roughness={0.98} /></mesh>
      {[-1, 1].flatMap((s) => Array.from({ length: Math.round(d / 0.035) }, (_, i) => <mesh key={`${s}${i}`} position={[s * (w / 2 + 0.03), 0.003, -d / 2 + (i + 0.5) * 0.035]} rotation={[0, 0.5 * (cell(i, s + 5, 2) - 0.5), 0]} material={plain('#d9ccb2', 0.98)}><boxGeometry args={[0.062, 0.003, 0.007]} /></mesh>))}
    </group>
  );
};

let edge: THREE.CanvasTexture | null = null;
const edgeTexture = () => {
  if (edge) return edge;
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d')!, im = x.createImageData(4, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 4; i++) im.data[(j * 4 + i) * 4 + 3] = 255 * Math.pow(j / 127, 2.4);
  x.putImageData(im, 0, 0);
  edge = new THREE.CanvasTexture(c);
  return edge;
};
/** Soft corner occlusion strip; its dark edge sits on the local -y side. */
export const Crease: React.FC<{ at: V3; rot: V3; length: number; depth?: number; strength?: number }> = ({ at, rot, length, depth = 0.45, strength = 0.34 }) => (
  <group position={at} rotation={rot}><mesh position={[0, depth / 2, 0]}><planeGeometry args={[length, depth]} /><meshBasicMaterial map={edgeTexture()} transparent opacity={strength} depthWrite={false} polygonOffset polygonOffsetFactor={-1} /></mesh></group>
);

/** Creases for a box-shaped room: floor and ceiling lines plus the two far corners. */
export const RoomCreases: React.FC<{ x: number; zBack: number; zFront: number; h: number; y?: number; strength?: number }> = ({ x, zBack, zFront, h, y = 0, strength }) => {
  const L = zFront - zBack, mid = (zFront + zBack) / 2, e = 0.004, H = Math.PI / 2;
  return (
    <group>
      <Crease at={[0, y + e, zBack]} rot={[H, 0, 0]} length={x * 2} strength={strength} />
      <Crease at={[0, y, zBack + e]} rot={[0, 0, 0]} length={x * 2} strength={strength} />
      <Crease at={[0, y + h, zBack + e]} rot={[0, 0, Math.PI]} length={x * 2} strength={strength} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Crease at={[s * x, y + e, mid]} rot={[H, 0, s * H]} length={L} strength={strength} />
          <Crease at={[s * (x - e), y, mid]} rot={[0, -s * H, 0]} length={L} strength={strength} />
          <Crease at={[s * (x - e), y + h, mid]} rot={[0, -s * H, Math.PI]} length={L} strength={strength} />
          <Crease at={[s * x, y + h / 2, zBack + e]} rot={[0, 0, s * H]} length={h} strength={strength} />
        </group>
      ))}
    </group>
  );
};

/** Hazy neighbourhood seen through a window. */
const Outlook: React.FC<{ time: number; tint: string }> = ({ time, tint }) => {
  return (
    <group>
      <Neighbours haze={tint} />
      <Tree position={[0.9, -4.6, -9.5]} time={time} seed={2} leafy={0.5} />
    </group>
  );
};

/** Home room: thick walls, glazed and barred window, real sun through it, cloth curtains, polished floor. */
export const HomeRoom: React.FC<{
  time: number; wall: string; curtain: string; look?: SkyLook; sunColor?: string; sunPower?: number; sunDir?: V3;
  floor?: SurfaceName; floorTint?: string; wind?: number; ambient?: number; fan?: boolean;
}> = ({ time, wall, curtain, look = SKY.morning, sunColor = '#ffe8c8', sunPower = 7, sunDir = [0.36, 0.62, -0.72], floor = 'terrazzo', floorTint = '#ffffff', wind = 1, ambient = 1.05, fan = true }) => {
  const W = 4.2, H = 3.1, back = -3.7, front = 4.4;
  const paint = wallPaint(wall), white = wallPaint('#ebe6da', 0.06), frame = timber('darkwood');
  const room = useMemo<RoomLook>(() => ({ wall, ceiling: '#e9e3d6', floor: '#9b9182', window: '#dfe9f5', windowPower: 7, windowSide: [0.05, 0.08, -1], ambient }), [wall, ambient]);
  const ground = useMemo(() => new THREE.PlaneGeometry(W * 2, front - back), []);
  const tiles = useMemo(() => new THREE.MeshStandardMaterial({ ...surface(floor, floor === 'planks' ? [6, 6] : [7, 6.75], 0.25, 512), color: floorTint, roughness: 1 }), [floor, floorTint]);
  const lit = useMemo(() => ({ center: [0, 1.7] as [number, number], half: [0.96, 0.76] as [number, number], wallZ: back, sheer: 0.32 }), []);
  const mid = (front + back) / 2, L = front - back;
  return (
    <group name="HomeRoom">
      <Indoors look={room} backdrop={look.horizon} />
      <SkyDome look={look} time={time} />
      <Sun dir={sunDir} color={sunColor} intensity={sunPower} range={6.5} ahead={4} softness={2.6} />
      <Outlook time={time} tint={look.horizon} />
      <MirrorSurface geometry={ground} material={tiles} height={0} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, mid]} time={time} look={{ f0: 0.035, strength: 0.62, blur: 3.4 }} resolution={720} />
      {/* Window wall with a real opening */}
      {[-1, 1].map((s) => <Block key={s} at={[(s * (W + 1.5)) / 2, H / 2, back - 0.12]} size={[W - 0.5, H + 0.6, 0.24]} m={paint} />)}
      <Block at={[0, 0.3, back - 0.12]} size={[2, 1.2, 0.24]} m={paint} />
      <Block at={[0, 2.95, back - 0.12]} size={[2, 0.9, 0.24]} m={paint} />
      {/* Side, front and top close the room so only the window lets the sun in */}
      <Block at={[-W - 0.12, H / 2, mid]} size={[0.24, H + 0.6, L + 0.5]} m={paint} />
      <Block at={[W + 0.12, H / 2, mid]} size={[0.24, H, L + 0.5]} m={paint} />
      <Block at={[0, H / 2, front + 0.12]} size={[W * 2 + 0.5, H, 0.24]} m={paint} />
      <Block at={[0, H + 0.1, mid]} size={[W * 2 + 0.6, 0.2, L + 0.6]} m={white} />
      {/* Skirting and cornice */}
      <Block at={[0, 0.05, back + 0.008]} size={[W * 2, 0.1, 0.016]} m={plain('#6d5f50', 0.4)} />
      <Block at={[0, H - 0.04, back + 0.03]} size={[W * 2, 0.08, 0.06]} m={white} />
      {[-1, 1].map((s) => <group key={s}><Block at={[s * (W - 0.008), 0.05, mid]} size={[0.016, 0.1, L]} m={plain('#6d5f50', 0.4)} /><Block at={[s * (W - 0.03), H - 0.04, mid]} size={[0.06, 0.08, L]} m={white} /></group>)}
      <RoomCreases x={W} zBack={back} zFront={front} h={H} />
      {/* Window joinery, safety bars, stone sill */}
      {[-0.96, 0, 0.96].map((x) => <Block key={x} at={[x, 1.7, back - 0.1]} size={[0.07, 1.6, 0.09]} m={frame} />)}
      {[0.94, 2.46].map((y) => <Block key={y} at={[0, y, back - 0.1]} size={[2, 0.07, 0.09]} m={timber('darkwood', true)} />)}
      <Block at={[0, 2.02, back - 0.1]} size={[2, 0.045, 0.06]} m={timber('darkwood', true)} />
      {Array.from({ length: 13 }, (_, i) => <Rod key={i} a={[-0.88 + i * 0.1467, 0.95, back - 0.18]} b={[-0.88 + i * 0.1467, 2.45, back - 0.18]} r={0.0055} m={metal('#4c4a46', 0.5)} />)}
      <Block at={[0, 0.885, back - 0.01]} size={[2.1, 0.035, 0.1]} m={plain('#b9b1a4', 0.25)} />
      <mesh position={[0, 1.7, back - 0.1]}><planeGeometry args={[1.9, 1.5]} /><meshPhysicalMaterial color="#e6eff0" transparent opacity={0.07} roughness={0.03} depthWrite={false} /></mesh>
      {/* Curtains on a brass rod */}
      <Rod a={[-1.55, 2.66, back + 0.15]} b={[1.55, 2.66, back + 0.15]} r={0.013} m={metal('#8d6b39', 0.35)} />
      {[-1.55, 1.55].map((x) => <mesh key={x} position={[x, 2.66, back + 0.15]} material={metal('#8d6b39', 0.35)}><sphereGeometry args={[0.028, 20, 16]} /></mesh>)}
      <Curtain position={[-1.12, 2.63, back + 0.15]} width={0.74} height={2.5} color={curtain} time={time} wind={wind * 1.7} lit={lit} />
      <Curtain position={[1.12, 2.63, back + 0.15]} width={0.74} height={2.5} color={curtain} time={time} wind={wind * 1.7} phase={2.3} lit={lit} />
      {fan && <CeilingFan position={[0, 2.72, -0.6]} time={time} speed={2.4} />}
      {/* Switchboard and socket */}
      <Block at={[-W + 0.008, 1.32, 1.15]} size={[0.016, 0.13, 0.24]} m={plain('#e9e6dc', 0.35)} round={0.006} />
      {[-0.07, -0.02, 0.03, 0.08].map((z) => <Block key={z} at={[-W + 0.018, 1.32, 1.15 + z]} size={[0.008, 0.05, 0.024]} m={plain('#d8d4c8', 0.3)} rot={[0, 0, 0.1]} />)}
    </group>
  );
};

/** Solid timber chair, seat at 0.45 m unless given. Faces local +z. */
export const Chair: React.FC<{ at: V3; ry?: number; seat?: number; k?: number; cushion?: string; wood?: 'teak' | 'darkwood' }> = ({ at, ry = 0, seat = 0.45, k = 1, cushion, wood = 'teak' }) => {
  const m = timber(wood), h = timber(wood, true), w = 0.2 * k, d = 0.2 * k;
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Grounding size={[0.85 * k, 0.85 * k]} strength={0.5} />
      <Block at={[0, seat - 0.018, 0]} size={[0.45 * k, 0.034, 0.44 * k]} m={h} round={0.012} />
      {cushion && <Block at={[0, seat + 0.012, 0.005]} size={[0.41 * k, 0.05, 0.4 * k]} m={fabric(cushion)} round={0.022} />}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Rod a={[s * w, seat - 0.03, d]} b={[s * w * 1.04, 0, d * 1.05]} r={0.018 * k} m={m} />
          <Rod a={[s * w, seat - 0.03, -d]} b={[s * w * 1.04, 0, -d * 1.18]} r={0.018 * k} m={m} />
          <Rod a={[s * w, seat - 0.03, -d]} b={[s * w * 0.98, seat + 0.46 * k, -d * 1.42]} r={0.018 * k} m={m} />
          <Rod a={[s * w, seat * 0.42, d]} b={[s * w, seat * 0.42, -d * 1.1]} r={0.011 * k} m={m} />
        </group>
      ))}
      <Block at={[0, seat + 0.42 * k, -d * 1.4]} size={[0.44 * k, 0.09 * k, 0.024]} m={h} rot={[-0.18, 0, 0]} round={0.01} />
      <Block at={[0, seat + 0.13 * k, -d * 1.14]} size={[0.38 * k, 0.035, 0.018]} m={h} rot={[-0.18, 0, 0]} />
      {[-0.13, -0.065, 0, 0.065, 0.13].map((x) => <Rod key={x} a={[x * k, seat + 0.13 * k, -d * 1.14]} b={[x * k, seat + 0.4 * k, -d * 1.38]} r={0.0085} m={m} />)}
    </group>
  );
};

export const Table: React.FC<{ at: V3; ry?: number; size: V3; wood?: 'teak' | 'darkwood'; children?: React.ReactNode }> = ({ at, ry = 0, size: [w, h, d], wood = 'teak', children }) => {
  const m = timber(wood), a = timber(wood, true);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Grounding size={[w * 1.35, d * 1.6]} strength={0.6} />
      <Block at={[0, h - 0.018, 0]} size={[w, 0.036, d]} m={a} round={0.012} />
      {[-1, 1].map((s) => <Block key={s} at={[0, h - 0.085, s * (d / 2 - 0.07)]} size={[w - 0.16, 0.1, 0.022]} m={a} />)}
      {[-1, 1].map((s) => <Block key={s} at={[s * (w / 2 - 0.07), h - 0.085, 0]} size={[0.022, 0.1, d - 0.16]} m={a} />)}
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <mesh key={`${x}${z}`} position={[x * (w / 2 - 0.07), (h - 0.036) / 2, z * (d / 2 - 0.07)]} rotation={[0, Math.PI / 4, 0]} material={m} castShadow receiveShadow><cylinderGeometry args={[0.044, 0.03, h - 0.036, 4]} /></mesh>))}
      <group position={[0, h, 0]}>{children}</group>
    </group>
  );
};

/** Two-door wooden almirah with raised panels. Faces local +z. */
export const Almirah: React.FC<{ at: V3; ry?: number; wood?: 'teak' | 'darkwood' }> = ({ at, ry = 0, wood = 'teak' }) => {
  const m = timber(wood), a = timber(wood, true);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Grounding size={[1.7, 1.1]} strength={0.7} />
      <Block at={[0, 1.08, 0]} size={[1.16, 2, 0.56]} m={m} />
      <Block at={[0, 2.11, 0.015]} size={[1.26, 0.07, 0.64]} m={a} round={0.015} /><Block at={[0, 0.05, 0.01]} size={[1.2, 0.1, 0.58]} m={a} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.282, 1.09, 0.288]}>
          <Block at={[0, 0, 0]} size={[0.55, 1.9, 0.024]} m={m} round={0.006} />
          {[0.47, -0.42].map((y, i) => <group key={y}><Block at={[0, y, 0.014]} size={[0.4, i ? 0.88 : 0.76, 0.012]} m={plain('#3b2413', 0.6)} /><Block at={[0, y, 0.02]} size={[0.35, i ? 0.83 : 0.71, 0.018]} m={m} round={0.007} /></group>)}
          <Rod a={[-s * 0.235, -0.05, 0.035]} b={[-s * 0.235, 0.07, 0.035]} r={0.006} m={metal('#a98247', 0.3)} />
        </group>
      ))}
    </group>
  );
};

const pictures = new Map<number, THREE.CanvasTexture>();
/** Faded landscape prints (river, ghats, trees); never a portrait of a real person. */
const picture = (seed: number) => {
  let t = pictures.get(seed);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = 320; c.height = 224;
  const x = c.getContext('2d')!, r = (i: number) => cell((i * 11 + seed * 37) & 255, (i * 5 + seed * 13) & 255, 9);
  const g = x.createLinearGradient(0, 0, 0, 224); g.addColorStop(0, '#c9bda2'); g.addColorStop(0.55, '#e2d2b0'); g.addColorStop(1, '#8f8468'); x.fillStyle = g; x.fillRect(0, 0, 320, 224);
  for (let l = 0; l < 4; l++) {
    x.fillStyle = ['#a99f87', '#877f69', '#665f4d', '#474233'][l]; x.beginPath(); x.moveTo(0, 224);
    for (let i = 0; i <= 32; i++) x.lineTo(i * 10, 104 + l * 25 - 26 * r(i / 4 + l * 40 | 0) - 8 * r(i + l * 60) - (l === 2 && i > 10 && i < 15 ? 22 : 0));
    x.lineTo(320, 224); x.fill();
  }
  x.fillStyle = 'rgba(232,218,186,0.55)'; for (let i = 0; i < 26; i++) x.fillRect(r(i + 200) * 300, 172 + i * 2, 20 + 50 * r(i + 300), 1);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; pictures.set(seed, t);
  return t;
};
export const Picture: React.FC<{ at: V3; ry?: number; size?: [number, number]; seed: number }> = ({ at, ry = 0, size: [w, h] = [0.56, 0.4], seed }) => (
  <group position={at} rotation={[0, ry, 0]}>
    <group rotation={[0.03, 0, 0.004 * (seed % 5 - 2)]}>
      {[-1, 1].map((s) => <Block key={s} at={[0, s * (h / 2 + 0.012), 0.014]} size={[w + 0.05, 0.026, 0.028]} m={timber('darkwood', true)} />)}
      {[-1, 1].map((s) => <Block key={s} at={[s * (w / 2 + 0.012), 0, 0.014]} size={[0.026, h, 0.028]} m={timber('darkwood')} />)}
      <mesh position={[0, 0, 0.006]}><planeGeometry args={[w, h]} /><meshStandardMaterial color="#e9e1cf" roughness={0.9} /></mesh>
      <mesh position={[0, 0, 0.008]}><planeGeometry args={[w - 0.1, h - 0.1]} /><meshStandardMaterial map={picture(seed)} roughness={0.85} /></mesh>
      <mesh position={[0, 0, 0.012]}><planeGeometry args={[w, h]} /><meshPhysicalMaterial color="#ffffff" transparent opacity={0.07} roughness={0.04} depthWrite={false} /></mesh>
    </group>
  </group>
);

/** Wall clock that really runs: `time` is added to the starting hour. */
export const WallClock: React.FC<{ at: V3; ry?: number; hour: number; time: number; r?: number }> = ({ at, ry = 0, hour, time, r = 0.15 }) => {
  const sec = hour * 3600 + time, hand = (turn: number, len: number, w: number, z: number) => (
    <group rotation={[0, 0, -turn * Math.PI * 2]}><mesh position={[0, len / 2 - 0.012, z]} material={plain('#1c1b1a', 0.4)}><boxGeometry args={[w, len, 0.002]} /></mesh></group>
  );
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <mesh position={[0, 0, 0.018]} castShadow material={plain('#2b2723', 0.35)}><torusGeometry args={[r, 0.012, 14, 56]} /></mesh>
      <mesh position={[0, 0, 0.01]}><circleGeometry args={[r, 48]} /><meshStandardMaterial color="#efeadd" roughness={0.6} /></mesh>
      {Array.from({ length: 60 }, (_, i) => <mesh key={i} position={[Math.sin(i * 0.10472) * r * 0.87, Math.cos(i * 0.10472) * r * 0.87, 0.0115]} rotation={[0, 0, -i * 0.10472]} material={plain('#1c1b1a', 0.4)}><planeGeometry args={[i % 5 ? 0.0012 : 0.004, i % 5 ? 0.006 : 0.017]} /></mesh>)}
      {hand((sec / 43200) % 1, r * 0.52, 0.007, 0.014)}{hand((sec / 3600) % 1, r * 0.78, 0.0048, 0.017)}{hand((Math.floor(sec) / 60) % 1, r * 0.8, 0.0018, 0.02)}
    </group>
  );
};

const SPINES = ['#6c2f2a', '#2f4a5a', '#8a7443', '#3f523c', '#54402f', '#7b6a5a', '#343a48', '#9a5b3a'];
/** Row of real-sized books standing on a shelf along local x. */
export const Books: React.FC<{ at: V3; ry?: number; length: number; seed: number }> = ({ at, ry = 0, length, seed }) => {
  const books = useMemo(() => {
    const out: Array<{ x: number; w: number; h: number; d: number; c: string; lean: number }> = [];
    for (let x = 0, i = 0; ; i++) {
      const r = (k: number) => cell((i * 7 + k * 31) & 255, (seed * 19 + k) & 255, 4), w = 0.016 + 0.03 * r(1);
      if (x + w > length) break;
      out.push({ x: x + w / 2, w: w - 0.0015, h: 0.18 + 0.09 * r(2), d: 0.13 + 0.05 * r(3), c: SPINES[Math.floor(r(4) * SPINES.length)], lean: r(5) > 0.93 ? 0.1 : 0 });
      x += w;
    }
    return out;
  }, [length, seed]);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      {books.map((b, i) => (
        <group key={i} position={[b.x - length / 2, b.h / 2, 0]} rotation={[0, 0, b.lean]}>
          <Block at={[0, 0, 0]} size={[b.w, b.h, b.d]} m={plain(b.c, 0.75)} />
          <mesh position={[0, b.h * 0.28, b.d / 2 + 0.0008]}><planeGeometry args={[b.w * 0.8, 0.012]} /><meshStandardMaterial color="#c9ab63" roughness={0.45} metalness={0.4} /></mesh>
        </group>
      ))}
    </group>
  );
};
export const Bookcase: React.FC<{ at: V3; ry?: number }> = ({ at, ry = 0 }) => (
  <group position={at} rotation={[0, ry, 0]}>
    <Grounding size={[1.7, 0.8]} strength={0.65} />
    {[-0.62, 0.62].map((x) => <Block key={x} at={[x, 0.95, 0]} size={[0.026, 1.9, 0.28]} m={timber()} />)}
    <Block at={[0, 0.95, -0.135]} size={[1.24, 1.9, 0.01]} m={timber()} />
    {[0.06, 0.43, 0.8, 1.17, 1.54, 1.89].map((y, i) => <group key={y}><Block at={[0, y, 0]} size={[1.24, 0.024, 0.28]} m={timber('teak', true)} />{i < 5 && <Books at={[i % 2 ? -0.08 : 0.05, y + 0.012, 0.02]} length={i % 2 ? 1.0 : 1.1} seed={i + 1} />}</group>)}
  </group>
);

/** Turned cup shape used for steel tumblers, planters and bottles. */
export const Turned: React.FC<{ at: V3; profile: Array<[number, number]>; m: THREE.Material; rot?: V3 }> = ({ at, profile, m, rot }) => {
  const g = useMemo(() => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 36), [profile]);
  return <mesh geometry={g} position={at} rotation={rot} material={m} castShadow receiveShadow />;
};
const TUMBLER: Array<[number, number]> = [[0, 0], [0.026, 0], [0.028, 0.004], [0.036, 0.095], [0.037, 0.097], [0.034, 0.095], [0.026, 0.006], [0, 0.005]];
export const Tumbler: React.FC<{ at: V3 }> = ({ at }) => <Turned at={at} profile={TUMBLER} m={metal('#c4c8c8', 0.22)} />;
const POT: Array<[number, number]> = [[0, 0], [0.12, 0], [0.135, 0.02], [0.17, 0.24], [0.19, 0.25], [0.19, 0.29], [0.165, 0.29], [0.155, 0.25], [0, 0.24]];
/** Terracotta pot with arching leaves (money plant / areca feel). */
export const Plant: React.FC<{ at: V3; time: number; seed?: number; k?: number }> = ({ at, time, seed = 1, k = 1 }) => {
  const leaf = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.1, 1, 4, 14), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, x = p.getX(i) * Math.sin(Math.min(1, t * 1.04) * Math.PI * 0.93 + 0.12) * 1.5; p.setXYZ(i, x, t * (1 - 0.32 * t * t), 0.55 * t * t + Math.abs(x) * 0.5); }
    g.computeVertexNormals();
    return g;
  }, []);
  const r = (i: number, j: number) => cell((i * 9 + seed * 41) & 255, j, 3);
  return (
    <group position={at} scale={k}>
      <Grounding size={[0.8, 0.8]} strength={0.6} />
      <Turned at={[0, 0, 0]} profile={POT} m={once('terracotta', () => weathered(new THREE.MeshStandardMaterial({ color: '#a3583a', roughness: 0.95 }), { stain: 0.5, scale: 5 }))} />
      <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} material={plain('#33261b', 1)}><circleGeometry args={[0.16, 24]} /></mesh>
      {Array.from({ length: 22 }, (_, i) => (
        <mesh key={i} geometry={leaf} position={[0.05 * (r(i, 1) - 0.5), 0.25, 0.05 * (r(i, 2) - 0.5)]} rotation={[0.02 * Math.sin(time * 1.3 + i), i * 2.4 + r(i, 3), 0]} scale={[0.8 + 0.5 * r(i, 4), 0.5 + 0.55 * r(i, 5), 0.5 + 0.7 * r(i, 6)]} castShadow receiveShadow>
          <meshPhysicalMaterial color={['#40592c', '#4d6a31', '#5b7738'][i % 3]} roughness={0.5} side={THREE.DoubleSide} clearcoat={0.25} />
        </mesh>
      ))}
    </group>
  );
};
