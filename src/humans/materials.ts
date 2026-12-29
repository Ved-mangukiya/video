import * as THREE from 'three';
import { cell, noise } from '../world/noise';
import { skinPhoto } from '../world/scans';
import { BODY, BONE, SKIN_INDEX } from './humanMesh';
import { browField, beardField, FACE_V, lipField, moustacheField, scalpField, type HairSpec } from './hair';

const value2 = (x: number, y: number) => cell(Math.floor(x), Math.floor(y));
const noise2 = (x: number, y: number) => noise(x, y);
const fbm = (x: number, y: number) => noise2(x, y) * 0.55 + noise2(x * 2.1, y * 2.1) * 0.28 + noise2(x * 4.3, y * 4.3) * 0.17;
const soft = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (u: number, v: number, cu: number, cv: number, ru: number, rv: number) => Math.exp(-(((u - cu) / ru) ** 2) - ((v - cv) / rv) ** 2);

export interface SkinSpec { tone: string; years: number; female: boolean; hair: HairSpec; hairColor: string; stubble?: number; /** Worry, 0..1: damp forehead and temples, inner brows drawn down, creases between and above them. */ strain?: number }

const SIZE = 1536;
const HEAD = { u0: 0.6, u1: 1.0, v0: 0.14, v1: 0.83 };

/** The head's own part of the picture. An arm and a hand share the same corner of it and must not get hair painted on. */
let headMask: Uint8Array | null = null;
const headPixels = () => {
  if (headMask) return headMask;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 4; x.lineJoin = 'round';
  const onHead = (corner: number) => { const b = SKIN_INDEX[BODY.cornerVert[corner] * 4]; return b >= BONE.neck01 && b < BONE['clavicle.L']; };
  for (let q = 0; q < BODY.quads.length; q += 4) {
    const f = [0, 1, 2, 3].map((i) => BODY.quads[q + i]);
    if (!f.some(onHead)) continue;
    x.beginPath();
    f.forEach((k, i) => x[i ? 'lineTo' : 'moveTo'](BODY.cornerUv[k * 2] * SIZE, (1 - BODY.cornerUv[k * 2 + 1]) * SIZE));
    x.closePath(); x.fill(); x.stroke();
  }
  const d = x.getImageData(0, 0, SIZE, SIZE).data;
  headMask = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < headMask.length; i++) headMask[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  return headMask;
};

/** Colour map in MakeHuman UV space: tone, blush, lips, eye sockets, beard shadow, hair roots, spots. */
/** Everything about skin that does not depend on who is wearing it. */
let layerCache: Record<'mottle' | 'blush' | 'socket' | 'lip' | 'brow' | 'beard' | 'moustache' | 'spots', Float32Array> | null = null;
const skinLayers = () => {
  if (layerCache) return layerCache;
  const make = () => new Float32Array(SIZE * SIZE);
  const l = { mottle: make(), blush: make(), socket: make(), lip: make(), brow: make(), beard: make(), moustache: make(), spots: make() };
  for (let j = 0; j < SIZE; j++) {
    const v = 1 - (j + 0.5) / SIZE;
    for (let i = 0; i < SIZE; i++) {
      const u = (i + 0.5) / SIZE, q = j * SIZE + i;
      l.mottle[q] = fbm(u * 60, v * 60) - 0.5;
      l.spots[q] = soft(noise2(u * 130 + 7, v * 130 + 3), 0.86, 0.97) * 0.07;
      const o = Math.abs(v - FACE_V);
      if (u < HEAD.u0 || o > 0.18) continue;
      l.blush[q] = bump(u, o, 0.872, 0.05, 0.022, 0.022) * 0.55 + bump(u, o, 0.876, 0, 0.012, 0.012) * 0.6 + bump(u, o, 0.86, 0.14, 0.03, 0.02) * 0.45 + bump(u, o, 0.945, 0, 0.014, 0.02) * 0.3;
      l.socket[q] = bump(u, o, 0.838, 0.0315, 0.011, 0.02) + bump(u, o, 0.85, 0.028, 0.006, 0.014) * 0.8;
      l.lip[q] = o < 0.024 ? soft(lipField(u, v) + (noise2(u * 900, v * 900) - 0.5) * 0.5, -0.25, 0.9) * (0.9 + 0.1 * noise2(v * 1400, u * 90)) : 0;
      l.brow[q] = Math.max(0, Math.min(1, browField(u, v) * 1.4 + 0.25));
      l.beard[q] = soft(beardField(u, v), 0, 0.8);
      l.moustache[q] = soft(moustacheField(u, v), 0, 0.9);
    }
  }
  layerCache = l;
  return l;
};

/**
 * What a photograph of skin adds to an even tone: pores, creases, knuckles, nails, veins, lips. Stored as a ratio to the
 * photo's own average, so it can be laid over any skin colour.
 */
const photoCache = new Map<string, Float32Array | null>();
const photoDetail = (years: number, female: boolean): Float32Array | null => {
  const name = `${years < 36 ? 'young' : years < 60 ? 'mid' : 'old'}_${female || years < 13 ? 'female' : 'male'}`, hit = photoCache.get(name);
  if (hit !== undefined) return hit;
  const im = skinPhoto(name);
  if (!im) { photoCache.set(name, null); return null; }
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, SIZE, SIZE);
  const d = x.getImageData(0, 0, SIZE, SIZE).data, out = new Float32Array(SIZE * SIZE * 3), mean = [0, 0, 0];
  // The chest is the reference: large, even and never in shadow.
  let n = 0;
  for (let j = Math.floor(SIZE * 0.16); j < SIZE * 0.36; j += 2) for (let i = Math.floor(SIZE * 0.24); i < SIZE * 0.52; i += 2) { const q = (j * SIZE + i) * 4; for (let a = 0; a < 3; a++) mean[a] += d[q + a]; n++; }
  for (let a = 0; a < 3; a++) mean[a] /= n;
  for (let q = 0; q < SIZE * SIZE; q++) {
    const s = [0, 1, 2].map((a) => d[q * 4 + a] / mean[a]), lum = s[0] * 0.3 + s[1] * 0.55 + s[2] * 0.15;
    for (let a = 0; a < 3; a++) out[q * 3 + a] = Math.min(1.22, Math.max(0.3, lum + (s[a] - lum) * 0.7));
  }
  photoCache.set(name, out);
  return out;
};

const skinCache = new Map<string, THREE.CanvasTexture>();
export const skinTexture = (spec: SkinSpec): THREE.CanvasTexture => {
  const key = JSON.stringify(spec);
  const ready = skinCache.get(key);
  if (ready) return ready;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const tone = new THREE.Color(spec.tone).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const hair = new THREE.Color(spec.hairColor).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const image = ctx.createImageData(SIZE, SIZE);
  const px = image.data;
  const layers = skinLayers(), face = headPixels();
  const shadow = spec.stubble ?? 0, photo = photoDetail(spec.years, Boolean(spec.female)), paint = photo ? 0.3 : 1;
  const deep = spec.female ? 0.9 : 0.72;
  const lashK = spec.years < 3 ? 0.12 : spec.years < 13 ? 0.5 : spec.female ? 0.72 : 0.85;
  const headI0 = Math.floor(HEAD.u0 * SIZE), headJ0 = Math.floor((1 - HEAD.v1) * SIZE), headJ1 = Math.ceil((1 - HEAD.v0) * SIZE);
  for (let j = 0; j < SIZE; j++) {
    const v = 1 - (j + 0.5) / SIZE;
    for (let i = 0; i < SIZE; i++) {
      const q = j * SIZE + i;
      const mottle = layers.mottle[q], fine = cell(i, j, 7) - 0.5;
      let r = tone.r * (1 + mottle * 0.07 + fine * 0.025), g = tone.g * (1 + mottle * 0.11 + fine * 0.03), b = tone.b * (1 + mottle * 0.12 + fine * 0.03);
      if (photo) {
        // Under hair the photo shows its own cropped head; there the scene's hair roots take over.
        const u = (i + 0.5) / SIZE, onHead = i > headI0 && j > headJ0 && j < headJ1 && face[q], keep = onHead ? 1 - soft(scalpField(u, v, 'short'), -0.02, 0.012) : 1;
        r *= 1 + (photo[q * 3] - 1) * keep; g *= 1 + (photo[q * 3 + 1] - 1) * keep; b *= 1 + (photo[q * 3 + 2] - 1) * keep;
      }
      if (i > headI0 && j > headJ0 && j < headJ1 && face[q]) {
        const u = (i + 0.5) / SIZE;
        const blush = layers.blush[q] * paint, socket = layers.socket[q] * (0.5 + spec.years * 0.006) * paint, lip = layers.lip[q] * deep * paint;
        r *= (1 + blush * 0.015) * (1 - socket * 0.2) * (1 - lip * 0.2);
        g *= (1 - blush * 0.07) * (1 - socket * 0.25) * (1 - lip * 0.36);
        b *= (1 - blush * 0.06) * (1 - socket * 0.2) * (1 - lip * 0.26);
        if (spec.strain) {
          const o = Math.abs(v - FACE_V), wave = 0.0012 * Math.sin(o * 90), line = (at: number, w: number) => Math.exp(-(((u - at - wave) / w) ** 2)) * (1 - soft(o, 0.022, 0.044));
          const crease = spec.strain * Math.min(0.3, 0.24 * bump(u, o, 0.823, 0.0065, 0.007, 0.0011) + 0.13 * (line(0.79, 0.0009) + 0.8 * line(0.8, 0.0008)) + 0.1 * bump(u, o, 0.8245, 0.0105, 0.004, 0.005));
          r *= 1 - crease * 0.8; g *= 1 - crease; b *= 1 - crease;
        }
        const field = scalpField(u, v, spec.hair.style);
        const roots = field > -0.01 ? soft(field + (noise2(u * 700, v * 700) - 0.5) * 0.012, -0.002, 0.012) * (spec.hair.style === 'baby' ? 0.55 : 0.93) : 0;
        const beard = layers.beard[q], lipHair = layers.moustache[q];
        const chin = Math.max(shadow * beard, shadow * lipHair, spec.hair.beard ? beard * 0.75 : 0, spec.hair.moustache ? lipHair * 0.85 : 0) * (0.75 + 0.5 * cell(i * 3, j * 2, 3)) * (1 - layers.lip[q]);
        const h = Math.min(1, Math.max(layers.brow[q] * lashK * (0.55 + 0.6 * noise2(u * 1500, v * 420)), roots, chin));
        r += (hair.r - r) * h; g += (hair.g - g) * h; b += (hair.b - b) * h;
      }
      if (spec.years > 55) {
        const spot = layers.spots[q];
        r *= 1 - spot; g *= 1 - spot * 1.3; b *= 1 - spot * 1.5;
      }
      const k = q * 4;
      px[k] = r * 255; px[k + 1] = g * 255; px[k + 2] = b * 255; px[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  skinCache.set(key, tex);
  return tex;
};

let pores: THREE.CanvasTexture | null = null;
const poreTexture = () => {
  if (pores) return pores;
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const im = ctx.createImageData(n, n);
  const wrap = (x: number, y: number, f: number) => { const a = x / n, s = a * a * (3 - 2 * a); return noise2(x * f, y * f) * (1 - s) + noise2((x - n) * f, y * f) * s; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = y / n, t = s * s * (3 - 2 * s);
    const h = (wrap(x, y, 0.23) * 0.6 + wrap(x, y, 0.51) * 0.4) * (1 - t) + (wrap(x, y - n, 0.23) * 0.6 + wrap(x, y - n, 0.51) * 0.4) * t;
    im.data.fill(Math.round(h * 255), (y * n + x) * 4, (y * n + x) * 4 + 3); im.data[(y * n + x) * 4 + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  pores = new THREE.CanvasTexture(c);
  pores.wrapS = pores.wrapT = THREE.RepeatWrapping;
  pores.repeat.set(46, 46);
  pores.anisotropy = 4;
  return pores;
};

/** Light bleeds past the shadow edge, reddest first: a cheap stand-in for light scattering in skin. */
const scatterLight = (shader: { fragmentShader: string }, wrap: string) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_physical_pars_fragment>',
    THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      `vec3 wrapK = ${wrap};
       vec3 bleed = max( vec3( 0.0 ), ( vec3( dot( geometryNormal, directLight.direction ) ) + wrapK ) / ( 1.0 + wrapK ) );
       reflectedLight.directDiffuse += bleed * directLight.color * BRDF_Lambert( material.diffuseColor );`,
    ),
  );
};

/** Where skin shines: forehead, nose and chin are oilier than cheeks and jaw; worry adds fine beads of sweat. */
const shineCache = new Map<string, THREE.CanvasTexture>();
const shineTexture = (young: boolean, strain: number): THREE.CanvasTexture => {
  const key = `${young}|${strain}`, hit = shineCache.get(key);
  if (hit) return hit;
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n;
  const ctx = c.getContext('2d')!, im = ctx.createImageData(n, n), body = young ? 0.58 : 0.55;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, v = 1 - (j + 0.5) / n, o = Math.abs(v - FACE_V);
    let r = body + (noise2(u * 420, v * 420) - 0.5) * 0.05;
    if (u > HEAD.u0 && o < 0.18) {
      const cheek = bump(u, o, 0.885, 0.065, 0.045, 0.035), oily = Math.min(1, bump(u, o, 0.795, 0, 0.022, 0.045) + bump(u, o, 0.862, 0, 0.022, 0.011) + 0.7 * bump(u, o, 0.945, 0, 0.012, 0.016));
      r += 0.06 * cheek - (young ? 0.09 : 0.15) * oily - 0.1 * bump(u, o, 0.85, 0.03, 0.006, 0.016);
      const damp = strain * Math.min(1, bump(u, o, 0.795, 0, 0.026, 0.06) + 0.8 * bump(u, o, 0.83, 0.075, 0.03, 0.02) + 0.6 * bump(u, o, 0.893, 0, 0.007, 0.014));
      r -= damp * (0.07 + 0.2 * soft(noise2(u * 1500, v * 1500), 0.7, 0.85));
      if (lipField(u, v) > 0 && o < 0.024) r = 0.42;
    }
    const k = (j * n + i) * 4; im.data[k] = im.data[k + 2] = 0; im.data[k + 1] = Math.max(0.2, r) * 255; im.data[k + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; shineCache.set(key, t);
  return t;
};

export const skinMaterial = (spec: SkinSpec): THREE.MeshPhysicalMaterial => {
  const m = new THREE.MeshPhysicalMaterial({
    map: skinTexture(spec), roughness: 1, roughnessMap: shineTexture(spec.years < 13, spec.strain ?? 0), metalness: 0, bumpMap: poreTexture(), bumpScale: spec.years < 13 ? 0.25 : 0.6,
    specularIntensity: 0.55, sheen: 0.2, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffd9c8'),
  });
  m.onBeforeCompile = (s) => scatterLight(s, 'vec3( 0.24, 0.13, 0.1 )');
  m.customProgramCacheKey = () => 'human-skin';
  return m;
};

export const eyeMaterial = (iris: string, years: number): THREE.MeshPhysicalMaterial => {
  const n = 512;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const im = ctx.createImageData(n, n);
  const col = new THREE.Color(iris).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const vein = soft(noise2(a * 9 + r * 6, r * 22), 0.72, 0.9) * soft(r, 0.5, 0.9);
    let R = 0.86 - 0.05 * r, G = 0.82 - 0.12 * r - vein * 0.16, B = 0.77 - 0.12 * r - vein * 0.16;
    if (years > 60) { G -= 0.02; B -= 0.06; }
    const I = 0.49, inside = 1 - soft(r, I - 0.035, I + 0.02);
    const fibre = 0.6 + 0.75 * noise2(a * 16, r * 7) * soft(r, 0.17, 0.32) + 0.25 * soft(r, 0.42, 0.24);
    const ring = 1 - 0.7 * soft(r, I - 0.12, I - 0.01);
    const pupil = soft(r, 0.17, 0.2);
    R += (col.r * fibre * ring * pupil + 0.012 - R) * inside; G += (col.g * fibre * ring * pupil + 0.01 - G) * inside; B += (col.b * fibre * ring * pupil + 0.01 - B) * inside;
    const k = (y * n + x) * 4;
    im.data[k] = R * 255; im.data[k + 1] = G * 255; im.data[k + 2] = B * 255; im.data[k + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 0.8 });
};

export type Weave = 'cotton' | 'denim' | 'wool' | 'silk' | 'leather';
export type Pattern = 'plain' | 'stripe' | 'check' | 'border' | 'print';
export interface ClothLook { color: string; accent?: string; weave?: Weave; pattern?: Pattern; placket?: boolean; pocket?: boolean; folds?: number; pleats?: boolean; hemY?: number; soleY?: number; beltY?: number; placketEnd?: number; /** Colours for the parts of a ready-made garment, by zone (readyClothes.ts). */ zones?: Partial<Record<number, Pick<ClothLook, 'color' | 'weave' | 'pattern' | 'accent' | 'folds'>>> }

const PATTERNS: Record<Pattern, number> = { plain: 0, stripe: 1, check: 2, border: 3, print: 4 };
const WEAVE: Record<Weave, { rough: number; sheen: number; scale: number; amp: number }> = {
  cotton: { rough: 0.88, sheen: 0.25, scale: 1500, amp: 0.00005 }, denim: { rough: 0.86, sheen: 0.2, scale: 950, amp: 0.00009 },
  wool: { rough: 0.95, sheen: 0.6, scale: 620, amp: 0.00018 }, silk: { rough: 0.6, sheen: 0.55, scale: 2100, amp: 0.00002 }, leather: { rough: 0.42, sheen: 0, scale: 700, amp: 0.00005 },
};

/** Everything that sets one cloth apart from another, as numbers for the shader. */
export const lookNumbers = (look: ClothLook) => {
  const w = WEAVE[look.weave ?? 'cotton'], c = new THREE.Color(look.color), a = new THREE.Color(look.accent ?? look.color);
  return {
    tint: [c.r, c.g, c.b], accent: [a.r, a.g, a.b], look: [PATTERNS[look.pattern ?? 'plain'], look.folds ?? 1, look.placket ? 1 : 0, look.pocket ? 1 : 0],
    weave: [w.scale, w.amp, look.pleats ? 1 : 0, look.weave === 'denim' ? 1 : 0], hem: [look.hemY ?? -9, look.soleY ?? -9, look.beltY ?? 99, look.placketEnd ?? -9], finish: [w.rough, w.sheen, look.weave === 'leather' ? 0.7 : 0.35],
  };
};
export const LOOK_SIZES = { tint: 3, accent: 3, look: 4, weave: 4, hem: 4, finish: 3 } as const;

/**
 * Woven cloth: thread bump, soft folds, seams, buttons and patterns, all placed in rest-pose metres.
 * Without a look, every vertex carries its own, so a whole outfit is one mesh and one draw call.
 */
export const clothMaterial = (look?: ClothLook): THREE.MeshPhysicalMaterial => {
  const n = lookNumbers(look ?? { color: '#ffffff' }), base = new THREE.Color(look?.color ?? '#ffffff');
  const m = new THREE.MeshPhysicalMaterial({
    color: base, roughness: n.finish[0], side: THREE.DoubleSide, sheen: look ? n.finish[1] : 1, sheenRoughness: 0.55,
    sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.35), specularIntensity: look ? n.finish[2] : 1,
  });
  m.onBeforeCompile = (s) => {
    if (look) {
      s.uniforms.uAccent = { value: new THREE.Vector3(...n.accent) };
      s.uniforms.uLook = { value: new THREE.Vector4(...n.look) };
      s.uniforms.uWeave = { value: new THREE.Vector4(...n.weave) };
      s.uniforms.uHem = { value: new THREE.Vector4(...n.hem) };
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aRest; attribute vec3 aRestN; attribute vec3 aFold;
        varying vec3 vRest; varying vec3 vRestN; varying vec3 vFold;
        ${look ? '' : Object.entries(LOOK_SIZES).map(([k, z]) => `attribute vec${z} a_${k}; varying vec${z} v_${k};`).join(' ')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = aRest; vRestN = aRestN; vFold = aFold; ${look ? '' : Object.keys(LOOK_SIZES).map((k) => `v_${k} = a_${k};`).join(' ')}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying vec3 vRestN; varying vec3 vFold;
        ${look ? 'uniform vec3 uAccent; uniform vec4 uLook; uniform vec4 uWeave; uniform vec4 uHem;' : `${Object.entries(LOOK_SIZES).map(([k, z]) => `varying vec${z} v_${k};`).join(' ')}
        #define uAccent v_accent
        #define uLook v_look
        #define uWeave v_weave
        #define uHem v_hem`}
        float h21( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        vec2 clothUv() { vec3 a = abs( vRestN );
          return a.y > max( a.x, a.z ) ? vRest.xz : ( a.x > a.z ? vRest.zy : vRest.xy ); }
        float foldHeight() {
          vec3 q = vRest;
          float warp = n2( q.xy * 9.0 + q.z * 7.0 ) * 1.6;
          float hang = n2( vec2( ( q.x + q.z * 0.8 ) * 24.0 + warp, q.y * 4.5 + warp * 0.6 ) ) + 0.5 * n2( vec2( ( q.x - q.z ) * 43.0, q.y * 10.0 + warp ) );
          // Bunching across the limb: x is how much the sleeve folds here, y the trouser leg.
          float along = abs( q.x ) * 0.66 - q.y * 0.75;
          float ringA = n2( vec2( along * 30.0 + warp * 0.8, q.z * 12.0 + warp ) );
          float ringL = n2( vec2( q.y * 25.0 + warp * 1.1, ( q.z + q.x * 0.5 ) * 10.0 ) );
          float base = hang * 0.0042;
          base += ringA * ringA * 0.0068 * vFold.x + ringL * ringL * 0.009 * vFold.y;
          if ( uWeave.z > 0.5 ) { float c = exp( -pow( ( q.x + 0.03 ) / 0.075, 2.0 ) ) * step( 0.0, vRestN.z ); base += c * 0.0075 * ( 0.5 + 0.5 * sin( q.x * 230.0 + 0.7 * sin( q.y * 5.0 ) ) ) * smoothstep( 1.4, 0.2, q.y * 0.9 ); }
          return base * uLook.y;
        }`)
      .replace('#include <roughnessmap_fragment>', look ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = v_finish.x;')
      .replace('#include <lights_physical_fragment>', look ? '#include <lights_physical_fragment>' : `#include <lights_physical_fragment>
        material.sheenColor = mix( v_tint, vec3( 1.0 ), 0.35 ) * v_finish.y; material.specularColor *= v_finish.z; material.specularF90 *= v_finish.z;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${look ? '' : 'diffuseColor.rgb *= v_tint;'}
        vec2 cu = clothUv();
        float warpT = sin( cu.x * uWeave.x * 2.0 ), weftT = sin( cu.y * uWeave.x * 2.0 );
        float fadeW = 1.0 - smoothstep( 0.0002, 0.0011, fwidth( cu.x ) + fwidth( cu.y ) );
        diffuseColor.rgb *= 1.0 + ( 0.05 * warpT * weftT ) * fadeW;
        diffuseColor.rgb *= 0.93 + 0.14 * n2( cu * 37.0 );
        if ( uWeave.w > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.47, 0.55 ), 0.16 * n2( cu * 300.0 ) + 0.16 * vFold.y );
        float across = vFold.z > 0.5 ? ( abs( vRestN.z ) > 0.6 ? abs( vRest.x ) * 0.75 + vRest.y * 0.66 : vRest.z ) : ( abs( vRestN.y ) > 0.8 ? vRest.x : ( abs( vRestN.x ) > 0.75 ? vRest.z : vRest.x ) );
        float aa = length( fwidth( vRest ) ) + 0.0002;
        if ( uLook.x > 0.5 && uLook.x < 1.5 ) { float d = abs( fract( across / 0.0125 ) - 0.5 ) * 0.0125; diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, 0.8 * ( 1.0 - smoothstep( 0.0009, 0.0009 + aa, d ) ) ); }
        if ( uLook.x > 1.5 && uLook.x < 2.5 ) {
          float d = abs( fract( across / 0.034 ) - 0.5 ) * 0.034, e = abs( fract( vRest.y / 0.034 ) - 0.5 ) * 0.034;
          float A = 1.0 - smoothstep( 0.0042, 0.0042 + aa, d ), B = 1.0 - smoothstep( 0.0042, 0.0042 + aa, e );
          diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, 0.42 * A + 0.42 * B ); }
        if ( uLook.x > 2.5 ) {
          float edge = 1.0 - smoothstep( 0.05, 0.053, vRest.y - uHem.x );
          float zari = edge * ( 0.7 + 0.3 * step( 0.5, fract( vRest.y / 0.011 ) ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, zari * 0.85 ); }
        if ( uLook.x > 3.5 ) {
          vec2 g = vec2( across, vRest.y ) / 0.042; g.x += 0.5 * mod( floor( g.y ), 2.0 ); vec2 c = fract( g ) - 0.5;
          float r = length( c ); float petal = 0.16 + 0.07 * cos( atan( c.y, c.x ) * 5.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, 0.75 * ( 1.0 - smoothstep( petal, petal + 0.05, r ) ) * smoothstep( 0.04, 0.07, r ) ); }
        if ( uLook.z > 0.5 && vRestN.z > 0.0 && vRest.y > uHem.w ) {
          float seam = 1.0 - smoothstep( 0.0005, 0.0005 + aa, abs( abs( vRest.x ) - 0.0155 ) );
          diffuseColor.rgb *= 1.0 - 0.22 * seam;
          vec2 b = vec2( vRest.x, ( fract( vRest.y / 0.088 ) - 0.5 ) * 0.088 );
          float br = length( b );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.84, 0.79 ), 0.8 * ( 1.0 - smoothstep( 0.0052, 0.0052 + aa, br ) ) );
          diffuseColor.rgb *= 1.0 - 0.45 * ( smoothstep( 0.0048, 0.0056, br ) - smoothstep( 0.0058, 0.0078 + aa, br ) ); }
        if ( uHem.y > -8.0 ) { float so = 1.0 - smoothstep( uHem.y, uHem.y + 0.0015, vRest.y ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.035, 0.03, 0.028 ), so ); }
        if ( vRest.y > uHem.z ) { diffuseColor.rgb = vec3( 0.03, 0.02, 0.015 ); vec2 bk = abs( vec2( vRest.x, vRest.y - uHem.z - 0.017 ) ); if ( vRestN.z > 0.0 && max( bk.x / 0.024, bk.y / 0.016 ) < 1.0 && max( bk.x / 0.017, bk.y / 0.009 ) > 1.0 ) diffuseColor.rgb = vec3( 0.62, 0.55, 0.42 ); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 P = - vViewPosition; vec2 tu = clothUv();
          float hgt = foldHeight() + uWeave.y * fadeW * ( warpT + weftT );
          if ( uLook.z > 0.5 && vRestN.z > 0.0 && vRest.y > uHem.w ) hgt += 0.0011 * ( 1.0 - smoothstep( 0.0148, 0.0165, abs( vRest.x ) ) );
          vec3 dx = dFdx( P ), dy = dFdy( P );
          vec3 r1 = cross( dy, normal ), r2 = cross( normal, dx );
          float det = dot( dx, r1 );
          vec3 grad = sign( det ) * ( dFdx( hgt ) * r1 + dFdy( hgt ) * r2 );
          normal = normalize( abs( det ) * normal - grad * faceDirection ); }`);
    scatterLight(s, 'vec3( 0.1 )');
  };
  m.customProgramCacheKey = () => (look ? 'human-cloth' : 'human-outfit');
  return m;
};

export const hairMaterial = (color: string): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.38, side: THREE.DoubleSide, specularIntensity: 0.75, sheen: 0.45, sheenRoughness: 0.3, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#d8c8b4'), 0.3) });

/** Hair cards, scalp shell and braids: single hairs, their gaps and their shine are drawn here. */
export const hairCardMaterial = (color: string, centre: THREE.Vector3, pole: THREE.Vector3): THREE.MeshPhysicalMaterial => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, side: THREE.DoubleSide, specularIntensity: 0.7, sheen: 0.4, sheenRoughness: 0.32, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#d8c8b4'), 0.3), alphaTest: 0.35, alphaToCoverage: true });
  const e1 = new THREE.Vector3(1, 0, 0).addScaledVector(pole, -pole.x).normalize(), e2 = pole.clone().cross(e1);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCentre: { value: centre }, uPole: { value: pole }, uE1: { value: e1 }, uE2: { value: e2 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aHair; attribute float aShade; attribute vec3 aRest; varying vec4 vHair; varying float vShade; varying vec3 vHead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHair = aHair; vShade = aShade; vHead = aRest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vHair; varying float vShade; varying vec3 vHead; uniform vec3 uCentre; uniform vec3 uPole; uniform vec3 uE1; uniform vec3 uE2;
        float hh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float hn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hh( i ), hh( i + vec2( 1, 0 ) ), f.x ), mix( hh( i + vec2( 0, 1 ) ), hh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        // x counts hairs side by side, y runs along them.
        vec2 strand() {
          if ( vHair.w > 1.5 ) return vec2( vHair.x * 46.0, vHair.y * 5.0 + vHair.z * 40.0 );
          if ( vHair.w > 0.5 ) return vec2( vHair.x * 15.0 + vHair.z * 97.0, vHair.y * 1.6 + vHair.z * 13.0 );
          vec3 d = normalize( vHead - uCentre ); float c = dot( d, uPole );
          return vec2( ( atan( dot( d, uE2 ), dot( d, uE1 ) ) + 3.2 ) * 58.0 * sqrt( max( 0.06, 1.0 - c * c ) ), acos( clamp( c, -1.0, 1.0 ) ) * 3.0 ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 hs = strand(); float blurH = smoothstep( 0.35, 1.3, fwidth( hs.x ) ), one = mix( hn( hs ), 0.5, blurH ), lock = hn( vec2( hs.x * 0.16, hs.y * 0.7 ) );
        diffuseColor.rgb *= vShade * ( 0.62 + 0.5 * one ) * ( 0.78 + 0.44 * lock );
        if ( vHair.w < 0.5 ) diffuseColor.a = smoothstep( 0.0, 0.35, vHair.y * 1.75 - 0.35 - hn( vec2( hs.x * 0.8, hs.y * 5.0 ) ) );
        else if ( vHair.w < 1.5 ) { float edge = min( vHair.x, 1.0 - vHair.x ) * 5.0, root = 1.0 - smoothstep( 0.0, 0.12, vHair.y );
          diffuseColor.a = smoothstep( 0.0, 0.3, one + min( 0.0, edge - 1.0 ) * 0.7 - vHair.y * vHair.y * 0.72 + 0.12 - root * 0.35 ); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 P = - vViewPosition; float hgt = ( one * 0.0006 + lock * 0.0022 ) * ( 1.0 - blurH ); vec3 dx = dFdx( P ), dy = dFdy( P ), r1 = cross( dy, normal ), r2 = cross( normal, dx ); float det = dot( dx, r1 );
          normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( hgt ) * r1 + dFdy( hgt ) * r2 ) * faceDirection ); }`);
  };
  m.customProgramCacheKey = () => 'human-hair-cards';
  return m;
};

/** Things people carry and wear that are not cloth: colour, roughness and metalness sit on the vertices. */
export const hardMaterial = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aFinish; varying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish = aFinish;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vFinish;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
  };
  m.customProgramCacheKey = () => 'human-hard';
  return m;
};
export const clearMaterial = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: 0.04, specularIntensity: 1, side: THREE.DoubleSide, depthWrite: false });

/** Turns MakeHuman's lash strips into separate tapering hairs. */
export const lashMaterial = (strength: number): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ color: '#120d0a', roughness: 0.8, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aLash; varying vec2 vLash;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLash = aLash;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vLash;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hair = abs( fract( vLash.x * 46.0 + vLash.y * 0.8 ) - 0.5 ) * 2.0;
        float w = 0.42 * ( 1.0 - vLash.y * 1.5 ); float aw = fwidth( vLash.x * 92.0 ) + 0.05;
        diffuseColor.a = ${strength.toFixed(2)} * ( 1.0 - smoothstep( w, w + aw, hair ) ) * ( 1.0 - vLash.y * 0.5 );`);
  };
  return m;
};
