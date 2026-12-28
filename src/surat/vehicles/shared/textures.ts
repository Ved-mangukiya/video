import * as THREE from 'three';
import { cell, tiled } from '../../../world/noise';

const made = new Map<string, THREE.Texture>();
const draw = (key: string, w: number, h: number, srgb: boolean, paint: (x: CanvasRenderingContext2D) => void): THREE.Texture => {
  let t = made.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    made.set(key, t);
  }
  return t;
};

/** Height map for the tyre lathe: u runs round the wheel, v across the profile (sidewall, tread, sidewall). */
export const treadHeight = () => draw('tread', 1024, 256, false, (x) => {
  x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, 1024, 256);
  x.strokeStyle = '#2a2a2a'; x.lineWidth = 5; x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const u = i * 16;
    x.beginPath(); x.moveTo(u, 92); x.lineTo(u + 9, 112); x.stroke();
    x.beginPath(); x.moveTo(u + 8, 164); x.lineTo(u + 17, 144); x.stroke();
    x.beginPath(); x.moveTo(u + 4, 120); x.lineTo(u + 12, 136); x.stroke();
  }
  // Fine moulded ribs near the bead and a raised size band on each sidewall.
  for (const v of [30, 226]) { x.fillStyle = '#cfcfcf'; x.fillRect(0, v - 9, 1024, 18); x.fillStyle = '#9c9c9c'; for (let i = 0; i < 128; i++) if (cell(i, v) > 0.45) x.fillRect(i * 8 + 1, v - 5, 5, 10); }
});

/** Instrument face with neutral markings only. */
export const dial = (kind: 'rickshaw' | 'scooter' | 'bike' | 'sedan' | 'ambulance') => draw(`dial-${kind}`, 256, 256, true, (x) => {
  const max = { rickshaw: 60, scooter: 100, bike: 140, sedan: 180, ambulance: 160 }[kind];
  x.fillStyle = '#121314'; x.fillRect(0, 0, 256, 256);
  x.translate(128, 128);
  x.strokeStyle = '#e8e6de'; x.fillStyle = '#e8e6de'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 22px "Noto Sans", Arial, sans-serif';
  const n = max / 10;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * 0.75 + (i / n) * Math.PI * 1.5, big = i % 2 === 0;
    x.lineWidth = big ? 5 : 2.5;
    x.beginPath(); x.moveTo(Math.cos(a) * 112, Math.sin(a) * 112); x.lineTo(Math.cos(a) * (big ? 94 : 101), Math.sin(a) * (big ? 94 : 101)); x.stroke();
    if (big && n <= 14 ? true : i % 4 === 0) x.fillText(String(i * 10), Math.cos(a) * 74, Math.sin(a) * 74);
  }
  x.strokeStyle = '#d9512c'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(Math.PI * 0.75) * 86, Math.sin(Math.PI * 0.75) * 86); x.stroke();
  x.fillStyle = '#26282a'; x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill();
  x.fillStyle = '#07090a'; x.fillRect(-42, 40, 84, 24); x.fillStyle = '#d8d5c8'; x.font = '500 18px "Noto Sans", Arial, sans-serif'; x.fillText('04 217', 0, 53);
  for (const [i, c] of (['#2f9a4c', '#c97b18', '#2b6fc2'] as const).entries()) { x.fillStyle = c; x.globalAlpha = 0.45; x.beginPath(); x.arc(-24 + i * 24, 88, 6, 0, 7); x.fill(); x.globalAlpha = 1; }
});

/** Turned friction ring with a rusty centre, for lathe-mapped or planar discs. */
export const rotorFace = () => draw('rotor', 256, 256, true, (x) => {
  const im = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const r = Math.hypot(i - 127.5, j - 127.5) / 127.5, rust = r < 0.5 || r > 0.965, n = tiled(i / 6, j / 6, 43);
    const v = rust ? 60 + 40 * n : 128 + 26 * Math.sin(r * 420) + 14 * n;
    im.data.set(rust ? [v * 1.35, v * 0.86, v * 0.6, 255] : [v, v * 0.99, v * 0.97, 255], (j * 256 + i) * 4);
  }
  x.putImageData(im, 0, 0);
});
