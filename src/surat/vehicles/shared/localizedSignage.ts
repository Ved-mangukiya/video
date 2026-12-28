import * as THREE from 'three';
import type { LocalizedSignageConfig, ScriptVariant, VehicleLocale } from '../types';

const PRESET: Record<'en' | ScriptVariant, { primary: string; secondary: string }> = {
  en: { primary: 'AMBULANCE', secondary: 'EMERGENCY' },
  devanagari: { primary: 'एम्बुलेंस', secondary: 'आपातकालीन' },
  gujarati: { primary: 'એમ્બ્યુલન્સ', secondary: 'તાત્કાલિક' },
};
const FONT = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", "Liberation Sans", Arial, sans-serif';

/** Boards never carry phone numbers, e-mail addresses, years or real emergency-service numbers. */
export const cleanSignText = (text: string): string => {
  if (/\+?\d[\d\s-]{8,}\d/.test(text) || /@/.test(text) || /\b20[2-3]\d\b/.test(text) || /\b10[28]\b/.test(text)) throw new Error(`Vehicle sign text is not allowed: "${text}"`);
  return text;
};
export const signCopy = (c: LocalizedSignageConfig): { primary: string; secondary: string; service: string } => {
  const p = PRESET[c.locale === 'en' ? 'en' : c.indicScript ?? 'devanagari'];
  return { primary: cleanSignText(c.primaryText ?? p.primary), secondary: cleanSignText(c.secondaryText ?? p.secondary), service: cleanSignText(c.serviceLine ?? '') };
};
export const isIndic = (locale: VehicleLocale) => locale === 'hi';

export interface BoardOptions { w: number; h: number; ink: string; ground?: string; mirror?: boolean; lines: string[]; gap?: number; emblem?: string; weight?: number }
const boards = new Map<string, THREE.CanvasTexture>();

/** Plain medical cross with a pulse line; deliberately not red, so it is not the protected emblem. */
const cross = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number, ink: string) => {
  const a = r * 0.36;
  x.save(); x.translate(cx, cy); x.fillStyle = ink;
  x.beginPath();
  ([[-a, -r], [a, -r], [a, -a], [r, -a], [r, a], [a, a], [a, r], [-a, r], [-a, a], [-r, a], [-r, -a], [-a, -a]] as const).forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v)));
  x.closePath(); x.fill();
  x.strokeStyle = '#f3f1ea'; x.lineWidth = r * 0.1; x.lineJoin = 'round'; x.lineCap = 'round';
  x.beginPath(); ([[-0.8, 0], [-0.4, 0], [-0.22, -0.2], [-0.02, 0.28], [0.16, -0.32], [0.32, 0], [0.8, 0]] as const).forEach(([u, v], i) => (i ? x.lineTo(u * r, v * r) : x.moveTo(u * r, v * r))); x.stroke();
  x.restore();
};
/** Vinyl lettering on a clear or coloured ground. `gap` leaves a clear centre strip for a door seam. */
export const signBoard = (o: BoardOptions): THREE.CanvasTexture => {
  const key = JSON.stringify(o);
  let t = boards.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = o.w; c.height = o.h;
  const x = c.getContext('2d')!;
  if (o.mirror) { x.translate(o.w, 0); x.scale(-1, 1); }
  if (o.ground) { x.fillStyle = o.ground; x.fillRect(0, 0, o.w, o.h); }
  let left = 0;
  if (o.emblem) { const r = o.h * 0.4; cross(x, r * 1.15, o.h / 2, r, o.emblem); left = r * 2.5; }
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = o.ink;
  const total = o.lines.reduce((n, _, i) => n + (i ? 0.58 : 1), 0), unit = (o.h * 0.94) / total;
  let y = o.h * 0.03;
  o.lines.forEach((line, i) => {
    const box = unit * (i ? 0.58 : 1);
    // Marks above and below the letters decide the size, so no vowel sign is clipped.
    let px = box;
    const measure = () => { x.font = `${o.weight ?? 800} ${px}px ${FONT}`; return x.measureText(line); };
    let m = measure();
    const fit = Math.min((o.w - left) * 0.95 / m.width, (box * 0.86) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    px *= fit; m = measure();
    const base = y + (box + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    x.fillText(line, left + (o.w - left) / 2, base);
    y += box;
  });
  if (o.gap) x.clearRect(o.w / 2 - o.gap / 2, 0, o.gap, o.h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12;
  boards.set(key, t);
  return t;
};
