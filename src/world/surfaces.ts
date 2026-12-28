import * as THREE from 'three';
import { cell, tiled } from './noise';
import { wetness } from './haze';
import { scanMaps, type ScanName } from './scans';

const h2 = (x: number, y: number, s: number) => cell(Math.floor(x), Math.floor(y), s);
const tile = tiled;
const fbm = (u: number, v: number, base: number, oct: number, s: number) => {
  let sum = 0, amp = 0.5, f = base, n = 0;
  for (let o = 0; o < oct; o++) { sum += amp * tile(u * f, v * f, f, s + o); n += amp; amp *= 0.5; f *= 2; }
  return sum / n;
};

/** Colour (0..1 rgb), height and roughness of one texel; u and v are 0..1 across the tile. */
type Texel = [number, number, number, number, number];
type Recipe = (u: number, v: number) => Texel;
const rgb = (hex: string) => { const c = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); return [c.r, c.g, c.b] as const; };
const shade = (c: readonly number[], k: number, h: number, r: number): Texel => [c[0] * k, c[1] * k, c[2] * k, h, r];

const wood = (light: string, dark: string, planks: number): Recipe => {
  const a = rgb(light), b = rgb(dark);
  return (u, v) => {
    const p = Math.floor(u * planks), pu = u * planks - p;
    const off = h2(p, 3, 1) * 7;
    const warp = fbm(u, v, 4, 3, 5 + p) * 0.9;
    const ring = Math.sin((pu * 5 + warp * 5 + off + 0.7 * Math.sin((v + off) * 6.2832)) * 6.2832) * 0.5 + 0.5;
    const pore = tile(u * 256, v * 12, 256, 9 + p);
    const t = 0.3 * ring + 0.45 * fbm(u, v, 8, 3, 40 + p) + 0.25 * pore;
    const gap = planks > 1 ? Math.min(1, Math.min(pu, 1 - pu) * 26) : 1;
    const tone = 0.86 + 0.24 * h2(p, 9, 2);
    return [...[0, 1, 2].map((i) => (a[i] + (b[i] - a[i]) * t) * tone * (0.35 + 0.65 * gap)), 0.5 * gap + 0.12 * (1 - pore * 0.6), 0.42 + 0.25 * pore + 0.3 * (1 - gap)] as Texel;
  };
};

const RECIPES = {
  terrazzo: (u, v) => {
    const cell = 34, x = u * cell, y = v * cell;
    let d1 = 9, d2 = 9, id = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = ((cx % cell) + cell) % cell, wy = ((cy % cell) + cell) % cell;
      const d = Math.hypot(cx + h2(wx, wy, 1) - x, cy + h2(wx, wy, 2) - y);
      if (d < d1) { d2 = d1; d1 = d; id = h2(wx, wy, 3); } else if (d < d2) d2 = d;
    }
    const chip = Math.min(1, Math.max(0, (d2 - d1 - 0.12 - 0.35 * h2(id * 99, 1, 4)) * 9));
    const base = 0.7 + 0.08 * fbm(u, v, 16, 3, 5);
    const pal = id < 0.4 ? [0.8, 0.77, 0.71] : id < 0.62 ? [0.52, 0.47, 0.42] : id < 0.8 ? [0.63, 0.46, 0.36] : [0.33, 0.33, 0.32];
    const g = Math.min(u, 1 - u, v, 1 - v) < 0.0022 ? 0.62 : 1;
    return [(base * 1.0 + (pal[0] - base) * chip) * g, (base * 0.97 + (pal[1] - base * 0.97) * chip) * g, (base * 0.91 + (pal[2] - base * 0.91) * chip) * g, g, 0.24 + 0.08 * chip];
  },
  ceramic: (u, v) => {
    const n = 4, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), e = Math.min(x - i, 1 - x + i, y - j, 1 - y + j);
    const joint = Math.min(1, Math.max(0, (e - 0.006) / 0.006));
    const k = 0.93 + 0.05 * h2(i, j, 1) + 0.05 * (fbm(u, v, 8, 4, 2) - 0.5);
    return [k * 0.88 * (0.62 + 0.38 * joint), k * 0.885 * (0.62 + 0.38 * joint), k * 0.86 * (0.62 + 0.38 * joint), joint, 0.2 + 0.6 * (1 - joint)];
  },
  plaster: (u, v) => { const n = fbm(u, v, 8, 5, 3), f = fbm(u, v, 64, 2, 9); return shade([1, 1, 1], 0.93 + 0.08 * n, 0.6 * n + 0.4 * f, 0.88 + 0.08 * f); },
  asphalt: (u, v) => {
    const g = 250, x = u * g, y = v * g;
    let d = 9, id = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = Math.floor(x) + i, b = Math.floor(y) + j, wa = ((a % g) + g) % g, wb = ((b % g) + g) % g; const q = Math.hypot(a + h2(wa, wb, 1) - x, b + h2(wa, wb, 2) - y); if (q < d) { d = q; id = h2(wa, wb, 3); } }
    const stone = Math.max(0, 1 - d * 1.5);
    const crack = Math.abs(fbm(u, v, 5, 4, 21) - 0.5) < 0.0035 + 0.003 * fbm(u, v, 20, 2, 4) && fbm(u, v, 3, 2, 7) > 0.6 ? 0.62 : 1;
    const k = (0.44 + 0.22 * stone * (0.5 + id) + 0.09 * (fbm(u, v, 4, 3, 5) - 0.5)) * crack;
    return [k * 1.02, k, k * 0.965, stone * 0.8 + (crack - 1) * 0.7, 0.93 - 0.1 * stone];
  },
  teak: wood('#a87446', '#5b351b', 1),
  darkwood: wood('#6f4629', '#321b0e', 1),
  planks: wood('#a27a52', '#6d4a2c', 7),
  grass: (u, v) => { const n = fbm(u, v, 40, 3, 2), p = fbm(u, v, 5, 3, 8), k = 0.5 + 0.6 * n; return [k * (0.3 + 0.16 * p), k * (0.36 + 0.06 * p), k * 0.17, n, 0.95]; },
} satisfies Record<string, Recipe>;

export type SurfaceName = keyof typeof RECIPES;
export interface SurfaceMaps { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

const cache = new Map<string, SurfaceMaps>();
const canvasTex = (data: Uint8ClampedArray, n: number, srgb: boolean) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const im = ctx.createImageData(n, n);
  im.data.set(data);
  ctx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 12;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Photographed stand-in for each recipe: scan, tiles per recipe tile, how much of its own hue and contrast to keep. */
const SCANS: Record<SurfaceName, { scan: ScanName; tiles: number; hue: number; contrast: number; /** Scan grain runs sideways; ours runs along V. */ turn?: boolean }> = {
  terrazzo: { scan: 'terrazzo', tiles: 1, hue: 0.8, contrast: 0.8 },
  ceramic: { scan: 'ceramic', tiles: 1, hue: 0.4, contrast: 1 },
  plaster: { scan: 'smooth', tiles: 1, hue: 0.3, contrast: 1 },
  asphalt: { scan: 'asphalt', tiles: 1.6, hue: 0.5, contrast: 1 },
  teak: { scan: 'teak', tiles: 1, hue: 1, contrast: 1, turn: true },
  darkwood: { scan: 'darkwood', tiles: 1, hue: 1, contrast: 1, turn: true },
  planks: { scan: 'planks', tiles: 1, hue: 1, contrast: 1 },
  grass: { scan: 'grass', tiles: 1, hue: 0.8, contrast: 1 },
};
const averages = new Map<SurfaceName, number[]>();
const average = (name: SurfaceName) => {
  let a = averages.get(name);
  if (!a) {
    a = [0, 0, 0];
    const n = 48;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const t = RECIPES[name]((x + 0.5) / n, (y + 0.5) / n); for (let k = 0; k < 3; k++) a[k] += t[k] / (n * n); }
    averages.set(name, a);
  }
  return a;
};

/** Seamless colour, normal and roughness maps: a photographed scan when downloaded, otherwise generated. Shared. */
export const surface = (name: SurfaceName, repeat: [number, number], bump = 1, size = 512): SurfaceMaps => {
  const { scan, tiles, ...look } = SCANS[name];
  const photo = scanMaps(scan, [repeat[0] * tiles, repeat[1] * tiles], average(name), look);
  if (photo) return photo;
  const key = [name, ...repeat, bump, size].join();
  const hit = cache.get(key);
  if (hit) return hit;
  const baseKey = [name, bump, size].join();
  let base = cache.get(baseKey);
  if (!base) {
    const n = size, col = new Uint8ClampedArray(n * n * 4), nor = new Uint8ClampedArray(n * n * 4), rou = new Uint8ClampedArray(n * n * 4), h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [r, g, b, hh, ro] = RECIPES[name]((x + 0.5) / n, (y + 0.5) / n);
      const i = y * n + x;
      h[i] = hh; col.set([r * 255, g * 255, b * 255, 255], i * 4); rou.set([255, ro * 255, 0, 255], i * 4);
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = (a: number, b: number) => h[((b + n) % n) * n + ((a + n) % n)];
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2.2 * bump, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2 * bump;
      const l = Math.hypot(dx, dy, 1);
      nor.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * n + x) * 4);
    }
    base = { map: canvasTex(col, n, true), normalMap: canvasTex(nor, n, false), roughnessMap: canvasTex(rou, n, false) };
    cache.set(baseKey, base);
  }
  const copy = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(...repeat); c.needsUpdate = true; return c; };
  const out = { map: copy(base.map), normalMap: copy(base.normalMap), roughnessMap: copy(base.roughnessMap) };
  cache.set(key, out);
  return out;
};

/** World-space stains, damp and dust so tiled textures and flat paint never look repeated or brand new. */
export const weathered = <M extends THREE.MeshStandardMaterial>(m: M, o: { stain?: number; scale?: number; damp?: number; dust?: string; /** How much rain soaks in: 0 metal and glass .. 1 soil. */ porosity?: number; /** Never rained on. */ dry?: boolean } = {}): M => {
  const { stain = 0.22, scale = 0.45, damp = 0, dust = '#8c7a62', dry = false } = o, porosity = o.porosity ?? (m.metalness > 0.3 ? 0.02 : 0.7);
  m.onBeforeCompile = (s) => {
    s.uniforms.uAge = { value: new THREE.Vector3(stain, scale, damp) };
    s.uniforms.uWet = dry ? { value: 0 } : wetness; s.uniforms.uPorous = { value: porosity };
    s.uniforms.uDust = { value: new THREE.Color(dust) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vAge;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 agePos = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        agePos = instanceMatrix * agePos;
      #endif
      vAge = ( modelMatrix * agePos ).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAge; uniform vec3 uAge; uniform vec3 uDust; uniform float uWet; uniform float uPorous; float gSoak = 0.0;
      float ah( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
      float an( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( mix( ah( i ), ah( i + vec3( 1, 0, 0 ) ), f.x ), mix( ah( i + vec3( 0, 1, 0 ) ), ah( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
          mix( mix( ah( i + vec3( 0, 0, 1 ) ), ah( i + vec3( 1, 0, 1 ) ), f.x ), mix( ah( i + vec3( 0, 1, 1 ) ), ah( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 ap = vAge * uAge.y;
      float big = an( ap ) * 0.55 + an( ap * 2.7 + 3.0 ) * 0.3 + an( ap * 7.1 ) * 0.15;
      float streak = an( vec3( vAge.x * 5.0, vAge.y * 0.55, vAge.z * 5.0 ) );
      diffuseColor.rgb *= 1.0 + uAge.x * ( big - 0.5 ) * 1.3;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * uDust * 1.6, uAge.x * smoothstep( 0.55, 0.85, streak ) * 0.6 );
      diffuseColor.rgb *= 1.0 - uAge.z * smoothstep( 0.9, 0.0, vAge.y ) * ( 0.35 + 0.5 * big );
      if ( uWet > 0.0 ) { // Rain darkens what drinks it and polishes what does not; walls stay drier than ground.
        vec3 face = normalize( cross( dFdx( vAge ), dFdy( vAge ) ) + 1e-9 );
        gSoak = uWet * mix( 0.5 + 0.35 * smoothstep( 0.35, 0.7, streak ), 1.0, smoothstep( 0.3, 0.8, abs( face.y ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, pow( max( diffuseColor.rgb, vec3( 0.001 ) ), vec3( 1.32 ) ) * ( 1.0 - 0.42 * uPorous ), gSoak * smoothstep( 0.0, 0.05, uPorous ) );
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix( roughnessFactor, mix( 0.09, 0.24, 1.0 - uPorous ) + 0.16 * uPorous, gSoak * ( 0.55 + 0.45 * uPorous ) * 0.8 );`);
  };
  m.customProgramCacheKey = () => 'weathered';
  return m;
};
