import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { weathered } from '../world/surfaces';
import { createLicensePlateTexture, getContactShadowTexture } from './suratTextures';

type V3 = [number, number, number];
type Curve = Array<[number, number]>;

/** Monotone smooth interpolation through (z, value) pairs. */
const at = (c: Curve, z: number) => {
  if (z <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (z <= c[i][0]) { const t = (z - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t * t * (3 - 2 * t); }
  return c[c.length - 1][1];
};

interface Shell {
  z0: number; z1: number;
  half: Curve; low: Curve; high: Curve;
  /** Superellipse power: 2 is round, 8 is nearly square. */
  power: number;
  /** How much the sides lean in towards the top (fraction of half width). */
  lean?: number;
  arches?: Array<{ z: number; y: number; r: number }>;
  steps?: number; ring?: number;
  open?: boolean;
}

/** Points spaced evenly by arc length round a superellipse, so flat sides get as many vertices as corners. */
const evenRing = (power: number, count: number, half: boolean): Array<[number, number]> => {
  const n = 1600, e = 2 / power, fine: Array<[number, number]> = [], len = [0];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (half ? Math.PI : Math.PI * 2), c = Math.cos(a), q = Math.sin(a);
    fine.push([Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(q) * Math.pow(Math.abs(q), e)]);
    if (i) len.push(len[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  }
  const out: Array<[number, number]> = [];
  for (let j = 0, i = 0; j < count + (half ? 1 : 0); j++) {
    const want = (len[n] * j) / count;
    while (i < n - 1 && len[i + 1] < want) i++;
    const t = Math.min(1, (want - len[i]) / (len[i + 1] - len[i] || 1));
    out.push([fine[i][0] + (fine[i + 1][0] - fine[i][0]) * t, fine[i][1] + (fine[i + 1][1] - fine[i][1]) * t]);
  }
  return out;
};

/** Curved body panel lofted along the vehicle, with real wheel-arch cut-outs. */
const shell = (s: Shell): THREE.BufferGeometry => {
  const steps = s.steps ?? 96, ring = s.ring ?? 56;
  const pos: number[] = [], faces: number[][] = [];
  const row = s.open ? ring + 1 : ring;
  const around = evenRing(s.power, ring, !!s.open);
  for (let i = 0; i <= steps; i++) {
    const z = s.z0 + ((s.z1 - s.z0) * i) / steps;
    const end = Math.min(1, Math.min(i, steps - i) / (steps * 0.035));
    const cap = Math.sqrt(1 - (1 - end) ** 2);
    let low = at(s.low, z);
    const high = at(s.high, z), half = at(s.half, z) * (0.9 + 0.1 * cap);
    for (const a of s.arches ?? []) { const d = Math.abs(z - a.z); if (d < a.r) low = Math.max(low, a.y + Math.sqrt(a.r * a.r - d * d)); }
    const cy = (low + high) / 2, hh = ((high - low) / 2) * (0.93 + 0.07 * cap);
    for (let j = 0; j < row; j++) {
      const [cx, qy] = around[j];
      const y = s.open ? low + (high - low) * Math.max(0, qy) : cy + hh * qy;
      const t = (y - low) / Math.max(1e-4, high - low);
      pos.push(half * cx * (1 - (s.lean ?? 0) * t * t), y, z);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < ring; j++) { const k = (j + 1) % row, a = i * row + j, b = i * row + k; faces.push([a, b, a + row], [b, b + row, a + row]); }
  if (!s.open) for (const [r, flip] of [[0, false], [steps, true]] as const) {
    const base = pos.length / 3, o = r * row;
    let x = 0, y = 0; for (let j = 0; j < row; j++) { x += pos[(o + j) * 3] / row; y += pos[(o + j) * 3 + 1] / row; }
    pos.push(x, y, pos[o * 3 + 2]);
    for (let j = 0; j < row; j++) faces.push(flip ? [base, o + j, o + ((j + 1) % row)] : [base, o + ((j + 1) % row), o + j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(faces.flat());
  g.computeVertexNormals();
  return g;
};

/** Crowned mudguard following a wheel from angle a0 to a1 (radians, 0 = forward, PI/2 = up). */
const fender = (r: number, half: number, a0: number, a1: number, skirt = 0.05): THREE.BufferGeometry => {
  const n = 40, m = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + (a1 - a0) * t, end = Math.min(1, Math.min(t, 1 - t) * 9);
    for (let j = 0; j <= m; j++) {
      const u = (j / m) * 2 - 1;
      const rr = r + 0.012 - skirt * Math.pow(Math.abs(u), 3.2) - 0.02 * (1 - end);
      pos.push(half * u * (0.8 + 0.2 * end), Math.sin(a) * rr, Math.cos(a) * rr);
      if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};

const paintMaterial = (color: string) => weathered(new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.09, side: THREE.DoubleSide }), { stain: 0.1, scale: 1.2, damp: 0.42, dust: '#9a8468' });
/**
 * Body paint with trim, stripes and flush glass decided per pixel in the vehicle's own metres,
 * so every edge stays crisp. `zones` sets glassK, plasticK and tintK (0..1) from p and n.
 */
const bodyMaterial = (color: string, tint: string, zones: string) => {
  const m = paintMaterial(color);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.uniforms.uTint = { value: new THREE.Color(tint) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vPart; varying vec3 vPartN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPart = position; vPartN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPart; varying vec3 vPartN; uniform vec3 uTint; float glassK = 0.0, plasticK = 0.0, tintK = 0.0;
        float inside( float d ) { return clamp( 0.5 - d / max( fwidth( d ), 1e-5 ), 0.0, 1.0 ); }
        float slab( vec2 p, vec2 c, vec2 h, float r ) { vec2 q = abs( p - c ) - h + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 p = vPart; vec3 n = normalize( vPartN ); float ax = abs( p.x ), side = abs( n.x ); float g = 9.0;
          ${zones}
          diffuseColor.rgb = mix( diffuseColor.rgb, uTint, tintK );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), plasticK );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.02 ), inside( g - 0.018 ) );
          glassK = inside( g );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.006, 0.009, 0.01 ), glassK ); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( mix( roughnessFactor, 0.6, plasticK ), 0.06, glassK );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= ( 1.0 - plasticK ) * ( 1.0 - glassK );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= 1.0 - plasticK;');
  };
  m.customProgramCacheKey = () => `body-${zones}`;
  return m;
};
const glassMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#0d1316', roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, side: THREE.DoubleSide });
const clearGlass = () => new THREE.MeshPhysicalMaterial({ color: '#dfe9ea', roughness: 0.04, transparent: true, opacity: 0.16, specularIntensity: 1, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
const rubber = () => new THREE.MeshStandardMaterial({ color: '#1a1a1b', roughness: 0.92 });
const plastic = (color = '#1c1d1f', roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });
const chrome = (color = '#c9ccce', roughness = 0.18) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });

const Mat: React.FC<{ m: THREE.Material }> = ({ m }) => <primitive object={m} attach="material" />;

const Bar: React.FC<{ a: V3; b: V3; r?: number; material: THREE.Material }> = ({ a, b, r = 0.012, material }) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  return (
    <mesh castShadow material={material} position={A.clone().add(B).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())}>
      <cylinderGeometry args={[r, r, A.distanceTo(B), 14]} />
    </mesh>
  );
};

/** Tyre with rounded shoulders and tread grooves, dished rim, spokes, nuts and brake drum. */
const Wheel: React.FC<{ radius: number; width: number; position: V3; spokes?: number; alloy?: boolean; steer?: number }> = ({ radius: r, width: w, position, spokes = 5, alloy = true, steer = 0 }) => {
  const parts = useMemo(() => {
    const rim = r * (alloy ? 0.64 : 0.58), h = w / 2;
    const tyre = new THREE.LatheGeometry([
      [rim * 0.97, -h * 0.72], [rim * 1.04, -h * 0.92], [r * 0.84, -h], [r * 0.95, -h * 0.9], [r * 0.99, -h * 0.68],
      [r, -h * 0.5], [r * 0.975, -h * 0.47], [r * 0.975, -h * 0.4], [r, -h * 0.37], [r, -h * 0.05], [r * 0.975, -h * 0.03], [r * 0.975, h * 0.03], [r, h * 0.05],
      [r, h * 0.37], [r * 0.975, h * 0.4], [r * 0.975, h * 0.47], [r, h * 0.5], [r * 0.99, h * 0.68], [r * 0.95, h * 0.9], [r * 0.84, h], [rim * 1.04, h * 0.92], [rim * 0.97, h * 0.72],
    ].map(([x, y]) => new THREE.Vector2(x, y)), 64);
    const barrel = new THREE.LatheGeometry([[rim, h * 0.86], [rim * 0.95, h * 0.8], [rim * 0.9, h * 0.4], [rim * 0.88, -h * 0.8], [rim, -h * 0.86]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
    return { rim, tyre, barrel, rubber: rubber(), metal: chrome(alloy ? '#b9bdc0' : '#9da1a3', alloy ? 0.28 : 0.42), dark: plastic('#26282a', 0.7) };
  }, [r, w, alloy]);
  const { rim } = parts;
  return (
    <group position={position} rotation={[0, steer, 0]}>
      <group rotation={[0, 0, Math.PI / 2]}>
        <mesh geometry={parts.tyre} material={parts.rubber} castShadow receiveShadow />
        <mesh geometry={parts.barrel} material={parts.metal} castShadow />
        <mesh material={parts.dark}><cylinderGeometry args={[rim * 0.82, rim * 0.82, w * 0.35, 32]} /></mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[0, s * w * 0.3, 0]}>
            <mesh material={parts.metal}><cylinderGeometry args={[rim * 0.24, rim * 0.28, w * 0.16, 24]} /></mesh>
            {alloy
              ? Array.from({ length: spokes }, (_, i) => (
                <group key={i} rotation={[0, (i * Math.PI * 2) / spokes, 0]}>
                  <mesh material={parts.metal} position={[rim * 0.56, 0, 0]} castShadow><boxGeometry args={[rim * 0.74, w * 0.11, rim * 0.2]} /></mesh>
                </group>
              ))
              : <mesh material={parts.metal}><cylinderGeometry args={[rim * 0.92, rim * 0.6, w * 0.08, 36]} /></mesh>}
            {Array.from({ length: 5 }, (_, i) => <mesh key={i} material={parts.dark} position={[Math.cos(i * 1.2566 + 0.6) * rim * 0.16, s * w * 0.085, Math.sin(i * 1.2566 + 0.6) * rim * 0.16]}><cylinderGeometry args={[rim * 0.035, rim * 0.035, w * 0.04, 6]} /></mesh>)}
          </group>
        ))}
      </group>
    </group>
  );
};

const Lamp: React.FC<{ position: V3; rotation?: V3; radius: number; lens?: string; bezel?: boolean }> = ({ position, rotation = [0, 0, 0], radius, lens = '#f3f1e8', bezel = true }) => (
  <group position={position} rotation={rotation}>
    {bezel && <mesh castShadow><torusGeometry args={[radius, radius * 0.13, 12, 36]} /><meshStandardMaterial color="#c9ccce" metalness={1} roughness={0.16} /></mesh>}
    <mesh position={[0, 0, -radius * 0.25]} rotation={[-Math.PI / 2, 0, 0]}><sphereGeometry args={[radius * 0.96, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshStandardMaterial color="#dcdedd" metalness={1} roughness={0.22} side={THREE.DoubleSide} /></mesh>
    <mesh scale={[1, 1, 0.34]}><sphereGeometry args={[radius * 0.96, 28, 16, 0, Math.PI * 2, 0, Math.PI]} /><meshPhysicalMaterial color={lens} transparent opacity={lens === '#f3f1e8' ? 0.42 : 0.9} roughness={0.08} clearcoat={1} /></mesh>
  </group>
);

const Plate: React.FC<{ texture: THREE.Texture; position: V3; rotation?: V3; size?: [number, number] }> = ({ texture, position, rotation = [0, 0, 0], size = [0.34, 0.12] }) => (
  <group position={position} rotation={rotation}>
    <mesh castShadow position={[0, 0, -0.004]}><boxGeometry args={[size[0] + 0.02, size[1] + 0.02, 0.008]} /><meshStandardMaterial color="#1a1a1a" roughness={0.6} /></mesh>
    <mesh position={[0, 0, 0.0015]}><planeGeometry args={size} /><meshStandardMaterial map={texture} roughness={0.4} /></mesh>
  </group>
);

/** Soft dark pool under a vehicle where sky light cannot reach. */
const Under: React.FC<{ w: number; l: number; opacity?: number }> = ({ w, l, opacity = 0.85 }) => {
  const t = useMemo(() => getContactShadowTexture(), []);
  return <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[w, l]} /><meshBasicMaterial map={t} transparent opacity={opacity} depthWrite={false} /></mesh>;
};

/** Pressed rear quarter panel with a round wheel opening. */
const sidePanel = () => {
  const s = new THREE.Shape();
  s.moveTo(-1.25, 0.42); s.lineTo(-1.105, 0.33);
  s.lineTo(-0.83 - 0.272, 0.3);
  s.absarc(-0.83, 0.215, 0.285, Math.PI - 0.3, 0.3, true);
  s.lineTo(-0.43, 0.3); s.lineTo(-0.41, 0.6);
  s.bezierCurveTo(-0.42, 0.82, -0.47, 0.95, -0.6, 0.965);
  s.lineTo(-1.25, 0.955); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 40 });
  g.rotateY(-Math.PI / 2);
  return g;
};

/** Three-wheeled CNG auto-rickshaw, 2.65 m long, green and yellow. */
export const AutoRickshawGJ05: React.FC<{ position: V3; rotationY?: number; plateNumber?: string }> = ({ position, rotationY = 0, plateNumber = 'AX 4821' }) => {
  const plate = useMemo(() => createLicensePlateTexture('GJ 05', plateNumber, true), [plateNumber]);
  const k = useMemo(() => {
    const green = bodyMaterial('#1d5a38', '#d9a21b', 'tintK = inside( abs( p.y - 0.845 ) - 0.05 ) * step( 0.2, side + n.z );'), yellow = paintMaterial('#d9a21b');
    const canvas = weathered(new THREE.MeshStandardMaterial({ color: '#1f2022', roughness: 0.93, side: THREE.DoubleSide }), { stain: 0.45, scale: 2.2, damp: 0 });
    const vinyl = new THREE.MeshPhysicalMaterial({ color: '#3a2320', roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 0.4 });
    return {
      green, yellow, canvas, vinyl, black: plastic(), steel: chrome('#8d9194', 0.38), glass: clearGlass(), floor: plastic('#2d2e2f', 0.9),
      nose: shell({ z0: 0.5, z1: 1.2, power: 3.1, lean: 0.12, half: [[0.5, 0.58], [0.8, 0.52], [1.02, 0.4], [1.2, 0.2]], low: [[0.5, 0.33], [0.9, 0.42], [1.2, 0.56]], high: [[0.5, 1.0], [0.85, 0.97], [1.08, 0.88], [1.2, 0.76]] }),
      tub: shell({ z0: -1.2, z1: -0.42, power: 6, half: [[-1.2, 0.6], [-0.42, 0.6]], low: [[-1.2, 0.36], [-0.42, 0.3]], high: [[-1.2, 0.47], [-0.42, 0.47]], arches: [{ z: -0.83, y: 0.215, r: 0.24 }] }),
      side: sidePanel(),
      sill: shell({ z0: -0.46, z1: 0.62, power: 6, half: [[-0.46, 0.64], [0.3, 0.63], [0.62, 0.55]], low: [[-0.46, 0.26], [0.62, 0.3]], high: [[-0.46, 0.39], [0.62, 0.41]] }),
      roof: shell({ z0: -1.27, z1: 0.68, open: true, power: 3.4, half: [[-1.27, 0.57], [-1, 0.63], [0.3, 0.62], [0.68, 0.56]], low: [[-1.27, 1.4], [-1, 1.46], [0.4, 1.48], [0.68, 1.475]], high: [[-1.27, 1.6], [-0.95, 1.715], [0.2, 1.73], [0.45, 1.69], [0.68, 1.555]] }),
      quarter: shell({ z0: -1.265, z1: -0.88, open: true, power: 7, half: [[-1.265, 0.575], [-1.1, 0.632], [-0.88, 0.638]], low: [[-1.265, 0.9], [-0.88, 0.93]], high: [[-1.265, 1.58], [-1.05, 1.69], [-0.88, 1.7]] }),
      seat: shell({ z0: -0.82, z1: -0.32, power: 4, half: [[-0.82, 0.55], [-0.32, 0.55]], low: [[-0.82, 0.48], [-0.32, 0.46]], high: [[-0.82, 0.6], [-0.55, 0.625], [-0.36, 0.61], [-0.32, 0.57]] }),
      mud: fender(0.265, 0.092, -0.35, 2.9),
    };
  }, []);
  return (
    <group name="AutoRickshaw_GJ05" position={position} rotation={[0, rotationY, 0]}>
      <Under w={1.9} l={3.1} />
      <mesh geometry={k.nose} material={k.green} castShadow receiveShadow />
      <mesh geometry={k.tub} material={k.floor} castShadow receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={k.side} material={k.green} position={[s * 0.625 + 0.015, 0, 0]} castShadow receiveShadow />)}
      <mesh position={[0, 0.67, -1.245]} material={k.green} castShadow receiveShadow><boxGeometry args={[1.24, 0.58, 0.035]} /></mesh>
      <mesh geometry={k.sill} material={k.green} castShadow receiveShadow />
      <mesh position={[0, 0.41, 0.05]} material={k.floor} receiveShadow><boxGeometry args={[1.2, 0.03, 1.12]} /></mesh>
      <mesh geometry={k.roof} material={k.canvas} castShadow receiveShadow />
      <mesh geometry={k.quarter} material={k.canvas} castShadow receiveShadow />
      <mesh position={[0, 1.22, -1.258]} material={k.canvas} castShadow><boxGeometry args={[1.1, 0.58, 0.012]} /></mesh>
      <mesh position={[0, 1.33, -1.267]} material={k.glass}><planeGeometry args={[0.5, 0.2]} /></mesh>
      {/* Roof hoops, front header and pillars */}
      {[-0.86, -0.3, 0.25].map((z) => <mesh key={z} position={[0, 1.48, z]} material={k.steel}><torusGeometry args={[0.59, 0.009, 8, 40, Math.PI]} /></mesh>).map((el, i) => <group key={i} scale={[1, 0.38, 1]} position={[0, 1.48 * 0.62, 0]}>{el}</group>)}
      <mesh position={[0, 1.5, 0.665]} rotation={[-0.2, 0, 0]} material={k.yellow} castShadow><boxGeometry args={[1.1, 0.075, 0.035]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Bar a={[s * 0.55, 0.95, 0.79]} b={[s * 0.545, 1.52, 0.655]} r={0.021} material={k.yellow} />
          <Bar a={[s * 0.62, 0.92, -0.46]} b={[s * 0.61, 1.5, -0.46]} r={0.015} material={k.steel} />
          <Bar a={[s * 0.615, 0.4, 0.2]} b={[s * 0.605, 1.5, 0.2]} r={0.013} material={k.steel} />
          <Bar a={[s * 0.615, 0.82, -0.44]} b={[s * 0.615, 0.82, 0.2]} r={0.011} material={k.steel} />
          {/* Mirrors on stalks */}
          <Bar a={[s * 0.55, 1.16, 0.75]} b={[s * 0.7, 1.24, 0.79]} r={0.007} material={k.black} />
          <group position={[s * 0.72, 1.27, 0.79]} rotation={[0, s * 0.18, 0]}>
            <RoundedBox args={[0.1, 0.15, 0.03]} radius={0.014} smoothness={4} castShadow><Mat m={k.black} /></RoundedBox>
            <mesh position={[0, 0, -0.0165]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.082, 0.13]} /><meshStandardMaterial color="#cfd6da" metalness={1} roughness={0.03} /></mesh>
          </group>
          <Lamp position={[s * 0.36, 0.73, 1.075]} rotation={[0, s * 0.62, 0]} radius={0.032} lens="#d9791b" />
          <Lamp position={[s * 0.45, 0.62, -1.262]} rotation={[0, Math.PI, 0]} radius={0.044} lens="#8d1512" />
          <Lamp position={[s * 0.45, 0.73, -1.268]} rotation={[0, Math.PI, 0]} radius={0.03} lens="#c9701a" />
          <mesh position={[s * 0.585, 0.17, -1.13]} material={k.black} castShadow><boxGeometry args={[0.17, 0.22, 0.01]} /></mesh>
        </group>
      ))}
      <mesh position={[0, 1.235, 0.72]} rotation={[-0.232, 0, 0]} material={k.glass}><planeGeometry args={[1.06, 0.55]} /></mesh>
      <mesh position={[0, 0.965, 0.79]} rotation={[-0.23, 0, 0]} material={k.yellow} castShadow><boxGeometry args={[1.12, 0.05, 0.035]} /></mesh>
      <Bar a={[-0.05, 0.995, 0.805]} b={[0.17, 1.27, 0.735]} r={0.0045} material={k.black} />
      <Lamp position={[0, 0.75, 1.205]} radius={0.085} />
      <Plate texture={plate} position={[0, 0.595, 1.215]} size={[0.24, 0.1]} />
      <Plate texture={plate} position={[0, 0.6, -1.279]} rotation={[0, Math.PI, 0]} size={[0.26, 0.115]} />
      <Bar a={[-0.4, 0.42, 1.2]} b={[0.4, 0.42, 1.2]} r={0.017} material={k.steel} />
      {[-1, 1].map((s) => <Bar key={s} a={[s * 0.4, 0.42, 1.2]} b={[s * 0.5, 0.42, 0.9]} r={0.017} material={k.steel} />)}
      {/* Seats, handlebar and fare meter */}
      <mesh geometry={k.seat} material={k.vinyl} castShadow receiveShadow />
      <RoundedBox args={[1.1, 0.44, 0.12]} radius={0.045} smoothness={5} position={[0, 0.86, -0.83]} rotation={[-0.14, 0, 0]} castShadow receiveShadow><Mat m={k.vinyl} /></RoundedBox>
      <RoundedBox args={[0.44, 0.11, 0.36]} radius={0.04} smoothness={5} position={[0, 0.62, 0.18]} castShadow receiveShadow><Mat m={k.vinyl} /></RoundedBox>
      <mesh position={[0, 0.48, 0.17]} material={k.black}><boxGeometry args={[0.36, 0.2, 0.28]} /></mesh>
      <Bar a={[0, 0.42, 0.74]} b={[0, 0.97, 0.6]} r={0.026} material={k.black} />
      <Bar a={[-0.29, 0.99, 0.55]} b={[0.29, 0.99, 0.55]} r={0.013} material={k.steel} />
      {[-1, 1].map((s) => <Bar key={s} a={[s * 0.19, 0.99, 0.55]} b={[s * 0.31, 0.985, 0.53]} r={0.019} material={k.black} />)}
      <RoundedBox args={[0.13, 0.13, 0.08]} radius={0.015} position={[-0.36, 1.04, 0.62]} castShadow><Mat m={k.black} /></RoundedBox>
      <group position={[0, 0.215, 1.03]}><mesh geometry={k.mud} material={k.yellow} castShadow receiveShadow /></group>
      {[-1, 1].map((s) => <Bar key={s} a={[s * 0.075, 0.215, 1.03]} b={[s * 0.06, 0.56, 0.9]} r={0.014} material={k.steel} />)}
      <Wheel radius={0.215} width={0.105} position={[0, 0.215, 1.03]} alloy={false} />
      <Wheel radius={0.215} width={0.115} position={[-0.565, 0.215, -0.83]} alloy={false} />
      <Wheel radius={0.215} width={0.115} position={[0.565, 0.215, -0.83]} alloy={false} />
    </group>
  );
};

/** Family scooter leaning on its side stand. */
export const CommuterScooter: React.FC<{ position: V3; rotationY?: number; bodyColor?: string }> = ({ position, rotationY = 0, bodyColor = '#6B7278' }) => {
  const plate = useMemo(() => createLicensePlateTexture('GJ 05', 'KD 3316', false), []);
  const k = useMemo(() => ({
    paint: paintMaterial(bodyColor), black: plastic(), grey: plastic('#4a4c4e', 0.75), steel: chrome(), dull: chrome('#85888a', 0.42),
    seatM: new THREE.MeshPhysicalMaterial({ color: '#1d1b1a', roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.6 }),
    tail: shell({ z0: -0.86, z1: -0.08, power: 2.7, lean: 0.1, half: [[-0.86, 0.075], [-0.7, 0.15], [-0.42, 0.2], [-0.2, 0.17], [-0.08, 0.1]], low: [[-0.86, 0.6], [-0.7, 0.5], [-0.35, 0.36], [-0.08, 0.33]], high: [[-0.86, 0.73], [-0.5, 0.745], [-0.2, 0.71], [-0.08, 0.62]] }),
    seat: shell({ z0: -0.76, z1: 0.0, power: 2.9, half: [[-0.76, 0.095], [-0.5, 0.15], [-0.2, 0.145], [0, 0.07]], low: [[-0.76, 0.735], [0, 0.69]], high: [[-0.76, 0.81], [-0.52, 0.835], [-0.38, 0.8], [-0.15, 0.785], [0, 0.735]] }),
    deck: shell({ z0: -0.16, z1: 0.42, power: 5, half: [[-0.16, 0.16], [0.1, 0.19], [0.42, 0.17]], low: [[-0.16, 0.22], [0.42, 0.24]], high: [[-0.16, 0.31], [0.42, 0.33]] }),
    apron: shell({ z0: 0, z1: 0.64, power: 2.4, half: [[0, 0.17], [0.18, 0.215], [0.42, 0.2], [0.64, 0.1]], low: [[0, -0.05], [0.64, -0.045]], high: [[0, 0.03], [0.3, 0.055], [0.64, 0.05]], steps: 60 }),
    cowl: shell({ z0: 0.24, z1: 0.52, power: 2.3, half: [[0.24, 0.1], [0.38, 0.135], [0.52, 0.07]], low: [[0.24, 0.9], [0.52, 0.9]], high: [[0.24, 1.0], [0.38, 1.035], [0.52, 0.99]], steps: 40 }),
    mud: fender(0.235, 0.075, 0.05, 2.7, 0.075),
  }), [bodyColor]);
  return (
    <group name="CommuterScooter" position={position} rotation={[0, rotationY, 0]}>
      <Under w={0.95} l={2.1} opacity={0.75} />
      <group rotation={[0, 0, 0.085]}>
        <mesh geometry={k.tail} material={k.paint} castShadow receiveShadow />
        <mesh geometry={k.seat} material={k.seatM} castShadow receiveShadow />
        <mesh geometry={k.deck} material={k.grey} castShadow receiveShadow />
        {/* Leg shield is lofted flat, then stood up along the steering angle */}
        <group position={[0, 0.3, 0.47]} rotation={[-Math.PI / 2 - 0.2, 0, 0]}><mesh geometry={k.apron} material={k.paint} castShadow receiveShadow rotation={[0, 0, Math.PI]} /></group>
        <mesh geometry={k.cowl} material={k.paint} castShadow receiveShadow />
        <Lamp position={[0, 0.965, 0.515]} radius={0.062} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Bar a={[s * 0.09, 0.985, 0.33]} b={[s * 0.34, 1.0, 0.24]} r={0.011} material={k.dull} />
            <Bar a={[s * 0.24, 0.994, 0.276]} b={[s * 0.36, 1.001, 0.232]} r={0.018} material={k.black} />
            <Bar a={[s * 0.21, 0.985, 0.31]} b={[s * 0.33, 0.985, 0.29]} r={0.005} material={k.steel} />
            <Bar a={[s * 0.2, 1.0, 0.29]} b={[s * 0.27, 1.2, 0.27]} r={0.005} material={k.black} />
            <group position={[s * 0.285, 1.225, 0.27]} rotation={[0, s * 0.12, 0]}>
              <mesh castShadow rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 1, 1]} material={k.black}><cylinderGeometry args={[0.045, 0.04, 0.022, 28]} /></mesh>
              <mesh position={[0, 0, -0.0115]} rotation={[0, Math.PI, 0]} scale={[1.25, 1, 1]}><circleGeometry args={[0.039, 28]} /><meshStandardMaterial color="#cfd6da" metalness={1} roughness={0.03} /></mesh>
            </group>
            <Lamp position={[s * 0.105, 0.985, 0.47]} rotation={[0, s * 0.7, 0]} radius={0.026} lens="#d9791b" />
            <Lamp position={[s * 0.11, 0.64, -0.83]} rotation={[0, Math.PI - s * 0.3, 0]} radius={0.02} lens="#d9791b" />
            <Bar a={[s * 0.066, 0.21, 0.66]} b={[s * 0.05, 0.6, 0.53]} r={0.013} material={k.dull} />
            <Bar a={[s * 0.1, 0.79, -0.6]} b={[s * 0.1, 0.835, -0.86]} r={0.009} material={k.steel} />
          </group>
        ))}
        <Bar a={[-0.1, 0.835, -0.86]} b={[0.1, 0.835, -0.86]} r={0.009} material={k.steel} />
        <mesh position={[0, 0.665, -0.858]} rotation={[0.2, 0, 0]} castShadow><boxGeometry args={[0.13, 0.065, 0.02]} /><meshPhysicalMaterial color="#8d1512" roughness={0.12} clearcoat={1} /></mesh>
        <Plate texture={plate} position={[0, 0.52, -0.86]} rotation={[0.25, Math.PI, 0]} size={[0.2, 0.1]} />
        <mesh position={[0, 0.37, -0.75]} rotation={[-0.35, 0, 0]} material={k.black}><boxGeometry args={[0.13, 0.34, 0.012]} /></mesh>
        {/* Engine block, exhaust, floor mat ribs, stand */}
        <RoundedBox args={[0.17, 0.17, 0.42]} radius={0.05} smoothness={4} position={[0.07, 0.26, -0.42]} castShadow><Mat m={k.dull} /></RoundedBox>
        <mesh position={[-0.14, 0.24, -0.55]} rotation={[Math.PI / 2 - 0.12, 0, 0]} material={k.black} castShadow><capsuleGeometry args={[0.048, 0.34, 8, 20]} /></mesh>
        <mesh position={[-0.19, 0.25, -0.56]} rotation={[Math.PI / 2 - 0.12, 0, 0]} material={k.steel}><boxGeometry args={[0.006, 0.26, 0.05]} /></mesh>
        {Array.from({ length: 6 }, (_, i) => <mesh key={i} position={[0, 0.327, -0.04 + i * 0.07]} material={k.black}><boxGeometry args={[0.28, 0.008, 0.02]} /></mesh>)}
        <group position={[0, 0.21, 0.66]}><mesh geometry={k.mud} material={k.paint} castShadow receiveShadow /></group>
        <Wheel radius={0.21} width={0.09} position={[0, 0.21, 0.66]} alloy spokes={6} />
        <Wheel radius={0.21} width={0.095} position={[0, 0.21, -0.6]} alloy spokes={6} />
      </group>
      <Bar a={[-0.1, 0.25, -0.12]} b={[-0.22, 0.0, -0.06]} r={0.009} material={k.dull} />
    </group>
  );
};

interface CarBody { length: number; half: number }

/** Compact four-door sedan, 4.1 m. */
export const ParkedSedan: React.FC<{ position: V3; rotationY?: number; bodyColor?: string }> = ({ position, rotationY = 0, bodyColor = '#9DA1A4' }) => {
  const plate = useMemo(() => createLicensePlateTexture('GJ 05', 'CR 7104', false), []);
  const k = useMemo(() => {
    const size: CarBody = { length: 4.1, half: 0.85 };
    const wheels = [1.27, -1.25];
    return {
      size, wheels, paint: paintMaterial(bodyColor),
      lower: bodyMaterial(bodyColor, bodyColor, `plasticK = inside( p.y - 0.285 );
        float gap = min( min( abs( p.z - 0.78 ), abs( p.z + 0.23 ) ), max( abs( p.z + 1.02 + 0.3 * ( p.y - 0.6 ) ), 0.62 - p.y ) );
        plasticK = max( plasticK, inside( max( gap - 0.0035, max( 0.33 - p.y, ( 0.6 - side ) * 0.2 ) ) ) );
        plasticK = max( plasticK, inside( max( abs( p.z - 0.98 + 0.12 * p.x * p.x ) - 0.004, 0.75 - n.y ) ) );`),
      upper: bodyMaterial(bodyColor, bodyColor, `
        float w = slab( p.zy, vec2( -0.2, 1.165 ), vec2( 1.0, 0.185 ), 0.05 );
        w = max( w, ( p.z - 0.72 ) * 0.62 + ( p.y - 0.965 ) * 0.78 ); w = max( w, -( p.z + 1.02 ) * 0.86 + ( p.y - 0.965 ) * 0.5 );
        w = max( w, 0.035 - abs( p.z + 0.23 ) );
        float s = max( w, ( 0.66 - side ) * 0.3 );
        float f = max( max( 0.93 - p.y, p.y - 1.385 ), max( ( side - 0.4 ) * 0.3, ax - 0.7 + ( p.y - 0.9 ) * 0.3 ) );
        f = max( f, ( n.y - 0.93 ) * 0.4 );
        g = min( s, f );`), black: plastic('#141516', 0.55), steel: chrome(), dark: plastic('#0c0c0d', 0.95),
      body: shell({
        z0: -2.06, z1: 2.04, power: 4.4, lean: 0.07, steps: 180,
        half: [[-2.06, 0.7], [-1.85, 0.8], [-1, 0.85], [1, 0.85], [1.7, 0.8], [2.04, 0.62]],
        low: [[-2.06, 0.36], [-1.8, 0.24], [1.8, 0.21], [2.04, 0.3]],
        high: [[-2.06, 0.9], [-1.85, 0.97], [-1.3, 0.99], [-0.6, 0.95], [0.75, 0.94], [1.15, 0.9], [1.8, 0.78], [2.04, 0.62]],
        arches: wheels.map((z) => ({ z, y: 0.3, r: 0.36 })),
      }),
      cabin: shell({
        z0: -1.62, z1: 1.12, power: 4.2, lean: 0.27, steps: 130,
        half: [[-1.62, 0.64], [-1.1, 0.75], [0.6, 0.76], [1.12, 0.66]], low: [[-1.62, 0.86], [1.12, 0.8]],
        high: [[-1.62, 0.96], [-1.35, 1.12], [-0.85, 1.42], [-0.3, 1.47], [0.12, 1.44], [0.6, 1.2], [1.12, 0.88]],
      }),
    };
  }, [bodyColor]);
  return (
    <group name="ParkedSedan" position={position} rotation={[0, rotationY, 0]}>
      <Under w={2.5} l={4.9} opacity={0.9} />
      <mesh geometry={k.body} material={k.lower} castShadow receiveShadow />
      <mesh geometry={k.cabin} material={k.upper} castShadow receiveShadow />
      <mesh position={[0, 0.42, 0]} material={k.dark}><boxGeometry args={[1.36, 0.3, 3.5]} /></mesh>
      {/* Panel gaps, handles, waist trim */}
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0.02, -0.8].map((z) => <RoundedBox key={z} args={[0.022, 0.026, 0.15]} radius={0.009} position={[s * 0.853, 0.8, z]} castShadow><Mat m={k.steel} /></RoundedBox>)}
          <mesh position={[s * 0.857, 0.5, 0]} material={k.black}><boxGeometry args={[0.014, 0.045, 1.7]} /></mesh>
          <group position={[s * 0.9, 1.0, 0.66]} rotation={[0, s * 0.12, 0]}>
            <RoundedBox args={[0.17, 0.115, 0.08]} radius={0.034} smoothness={5} castShadow><Mat m={k.paint} /></RoundedBox>
            <mesh position={[0, 0, -0.041]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.135, 0.085]} /><meshStandardMaterial color="#cfd6da" metalness={1} roughness={0.03} /></mesh>
          </group>
          {/* Headlamps and tail lamps wrap round the corners */}
          <group position={[s * 0.56, 0.62, 1.965]} rotation={[-0.32, s * 0.42, 0]}>
            <RoundedBox args={[0.3, 0.13, 0.07]} radius={0.034} smoothness={5}><meshPhysicalMaterial color="#e8ebea" transparent opacity={0.55} roughness={0.06} clearcoat={1} /></RoundedBox>
            {[-0.07, 0.06].map((x) => <mesh key={x} position={[x, 0, 0.0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.045, 0.03, 0.05, 24]} /><meshStandardMaterial color="#dfe2e2" metalness={1} roughness={0.15} /></mesh>)}
          </group>
          <RoundedBox args={[0.3, 0.16, 0.08]} radius={0.034} smoothness={5} position={[s * 0.6, 0.76, -1.995]} rotation={[0.12, s * 0.35, 0]}><meshPhysicalMaterial color="#7d1210" roughness={0.12} clearcoat={1} /></RoundedBox>
          <Lamp position={[s * 0.6, 0.385, 2.0]} rotation={[0, s * 0.35, 0]} radius={0.04} />
        </group>
      ))}
      <RoundedBox args={[0.78, 0.13, 0.05]} radius={0.02} position={[0, 0.585, 2.03]} castShadow><Mat m={k.dark} /></RoundedBox>
      {[0.555, 0.585, 0.615].map((y) => <mesh key={y} position={[0, y, 2.058]} material={k.steel}><boxGeometry args={[0.72, 0.007, 0.006]} /></mesh>)}
      <RoundedBox args={[1.05, 0.1, 0.05]} radius={0.02} position={[0, 0.34, 2.02]}><Mat m={k.dark} /></RoundedBox>
      <Plate texture={plate} position={[0, 0.455, 2.068]} size={[0.42, 0.1]} />
      <Plate texture={plate} position={[0, 0.62, -2.082]} rotation={[0, Math.PI, 0]} size={[0.42, 0.1]} />
      {[-0.35, 0.2].map((x) => <Bar key={x} a={[x - 0.22, 0.965, 0.98]} b={[x + 0.2, 1.05, 0.83]} r={0.006} material={k.black} />)}
      {[-1, 1].flatMap((s) => k.wheels.map((z) => <Wheel key={`${s}${z}`} radius={0.3} width={0.19} position={[s * 0.755, 0.3, z]} />))}
    </group>
  );
};

const ambulanceText = () => {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = '#a3222a'; x.font = '700 128px Arial, "Liberation Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('AMBULANCE', 512, 84);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

/** High-roof patient-transport van, 4.9 m. */
export const HospitalAmbulance: React.FC<{ position: V3; rotationY?: number; time: number }> = ({ position, rotationY = 0, time }) => {
  const plate = useMemo(() => createLicensePlateTexture('GJ 05', 'G 1084', false), []);
  const k = useMemo(() => {
    const wheels = [1.62, -1.38];
    return {
      wheels, text: ambulanceText(), white: bodyMaterial('#e9e8e2', '#8e2326', `
        plasticK = inside( p.y - 0.46 );
        float gap = min( min( abs( p.z - 1.55 ), abs( p.z - 0.42 ) ), abs( p.z + 0.8 ) );
        plasticK = max( plasticK, inside( max( max( gap - 0.004, max( 0.5 - p.y, p.y - 1.98 ) ), ( 0.6 - side ) * 0.2 ) ) );
        tintK = inside( abs( p.y - 1.12 ) - 0.07 ) * step( 0.6, side ) * step( p.z, 2.05 );
        float a = max( slab( p.zy, vec2( 1.0, 1.6 ), vec2( 0.42, 0.28 ), 0.06 ), ( p.z - 1.48 ) * 0.82 + ( p.y - 1.3 ) * 0.57 );
        float b = min( slab( p.zy, vec2( -0.22, 1.6 ), vec2( 0.52, 0.28 ), 0.06 ), slab( p.zy, vec2( -1.38, 1.6 ), vec2( 0.52, 0.28 ), 0.06 ) );
        float s = max( min( a, b ), ( 0.7 - side ) * 0.3 );
        float f = max( slab( p.xy, vec2( 0.0, 1.8 ), vec2( 0.77, 0.4 ), 0.08 ), max( 0.9 - p.z, ( 0.3 - n.z ) * 0.3 ) );
        g = min( s, f );`), glass: glassMaterial(), black: plastic('#17181a', 0.6), steel: chrome(), dark: plastic('#0c0c0d', 0.95),
      body: shell({
        z0: -2.42, z1: 2.44, power: 6.5, lean: 0.06, steps: 200, ring: 72,
        half: [[-2.42, 0.86], [-2.2, 0.93], [1.2, 0.93], [1.9, 0.9], [2.44, 0.74]], low: [[-2.42, 0.42], [-2.2, 0.34], [2.2, 0.32], [2.44, 0.42]],
        high: [[-2.42, 2.2], [-2.2, 2.32], [0.7, 2.34], [1.05, 2.26], [1.72, 1.36], [2.1, 1.18], [2.44, 0.98]],
        arches: wheels.map((z) => ({ z, y: 0.35, r: 0.42 })),
      }),
    };
  }, []);
  // Slow, unlit-style rotation of the beacon reflectors; no strobing.
  const spin = time * 2.2;
  return (
    <group name="HospitalAmbulance_GJ05" position={position} rotation={[0, rotationY, 0]}>
      <Under w={2.9} l={5.7} opacity={0.92} />
      <mesh geometry={k.body} material={k.white} castShadow receiveShadow />
      <mesh position={[0, 0.5, 0]} material={k.dark}><boxGeometry args={[1.5, 0.36, 4.1]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.918, 2.02, -0.8]} rotation={[0, (s * Math.PI) / 2, -s * 0.0]}><planeGeometry args={[1.7, 0.265]} /><meshStandardMaterial map={k.text} transparent roughness={0.5} polygonOffset polygonOffsetFactor={-2} /></mesh>
          <Bar a={[s * 0.9, 1.45, 1.42]} b={[s * 1.06, 1.5, 1.46]} r={0.012} material={k.black} />
          <RoundedBox args={[0.12, 0.26, 0.07]} radius={0.025} position={[s * 1.1, 1.5, 1.46]} castShadow><Mat m={k.black} /></RoundedBox>
          <group position={[s * 0.6, 0.86, 2.4]} rotation={[-0.18, s * 0.38, 0]}>
            <RoundedBox args={[0.3, 0.2, 0.08]} radius={0.04} smoothness={5}><meshPhysicalMaterial color="#e8ebea" transparent opacity={0.5} roughness={0.06} clearcoat={1} /></RoundedBox>
            <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.07, 0.04, 0.05, 26]} /><meshStandardMaterial color="#dfe2e2" metalness={1} roughness={0.15} /></mesh>
          </group>
          <RoundedBox args={[0.1, 0.36, 0.05]} radius={0.02} position={[s * 0.8, 1.0, -2.42]}><meshPhysicalMaterial color="#7d1210" roughness={0.12} clearcoat={1} /></RoundedBox>
          {[1.6, 0.95].map((y) => <Bar key={y} a={[s * 0.05, y, -2.45]} b={[s * 0.05, y - 0.25, -2.45]} r={0.01} material={k.steel} />)}
          <mesh position={[s * 0.42, 1.72, -2.425]} rotation={[0, Math.PI, 0]} material={k.glass}><planeGeometry args={[0.6, 0.55]} /></mesh>
          <RoundedBox args={[0.02, 0.03, 0.17]} radius={0.009} position={[s * 0.935, 1.24, 0.68]} castShadow><Mat m={k.steel} /></RoundedBox>
        </group>
      ))}
      <mesh position={[0, 1.13, -2.432]} material={k.dark}><boxGeometry args={[0.008, 1.5, 0.006]} /></mesh>
      <mesh position={[0, 1.115, 2.29]} rotation={[-1.08, 0, 0]}><planeGeometry args={[0.95, 0.15]} /><meshStandardMaterial map={k.text} transparent roughness={0.5} polygonOffset polygonOffsetFactor={-2} /></mesh>
      <RoundedBox args={[0.86, 0.15, 0.06]} radius={0.02} position={[0, 0.8, 2.43]} castShadow><Mat m={k.dark} /></RoundedBox>
      {[0.765, 0.8, 0.835].map((y) => <mesh key={y} position={[0, y, 2.463]} material={k.steel}><boxGeometry args={[0.8, 0.008, 0.006]} /></mesh>)}
      <RoundedBox args={[1.62, 0.2, 0.14]} radius={0.05} smoothness={5} position={[0, 0.5, 2.42]} castShadow><Mat m={k.black} /></RoundedBox>
      <Plate texture={plate} position={[0, 0.51, 2.496]} size={[0.44, 0.11]} />
      <Plate texture={plate} position={[0, 0.6, -2.45]} rotation={[0, Math.PI, 0]} size={[0.44, 0.11]} />
      {/* Roof beacon bar */}
      <RoundedBox args={[1.2, 0.05, 0.2]} radius={0.02} position={[0, 2.365, 0.72]} castShadow><Mat m={k.black} /></RoundedBox>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.36, 2.45, 0.72]}>
          <RoundedBox args={[0.44, 0.13, 0.2]} radius={0.05} smoothness={5}><meshPhysicalMaterial color={s < 0 ? '#8f1d1d' : '#1d3f73'} transparent opacity={0.62} roughness={0.1} clearcoat={1} /></RoundedBox>
          <mesh rotation={[0, spin * s, 0]}><boxGeometry args={[0.12, 0.08, 0.02]} /><meshStandardMaterial color="#e6e6e6" metalness={1} roughness={0.12} /></mesh>
        </group>
      ))}
      {[-1, 1].flatMap((s) => k.wheels.map((z) => <Wheel key={`${s}${z}`} radius={0.35} width={0.22} position={[s * 0.8, 0.35, z]} alloy={false} />))}
    </group>
  );
};
