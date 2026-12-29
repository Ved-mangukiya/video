import * as THREE from 'three';
import { SPEC } from '../../../surat/world/materials';

/** One image covers 2.4 m: four by four glazed 600 mm tiles, each cut from a different slab and laid a hair out of level. */
export const TERRAZZO_METRES = 2.4;
let made: THREE.MeshPhysicalMaterial | undefined;
export const terrazzoMaterial = () => {
  if (made) return made;
  const N = 1024, T = N / 4, paint = (draw: (x: CanvasRenderingContext2D) => void, colour: boolean) => {
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    draw(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  let s = 4241; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const tiles = Array.from({ length: 16 }, (_, i) => ({ x: (i % 4) * T, y: Math.floor(i / 4) * T, shade: r(), tx: r() - 0.5, ty: r() - 0.5, rough: r() }));
  const chips = ['#5d6466', '#6d7674', '#8d9b8f', '#b89a6c', '#eceee9', '#a7aca7', '#d9d2c0'];
  const map = paint((x) => {
    for (const t of tiles) {
      x.save(); x.beginPath(); x.rect(t.x, t.y, T, T); x.clip();
      const k = Math.round(6 * (t.shade - 0.5)); x.fillStyle = `rgb(${201 + k},${206 + k},${203 + k})`; x.fillRect(t.x, t.y, T, T);
      for (let i = 0; i < 1250; i++) {
        const cx = t.x + r() * T, cy = t.y + r() * T, size = 0.7 + 3.4 * r() ** 2.6, a = r() * 6.28;
        x.fillStyle = chips[Math.floor(r() * chips.length)]; x.globalAlpha = 0.35 + 0.45 * r(); x.beginPath();
        for (let q = 0; q < 5; q++) { const g = a + q * 1.2566, e = size * (0.65 + 0.6 * r()); x.lineTo(cx + Math.cos(g) * e, cy + Math.sin(g) * e); }
        x.fill();
      }
      x.restore();
    }
    x.strokeStyle = '#7e8482'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * T, 0); x.lineTo(i * T, N); x.moveTo(0, i * T); x.lineTo(N, i * T); x.stroke(); }
  }, true);
  const grey = (v: number) => `rgb(0,${Math.round(v * 255)},0)`;
  const roughnessMap = paint((x) => {
    for (const t of tiles) { x.fillStyle = grey(0.15 + 0.1 * t.rough); x.fillRect(t.x, t.y, T, T); }
    for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(0,${Math.round((0.32 + 0.14 * r()) * 255)},0,${0.12 + 0.25 * r()})`; x.lineWidth = 0.6 + 2.2 * r(); const cx = r() * N, cy = r() * N, e = 20 + 90 * r(), a = r() * 6.28; x.beginPath(); x.arc(cx, cy, e, a, a + 0.3 + 0.8 * r()); x.stroke(); }
    x.strokeStyle = grey(0.86); x.lineWidth = 2.4; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * T, 0); x.lineTo(i * T, N); x.moveTo(0, i * T); x.lineTo(N, i * T); x.stroke(); }
  }, false);
  const n = (a: number, b: number) => `rgb(${Math.round(128 + a * 127)},${Math.round(128 + b * 127)},254)`;
  const normalMap = paint((x) => {
    for (const t of tiles) {
      const tilt = 0.022; x.fillStyle = n(t.tx * tilt, t.ty * tilt); x.fillRect(t.x, t.y, T, T);
      x.fillStyle = n(-0.5, 0); x.fillRect(t.x, t.y, 2, T); x.fillStyle = n(0.5, 0); x.fillRect(t.x + T - 2, t.y, 2, T);
      x.fillStyle = n(0, 0.5); x.fillRect(t.x, t.y, T, 2); x.fillStyle = n(0, -0.5); x.fillRect(t.x, t.y + T - 2, T, 2);
    }
  }, false);
  const spec = SPEC['hospital-terrazzo-tile'];
  made = new THREE.MeshPhysicalMaterial({ map, roughnessMap, normalMap, roughness: 1, metalness: spec.metalness, ior: spec.ior, clearcoat: spec.clearcoat, clearcoatRoughness: spec.clearcoatRoughness, color: '#ffffff' });
  // Years of feet and trolleys have dulled the polish down the middle of the corridor.
  made.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWalk;').replace('#include <project_vertex>', '#include <project_vertex>\n vWalk = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vWalk;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float worn = exp( - pow( vWalk.x / 0.62, 2.0 ) ) * ( 0.75 + 0.25 * sin( vWalk.z * 1.7 + 1.3 * sin( vWalk.x * 5.0 ) ) ); roughnessFactor += 0.055 * worn; diffuseColor.rgb *= 1.0 - 0.05 * worn; }`);
  };
  made.customProgramCacheKey = () => 'hospital-terrazzo';
  return made;
};
