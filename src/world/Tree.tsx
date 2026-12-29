import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cell } from './noise';
import { getSuratPBR } from '../surat/suratTextures';

/** Seeded random stream so each tree is unique yet identical on every render worker. */
const stream = (seed: number) => { let i = 0; return () => { i++; return cell((i * 7 + seed * 31) & 255, (i * 13 + (i >> 8) * 5 + seed * 17) & 255, seed % 97); }; };

const sprayTex: Partial<Record<TreeSpecies, THREE.CanvasTexture>> = {};
/** One pinnate neem spray: a curved stalk carrying narrow, slightly toothed leaflets. */
const spray = (species: TreeSpecies) => {
  const ready = sprayTex[species];
  if (ready) return ready;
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
  if (species === 'neem') { stalk(18, 256, 0, 440); stalk(60, 262, -0.62, 300); stalk(60, 250, 0.62, 300); }
  else { // Gulmohar: a feathery frond, many side stems lined with tiny oval leaflets.
    x.strokeStyle = '#7a8a48'; x.lineWidth = 4; x.beginPath(); x.moveTo(10, 256); x.quadraticCurveTo(250, 236, 500, 262); x.stroke();
    for (let i = 1; i <= 13; i++) for (const s of [-1, 1]) {
      const t = i / 13.4, ox = 10 + 490 * t, oy = 256 - 36 * t * (1 - t) + 6 * t, L = 168 * Math.sin(Math.min(1, t * 1.25 + 0.2) * Math.PI * 0.82 + 0.3), a = s * (1.25 - 0.45 * t);
      x.save(); x.translate(ox, oy); x.rotate(a); x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(L, 0); x.stroke();
      for (let k = 1; k < 17; k++) for (const q of [-1, 1]) { const g = 122 + 44 * rnd(); x.fillStyle = `rgb(${g * 0.72 | 0},${g | 0},${g * 0.46 | 0})`; x.beginPath(); x.ellipse((k / 17) * L, q * 6.5, 4.6, 8, q * 0.3, 0, 7); x.fill(); }
      x.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  sprayTex[species] = t;
  return t;
};

let bloomTex: THREE.CanvasTexture | null = null;
/** Gulmohar flower head: spoon-shaped scarlet petals with pale streaks. */
const blossom = () => {
  if (bloomTex) return bloomTex;
  const c = document.createElement('canvas'), x = c.getContext('2d')!, rnd = stream(9);
  c.width = c.height = 256;
  for (let f = 0; f < 11; f++) {
    x.save(); x.translate(38 + 180 * rnd(), 50 + 156 * rnd()); x.rotate(rnd() * 6.28);
    for (let p = 0; p < 5; p++) { x.rotate(1.2566); const g = 205 + 45 * rnd(); x.fillStyle = `rgb(${g | 0},${g * (0.62 + 0.14 * rnd()) | 0},${g * 0.55 | 0})`; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(8, -6, 20, -19, 35, -11); x.bezierCurveTo(43, 0, 38, 11, 30, 13); x.bezierCurveTo(18, 15, 8, 5, 0, 0); x.fill(); }
    x.fillStyle = '#f5e6c0'; x.beginPath(); x.arc(0, 0, 4, 0, 7); x.fill(); x.restore();
  }
  bloomTex = new THREE.CanvasTexture(c); bloomTex.colorSpace = THREE.SRGBColorSpace; bloomTex.anisotropy = 8;
  return bloomTex;
};

const build = (seed: number, leafy: number, species: TreeSpecies = 'neem', far = false) => {
  const wide = species === 'gulmohar';
  const rnd = stream(seed);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], leaves: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, level: number) => {
    const sides = far ? [9, 6, 4, 3, 3][level] : level === 0 ? 14 : level < 3 ? 8 : 5, segs = level === 0 ? 9 : 5, solid = !far || level < 4;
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
        if (solid && i < segs && j < sides) { const k = base + i * (sides + 1) + j; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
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
      const away = new THREE.Vector3(Math.cos(yaw), (wide ? (level === 0 ? 0.3 : 0.04) : 0.25) + (wide ? 0.16 : 0.35) * rnd(), Math.sin(yaw)).normalize();
      limb(at, d.clone().lerp(away, spreadBy * (wide ? 0.95 : 0.8)).normalize(), len * (level === 0 ? (wide ? 0.64 : 0.52) : 0.66) * (0.85 + 0.3 * rnd()), r1 * (level === 0 ? 0.72 : 0.78), r1 * 0.4, level + 1);
    }
  };
  limb(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12), 3.1, 0.2, 0.13, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const crown = new THREE.Vector3();
  for (const m of leaves) crown.add(new THREE.Vector3().setFromMatrixPosition(m));
  crown.divideScalar(Math.max(1, leaves.length));
  // Flowers crown the top of the canopy, thickest towards the sunny edge.
  const flowers: THREE.Matrix4[] = [];
  if (wide) for (const m of leaves) {
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    if (p.y > crown.y + 0.05 && rnd() < 0.3) flowers.push(new THREE.Matrix4().compose(p.addScalar(0).add(new THREE.Vector3((rnd() - 0.5) * 0.3, 0.1 + 0.14 * rnd(), (rnd() - 0.5) * 0.3)), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.7, rnd() * 6.28, rnd() * 0.7)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.26 + 0.14 * rnd())));
  }
  return { wood: g, leaves, flowers, crown };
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

export type TreeSpecies = 'neem' | 'gulmohar';
/** Leaves and their shadows move by the same few lines, so dappled light sways with the crown. */
const SWAY = `vec3 transformed = position;
          { float ph = dot( instanceMatrix[ 3 ].xyz, vec3( 1.7, 2.3, 1.1 ) ), g = uGust * ( 0.75 + 0.25 * sin( uSway * 0.7 + instanceMatrix[ 3 ].x * 0.6 ) ); transformed.y += position.x * g * ( 0.05 * sin( uSway * 1.7 + ph ) + 0.025 * sin( uSway * 4.3 + ph * 2.0 ) ); }`;
/** Neem tree grown from a seed: tapering limbs, hanging leaf sprays, light through the leaves, gentle sway. */
export const Tree: React.FC<{ position: [number, number, number]; time: number; seed?: number; scale?: number; rotationY?: number; leafy?: number; species?: TreeSpecies; /** 1 is a light breeze of 2.4 m/s. */ wind?: number ; /** Seen from across the street: same crown, thinner set of twigs. */ far?: boolean }> = ({ position, time, seed = 1, scale = 1, rotationY = 0, leafy = 1, species = 'neem', wind = 1, far = false }) => {
  const key = `${species}-${seed}-${leafy}${far ? '-far' : ''}`;
  const tree = useMemo(() => { let t = cache.get(key); if (!t) { t = build(seed, leafy, species, far); cache.set(key, t); } return t; }, [key, seed, leafy, species, far]);
  const bark = useMemo(() => getSuratPBR('tree-bark', 1, 1, 256), []);
  const mesh = useRef<THREE.InstancedMesh>(null), petals = useRef<THREE.InstancedMesh>(null);
  const uniforms = useMemo(() => ({ uSway: { value: 0 }, uGust: { value: 1 }, uCrown: { value: tree.crown }, uSkyFill: { value: 1 } }), [tree]);
  uniforms.uSway.value = time;
  uniforms.uGust.value = wind;
  const scene = useThree((s) => s.scene);
  useFrame(() => { uniforms.uSkyFill.value = (scene.userData.leafFill as number | undefined) ?? scene.environmentIntensity; }, -3);
  const [leaf, bloom] = useMemo(() => [spray(species), blossom()].map((map) => {
    // Thousands of overlapping cut-outs: a full PBR shader here cost more than the rest of the scene together.
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uSway; uniform float uGust; uniform vec3 uCrown;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = transpose( mat3( instanceMatrix ) ) * normalize( instanceMatrix[ 3 ].xyz - uCrown + vec3( 0.0, 0.5, 0.0 ) );')
        .replace('#include <begin_vertex>', SWAY);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform float uSkyFill;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float up = inverseTransformDirection( normal, viewMatrix ).y * 0.5 + 0.5; reflectedLight.indirectDiffuse += diffuseColor.rgb * mix( vec3( 0.12, 0.1, 0.075 ), vec3( 0.34, 0.37, 0.4 ), up ) * uSkyFill; }
          #if NUM_DIR_LIGHTS > 0
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.1, 1.15, 0.5 ) * directionalLights[ 0 ].color * pow( clamp( dot( normalize( vViewPosition ), - directionalLights[ 0 ].direction ), 0.0, 1.0 ), 3.0 ) * 0.12;
          #endif`);
    };
    m.customProgramCacheKey = () => 'leaf-spray';
    return m;
  }), [uniforms, species]);
  const shade = useMemo(() => {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: spray(species), alphaTest: 0.42, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uSway; uniform float uGust;').replace('#include <begin_vertex>', SWAY);
    };
    m.customProgramCacheKey = () => 'leaf-shade';
    return m;
  }, [uniforms, species]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color(), rnd = stream(seed + 40);
    tree.leaves.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, species === 'gulmohar' ? c.setHSL(0.18 + 0.05 * rnd(), 0.16 + 0.16 * rnd(), 0.42 + 0.22 * rnd()) : c.setHSL(0.15 + 0.05 * rnd(), 0.14 + 0.16 * rnd(), 0.4 + 0.24 * rnd())); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    const f = petals.current;
    if (f) { tree.flowers.forEach((x, i) => { f.setMatrixAt(i, x); f.setColorAt(i, c.setHSL(0.012 + 0.03 * rnd(), 0.6 + 0.2 * rnd(), 0.5 + 0.14 * rnd())); }); f.instanceMatrix.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true; f.computeBoundingSphere(); }
  }, [tree, seed, species]);
  return (
    <group name={species === 'neem' ? 'NeemTree' : 'GulmoharTree'} position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh geometry={tree.wood} castShadow receiveShadow><meshStandardMaterial map={bark.map} normalMap={bark.normalMap} color={species === 'neem' ? '#ffffff' : '#d8cfc0'} roughness={0.95} /></mesh>
      <instancedMesh key={key} ref={mesh} args={[card, leaf, tree.leaves.length]} customDepthMaterial={shade} castShadow receiveShadow />
      {tree.flowers.length > 0 && <instancedMesh key={`${key}-f`} ref={petals} args={[card, bloom, tree.flowers.length]} castShadow receiveShadow />}
    </group>
  );
};
