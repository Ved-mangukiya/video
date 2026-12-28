import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cell } from './noise';
import { getSuratPBR } from '../surat/suratTextures';

/** Seeded random stream so each tree is unique yet identical on every render worker. */
const stream = (seed: number) => { let i = 0; return () => { i++; return cell((i * 7 + seed * 31) & 255, (i * 13 + (i >> 8) * 5 + seed * 17) & 255, seed % 97); }; };

let sprayTex: THREE.CanvasTexture | null = null;
/** One pinnate neem spray: a curved stalk carrying narrow, slightly toothed leaflets. */
const spray = () => {
  if (sprayTex) return sprayTex;
  const n = 512, c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!, rnd = stream(5);
  x.clearRect(0, 0, n, n);
  const stalk = (ox: number, oy: number, ang: number, len: number) => {
    x.save(); x.translate(ox, oy); x.rotate(ang);
    x.strokeStyle = '#6c7a3c'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -14, len, 6); x.stroke();
    for (let i = 1; i <= 8; i++) for (const s of [-1, 1]) {
      const t = i / 8.4, lx = t * len, ly = -28 * t * (1 - t) + 6 * t * t, L = (74 - 26 * Math.abs(t - 0.45)) * (0.85 + 0.3 * rnd()), w = L * 0.165;
      x.save(); x.translate(lx, ly); x.rotate(s * (1.12 - 0.5 * t) + (rnd() - 0.5) * 0.25);
      const g = 118 + 40 * rnd();
      x.fillStyle = `rgb(${g * 0.74 | 0},${g | 0},${g * 0.5 | 0})`;
      x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.25, -w, L * 0.7, -w * 0.9, L, w * 0.35); x.bezierCurveTo(L * 0.65, w * 1.05, L * 0.25, w * 0.9, 0, 0); x.fill();
      x.strokeStyle = 'rgba(205,215,140,0.5)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.5, -1, L * 0.96, w * 0.3); x.stroke();
      x.restore();
    }
    x.restore();
  };
  stalk(18, 256, 0, 440); stalk(60, 262, -0.62, 300); stalk(60, 250, 0.62, 300);
  sprayTex = new THREE.CanvasTexture(c);
  sprayTex.colorSpace = THREE.SRGBColorSpace; sprayTex.anisotropy = 8;
  return sprayTex;
};

const build = (seed: number, leafy: number) => {
  const rnd = stream(seed);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], leaves: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, level: number) => {
    const sides = level === 0 ? 14 : level < 3 ? 8 : 5, segs = level === 0 ? 9 : 5;
    const p = from.clone(), d = dir.clone().normalize(), base = pos.length / 3;
    const path: THREE.Vector3[] = [];
    const bend = new THREE.Vector3(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).multiplyScalar(level === 0 ? 0.1 : 0.34);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up).normalize(), other = new THREE.Vector3().crossVectors(d, side);
      const flare = level === 0 ? 1 + 0.75 * Math.exp(-t * 9) : 1, r = (r0 + (r1 - r0) * t) * flare;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, lump = 1 + (level < 2 ? 0.1 * Math.sin(a * 3 + t * 5 + seed) : 0);
        const q = p.clone().addScaledVector(side, Math.cos(a) * r * lump).addScaledVector(other, Math.sin(a) * r * lump);
        pos.push(q.x, q.y, q.z); uv.push((j / sides) * Math.max(1, Math.round(r0 * 10)), (t * len) / 0.7);
        if (i < segs && j < sides) { const k = base + i * (sides + 1) + j; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
      }
      path.push(p.clone());
      p.addScaledVector(d, len / segs);
      d.addScaledVector(bend, 1 / segs).normalize();
    }
    if (level >= 2) {
      const count = Math.round((level === 4 ? 9 : level === 3 ? 7 : 3) * leafy);
      for (let i = 0; i < count; i++) {
        const at = path[1 + Math.floor(rnd() * (path.length - 1))].clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.22));
        const out = new THREE.Vector3(rnd() - 0.5, rnd() * 0.5 - 0.42, rnd() - 0.5).addScaledVector(d, 0.45).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), out).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rnd() * 6.28));
        leaves.push(new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.42 + 0.3 * rnd())));
      }
    }
    if (level === 4) return;
    const kids = level === 0 ? 5 : level === 1 ? 4 : 3;
    for (let i = 0; i < kids; i++) {
      const t = level === 0 ? 0.72 + 0.28 * ((i + 1) / kids) : 0.4 + 0.6 * ((i + 1) / kids);
      const at = path[Math.min(segs, Math.round(t * segs))];
      const yaw = (i / kids) * Math.PI * 2 + rnd() * 1.1 + level;
      const spreadBy = level === 0 ? 0.75 + 0.3 * rnd() : 0.7 + 0.45 * rnd();
      const away = new THREE.Vector3(Math.cos(yaw), 0.25 + 0.35 * rnd(), Math.sin(yaw)).normalize();
      limb(at, d.clone().lerp(away, spreadBy * 0.8).normalize(), len * (level === 0 ? 0.52 : 0.66) * (0.85 + 0.3 * rnd()), r1 * (level === 0 ? 0.72 : 0.78), r1 * 0.4, level + 1);
    }
  };
  limb(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12), 3.1, 0.2, 0.13, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const crown = new THREE.Vector3();
  for (const m of leaves) crown.add(new THREE.Vector3().setFromMatrixPosition(m));
  crown.divideScalar(Math.max(1, leaves.length));
  return { wood: g, leaves, crown };
};
const cache = new Map<string, ReturnType<typeof build>>();

/** Two crossed half-planes: a spray that never vanishes edge-on. */
const card = (() => {
  const g = new THREE.BufferGeometry();
  const p: number[] = [], uv: number[] = [], idx: number[] = [];
  [[0, 1, 0.16], [0, 0.16, 1]].forEach(([, y, z], k) => {
    const o = k * 4;
    p.push(0, -y / 2, -z / 2, 1, -y / 2, -z / 2, 1, y / 2, z / 2, 0, y / 2, z / 2); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
})();

/** Neem tree grown from a seed: tapering limbs, hanging leaf sprays, light through the leaves, gentle sway. */
export const Tree: React.FC<{ position: [number, number, number]; time: number; seed?: number; scale?: number; rotationY?: number; leafy?: number }> = ({ position, time, seed = 1, scale = 1, rotationY = 0, leafy = 1 }) => {
  const key = `${seed}-${leafy}`;
  const tree = useMemo(() => { let t = cache.get(key); if (!t) { t = build(seed, leafy); cache.set(key, t); } return t; }, [key, seed, leafy]);
  const bark = useMemo(() => getSuratPBR('tree-bark', 1, 1, 256), []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const uniforms = useMemo(() => ({ uSway: { value: 0 }, uCrown: { value: tree.crown }, uSkyFill: { value: 1 } }), [tree]);
  uniforms.uSway.value = time;
  const scene = useThree((s) => s.scene);
  useFrame(() => { uniforms.uSkyFill.value = scene.environmentIntensity; }, -3);
  const leaf = useMemo(() => {
    // Thousands of overlapping cut-outs: a full PBR shader here cost more than the rest of the scene together.
    const m = new THREE.MeshLambertMaterial({ map: spray(), alphaTest: 0.42, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uSway; uniform vec3 uCrown;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = transpose( mat3( instanceMatrix ) ) * normalize( instanceMatrix[ 3 ].xyz - uCrown + vec3( 0.0, 0.5, 0.0 ) );')
        .replace('#include <begin_vertex>', `vec3 transformed = position;
          { float ph = dot( instanceMatrix[ 3 ].xyz, vec3( 1.7, 2.3, 1.1 ) ); transformed.y += position.x * ( 0.05 * sin( uSway * 1.7 + ph ) + 0.025 * sin( uSway * 4.3 + ph * 2.0 ) ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform float uSkyFill;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float up = inverseTransformDirection( normal, viewMatrix ).y * 0.5 + 0.5; reflectedLight.indirectDiffuse += diffuseColor.rgb * mix( vec3( 0.12, 0.1, 0.075 ), vec3( 0.34, 0.37, 0.4 ), up ) * uSkyFill; }
          #if NUM_DIR_LIGHTS > 0
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.1, 1.15, 0.5 ) * directionalLights[ 0 ].color * pow( clamp( dot( normalize( vViewPosition ), - directionalLights[ 0 ].direction ), 0.0, 1.0 ), 3.0 ) * 0.12;
          #endif`);
    };
    m.customProgramCacheKey = () => 'leaf-spray';
    return m;
  }, [uniforms]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color(), rnd = stream(seed + 40);
    tree.leaves.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, c.setHSL(0.15 + 0.05 * rnd(), 0.14 + 0.16 * rnd(), 0.4 + 0.24 * rnd())); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [tree, seed]);
  return (
    <group name="NeemTree" position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh geometry={tree.wood} castShadow receiveShadow><meshStandardMaterial map={bark.map} normalMap={bark.normalMap} roughness={0.95} /></mesh>
      <instancedMesh key={key} ref={mesh} args={[card, leaf, tree.leaves.length]} castShadow receiveShadow />
    </group>
  );
};
