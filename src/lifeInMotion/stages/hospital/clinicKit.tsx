import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Heap, type HeapMat, type HeapMeshes, type V3 } from '../../../surat/streetKit';
import { getContactShadowTexture } from '../../../surat/suratTextures';
import { SPEC } from '../../../surat/world/materials';
import { surface, weathered } from '../../../world/surfaces';

const store = new Map<string, THREE.Material>();
const once = <M extends THREE.Material>(key: string, make: () => M): M => { let m = store.get(key); if (!m) { m = make(); store.set(key, m); } return m as M; };

/** Cleaner relatives of the street materials. Indoor ones are separate because they carry the room's own reflections. */
export const clinicMaterial = (kind: HeapMat, indoor: boolean) => once(`${kind}${indoor}`, (): THREE.Material => {
  const base = { vertexColors: true, color: '#ffffff' }, age = (stain: number, scale: number) => ({ stain, scale, dry: indoor }), steel = SPEC['hospital-medical-stainless'];
  switch (kind) {
    case 'metal': return weathered(new THREE.MeshStandardMaterial({ ...base, metalness: steel.metalness, roughness: 0.3 }), age(0.12, 3));
    case 'gloss': return weathered(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }), age(0.12, 2));
    case 'cloth': return weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.92, side: THREE.DoubleSide }), age(0.1, 3));
    case 'inside': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.4, transparent: true, opacity: 0.5, clearcoat: 0.6, depthWrite: false, side: THREE.DoubleSide });
    case 'lamp': return new THREE.MeshBasicMaterial({ ...base });
    case 'leaf': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.55, side: THREE.DoubleSide });
    case 'wood': {
      const m = weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.56 }), age(0.2, 1.2)), before = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => { // Printed laminate: long vertical figure, quieter than real planks.
        before(s, r);
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float across = vAge.x + vAge.z, fig = an( vec3( across * 34.0 + an( vec3( across * 3.0, vAge.y * 0.9, 1.0 ) ) * 5.0, vAge.y * 1.6, 2.0 ) ), pore = an( vec3( across * 260.0, vAge.y * 9.0, 5.0 ) );
          diffuseColor.rgb *= 0.74 + 0.34 * fig + 0.12 * pore;\n#include <roughnessmap_fragment>`);
      };
      m.customProgramCacheKey = () => 'clinic-laminate';
      return m;
    }
    default: return weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.74 }), age(0.12, 1));
  }
});

export const ClinicView: React.FC<{ meshes: HeapMeshes; indoor?: boolean; shadow?: boolean }> = ({ meshes, indoor = true, shadow = true }) => (
  <>{(Object.entries(meshes) as Array<[HeapMat, THREE.BufferGeometry]>).map(([k, g]) => <mesh key={k} geometry={g} material={clinicMaterial(k, indoor)} castShadow={shadow && k !== 'lamp' && k !== 'inside'} receiveShadow={k !== 'lamp'} renderOrder={k === 'inside' ? 2 : 0} />)}</>
);
/** Builds a heap once and shows it. */
export const Clinic: React.FC<{ build: (h: Heap) => void; indoor?: boolean; shadow?: boolean }> = ({ build, indoor, shadow }) => {
  const meshes = useMemo(() => { const h = new Heap(); build(h); return h.build(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <ClinicView meshes={meshes} indoor={indoor} shadow={shadow} />;
};

export const soft = (w: number, h: number, d: number, p: V3 = [0, 0, 0], r = 0.02, turn: V3 = [0, 0, 0]) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...p));

/** Box whose texture is laid at true size, so neighbouring pieces of a wall match. */
export const slab = (w: number, h: number, d: number, p: V3, tile = 2.4) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(...p), at = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? at.getZ(i) : at.getX(i)) / tile, (Math.abs(n.getY(i)) > 0.5 ? at.getZ(i) : at.getY(i)) / tile);
  return g;
};
export const joined = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list, false); list.forEach((x) => x.dispose()); return g; };

export const plasterMaterial = () => once('plaster', () => weathered(new THREE.MeshStandardMaterial({ ...surface('plaster', [1, 1], 0.6, 512), color: '#d5dad6', roughness: 1, shadowSide: THREE.BackSide, normalScale: new THREE.Vector2(0.3, 0.3) }), { stain: 0.12, scale: 0.7, dry: true }));

/** Fissured mineral panels, drawn as one image of 4 x 4 tiles. */
export const ceilingMaterial = () => once('ceiling', () => {
  const N = 512, c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = N; c.height = N; x.fillStyle = '#e4e7e3'; x.fillRect(0, 0, N, N);
  let s = 17; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '120,124,116' : '255,255,250'},${0.02 + 0.05 * r()})`; x.fillRect((i % 4) * 128, Math.floor(i / 4) * 128, 128, 128); }
  for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(74,78,74,${0.18 + 0.4 * r()})`; x.fillRect(r() * N, r() * N, 0.6 + 1.5 * r(), 0.6 + 0.7 * r()); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, roughness: SPEC['hospital-acoustic-ceiling'].roughness });
});

/** Soft dark patches where things meet the floor, all in one mesh. */
export const ContactShadows: React.FC<{ spots: Array<{ x: number; z: number; w: number; d: number; yaw?: number; strength?: number; y?: number }>; y: number }> = ({ spots, y }) => {
  const geometry = useMemo(() => joined(spots.map((s) => {
    const g = new THREE.PlaneGeometry(s.w, s.d).rotateX(-Math.PI / 2).rotateY(s.yaw ?? 0).translate(s.x, s.y ?? 0, s.z);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [0.02, 0.022, 0.022, s.strength ?? 0.6]).flat(), 4));
    return g;
  })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }), []);
  return <mesh geometry={geometry} material={material} position={[0, y, 0]} renderOrder={1} />;
};

let glow: THREE.CanvasTexture | undefined;
/** White spot that fades to nothing, for light that hangs in the air. */
export const glowTexture = () => {
  if (glow) return glow;
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 128;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 8; i++) { const v = Math.round(255 * (1 - i / 8) ** 2.4); g.addColorStop(i / 8, `rgb(${v},${v},${v})`); }
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); glow = new THREE.CanvasTexture(c);
  return glow;
};
