import React, { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LocaleCode } from '../surat/world/localizedSignage';
import { noise } from '../world/noise';
import { INK, STOCK, stampMask, type SheetMaps } from './paperStock';
import { usePaperForms } from './formsContext';
import type { PaperForm, PaperLocale } from './forms';
import { dustPuff, type StampPose, type V3 } from './motion';

export type { LocaleCode };

/** The lamp whose light passes through a lifted sheet. The set or transition that is on screen sets it. */
export const backLight = { uLampAt: { value: new THREE.Vector3(-0.4, 0.5, 0) }, uLampCol: { value: new THREE.Color('#ffc483').multiplyScalar(0.5) } };
export const setBackLight = (at: V3, color: string, power: number) => { backLight.uLampAt.value.set(...at); backLight.uLampCol.value.set(color).multiplyScalar(power); };

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Matt pulp: fibre relief, faint print showing through on the back, warm glow where light comes from behind. */
export const paperMaterial = (maps: SheetMaps, o: { glow?: number; bump?: number } = {}): THREE.MeshStandardMaterial => {
  const { glow = 1, bump = 1.6 } = o, key = [maps.map.uuid, glow, bump].join(); let m = materials.get(key); if (m) return m;
  m = new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bump, bumpScale: bump, roughness: 0.93, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  const stock = { value: new THREE.Color(STOCK[maps.stock].paper) }, power = { value: glow };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, backLight, { uStock: stock, uGlow: power });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vPaper;').replace('#include <project_vertex>', '#include <project_vertex>\n vPaper = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPaper; uniform vec3 uStock, uLampAt, uLampCol; uniform float uGlow;
      float ph( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float pn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ph( i ), ph( i + vec2( 1, 0 ) ), f.x ), mix( ph( i + vec2( 0, 1 ) ), ph( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { if ( ! gl_FrontFacing ) diffuseColor.rgb = mix( uStock * 0.92, diffuseColor.rgb, 0.24 );
        // Pulp is uneven at close range and calm from further away.
        float near = 1.0 - smoothstep( 0.0006, 0.004, length( fwidth( vMapUv ) ) ); float pulp = pn( vMapUv * vec2( 420.0, 660.0 ) ) * 0.6 + pn( vMapUv * vec2( 1100.0, 380.0 ) ) * 0.4;
        diffuseColor.rgb *= 1.0 + 0.09 * near * ( pulp - 0.5 ); }`)
      .replace('#include <opaque_fragment>', `
      { vec3 to = uLampAt - vPaper; float d2 = dot( to, to ); vec3 nW = inverseTransformDirection( normal, viewMatrix );
        float behind = max( 0.0, dot( - nW, to ) / sqrt( d2 ) ); float cloud = 0.8 + 0.4 * pn( vMapUv * vec2( 60.0, 90.0 ) );
        outgoingLight += diffuseColor.rgb * diffuseColor.rgb * uLampCol * uGlow * cloud * behind / max( 0.05, d2 ); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'old-paper'; materials.set(key, m); return m;
};

export type Deform = (x: number, y: number) => V3;
export interface SheetShape {
  w: number; h: number; nu?: number; nv?: number; deform?: Deform;
  /** Part of the sheet to build, 0..1 across; a function of the height gives a torn edge. */
  left?: (v: number) => number; right?: (v: number) => number;
  /** Raggedness of the outer edge, in metres. */
  deckle?: number; seed?: number;
}
/** Sheet in the XY plane, facing +Z, with a deckled outline in the mesh itself so its edge is smooth and casts a true shadow. */
export const sheetGeometry = ({ w, h, nu = 36, nv = 52, deform, left, right, deckle = 0.0007, seed = 1 }: SheetShape) => {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i), v = uv.getY(i), u0 = left?.(v) ?? 0, u1 = right?.(v) ?? 1, u = u0 + (u1 - u0) * a; let x = (u - 0.5) * w, y = (v - 0.5) * h;
    const rag = (k: number) => (noise(k * 260, seed * 5, 3) + 0.6 * noise(k * 760, seed * 3, 5) - 0.8) * deckle;
    if (a === 0 && !left) x += rag(y + 3); if (a === 1 && !right) x -= rag(y + 9); if (v === 0) y += rag(x + 5); if (v === 1) y -= rag(x + 13);
    uv.setXY(i, u, v); const q = deform ? deform(x, y) : [x, y, 0]; p.setXYZ(i, q[0], q[1], q[2]);
  }
  g.computeVertexNormals(); return g;
};
/** Sheet that has been handled: low waves and corners that no longer lie flat. */
export const handled = (w: number, h: number, seed = 1, k = 1): Deform => (x, y) => {
  const c = Math.max(0, Math.hypot(x / w, y / h) * 1.42 - 0.72), turned = Math.max(0, (x / w) * (seed % 2 ? 1 : -1) - y / h - 0.72);
  return [x, y, k * (0.0011 * (noise(x * 22 + seed * 3, y * 18, seed) + 0.3) + 0.012 * c * c * (0.4 + noise(seed, x > 0 ? 3 : 9, y > 0 ? 4 : 8)) + 0.09 * turned * turned)];
};

/** Rebuilds its mesh whenever `pose` changes. */
export const PaperSheet: React.FC<{ maps: SheetMaps; shape: SheetShape; pose?: string | number; position?: V3; rotation?: V3; glow?: number; shadow?: boolean }> = ({ maps, shape, pose = 0, position, rotation, glow, shadow = true }) => {
  const g = useMemo(() => sheetGeometry(shape), [maps, pose]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} material={paperMaterial(maps, { glow })} position={position} rotation={rotation} castShadow={shadow} receiveShadow />;
};

/** Fresh ink stands on the paper and shines; dry ink sits in the fibre. */
export const StampMark: React.FC<{ form: PaperForm; locale: PaperLocale; pose: Pick<StampPose, 'dry' | 'roughness' | 'inked'>; r?: number; position?: V3; rotationZ?: number; clip?: number }> = ({ form, locale, pose, r = 0.019, position = [0, 0, 0], rotationZ = 0, clip }) => {
  const ink = INK[form.stamp.ink], mask = stampMask(form, locale, usePaperForms()), m = useMemo(() => new THREE.MeshPhysicalMaterial({ map: mask, bumpMap: mask, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), [mask]);
  const hole = useMemo(() => ({ value: 0 }), []); hole.value = clip ?? 0;
  useMemo(() => { m.onBeforeCompile = (s) => { s.uniforms.uHole = hole; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform float uHole;').replace('#include <map_fragment>', '#include <map_fragment>\n if ( distance( vMapUv, vec2( 0.5 ) ) < uHole ) discard;'); }; m.customProgramCacheKey = () => 'stamp-ink'; }, [m, hole]);
  useLayoutEffect(() => () => m.dispose(), [m]);
  if (!pose.inked) return null;
  m.color.set(ink.wet).lerp(new THREE.Color(ink.dry), pose.dry); m.roughness = pose.roughness; m.clearcoat = 1 - pose.dry; m.clearcoatRoughness = 0.08 + 0.4 * pose.dry; m.bumpScale = 2.4 * (1 - pose.dry) + 0.2; m.opacity = 0.98 - 0.14 * pose.dry;
  return <mesh material={m} position={position} rotation={[0, 0, rotationZ]} receiveShadow renderOrder={2}><circleGeometry args={[r, 48]} /></mesh>;
};

const PUFF = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color('#e6dabc') } },
  vertexShader: 'attribute vec4 aPuff; varying float vA; varying vec2 vQ; void main() { vA = aPuff.w; vQ = position.xy; vec4 c = modelViewMatrix * vec4( aPuff.xyz, 1.0 ); c.xy += position.xy * position.z; gl_Position = projectionMatrix * c; }',
  fragmentShader: 'uniform vec3 uCol; varying float vA; varying vec2 vQ; void main() { float d = length( vQ ); gl_FragColor = vec4( uCol, vA * pow( max( 0.0, 1.0 - d ), 1.8 ) );\n#include <colorspace_fragment>\n}',
});
/** Dust knocked out of the paper, in the plane y = 0 around its own middle. */
export const DustPuff: React.FC<{ since: number; count?: number; position?: V3; rotation?: V3 }> = ({ since, count = 30, position, rotation }) => {
  const g = useMemo(() => {
    const pos: number[] = [], puff: number[] = [], idx: number[] = [];
    for (let i = 0; i < count; i++) { const d = dustPuff(i, since); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(a, b, d.size); puff.push(...d.at, d.alpha); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('aPuff', new THREE.Float32BufferAttribute(puff, 4)); q.setIndex(idx); return q;
  }, [since, count]);
  useLayoutEffect(() => () => g.dispose(), [g]);
  return since < 0 || since > 1.6 ? null : <mesh geometry={g} material={PUFF} position={position} rotation={rotation} frustumCulled={false} renderOrder={5} />;
};

/** Office reflections: green-white tube, warm lamp, a bright window at one side, dark fan blades. */
const officeScene = (warm: number) => {
  const s = new THREE.Scene(), mat = (c: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false });
  s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), [mat('#8a8f78', 0.55), mat('#8a8f78', 0.42), mat('#d8d0ba', 0.6), mat('#5a4632', 0.4), mat('#a8a48c', 0.5), mat('#8a8f78', 0.42)]));
  const panel = (w: number, h: number, c: string, k: number, at: V3) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(c, k)); m.position.set(...at); m.lookAt(0, 0, 0); s.add(m); };
  panel(4.2, 0.3, '#eef6ec', 7, [0.4, 2.7, -3.2]); panel(2.4, 3, '#cfe0ea', 3.2, [4.6, 1, 0.8]); panel(0.9, 0.4, '#ffb765', 9 * warm, [-3, 1.4, -1.6]);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 2), mat('#2b2620')); b.position.set(Math.sin(i * 2.094) * 1.1, 2.85, Math.cos(i * 2.094) * 1.1); b.rotation.set(Math.PI / 2, 0, -i * 2.094); s.add(b); }
  return s;
};
export const OfficeLight: React.FC<{ intensity?: number; warm?: number }> = ({ intensity = 0.55, warm = 1 }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), rt = useMemo(() => { const gen = new THREE.PMREMGenerator(gl), t = gen.fromScene(officeScene(warm), 0, 0.1, 60); gen.dispose(); return t; }, [gl, warm]);
  scene.environment = rt.texture; scene.environmentIntensity = intensity;
  useLayoutEffect(() => () => { if (scene.environment === rt.texture) scene.environment = null; rt.dispose(); }, [scene, rt]);
  return null;
};
