import * as THREE from 'three';
import { hasScan, scanMaps, type ScanName } from '../world/scans';

export interface SuratPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export type SuratSurfacePreset =
  | 'asphalt'
  | 'paver-blocks'
  | 'plaster-cream'
  | 'plaster-ochre'
  | 'plaster-sage'
  | 'plaster-sandstone'
  | 'raw-concrete'
  | 'brick-weathered'
  | 'teak-wood'
  | 'rolling-shutter'
  | 'mangalore-tiles'
  | 'tree-bark'
  | 'striped-awning';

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

function createTileNoise(gridSize: number, seed: number) {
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
    return (v00 + (v10 - v00) * sx) * (1 - sy) + (v01 + (v11 - v01) * sx) * sy;
  };
}

function createFBM(baseFreq: number, octaves: number, seed: number) {
  const layers = Array.from({ length: octaves }, (_, idx) => ({
    noise: createTileNoise(baseFreq * Math.pow(2, idx), seed + idx * 173),
    amp: Math.pow(0.5, idx),
  }));
  const norm = layers.reduce((s, l) => s + l.amp, 0);
  return (u: number, v: number): number => {
    let val = 0;
    for (const l of layers) val += l.noise(u, v) * l.amp;
    return val / norm;
  };
}

const clampB = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

function configTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  rx: number,
  ry: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormal(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = h(x - 1, y - 1), t = h(x, y - 1), tr = h(x + 1, y - 1);
      const l = h(x - 1, y), r = h(x + 1, y);
      const bl = h(x - 1, y + 1), b = h(x, y + 1), br = h(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      d[i] = clampB((-dx * inv * 0.5 + 0.5) * 255);
      d[i + 1] = clampB((dy * inv * 0.5 + 0.5) * 255);
      d[i + 2] = clampB((inv * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const pbrCache = new Map<string, SuratPBRSet>();
const graphicCache = new Map<string, THREE.CanvasTexture>();
let contactShadowCache: THREE.CanvasTexture | null = null;

/**
 * Photorealistic architectural PBR textures tuned for restrained, natural,
 * Oppenheimer-inspired daylight cinematography in real-world Surat, Gujarat.
 */
export function getSuratPBR(preset: SuratSurfacePreset, repeatX = 1, repeatY = 1, size = 256): SuratPBRSet {
  const use = SCANS[preset];
  if (use && hasScan(use.scan)) {
    const [kx, ky] = use.tiles;
    return scanMaps(use.scan, [repeatX * kx, repeatY * ky], presetAverage(preset), use)!;
  }
  return generatedPBR(preset, repeatX, repeatY, size);
}

/** Which photographed surface replaces each generated one, and how many of its tiles fit in one of ours. */
const SCANS: Partial<Record<SuratSurfacePreset, { scan: ScanName; tiles: [number, number]; hue?: number; contrast?: number; turn?: boolean }>> = {
  asphalt: { scan: 'asphalt', tiles: [1.6, 1.6] },
  'paver-blocks': { scan: 'paver', tiles: [0.75, 0.75] },
  'plaster-cream': { scan: 'oldplaster', tiles: [1, 1], hue: 0.7 },
  'plaster-ochre': { scan: 'plaster', tiles: [1.4, 1.4], hue: 0.3 },
  'plaster-sage': { scan: 'oldplaster', tiles: [1.2, 1.2], hue: 0.6 },
  'plaster-sandstone': { scan: 'plaster', tiles: [1.4, 1.4], hue: 0.3 },
  'raw-concrete': { scan: 'concrete', tiles: [1, 1], hue: 0.5 },
  'brick-weathered': { scan: 'brick', tiles: [1, 1], hue: 1 },
  'teak-wood': { scan: 'teak', tiles: [1, 1], hue: 1 },
  'rolling-shutter': { scan: 'shutter', tiles: [1, 1], hue: 0.4 },
  'mangalore-tiles': { scan: 'rooftile', tiles: [1, 1], hue: 0.8 },
  'tree-bark': { scan: 'bark', tiles: [1, 1], hue: 0.7 },
};
const presetAverages = new Map<SuratSurfacePreset, number[]>();
const presetAverage = (preset: SuratSurfacePreset): number[] => {
  let a = presetAverages.get(preset);
  if (!a) {
    const c = (generatedPBR(preset, 1, 1, 64).map as THREE.CanvasTexture).image as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, 64, 64).data;
    a = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) a[k] += d[i + k] / 255 / 4096;
    presetAverages.set(preset, a);
  }
  return a;
};

function generatedPBR(
  preset: SuratSurfacePreset,
  repeatX: number,
  repeatY: number,
  size: number
): SuratPBRSet {
  const key = `${preset}:${repeatX}:${repeatY}:${size}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const aC = document.createElement('canvas');
  aC.width = aC.height = size;
  const aCtx = aC.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const rC = document.createElement('canvas');
  rC.width = rC.height = size;
  const rCtx = rC.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const seed = preset.length * 131 + 29;
  const fbmLow = createFBM(4, 3, seed);
  const fbmMid = createFBM(8, 4, seed + 51);
  const fbmHigh = createFBM(24, 2, seed + 199);
  const rand = mulberry32(seed + 777);

  let nStrength = 1.0;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const px = idx * 4;
      let r = 128, g = 128, b = 128, rough = 0.85, h = 0.5;

      switch (preset) {
        case 'asphalt': {
          nStrength = 0.55;
          const macro = fbmLow(u, v);
          const grit = fbmHigh(u, v);
          const speck = (rand() - 0.5) * 0.1;
          const wear = Math.sin(u * Math.PI * 2) * 0.5 + 0.5;
          h = 0.5 + (grit - 0.5) * 0.2 + speck * 0.35;
          const base = 56 + (macro - 0.5) * 14 + (grit - 0.5) * 14 + speck * 16;
          r = base * 1.02;
          g = base * 1.01;
          b = base * 0.99;
          rough = 0.9 - wear * 0.05 + (1 - grit) * 0.06;
          break;
        }
        case 'paver-blocks': {
          // Iconic Surat Smart City interlocking rectangular concrete pavers
          nStrength = 2.0;
          const rows = 8;
          const cols = 4;
          const row = Math.floor(v * rows);
          const offset = (row % 2) * 0.5;
          const cu = ((u * cols + offset) % 1 + 1) % 1;
          const cv = ((v * rows) % 1 + 1) % 1;
          const mortar = cu < 0.045 || cu > 0.955 || cv < 0.06 || cv > 0.94 ? 1 : 0;
          const tileHash = ((Math.floor(u * cols + offset) * 73 + row * 139) % 17) / 17;
          const isTerracotta = (row + Math.floor(u * cols + offset)) % 4 === 0;
          const grain = fbmHigh(u, v);
          const dust = fbmLow(u, v);
          h = mortar ? 0.15 : 0.62 + (grain - 0.5) * 0.18 + (tileHash - 0.5) * 0.06;
          if (mortar) {
            r = 88 + dust * 22;
            g = 83 + dust * 20;
            b = 76 + dust * 18;
            rough = 0.96;
          } else if (isTerracotta) {
            r = 148 + (tileHash - 0.5) * 22 + (grain - 0.5) * 16;
            g = 114 + (tileHash - 0.5) * 18 + (grain - 0.5) * 14;
            b = 98 + (tileHash - 0.5) * 14 + (grain - 0.5) * 12;
            rough = 0.84 + (1 - grain) * 0.1;
          } else {
            r = 142 + (tileHash - 0.5) * 24 + (grain - 0.5) * 16;
            g = 138 + (tileHash - 0.5) * 22 + (grain - 0.5) * 15;
            b = 131 + (tileHash - 0.5) * 20 + (grain - 0.5) * 14;
            rough = 0.82 + (1 - grain) * 0.12;
          }
          break;
        }
        case 'plaster-cream':
        case 'plaster-ochre':
        case 'plaster-sage':
        case 'plaster-sandstone': {
          nStrength = 0.85;
          const blotch = fbmLow(u, v);
          const stucco = fbmMid(u, v);
          const fine = fbmHigh(u, v);
          // Subtle rainwater weathering streaks near top & bottom eaves
          const streak = fbmMid(u * 4, v * 0.5);
          const topStain = Math.pow(Math.max(0, 1 - v * 3.5), 2.0) * streak * 0.22;
          const botDust = Math.pow(Math.max(0, (v - 0.72) * 3.5), 1.8) * 0.18;
          const dim = 1.0 - topStain - botDust + (blotch - 0.5) * 0.1 + (fine - 0.5) * 0.06;
          h = 0.5 + (stucco - 0.5) * 0.22 + (fine - 0.5) * 0.12;
          const palette: Record<string, [number, number, number]> = {
            'plaster-cream': [212, 200, 178],
            'plaster-ochre': [196, 166, 122],
            'plaster-sage': [162, 168, 154],
            'plaster-sandstone': [186, 158, 134],
          };
          const [br, bg, bb] = palette[preset];
          r = br * dim;
          g = bg * dim;
          b = bb * dim;
          rough = 0.88 + (1 - fine) * 0.08;
          break;
        }
        case 'raw-concrete': {
          nStrength = 1.1;
          const cloud = fbmLow(u, v);
          const pit = fbmHigh(u, v);
          const panel = Math.abs((v * 2) % 1) < 0.015 ? 1 : 0;
          h = 0.52 + (cloud - 0.5) * 0.2 + (pit - 0.5) * 0.16 - panel * 0.25;
          const dim = (panel ? 0.82 : 1.0) * (0.92 + (cloud - 0.5) * 0.18 + (pit - 0.5) * 0.08);
          r = 148 * dim;
          g = 145 * dim;
          b = 138 * dim;
          rough = 0.86 + (1 - pit) * 0.1;
          break;
        }
        case 'brick-weathered': {
          nStrength = 2.1;
          const rows = 12;
          const cols = 4;
          const row = Math.floor(v * rows);
          const off = (row % 2) * 0.5;
          const bu = ((u * cols + off) % 1 + 1) % 1;
          const bv = ((v * rows) % 1 + 1) % 1;
          const mortar = bu < 0.04 || bu > 0.96 || bv < 0.1 || bv > 0.9 ? 1 : 0;
          const bHash = ((Math.floor(u * cols + off) * 53 + row * 97) % 11) / 11;
          const grit = fbmHigh(u, v);
          h = mortar ? 0.2 : 0.65 + (grit - 0.5) * 0.2;
          if (mortar) {
            r = 158; g = 148; b = 134; rough = 0.94;
          } else {
            r = 142 + (bHash - 0.5) * 28 + (grit - 0.5) * 18;
            g = 90 + (bHash - 0.5) * 20 + (grit - 0.5) * 12;
            b = 70 + (bHash - 0.5) * 16 + (grit - 0.5) * 10;
            rough = 0.88 + (1 - grit) * 0.1;
          }
          break;
        }
        case 'teak-wood': {
          nStrength = 1.2;
          const warp = fbmLow(u * 0.5, v * 2.0) * 0.45;
          const ring = Math.sin((u * 12 + warp * 5) * Math.PI) * 0.5 + 0.5;
          const fiber = fbmHigh(u * 4, v * 0.5);
          h = 0.5 + ring * 0.18 + (fiber - 0.5) * 0.12;
          r = 76 + ring * 34 + (fiber - 0.5) * 12;
          g = 52 + ring * 22 + (fiber - 0.5) * 9;
          b = 34 + ring * 14 + (fiber - 0.5) * 6;
          rough = 0.62 + (1 - ring) * 0.18 + (1 - fiber) * 0.12;
          break;
        }
        case 'rolling-shutter': {
          nStrength = 2.4;
          const rib = Math.sin(v * Math.PI * 36);
          const dust = Math.pow(Math.max(0, v - 0.55) * 2.2, 1.5) * 0.25;
          const grain = fbmMid(u, v);
          h = 0.5 + rib * 0.35;
          const base = 132 + rib * 24 + (grain - 0.5) * 16 - dust * 30;
          r = base + dust * 22;
          g = base + 2 + dust * 10;
          b = base + 6 - dust * 12;
          rough = 0.42 + dust * 0.45 + (1 - grain) * 0.12;
          break;
        }
        case 'mangalore-tiles': {
          nStrength = 2.6;
          const wave = Math.sin(u * Math.PI * 16);
          const rowStep = (v * 6) % 1;
          const lip = rowStep < 0.1 ? -0.35 : 0;
          const moss = fbmMid(u, v);
          h = 0.5 + wave * 0.32 + lip;
          r = 148 + wave * 20 - (moss < 0.32 ? 28 : 0) + lip * 45;
          g = 78 + wave * 12 - (moss < 0.32 ? 8 : 0) + lip * 28;
          b = 54 + wave * 8 + lip * 18;
          rough = 0.82 + (1 - moss) * 0.14;
          break;
        }
        case 'tree-bark': {
          nStrength = 2.5;
          const ridge = fbmMid(u * 4, v * 0.7);
          const crack = fbmHigh(u * 6, v * 1.0);
          h = 0.45 + ridge * 0.38 - (1 - crack) * 0.22;
          r = 66 + ridge * 30;
          g = 56 + ridge * 24;
          b = 46 + ridge * 18;
          rough = 0.92 + (1 - ridge) * 0.08;
          break;
        }
        case 'striped-awning': {
          nStrength = 0.5;
          const stripe = Math.floor(u * 12) % 2 === 0;
          const weave = fbmHigh(u * 3, v * 3);
          const fade = fbmLow(u, v);
          h = 0.5 + (weave - 0.5) * 0.08;
          if (stripe) {
            r = 128 + (fade - 0.5) * 18;
            g = 58 + (fade - 0.5) * 12;
            b = 46 + (fade - 0.5) * 10;
          } else {
            r = 216 + (fade - 0.5) * 16;
            g = 204 + (fade - 0.5) * 14;
            b = 182 + (fade - 0.5) * 14;
          }
          rough = 0.9 + (1 - weave) * 0.08;
          break;
        }
      }

      height[idx] = Math.max(0, Math.min(1, h));
      aImg.data[px] = clampB(r);
      aImg.data[px + 1] = clampB(g);
      aImg.data[px + 2] = clampB(b);
      aImg.data[px + 3] = 255;
      const rv = clampB(Math.max(0.08, Math.min(1, rough)) * 255);
      rImg.data[px] = rv;
      rImg.data[px + 1] = rv;
      rImg.data[px + 2] = rv;
      rImg.data[px + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const nC = heightToNormal(height, size, nStrength);

  const set: SuratPBRSet = {
    map: configTex(aC, true, repeatX, repeatY),
    normalMap: configTex(nC, false, repeatX, repeatY),
    roughnessMap: configTex(rC, false, repeatX, repeatY),
  };
  pbrCache.set(key, set);
  return set;
}

/** Tasteful, restrained Indian shopfront signboard (no neon, authentic painted wood/enamel) */
/** Largest size up to `max` at which the text fits, so long names never run off the board. */
const fitFont = (ctx: CanvasRenderingContext2D, text: string, width: number, max: number, font: (px: number) => string) => {
  ctx.font = font(max);
  const wide = ctx.measureText(text).width;
  if (wide > width) ctx.font = font(Math.floor((max * width) / wide));
};

export function createShopSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  fgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `shop:${title}:${subtitle}:${bgHex}`;
  const cached = graphicCache.get(key);
  if (cached) return cached;

  const w = 1024, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle weather patina
  const rand = mulberry32(title.length * 41 + 9);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let i = 0; i < 65; i++) {
    ctx.fillRect(rand() * w, rand() * h, 12 + rand() * 42, 4 + rand() * 14);
  }

  // Painted border rule
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.fillStyle = fgHex;
  fitFont(ctx, title, w - 90, 68, (px) => `700 ${px}px "Liberation Serif", Georgia, "Noto Serif Devanagari", "Noto Sans Devanagari", "Noto Sans Gujarati", "Kohinoor Devanagari", serif`);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, w / 2, h / 2 - 22);

  ctx.fillStyle = accentHex;
  fitFont(ctx, subtitle, w - 90, 28, (px) => `600 ${px}px "Liberation Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", system-ui, sans-serif`);
  ctx.fillText(subtitle, w / 2, h / 2 + 52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  graphicCache.set(key, tex);
  return tex;
}

/** Authentic Indian IRC green-and-white highway/city directional road sign */
export function createRoadSignTexture(locale: 'en' | 'hi' = 'en'): THREE.CanvasTexture {
  const key = `road-sign-surat-${locale}`;
  const cached = graphicCache.get(key);
  if (cached) return cached;

  const w = 768, h = 448;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1B5E3C';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#E8E4DA';
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = '#F2EFE8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = '700 48px "Liberation Sans", system-ui, sans-serif';
  const places = locale === 'hi'
    ? [['↑', 'घोड़ दौड़ रोड', 'ઘોડ દોડ રોડ'], ['←', 'अठवा गेट', 'અઠવા ગેટ'], ['→', 'पार्ले पॉइंट', 'પાર્લે પોઇન્ટ']]
    : [['↑', 'GHOD DOD RD', ''], ['←', 'ATHWA GATE', ''], ['→', 'PARLE POINT', '']];
  const face = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Liberation Sans", system-ui, sans-serif';
  places.forEach(([arrow, name, second], i) => {
    const y = 118 + i * 106;
    ctx.font = `700 48px ${face}`; ctx.fillText(arrow, 56, y);
    if (second) { ctx.font = `700 42px ${face}`; ctx.fillText(name, 122, y - 22); ctx.font = `700 32px ${face}`; ctx.fillText(second, 122, y + 27); }
    else ctx.fillText(name, 122, y);
  });

  ctx.textAlign = 'right';
  ctx.font = `700 34px ${face}`;
  ctx.fillText('0.4 km', w - 58, 118);
  ctx.fillText('1.2 km', w - 58, 224);
  ctx.fillText('1.8 km', w - 58, 330);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  graphicCache.set(key, tex);
  return tex;
}

/** Authentic Gujarat license plate (GJ-05 Surat RTO) */
export function createLicensePlateTexture(
  line1: string,
  line2: string,
  isCommercial: boolean
): THREE.CanvasTexture {
  const key = `plate:${line1}:${line2}:${isCommercial}`;
  const cached = graphicCache.get(key);
  if (cached) return cached;

  const w = 256, h = 112;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isCommercial ? '#D9A826' : '#E8E6E0';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1E1E1E';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 36px "Liberation Sans", system-ui, sans-serif';
  ctx.fillText(line1, w / 2, 34);
  ctx.font = '700 38px "Liberation Sans", system-ui, sans-serif';
  ctx.fillText(line2, w / 2, 78);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  graphicCache.set(key, tex);
  return tex;
}

/** Subtle recessed window interior depth texture (curtains, shadows, warm plaster) */
export function createWindowInteriorTexture(variant: number): THREE.CanvasTexture {
  const key = `win:${variant}`;
  const cached = graphicCache.get(key);
  if (cached) return cached;

  const w = 256, h = 384;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (variant % 3 === 0) {
    g.addColorStop(0, '#2B2B29');
    g.addColorStop(0.5, '#3E3A33');
    g.addColorStop(1, '#1E1D1B');
  } else if (variant % 3 === 1) {
    g.addColorStop(0, '#262C33');
    g.addColorStop(0.55, '#3A4248');
    g.addColorStop(1, '#1B1E22');
  } else {
    g.addColorStop(0, '#362F26');
    g.addColorStop(0.6, '#5A4A38');
    g.addColorStop(1, '#241E18');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft vertical curtain drape folds on sides
  ctx.fillStyle = variant % 2 === 0 ? 'rgba(182, 174, 158, 0.22)' : 'rgba(120, 128, 122, 0.18)';
  ctx.fillRect(0, 0, 62, h);
  ctx.fillRect(w - 62, 0, 62, h);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(24, 0, 12, h);
  ctx.fillRect(w - 38, 0, 12, h);

  // Subtle horizontal venetian blinds / transom reflection
  ctx.fillStyle = 'rgba(220, 215, 200, 0.08)';
  ctx.fillRect(0, 12, w, 46);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  graphicCache.set(key, tex);
  return tex;
}

/** Soft grounded contact shadow AO decal placed under vehicles, feet, planters & furniture */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowCache) return contactShadowCache;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 4, half, half, half);
  g.addColorStop(0.0, 'rgba(16, 14, 12, 0.68)');
  g.addColorStop(0.45, 'rgba(18, 16, 14, 0.34)');
  g.addColorStop(0.78, 'rgba(18, 16, 14, 0.08)');
  g.addColorStop(1.0, 'rgba(18, 16, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowCache = tex;
  return tex;
}

/**
 * Procedural Distant Surat Residential Apartment Facade Texture
 * Gives background skyline towers believable floors, windows, balconies, and weathering.
 */
export function createSkylineFacadeTexture(baseColor: string, floors = 8, cols = 4): THREE.CanvasTexture {
  const key = `skyline:${baseColor}:${floors}:${cols}`;
  const cached = graphicCache.get(key);
  if (cached) return cached;

  const w = 768, h = 1536;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(baseColor.charCodeAt(1) * 31 + floors * 17 + cols);
  const fill = (style: string, x: number, y: number, a: number, b: number) => { ctx.fillStyle = style; ctx.fillRect(x, y, a, b); };
  fill(baseColor, 0, 0, w, h);
  // Broad patches of repainting and years of rain streaks.
  for (let i = 0; i < 26; i++) fill(rand() > 0.5 ? 'rgba(255,246,228,0.07)' : 'rgba(70,58,44,0.08)', rand() * w, rand() * h, 60 + rand() * 220, 40 + rand() * 180);
  for (let i = 0; i < 150; i++) { const x = rand() * w, y = Math.floor(rand() * floors) * (h / floors); const g = ctx.createLinearGradient(0, y, 0, y + 150); g.addColorStop(0, `rgba(48,40,32,${0.1 + rand() * 0.22})`); g.addColorStop(1, 'rgba(48,40,32,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, 3 + rand() * 12, 60 + rand() * 90); }

  const fh = h / floors, cw = w / cols;
  for (let r = 0; r < floors; r++) for (let col = 0; col < cols; col++) {
    const x = col * cw + cw * 0.12, y = r * fh + fh * 0.16, ww = cw * 0.76, wh = fh * 0.66, balcony = (col + (r % 7 === 3 ? 1 : 0)) % 2 === 0;
    if (balcony) {
      // Deep, shaded balcony with a door, a curtain, washing and a railing.
      const g = ctx.createLinearGradient(0, y, 0, y + wh); g.addColorStop(0, '#1f1d1b'); g.addColorStop(1, '#4a443b'); ctx.fillStyle = g; ctx.fillRect(x, y, ww, wh);
      fill('#5b4b3a', x + ww * 0.1, y + wh * 0.18, ww * 0.3, wh * 0.8); fill(['#7a6a52', '#6b4038', '#3f5663'][Math.floor(rand() * 3)], x + ww * 0.13, y + wh * 0.22, ww * 0.13, wh * 0.76);
      if (rand() > 0.35) for (let k = 0; k < 4; k++) fill(['#b9443a', '#c9b98f', '#3f6d92', '#d8d2c2', '#6a8f5c'][Math.floor(rand() * 5)], x + ww * (0.46 + k * 0.125), y + wh * 0.2, ww * 0.1, wh * (0.25 + rand() * 0.25));
      fill('rgba(40,42,44,0.55)', x, y + wh * 0.62, ww, wh * 0.38); ctx.fillStyle = '#8d8778'; for (let k = 0; k < 16; k++) ctx.fillRect(x + (k * ww) / 16, y + wh * 0.62, 2, wh * 0.38);
      fill('#a59c89', x - 4, y + wh * 0.6, ww + 8, 6);
    } else {
      fill('rgba(30,24,18,0.35)', x + ww * 0.14 + 5, y + wh * 0.12 + 7, ww * 0.72, wh * 0.66);
      fill('#4a3b2c', x + ww * 0.14, y + wh * 0.12, ww * 0.72, wh * 0.66);
      for (const k of [0, 1]) { const g = ctx.createLinearGradient(0, y, 0, y + wh); g.addColorStop(0, rand() > 0.5 ? '#6f8797' : '#3a444a'); g.addColorStop(1, '#23292c'); ctx.fillStyle = g; ctx.fillRect(x + ww * (0.18 + k * 0.34), y + wh * 0.17, ww * 0.3, wh * 0.56); if (rand() > 0.5) fill('rgba(201,186,150,0.55)', x + ww * (0.18 + k * 0.34), y + wh * 0.17, ww * 0.12, wh * 0.56); }
      fill('#c7baa2', x + ww * 0.08, y + wh * 0.02, ww * 0.84, 9); fill('rgba(40,30,22,0.4)', x + ww * 0.08, y + wh * 0.02 + 9, ww * 0.84, 8);
      if (rand() > 0.55) { fill('#cfcbc0', x + ww * 0.52, y + wh * 0.82, ww * 0.3, wh * 0.2); ctx.fillStyle = '#3a3d40'; ctx.beginPath(); ctx.arc(x + ww * 0.63, y + wh * 0.92, wh * 0.08, 0, 7); ctx.fill(); }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 12;
  graphicCache.set(key, tex);
  return tex;
}
