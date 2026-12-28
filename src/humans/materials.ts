import * as THREE from 'three';
import { cell, noise } from '../world/noise';
import { BODY, BONE, SKIN_INDEX } from './humanMesh';
import { browField, beardField, FACE_V, lipField, moustacheField, scalpField, type HairSpec } from './hair';

const value2 = (x: number, y: number) => cell(Math.floor(x), Math.floor(y));
const noise2 = (x: number, y: number) => noise(x, y);
const fbm = (x: number, y: number) => noise2(x, y) * 0.55 + noise2(x * 2.1, y * 2.1) * 0.28 + noise2(x * 4.3, y * 4.3) * 0.17;
const soft = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (u: number, v: number, cu: number, cv: number, ru: number, rv: number) => Math.exp(-(((u - cu) / ru) ** 2) - ((v - cv) / rv) ** 2);

export interface SkinSpec { tone: string; years: number; female: boolean; hair: HairSpec; hairColor: string; stubble?: number }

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
  const shadow = spec.stubble ?? 0;
  const deep = spec.female ? 0.9 : 0.72;
  const lashK = spec.years < 3 ? 0.12 : spec.years < 13 ? 0.25 : 0.38;
  const headI0 = Math.floor(HEAD.u0 * SIZE), headJ0 = Math.floor((1 - HEAD.v1) * SIZE), headJ1 = Math.ceil((1 - HEAD.v0) * SIZE);
  for (let j = 0; j < SIZE; j++) {
    const v = 1 - (j + 0.5) / SIZE;
    for (let i = 0; i < SIZE; i++) {
      const q = j * SIZE + i;
      const mottle = layers.mottle[q], fine = cell(i, j, 7) - 0.5;
      let r = tone.r * (1 + mottle * 0.07 + fine * 0.025), g = tone.g * (1 + mottle * 0.11 + fine * 0.03), b = tone.b * (1 + mottle * 0.12 + fine * 0.03);
      if (i > headI0 && j > headJ0 && j < headJ1 && face[q]) {
        const u = (i + 0.5) / SIZE;
        const blush = layers.blush[q], socket = layers.socket[q] * (0.5 + spec.years * 0.006), lip = layers.lip[q] * deep;
        r *= (1 + blush * 0.015) * (1 - socket * 0.2) * (1 - lip * 0.2);
        g *= (1 - blush * 0.07) * (1 - socket * 0.25) * (1 - lip * 0.36);
        b *= (1 - blush * 0.06) * (1 - socket * 0.2) * (1 - lip * 0.26);
        const field = scalpField(u, v, spec.hair.style);
        const roots = field > -0.01 ? soft(field + (noise2(u * 700, v * 700) - 0.5) * 0.012, -0.002, 0.012) * (spec.hair.style === 'baby' ? 0.55 : 0.93) : 0;
        const beard = layers.beard[q], lipHair = layers.moustache[q];
        const chin = Math.max(shadow * beard, shadow * 0.8 * lipHair, spec.hair.beard ? beard * 0.75 : 0, spec.hair.moustache ? lipHair * 0.6 : 0) * (0.75 + 0.5 * cell(i * 3, j * 2, 3)) * (1 - layers.lip[q]);
        const h = Math.min(1, Math.max(layers.brow[q] * lashK, roots, chin));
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

export const skinMaterial = (spec: SkinSpec): THREE.MeshPhysicalMaterial => {
  const m = new THREE.MeshPhysicalMaterial({
    map: skinTexture(spec), roughness: spec.years < 13 ? 0.56 : 0.52, metalness: 0, bumpMap: poreTexture(), bumpScale: spec.years < 13 ? 0.25 : 0.6,
    specularIntensity: 0.55, sheen: 0.12, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffd9c8'),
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
export interface ClothLook { color: string; accent?: string; weave?: Weave; pattern?: Pattern; placket?: boolean; pocket?: boolean; folds?: number; pleats?: boolean; hemY?: number; soleY?: number; beltY?: number; placketEnd?: number }

const PATTERNS: Record<Pattern, number> = { plain: 0, stripe: 1, check: 2, border: 3, print: 4 };
const WEAVE: Record<Weave, { rough: number; sheen: number; scale: number; amp: number }> = {
  cotton: { rough: 0.88, sheen: 0.25, scale: 1500, amp: 0.00005 }, denim: { rough: 0.86, sheen: 0.2, scale: 950, amp: 0.00009 },
  wool: { rough: 0.95, sheen: 0.6, scale: 620, amp: 0.00018 }, silk: { rough: 0.42, sheen: 0.8, scale: 2100, amp: 0.00002 }, leather: { rough: 0.42, sheen: 0, scale: 700, amp: 0.00005 },
};

/** Woven cloth: thread bump, soft folds, seams, buttons and patterns, all placed in rest-pose metres. */
export const clothMaterial = (look: ClothLook): THREE.MeshPhysicalMaterial => {
  const w = WEAVE[look.weave ?? 'cotton'];
  const m = new THREE.MeshPhysicalMaterial({
    color: look.color, roughness: w.rough, side: THREE.DoubleSide, sheen: w.sheen, sheenRoughness: 0.55,
    sheenColor: new THREE.Color(look.color).lerp(new THREE.Color('#ffffff'), 0.35), specularIntensity: look.weave === 'leather' ? 0.7 : 0.35,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uAccent = { value: new THREE.Color(look.accent ?? look.color) };
    s.uniforms.uLook = { value: new THREE.Vector4(PATTERNS[look.pattern ?? 'plain'], look.folds ?? 1, look.placket ? 1 : 0, look.pocket ? 1 : 0) };
    s.uniforms.uWeave = { value: new THREE.Vector4(w.scale, w.amp, look.pleats ? 1 : 0, look.weave === 'denim' ? 1 : 0) };
    s.uniforms.uHem = { value: new THREE.Vector4(look.hemY ?? -9, look.soleY ?? -9, look.beltY ?? 99, look.placketEnd ?? -9) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aRest; attribute vec3 aRestN; attribute vec3 aFold;
        varying vec3 vRest; varying vec3 vRestN; varying vec3 vFold;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = aRest; vRestN = aRestN; vFold = aFold;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying vec3 vRestN; varying vec3 vFold;
        uniform vec3 uAccent; uniform vec4 uLook; uniform vec4 uWeave; uniform vec4 uHem;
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
          base += ringA * ringA * 0.0105 * vFold.x + ringL * ringL * 0.012 * vFold.y;
          if ( uWeave.z > 0.5 ) { float c = exp( -pow( ( q.x + 0.03 ) / 0.075, 2.0 ) ) * step( 0.0, vRestN.z ); base += c * 0.0075 * ( 0.5 + 0.5 * sin( q.x * 230.0 + 0.7 * sin( q.y * 5.0 ) ) ) * smoothstep( 1.4, 0.2, q.y * 0.9 ); }
          return base * uLook.y;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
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
  m.customProgramCacheKey = () => 'human-cloth';
  return m;
};

export const hairMaterial = (color: string): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.38, side: THREE.DoubleSide, specularIntensity: 0.75, sheen: 0.45, sheenRoughness: 0.3, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#d8c8b4'), 0.3) });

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
