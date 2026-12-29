import { cancelRender, continueRender, delayRender, getStaticFiles, staticFile } from 'remotion';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import list from '../../config/cc0_textures.json';
import { skins } from '../../config/imported_models.json';

/**
 * Photographed CC0 surfaces (scripts/textures/fetch_cc0.py puts them in public/cc0).
 * Every scan is matched to the colour the generated texture had, so a scene keeps its grade
 * and still renders, with generated textures, when the files are not there.
 */
export type ScanName = keyof typeof list.textures;
type Slot = 'color' | 'normal' | 'rough' | 'ao';
export interface ScanMaps { map: THREE.CanvasTexture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

const images = new Map<string, HTMLImageElement>();
let loading: Promise<void> | null = null;

const loadAll = () => loading ??= (async () => {
  const present = new Set(getStaticFiles().map((f) => f.name));
  const wanted = Object.entries(list.textures).flatMap(([name, t]) => Object.keys(t.sha256).map((slot) => `${name}/${slot}`)).filter((k) => present.has(`cc0/${k}.jpg`));
  // Bundled open-licence fonts, so Hindi and Gujarati signs look the same on every machine.
  const fonts = [['Noto Sans', 'NotoSans'], ['Noto Sans Devanagari', 'NotoSansDevanagari'], ['Noto Sans Gujarati', 'NotoSansGujarati']]
    .filter(([, file]) => present.has(`fonts/${file}-Bold.ttf`))
    .map(async ([family, file]) => { document.fonts.add(await new FontFace(family, `url(${staticFile(`fonts/${file}-Bold.ttf`)})`, { weight: '600 900' }).load()); });
  const faces = Object.keys(skins.files).filter((f) => present.has(`cc0/skins/${f}`)).map(async (f) => { const im = new Image(); im.src = staticFile(`cc0/skins/${f}`); await im.decode(); images.set(`skins/${f}`, im); });
  await Promise.all([...fonts, ...faces, ...wanted.map(async (k) => {
    const im = new Image();
    im.src = staticFile(`cc0/${k}.jpg`);
    await im.decode();
    images.set(k, im);
  })]);
})();

/** True once the scans are decoded. Holds the frame until then, so no frame is drawn without them. */
export const useScans = (): boolean => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading surface scans'));
  useEffect(() => {
    let live = true;
    // A scan that cannot be read must stop the render: a silent swap would change the look between chunks.
    loadAll().then(() => { if (live) setReady(true); }, (e: unknown) => cancelRender(e));
    return () => { live = false; };
  }, []);
  // Released only after the scene has mounted and taken its own hold on the frame.
  useEffect(() => { if (ready) continueRender(handle); }, [ready, handle]);
  return ready;
};

/** Photographed skin (MakeHuman, CC0) in the layout of the MakeHuman body, or null when it has not been downloaded. */
export const skinPhoto = (name: string) => images.get(`skins/${name}.png`) ?? null;

export const hasScan = (name: ScanName) => (['color', 'normal', 'rough'] as Slot[]).every((s) => images.has(`${name}/${s}`));

const pixels = (im: HTMLImageElement) => {
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(im, 0, 0);
  return { c, x, data: x.getImageData(0, 0, c.width, c.height) };
};
const finish = <T extends THREE.Texture>(t: T, repeat: [number, number], srgb = false, turn = false) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 12;
  if (turn) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

const graded = new Map<string, HTMLCanvasElement>();
/** Scan colour with its average moved to `target` (sRGB 0..1), crevices darkened by its own occlusion. */
const grade = (name: ScanName, target: readonly number[], hue: number, contrast: number) => {
  const key = [name, hue, contrast, ...target.map((v) => v.toFixed(3))].join();
  const hit = graded.get(key);
  if (hit) return hit;
  const { c, x, data } = pixels(images.get(`${name}/color`)!);
  const aoIm = images.get(`${name}/ao`);
  const ao = aoIm && aoIm.naturalWidth === c.width ? pixels(aoIm).data.data : null;
  const d = data.data, n = d.length / 4, mean = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += d[i + k];
  for (let k = 0; k < 3; k++) mean[k] /= n * 255;
  const grey = (mean[0] + mean[1] + mean[2]) / 3;
  for (let i = 0; i < d.length; i += 4) {
    const dim = ao ? 0.55 + 0.45 * (ao[i] / 255) : 1;
    const lum = (d[i] + d[i + 1] + d[i + 2]) / 765 / grey;
    // `hue` keeps that share of the scan's own colour variation; the rest follows brightness only.
    for (let k = 0; k < 3; k++) { const v = lum + (d[i + k] / 255 / mean[k] - lum) * hue; d[i + k] = 255 * target[k] * (1 + (v - 1) * contrast) * dim; }
  }
  x.putImageData(data, 0, 0);
  graded.set(key, c);
  return c;
};

const made = new Map<string, ScanMaps>();
/** Colour, normal and roughness for a scan, or null when it has not been downloaded. */
export const scanMaps = (name: ScanName, repeat: [number, number], target: readonly number[], o: { hue?: number; contrast?: number; turn?: boolean } = {}): ScanMaps | null => {
  if (!hasScan(name)) return null;
  const { hue = 0.6, contrast = 1, turn = false } = o;
  const key = [name, ...repeat, hue, contrast, turn, ...target.map((v) => v.toFixed(3))].join();
  let m = made.get(key);
  if (!m) {
    m = {
      map: finish(new THREE.CanvasTexture(grade(name, target, hue, contrast)), repeat, true, turn),
      normalMap: finish(new THREE.Texture(images.get(`${name}/normal`)), repeat, false, turn),
      roughnessMap: finish(new THREE.Texture(images.get(`${name}/rough`)), repeat, false, turn),
    };
    made.set(key, m);
  }
  return m;
};
