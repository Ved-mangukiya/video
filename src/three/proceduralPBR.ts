import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export type PBRPreset =
  | 'brushed-gold'
  | 'brushed-titanium'
  | 'dark-marble'
  | 'travertine-stone'
  | 'obsidian-slate'
  | 'pebble-leather'
  | 'cotton-paper'
  | 'smoked-walnut'
  | 'dark-bronze';

/**
 * Deterministic seeded PRNG (Mulberry32) so 20 parallel cloud workers
 * generate bit-identical PBR textures on every frame and chunk.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth tileable 2D value noise */
function createTileableNoise(gridSize: number, seed: number) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  return (u: number, v: number): number => {
    const x = ((u % 1) + 1) % 1;
    const y = ((v % 1) + 1) % 1;
    const gx = x * gridSize;
    const gy = y * gridSize;
    const x0 = Math.floor(gx) % gridSize;
    const y0 = Math.floor(gy) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const tx = gx - Math.floor(gx);
    const ty = gy - Math.floor(gy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const v00 = grid[y0 * gridSize + x0];
    const v10 = grid[y0 * gridSize + x1];
    const v01 = grid[y1 * gridSize + x0];
    const v11 = grid[y1 * gridSize + x1];
    const ix0 = v00 + (v10 - v00) * sx;
    const ix1 = v01 + (v11 - v01) * sx;
    return ix0 + (ix1 - ix0) * sy;
  };
}

/** Multi-octave tileable fBM */
function createFBM(baseFreq: number, octaves: number, seed: number) {
  const layers = Array.from({ length: octaves }, (_, idx) => ({
    noise: createTileableNoise(baseFreq * Math.pow(2, idx), seed + idx * 131),
    amp: Math.pow(0.5, idx),
  }));
  const norm = layers.reduce((sum, l) => sum + l.amp, 0);
  return (u: number, v: number): number => {
    let val = 0;
    for (const l of layers) val += l.noise(u, v) * l.amp;
    return val / norm;
  };
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const h = (x: number, y: number) =>
    height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = h(x - 1, y - 1);
      const t = h(x, y - 1);
      const tr = h(x + 1, y - 1);
      const l = h(x - 1, y);
      const r = h(x + 1, y);
      const bl = h(x - 1, y + 1);
      const b = h(x, y + 1);
      const br = h(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const pbrCache = new Map<string, PBRTextureSet>();
const plaqueCache = new Map<string, THREE.CanvasTexture>();
let bokehCache: THREE.CanvasTexture | null = null;
let radialGlowCache: THREE.CanvasTexture | null = null;

/**
 * Generates (and caches) a complete tiled PBR texture set:
 * baseColor (sRGB), OpenGL tangent normalMap, roughnessMap, and bumpMap.
 * Tuned for silky satin metals, delicate Nero Portoro marble veining,
 * seamless honed column stone, organic cotton paper, and natural leather grain.
 */
export function getPBRTextures(
  preset: PBRPreset,
  repeatX = 1,
  repeatY = 1,
  size = 256
): PBRTextureSet {
  const key = `${preset}:${repeatX}:${repeatY}:${size}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  const fbmLow = createFBM(4, 4, preset.length * 97 + 11);
  const fbmMid = createFBM(8, 4, preset.length * 193 + 37);
  const fbmHigh = createFBM(16, 3, preset.length * 311 + 71);
  const rand = mulberry32(preset.length * 997 + 42);

  // Gently smoothed horizontal anisotropy streaks so satin metal never sparkles/dashes
  const rawStreaks = new Float32Array(size);
  for (let y = 0; y < size; y++) rawStreaks[y] = (rand() - 0.5) * 0.55;
  const rowStreaks = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    rowStreaks[y] =
      rawStreaks[(y - 1 + size) % size] * 0.25 +
      rawStreaks[y] * 0.5 +
      rawStreaks[(y + 1) % size] * 0.25;
  }

  let normalStrength = 0.85;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const px = i * 4;

      let r = 128;
      let g = 128;
      let b = 128;
      let rough = 0.5;
      let h = 0.5;

      switch (preset) {
        case 'brushed-gold': {
          // Silky champagne-gold satin finish (no harsh pixel dashing)
          normalStrength = 0.32;
          const streak = rowStreaks[y] * 0.45 + (fbmMid(u * 0.5, v * 4) - 0.5) * 0.16;
          const patina = fbmLow(u, v);
          h = 0.5 + streak * 0.18 + (patina - 0.5) * 0.12;
          const sheen = 0.92 + streak * 0.08 + (patina - 0.5) * 0.08;
          r = 218 * sheen;
          g = 178 * sheen;
          b = 92 * sheen;
          rough = 0.22 + Math.abs(streak) * 0.12 + (1 - patina) * 0.06;
          break;
        }
        case 'dark-bronze': {
          normalStrength = 0.55;
          const grain = fbmMid(u * 2, v * 2);
          const streak = rowStreaks[y] * 0.25;
          const edgePatina = fbmLow(u, v);
          h = 0.5 + (grain - 0.5) * 0.22 + streak * 0.1;
          r = 78 + edgePatina * 40 + streak * 14;
          g = 62 + edgePatina * 30 + streak * 10;
          b = 44 + edgePatina * 20 + streak * 8;
          rough = 0.32 + (1 - grain) * 0.2;
          break;
        }
        case 'brushed-titanium': {
          normalStrength = 0.36;
          const streak = rowStreaks[y] * 0.5 + (fbmMid(u * 0.5, v * 5) - 0.5) * 0.18;
          const macro = fbmLow(u, v);
          h = 0.5 + streak * 0.18;
          const lum = 0.9 + streak * 0.1 + (macro - 0.5) * 0.08;
          r = 104 * lum;
          g = 116 * lum;
          b = 136 * lum;
          rough = 0.26 + Math.abs(streak) * 0.12 + (1 - macro) * 0.06;
          break;
        }
        case 'dark-marble': {
          // Luxury Nero Portoro obsidian-navy marble with subtle wispy gold fractures
          normalStrength = 0.45;
          const warp = fbmLow(u, v) * 1.45 + fbmMid(u, v) * 0.45;
          const veinA = Math.abs(Math.sin((u * 1.5 + v * 1.0 + warp) * Math.PI * 2.0));
          const fineGold = Math.pow(Math.max(0, 1 - veinA * 7.5), 4.0) * 0.72;
          const veinB = Math.abs(Math.sin((u * 2.5 - v * 1.5 + warp * 1.2) * Math.PI * 2.0));
          const softSilver = Math.pow(Math.max(0, 1 - veinB * 5.2), 3.2) * 0.28;
          const cloud = fbmMid(u, v);
          h = 0.52 - fineGold * 0.1 + (cloud - 0.5) * 0.05;
          r = 11 + cloud * 10 + fineGold * 140 + softSilver * 52;
          g = 17 + cloud * 13 + fineGold * 114 + softSilver * 62;
          b = 32 + cloud * 18 + fineGold * 64 + softSilver * 82;
          rough = 0.16 + fineGold * 0.18 + (1 - cloud) * 0.08;
          break;
        }
        case 'obsidian-slate': {
          // Seamless honed dark architectural stone (no square border seam for cylinders!)
          normalStrength = 0.65;
          const coarse = fbmLow(u, v);
          const mid = fbmMid(u, v);
          const subtleVein = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 1.0 + v * 2.0 + coarse * 1.2) * Math.PI * 2)) * 9.0), 3.0) * 0.25;
          h = 0.5 + (coarse - 0.5) * 0.16 + (mid - 0.5) * 0.1;
          r = 16 + coarse * 14 + mid * 8 + subtleVein * 48;
          g = 26 + coarse * 18 + mid * 10 + subtleVein * 54;
          b = 46 + coarse * 22 + mid * 14 + subtleVein * 64;
          rough = 0.3 + (1 - coarse) * 0.22 + mid * 0.08;
          break;
        }
        case 'travertine-stone': {
          // Refined architectural limestone with gentle warm stratification
          normalStrength = 1.25;
          const strata = fbmLow(u * 0.5, v * 2.5);
          const pore = fbmHigh(u * 1.5, v * 3.0);
          const pit = pore < 0.26 ? (0.26 - pore) * 1.4 : 0;
          const seamH =
            Math.abs((v * 2) % 1) < 0.012 ||
            Math.abs((u * 2 + (Math.floor(v * 2) % 2) * 0.5) % 1) < 0.008
              ? 1
              : 0;
          h = 0.56 + (strata - 0.5) * 0.18 - pit * 0.25 - seamH * 0.2;
          const dim = seamH ? 0.78 : 1.0 - pit * 0.14;
          r = (164 + strata * 28 - pore * 12) * dim;
          g = (152 + strata * 24 - pore * 12) * dim;
          b = (134 + strata * 20 - pore * 10) * dim;
          rough = seamH ? 0.88 : 0.62 + pit * 0.24 + (1 - strata) * 0.14;
          break;
        }
        case 'pebble-leather': {
          // Natural full-grain organic pebbled leather (zero periodic checkerboard moiré!)
          normalStrength = 0.85;
          const macro = fbmLow(u, v);
          const mid = fbmMid(u * 2, v * 2);
          const grain = fbmHigh(u * 3, v * 3);
          h = 0.45 + (macro - 0.5) * 0.18 + (mid - 0.5) * 0.22 + (grain - 0.5) * 0.22;
          const sheen = 0.82 + macro * 0.26 + grain * 0.1;
          r = 20 * sheen;
          g = 36 * sheen;
          b = 68 * sheen;
          rough = 0.46 + (1 - grain) * 0.24 + (1 - macro) * 0.12;
          break;
        }
        case 'cotton-paper': {
          // Warm museum rag cotton archival paper (ultra-fine fiber, zero grid moiré!)
          normalStrength = 0.32;
          const tone = fbmLow(u, v);
          const fiber = fbmMid(u * 2, v * 2);
          const micro = fbmHigh(u * 3, v * 3);
          h = 0.5 + (fiber - 0.5) * 0.08 + (micro - 0.5) * 0.06;
          r = 244 + (tone - 0.5) * 8 - (1 - micro) * 5;
          g = 239 + (tone - 0.5) * 8 - (1 - micro) * 6;
          b = 228 + (tone - 0.5) * 10 - (1 - micro) * 7;
          rough = 0.84 + (1 - micro) * 0.1;
          break;
        }
        case 'smoked-walnut': {
          normalStrength = 0.9;
          const warp = fbmLow(u * 0.5, v * 2.0) * 0.55;
          const ring = Math.sin((u * 10 + warp * 6) * Math.PI);
          const ringVal = ring * 0.5 + 0.5;
          const pore = fbmHigh(u * 3, v * 0.5);
          h = 0.48 + ringVal * 0.18 - (1 - pore) * 0.08;
          r = 60 + ringVal * 40 + pore * 10;
          g = 38 + ringVal * 24 + pore * 7;
          b = 24 + ringVal * 14 + pore * 5;
          rough = 0.38 + (1 - ringVal) * 0.18 + (1 - pore) * 0.12;
          break;
        }
      }

      height[i] = Math.max(0, Math.min(1, h));

      aImg.data[px] = clampByte(r);
      aImg.data[px + 1] = clampByte(g);
      aImg.data[px + 2] = clampByte(b);
      aImg.data[px + 3] = 255;

      const rVal = clampByte(Math.max(0.04, Math.min(1.0, rough)) * 255);
      rImg.data[px] = rVal;
      rImg.data[px + 1] = rVal;
      rImg.data[px + 2] = rVal;
      rImg.data[px + 3] = 255;

      const bVal = clampByte(height[i] * 255);
      bImg.data[px] = bVal;
      bImg.data[px + 1] = bVal;
      bImg.data[px + 2] = bVal;
      bImg.data[px + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const normalCanvas = buildNormalFromHeight(height, size, normalStrength);

  const set: PBRTextureSet = {
    map: configureTexture(albedoCanvas, true, repeatX, repeatY),
    normalMap: configureTexture(normalCanvas, false, repeatX, repeatY),
    roughnessMap: configureTexture(roughCanvas, false, repeatX, repeatY),
    bumpMap: configureTexture(bumpCanvas, false, repeatX, repeatY),
  };

  pbrCache.set(key, set);
  return set;
}

/**
 * Generates an engraved dark-enamel & gold museum nameplate texture offline
 * via HTML5 Canvas (zero external font CDN dependency, crisp on all workers).
 */
export function createPlaqueTexture(
  label: string,
  accent: string
): THREE.CanvasTexture {
  const key = `${label}:${accent}`;
  const cached = plaqueCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich dark navy brushed enamel background
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0F1C36');
  grad.addColorStop(0.5, '#091224');
  grad.addColorStop(1, '#0D172E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle gold inner border rule
  ctx.strokeStyle = '#C89B3C';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Accent corner ticks
  ctx.fillStyle = accent;
  ctx.fillRect(22, 22, 32, 4);
  ctx.fillRect(w - 54, h - 26, 32, 4);

  // Crisp engraved gold typography
  ctx.fillStyle = '#F5DCA0';
  ctx.font = '700 28px "Inter", "Liberation Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  plaqueCache.set(key, tex);
  return tex;
}

/**
 * Generates a crisp museum display card face texture offline via HTML5 Canvas
 * so 3D milestone cards never show blank text under headless offline WebGL.
 */
export function createCardFaceTexture(
  tag: string,
  metric: string,
  title: string,
  detail: string,
  accent: string
): THREE.CanvasTexture {
  const key = `card:${tag}:${metric}:${title}:${accent}`;
  const cached = plaqueCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Velvety obsidian-navy gradient plate
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0B172E');
  bg.addColorStop(0.55, '#071122');
  bg.addColorStop(1, '#0D1C38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle corner radial glow
  const glow = ctx.createRadialGradient(w * 0.85, h * 0.12, 10, w * 0.85, h * 0.12, 460);
  glow.addColorStop(0, `${accent}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Top accent rule
  ctx.fillStyle = accent;
  ctx.fillRect(72, 68, w - 144, 12);

  // Tag & metric row
  ctx.fillStyle = accent;
  ctx.font = '700 32px "Liberation Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${tag}   ·   ${metric}`, 72, 128);

  // Hero title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 72px "Liberation Sans", system-ui, sans-serif';
  ctx.fillText(title, 72, 212);

  // Word-wrapped detail paragraph
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 36px "Liberation Sans", system-ui, sans-serif';
  const words = detail.split(' ');
  let line = '';
  let y = 342;
  const maxWidth = w - 144;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth) {
      ctx.fillText(line, 72, y);
      line = word;
      y += 52;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 72, y);

  // Bottom champagne brass hairline divider
  ctx.fillStyle = '#C89B3C';
  ctx.fillRect(72, h - 76, w - 144, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  plaqueCache.set(key, tex);
  return tex;
}

/**
 * Soft Gaussian bokeh disc sprite for atmospheric dust motes and embers.
 */
export function getBokehTexture(): THREE.CanvasTexture {
  if (bokehCache) return bokehCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 248, 224, 0.85)');
  grad.addColorStop(0.45, 'rgba(255, 225, 165, 0.28)');
  grad.addColorStop(0.75, 'rgba(255, 210, 120, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 210, 120, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  bokehCache = tex;
  return tex;
}

/**
 * Soft radial light pool texture for grounded pedestal uplights and lantern halos.
 */
export function getRadialGlowTexture(): THREE.CanvasTexture {
  if (radialGlowCache) return radialGlowCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.07)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  radialGlowCache = tex;
  return tex;
}
