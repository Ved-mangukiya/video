import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { cancelRender, continueRender, delayRender, getStaticFiles, staticFile } from 'remotion';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import list from '../../config/imported_models.json';
import { simplify } from '../humans/simplify';
import { clearGlass, flame, realMaterial } from './realMaterial';

/**
 * Ready-made CC0 models (config/imported_models.json, fetched by scripts/textures/fetch_cc0.py into public/cc0/models).
 * Each one is brought to its true size, stands on y = 0 with its middle at the origin and looks along +Z.
 * Where a file is missing the caller's own fallback is drawn, so a fresh clone still renders.
 */
export type ModelName = keyof typeof list.models;
interface Entry { files: Record<string, unknown>; size?: number[]; wheels?: number[]; tyre?: number; paint?: string; triangles?: number }
const ENTRY = list.models as unknown as Record<ModelName, Entry>;

export interface ImportedModel {
  name: ModelName;
  /** Everything in one mesh, wheels included. */
  whole: THREE.BufferGeometry;
  /** Body without the wheels, and each wheel around its own axle. Empty for models without wheel data. */
  body: THREE.BufferGeometry;
  wheels: Array<{ geometry: THREE.BufferGeometry; at: [number, number, number]; front: boolean }>;
  tyre: number;
  material: THREE.MeshStandardMaterial;
  size: THREE.Vector3;
  /** Where the bodywork ends at bumper height in the middle, front and rear: place for a number plate. */
  nose: number; tail: number;
}
const models = new Map<ModelName, ImportedModel>();
const pending = new Map<ModelName, Promise<void>>(), scenes = new Map<ModelName, THREE.Group>();

const pick = (g: THREE.BufferGeometry, index: number[]) => {
  // Only the vertices in use are copied, so moving a part never drags the rest along.
  const map = new Map<number, number>(), ids: number[] = [], idx = index.map((v) => { let n = map.get(v); if (n === undefined) { n = ids.length; map.set(v, n); ids.push(v); } return n; });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) { const a = g.getAttribute(name), s = a.itemSize, d = new Float32Array(ids.length * s); ids.forEach((v, i) => { for (let c = 0; c < s; c++) d[i * s + c] = a.getComponent(v, c); }); out.setAttribute(name, new THREE.BufferAttribute(d, s)); }
  out.setIndex(idx);
  return out;
};
const reduce = (g: THREE.BufferGeometry, target: number) => {
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), ids = new Map<string, number>(), pos: number[] = [], weld = new Uint32Array(p.count), flat = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; let v = ids.get(k);
    if (v === undefined) { v = pos.length / 3; ids.set(k, v); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    weld[i] = v; flat[i * 2] = uv.getX(i); flat[i * 2 + 1] = uv.getY(i);
  }
  return pick(g, Array.from(simplify({ pos, tris: g.index!.array, cornerVert: weld, cornerUv: flat, target })));
};

const prepare = (name: ModelName, scene: THREE.Object3D): ImportedModel => {
  const e = ENTRY[name], parts: THREE.BufferGeometry[] = [];
  let source: THREE.MeshStandardMaterial | null = null;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    parts.push(g.applyMatrix4(o.matrixWorld)); source ??= (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
  });
  if (!parts.length || !source) throw new Error(`${name}: no mesh in the file`);
  let g = parts.length > 1 ? mergeGeometries(parts.map((q) => q))! : parts[0];
  if (e.triangles && g.index!.count / 3 > e.triangles) g = reduce(g, e.triangles);
  g.computeBoundingBox();
  const b = g.boundingBox!, was = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
  g.translate(-mid.x, -b.min.y, -mid.z);
  const size = e.size ? new THREE.Vector3(e.size[1], e.size[2], e.size[0]) : was.clone(), k = size.clone().divide(was), wheels: ImportedModel['wheels'] = [];
  let body = g, tyre = 0;
  if (e.wheels) {
    // Wheels are the triangles inside the tyre circle on each side. They keep their round shape whatever the body is scaled to.
    const [front, rear, radius] = e.wheels.map((v) => v * was.z), p = g.getAttribute('position'), ix = g.index!, left: number[] = [], own: number[][] = [[], [], [], []], inner = was.x * 0.27;
    const which = (v: number) => { const x = p.getX(v), y = p.getY(v), z = p.getZ(v), f = z > 0, d = Math.hypot(z - (f ? front : rear), y - radius); return Math.abs(x) > inner && d < radius * 1.035 ? (f ? 0 : 2) + (x > 0 ? 0 : 1) : -1; };
    for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], w = which(t[0]); (w >= 0 && which(t[1]) === w && which(t[2]) === w ? own[w] : left).push(...t); }
    tyre = e.tyre ?? radius * k.z;
    const round = tyre / radius;
    own.forEach((idx, w) => {
      if (!idx.length) return;
      const wheel = pick(g, idx); wheel.computeBoundingBox();
      const q = wheel.boundingBox!, cx = (q.min.x + q.max.x) / 2, cz = w < 2 ? front : rear;
      wheel.translate(-cx, -radius, -cz).scale(round, round, round);
      wheels.push({ geometry: wheel, at: [cx * k.x, tyre, cz * k.z], front: w < 2 });
    });
    body = pick(g, left);
    // The body keeps its height over the axles when the tyre radius changes.
    const lift = tyre - radius * k.y; body.scale(k.x, k.y, k.z).translate(0, Math.min(0, lift) * 0.5 + Math.max(0, lift), 0);
  } else body = g.scale(k.x, k.y, k.z);
  const whole = wheels.length ? mergeGeometries([body, ...wheels.map((w) => w.geometry.clone().translate(...w.at))])! : body;
  for (const x of [whole, body]) { x.computeBoundingBox(); x.computeBoundingSphere(); }
  const m = (source as THREE.MeshStandardMaterial).clone();
  m.side = THREE.FrontSide; m.name = `Imported_${name}`;
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) { t.anisotropy = 8; t.needsUpdate = true; }
  let nose = 0, tail = 0;
  const q = whole.getAttribute('position');
  for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.26 && q.getY(i) > 0.36 && q.getY(i) < 0.58) { nose = Math.max(nose, q.getZ(i)); tail = Math.min(tail, q.getZ(i)); }
  return { name, whole, body, wheels, tyre, material: m, size, nose, tail };
};

const present = (name: ModelName) => { const have = new Set(getStaticFiles().map((f) => f.name)); return Object.keys(ENTRY[name].files).every((f) => have.has(`cc0/models/${name}/${f}`)); };
const loadModel = (name: ModelName) => {
  let p = pending.get(name);
  if (!p) {
    p = (async () => {
      const files = Object.keys(ENTRY[name].files), main = files.find((f) => /\.(glb|gltf)$/.test(f))!, gltf = await new GLTFLoader().loadAsync(staticFile(`cc0/models/${name}/${main}`));
      models.set(name, prepare(name, gltf.scene)); scenes.set(name, gltf.scene);
    })();
    pending.set(name, p);
  }
  return p;
};
/** Holds the frame until the listed models are ready. Call it outside the canvas, before the scene is mounted. */
export const useModels = (names: readonly ModelName[]): boolean => {
  const wanted = useMemo(() => names.filter(present), [names]), [ready, setReady] = useState(wanted.length === 0);
  const [handle] = useState(() => (wanted.length ? delayRender('Loading imported models') : null));
  useEffect(() => {
    let live = true;
    // A model that is there but cannot be read must stop the render: a silent swap would show as a jump between chunks.
    Promise.all(wanted.map(loadModel)).then(() => { if (live) setReady(true); }, (e: unknown) => cancelRender(e));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready && handle !== null) continueRender(handle); }, [ready, handle]);
  return ready;
};
export const modelOf = (name: ModelName) => models.get(name) ?? null;

const real = new Map<string, THREE.Material>();
/** Any model with all its own materials (glass, lamp, metal), at its true size, standing on y = 0, with the fine grain a close lens sees. Vehicles have their own component below. */
export const ImportedProp: React.FC<{ model: ModelName; name?: string; height?: number }> = ({ model, name, height }) => {
  const scene = scenes.get(model), size = ENTRY[model].size;
  const made = useMemo(() => {
    if (!scene) return null;
    const body = scene.clone(true), box = new THREE.Box3().setFromObject(scene), was = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const own = size ? [size[1] / was.x, size[2] / was.y, size[0] / was.z] : [1, 1, 1], k = height ? height / (was.y * own[1]) : 1, unit = own[1] * k;
    const surface = PEOPLE.test(model) ? 'person' : 'thing';
    const better = (m: THREE.Material) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      const key = `${model}|${m.uuid}|${unit.toFixed(3)}`; let r = real.get(key);
      if (!r) { r = /glass/i.test(m.name) && m.transparent ? clearGlass() : /flame/i.test(m.name) ? flame(m) : m.transparent ? m : realMaterial(m, surface, { unit }); real.set(key, r); }
      return r;
    };
    body.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = true; o.material = Array.isArray(o.material) ? o.material.map(better) : better(o.material as THREE.Material); if (!Array.isArray(o.material) && /^(Glass|Flame)$/.test(o.material.name)) o.castShadow = false; } });
    return { body, at: [-mid.x, -box.min.y, -mid.z] as const, scale: own.map((v) => v * k) as [number, number, number] };
  }, [scene, size, model, height]);
  return made && <group name={name ?? model} scale={made.scale}><group position={[...made.at]}><primitive object={made.body} /></group></group>;
};
/** Models that are people: bare skin is treated as skin, the rest as cloth. */
const PEOPLE = /^(person|newborn|graduate|teaSeller|weddingCouple)/;

const plain = new Map<ModelName, THREE.BufferGeometry>();
/** The same model with about a third of its triangles, for places more than a road's width away. */
const farShape = (m: ImportedModel) => {
  let g = plain.get(m.name);
  if (!g) { const n = m.whole.index!.count / 3; g = n > 7500 ? reduce(m.whole, Math.max(6000, Math.round(n * 0.34))) : m.whole; g.computeBoundingBox(); g.computeBoundingSphere(); plain.set(m.name, g); }
  return g;
};

const painted = new Map<string, THREE.MeshStandardMaterial>();
/** The model's own material, optionally with another paint colour and rain on it. Only texels near the original paint change. */
export const modelMaterial = (m: ImportedModel, paint?: string, wetness = 0): THREE.MeshStandardMaterial => {
  const base = ENTRY[m.name].paint, wet = Math.round(wetness * 4) / 4;
  if ((!paint || !base) && !wet) return m.material;
  const key = [m.name, base && paint, wet].join('|');
  let c = painted.get(key);
  if (!c) {
    c = m.material.clone();
    if (paint && base) {
      const from = new THREE.Color(base), to = new THREE.Color(paint);
      c.onBeforeCompile = (s) => {
        s.uniforms.uFrom = { value: from }; s.uniforms.uTo = { value: to };
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFrom, uTo; float paintMask = 0.0;').replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float hi = max( c.r, max( c.g, c.b ) ), lo = min( c.r, min( c.g, c.b ) );
            // Same hue as the original paint, whatever its brightness: hue is what is left after the grey part is taken out.
            vec3 hueC = ( c - lo ) / max( hi - lo, 1e-4 ), hueF = ( uFrom - min( uFrom.r, min( uFrom.g, uFrom.b ) ) ) / ( max( uFrom.r, max( uFrom.g, uFrom.b ) ) - min( uFrom.r, min( uFrom.g, uFrom.b ) ) );
            paintMask = ( 1.0 - smoothstep( 0.3, 0.55, distance( hueC, hueF ) ) ) * smoothstep( 0.32, 0.5, ( hi - lo ) / max( hi, 1e-4 ) );
            // Baked highlights are dropped, seams and creases stay.
            float shade = clamp( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) / dot( uFrom, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 );
            diffuseColor.rgb = mix( c, uTo * mix( 0.35, 1.0, smoothstep( 0.0, 0.75, shade ) ), paintMask ); }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.3, paintMask );')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix( metalnessFactor, 0.22, paintMask );');
      };
      c.customProgramCacheKey = () => 'imported-paint';
    }
    if (wet) { c.roughness *= 1 - 0.55 * wet; c.color.multiplyScalar(1 - 0.12 * wet); c.envMapIntensity *= 1 + 0.35 * wet; }
    painted.set(key, c);
  }
  return c;
};

/** One vehicle. Wheels turn and steer only when they are asked to; a parked one is a single draw call. */
export const ImportedVehicle: React.FC<{ model: ModelName; paint?: string; wetness?: number; wheelAngle?: number; steer?: number; name?: string; far?: boolean }> = ({ model, paint, wetness = 0, wheelAngle, steer = 0, name, far }) => {
  const m = modelOf(model);
  if (!m) return null;
  const material = modelMaterial(m, paint, wetness), moving = wheelAngle !== undefined && m.wheels.length > 0;
  if (far) return <mesh name={name ?? model} geometry={farShape(m)} material={material} castShadow receiveShadow />;
  if (!moving) return <mesh name={name ?? model} geometry={m.whole} material={material} castShadow receiveShadow />;
  return (
    <group name={name ?? model}>
      <mesh geometry={m.body} material={material} castShadow receiveShadow />
      {m.wheels.map((w, i) => <mesh key={i} name={`Wheel_${i}`} geometry={w.geometry} material={material} position={w.at} rotation={[wheelAngle, w.front ? steer : 0, 0, 'YXZ']} castShadow receiveShadow />)}
    </group>
  );
};

const PATCH = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'varying vec2 vUv; void main() { vec2 p = abs( vUv - 0.5 ) * 2.0; float d = length( max( p - 0.45, 0.0 ) ) / 0.55; gl_FragColor = vec4( 0.03, 0.028, 0.03, 0.5 * pow( 1.0 - clamp( d, 0.0, 1.0 ), 1.6 ) ); }',
});
export interface PropPlace { model: ModelName; x: number; y: number; z: number; yaw?: number; scale?: number; tilt?: number; /** Height above the ground when it stands on something. */ lift?: number }
/** Scattered props: one instanced mesh per model. */
export const ImportedProps: React.FC<{ places: readonly PropPlace[]; wetness?: number; name?: string }> = ({ places, wetness = 0, name = 'ImportedProps' }) => {
  const sets = useMemo(() => {
    const by = new Map<ModelName, PropPlace[]>(); places.forEach((p) => { if (modelOf(p.model)) by.set(p.model, [...(by.get(p.model) ?? []), p]); });
    return Array.from(by, ([model, at]) => {
      const m = modelOf(model)!, mesh = new THREE.InstancedMesh(m.whole, modelMaterial(m, undefined, wetness), at.length), o = new THREE.Object3D();
      at.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.tilt ?? 0, p.yaw ?? 0, 0, 'YXZ'); o.scale.setScalar(p.scale ?? 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
      mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = mesh.receiveShadow = true; mesh.name = `Prop_${model}`; mesh.computeBoundingSphere();
      return mesh;
    });
  }, [places, wetness]);
  // Soft dark patch where each one meets the ground, all in one mesh.
  const patches = useMemo(() => {
    const quads = places.filter((p) => modelOf(p.model) && !(p.lift ?? 0)).map((p) => { const b = modelOf(p.model)!.whole.boundingBox!, k = p.scale ?? 1; return new THREE.PlaneGeometry((b.max.x - b.min.x) * k * 1.35 + 0.05, (b.max.z - b.min.z) * k * 1.35 + 0.05).rotateX(-Math.PI / 2).rotateY(p.yaw ?? 0).translate(p.x, p.y + 0.004, p.z); });
    return quads.length ? mergeGeometries(quads) : null;
  }, [places]);
  useLayoutEffect(() => () => { sets.forEach((s) => s.dispose()); patches?.dispose(); }, [sets, patches]);
  return <group name={name}>{sets.map((s) => <primitive key={s.name} object={s} />)}{patches && <mesh geometry={patches} material={PATCH} renderOrder={1} />}</group>;
};
