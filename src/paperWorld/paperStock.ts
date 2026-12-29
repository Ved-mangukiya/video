import * as THREE from 'three';
import { cell, noise } from '../world/noise';
import { fileKey, PAPER, words, type FieldValue, type FormBeside, type InkName, type L10n, type PaperForm, type PaperFormsFile, type PaperLocale, type SealKind, type StockName } from './forms';

/**
 * Old office paper and everything printed on it, drawn once per form and language on a canvas.
 * Text goes through the browser's own shaping, so conjuncts and vowel signs are always joined.
 * All measures inside a sheet are millimetres.
 */
type X = CanvasRenderingContext2D;
const TAIL = '"Studio Sans", "Studio Sans Devanagari", "Studio Sans Gujarati", "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", serif';
/** Headings and typed entries. */
export const SERIF = `"Noto Serif", "Noto Serif Devanagari", "Noto Serif Gujarati", ${TAIL}`;
/** Printed form labels: civic Gujarati, serif for the rest. */
export const CIVIC = `"Noto Serif", "Noto Serif Devanagari", "Hind Vadodara", "Noto Serif Gujarati", ${TAIL}`;

export const STOCK: Record<StockName, { paper: string; burn: string; rule: string }> = {
  cream: { paper: '#e6d8b6', burn: '#8a5f30', rule: '#8c7a5c' }, buff: { paper: '#dcc79c', burn: '#84572a', rule: '#86704e' },
  ivory: { paper: '#ece2c8', burn: '#93703f', rule: '#94835f' }, ledger: { paper: '#dfd6b4', burn: '#7d6236', rule: '#5f8078' },
  green: { paper: '#cfd6b6', burn: '#7a6a3a', rule: '#5d7a5c' }, blue: { paper: '#c9d2cd', burn: '#7f6e4b', rule: '#5a7690' },
  carbon: { paper: '#5f7196', burn: '#3b4258', rule: '#465a86' },
};
/** Stamp ink straight from the pad, and once it has soaked in. */
export const INK: Record<InkName, { wet: string; dry: string }> = { violet: { wet: '#2c1762', dry: '#54408f' }, indigo: { wet: '#0f2358', dry: '#35508c' }, red: { wet: '#73100f', dry: '#a53a2e' } };

/** Letterpress ink reads lighter on screen than in the hand, so it goes down a third darker. */
const deeper = (hex: string) => `#${new THREE.Color(hex).multiplyScalar(0.55).getHexString()}`;
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d')!] as const; };
export const texture = (c: HTMLCanvasElement, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12; return t; };
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rnd = (i: number, s: number) => cell(i & 255, (i >> 8) + s * 13, s);
const fbm = (x: number, y: number, s: number) => 0.5 * noise(x, y, s) + 0.27 * noise(x * 2.1, y * 2.1, s + 1) + 0.15 * noise(x * 4.3, y * 4.3, s + 2) + 0.08 * noise(x * 8.7, y * 8.7, s + 3);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Sheet colour with clouding, browned edges, foxing and pulp fibres. */
const paintStock = (x: X, W: number, H: number, stock: StockName, seed: number, wear: number) => {
  const { paper, burn } = STOCK[stock], a = rgb(paper), b = rgb(burn), w = 300, h = Math.round((w * H) / W), [c, q] = canvas(w, h), im = q.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = fbm(i / 46 + seed * 3, j / 46, seed), near = Math.min(i, w - i, j, h - j) / w, corner = Math.hypot(Math.min(i, w - i), Math.min(j, h - j)) / w;
    const edge = (1 - step(0, 0.035 + 0.11 * n * wear, near)) * (0.35 + 0.55 * wear) + (1 - step(0, 0.16, corner)) * 0.3 * wear;
    const spot = step(0.7, 0.82, fbm(i / 9, j / 9 + seed, seed + 7)) * 0.22 * wear, t = Math.min(0.85, edge * (0.5 + 0.9 * fbm(i / 14, j / 14, seed + 4)) + spot + 0.12 * wear * step(0.45, 0.8, n));
    const k = 0.95 + 0.1 * n, o = (j * w + i) * 4;
    for (let e = 0; e < 3; e++) im.data[o + e] = mix(a[e], b[e], t) * k;
    im.data[o + 3] = 255;
  }
  q.putImageData(im, 0, 0);
  x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H);
};
const fibres = (x: X, W: number, H: number, n: number, seed: number, dark: string, light: string, size: number) => {
  x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = rnd(i, seed) * W + rnd(i, seed + 5) * 9, py = rnd(i, seed + 1) * H, a = rnd(i, seed + 2) * 6.28, l = size * (0.5 + 1.8 * rnd(i, seed + 3)), b = a + (rnd(i, seed + 4) - 0.5) * 2.2;
    x.strokeStyle = i % 3 ? dark : light; x.lineWidth = size * (0.05 + 0.09 * rnd(i, seed + 6));
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l, py + Math.sin(a) * l, px + (Math.cos(a) + Math.cos(b)) * l, py + (Math.sin(a) + Math.sin(b)) * l); x.stroke();
  }
};
const coffeeRing = (x: X, cx: number, cy: number, r: number, seed: number, strength: number) => {
  for (let i = 0; i < 520; i++) {
    const a = (i / 520) * 6.2832, n = noise(i / 28, seed, seed), k = strength * step(0.3, 0.78, 0.6 * noise(i / 84, seed + 2, 4) + 0.4 * n);
    x.strokeStyle = `rgba(98,58,24,${0.3 * k})`; x.lineWidth = r * (0.03 + 0.05 * n); x.beginPath(); x.arc(cx, cy, r * (1 + 0.012 * Math.sin(a * 3 + seed)), a, a + 0.0124); x.stroke();
    x.strokeStyle = `rgba(120,76,34,${0.09 * k})`; x.lineWidth = r * 0.16; x.beginPath(); x.arc(cx, cy, r * 0.93, a, a + 0.0124); x.stroke();
  }
};

/** Rings and polygons only: no lions, wheels, lotuses, scales or anything else a real office uses. */
export const drawSeal = (x: X, kind: SealKind, cx: number, cy: number, r: number, line: number) => {
  const poly = (n: number, q: number, turn = 0, ox = 0, oy = 0) => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = turn + (i / n) * 6.28319; x.lineTo(cx + ox + Math.cos(a) * q, cy + oy + Math.sin(a) * q); } x.closePath(); x.stroke(); };
  x.lineWidth = line; x.lineJoin = 'miter';
  for (const [q, w] of [[1, 1.5], [0.9, 0.6], [0.66, 0.8]]) { x.lineWidth = line * w; x.beginPath(); x.arc(cx, cy, r * q, 0, 6.2832); x.stroke(); }
  x.lineWidth = line * 0.7;
  for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832, b = a + 0.0873; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7); x.lineTo(cx + Math.cos(b) * r * 0.86, cy + Math.sin(b) * r * 0.86); x.stroke(); }
  x.save(); x.beginPath(); x.arc(cx, cy, r * 0.63, 0, 6.2832); x.clip(); x.lineWidth = line;
  if (kind === 'waves') for (let k = -3; k <= 3; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const u = (i / 40) * 2 - 1; x.lineTo(cx + u * r * 0.64, cy + k * r * 0.17 + Math.sin(u * 9 + k * 1.2) * r * 0.05); } x.stroke(); }
  else if (kind === 'squares') for (let k = 1; k <= 5; k++) poly(4, r * 0.13 * k, (k % 2) * 0.7854);
  else if (kind === 'hex') { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; poly(6, r * 0.2, 0.5236, Math.cos(a) * r * 0.347, Math.sin(a) * r * 0.347); } poly(6, r * 0.2, 0.5236); }
  else if (kind === 'diamond') for (let k = 1; k <= 4; k++) { poly(4, r * 0.15 * k); x.beginPath(); x.moveTo(cx - r * 0.6, cy + (k - 2.5) * r * 0.24); x.lineTo(cx + r * 0.6, cy + (k - 2.5) * r * 0.24); if (k < 3) x.stroke(); }
  else for (let k = 1; k <= 4; k++) { poly(3, r * 0.16 * k, -1.5708); if (k > 2) poly(3, r * 0.16 * k, 1.5708); }
  x.restore();
};

/** Largest size, up to `want`, at which the text fits `width`. */
const fit = (x: X, text: string, font: (px: number) => string, want: number, width: number) => { x.font = font(want); const w = x.measureText(text).width, s = w > width ? (want * width) / w : want; x.font = font(s); return s; };
const wrap = (x: X, text: string, width: number) => {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && x.measureText(next).width > width) { out.push(line); line = w; } else line = next; }
  return line ? [...out, line] : out;
};

const TYPED = '#14163a';
/** A made-up signature: one looping pen line. */
export const signaturePath = (seed: number, n = 90): Array<[number, number, number]> => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, a = t * (17 + 5 * rnd(seed, 3)) + seed, tall = 0.5 * Math.exp(-t * 3.2) + 0.16 + 0.1 * Math.sin(t * 9 + seed), flourish = step(0.82, 1, t);
  return [t * 0.92 + 0.06 * Math.cos(a) - 0.5 * flourish * (t - 0.82) * 2, Math.sin(a) * tall * (1 - flourish) - 0.22 * flourish + 0.06 * Math.sin(t * 5), 0.45 + 0.55 * Math.abs(Math.cos(a * 0.5))];
});

class Page {
  y = 0;
  constructor(readonly x: X, readonly mm: number, readonly form: PaperForm, readonly locale: PaperLocale, readonly W: number, readonly H: number, readonly M: number, readonly file: PaperFormsFile) {}
  px(v: number) { return v * this.mm; }
  text(s: string, xmm: number, ymm: number, size: number, o: { w?: number; weight?: number; color?: string; align?: CanvasTextAlign; face?: string; alpha?: number } = {}) {
    if (!s) return;
    const { x } = this, face = o.face ?? CIVIC, weight = o.weight ?? 400;
    x.fillStyle = o.color ?? this.form.ink; x.globalAlpha = o.alpha ?? 1; x.textAlign = o.align ?? 'left'; x.textBaseline = 'alphabetic';
    fit(x, s, (p) => `${weight} ${p}px ${face}`, this.px(size), this.px(o.w ?? 999)); x.fillText(s, this.px(xmm), this.px(ymm)); x.globalAlpha = 1;
  }
  /** Typewriter entry: every word sits a hair off the line and takes the ribbon differently. */
  typed(v: FieldValue | undefined, xmm: number, ymm: number, size: number, w: number, align: 'left' | 'center' = 'left', seed = 1) {
    if (!v) return;
    const { x } = this, s = words(v, this.locale)[0];
    fit(x, s, (p) => `500 ${p}px ${SERIF}`, this.px(size), this.px(w)); x.fillStyle = TYPED; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    const space = x.measureText(' ').width * 1.15; let at = this.px(xmm) - (align === 'center' ? x.measureText(s).width / 2 : 0);
    s.split(' ').forEach((word, i) => { x.globalAlpha = 0.84 + 0.16 * rnd(i + seed * 7, 11); x.fillText(word, at, this.px(ymm) + (rnd(i + seed, 12) - 0.5) * this.px(0.35)); at += x.measureText(word).width + space; });
    x.globalAlpha = 1;
  }
  rule(x0: number, y0: number, x1: number, y1: number, w = 0.2, dash: number[] = [], color = STOCK[this.form.stock].rule) {
    const { x } = this; x.strokeStyle = color; x.lineWidth = this.px(w); x.setLineDash(dash.map((d) => this.px(d))); x.beginPath(); x.moveTo(this.px(x0), this.px(y0)); x.lineTo(this.px(x1), this.px(y1)); x.stroke(); x.setLineDash([]);
  }
  frame(x0: number, y0: number, w: number, h: number, line = 0.3, color = this.form.ink) { const { x } = this; x.strokeStyle = color; x.globalAlpha = 0.8; x.lineWidth = this.px(line); x.strokeRect(this.px(x0), this.px(y0), this.px(w), this.px(h)); x.globalAlpha = 1; }
  label(l: L10n, xmm: number, ymm: number, w: number, size = 3.4) {
    const [a, b] = words(l, this.locale);
    this.text(b ? `${a}  ·  ${b}` : a, xmm, ymm, size, { w });
  }
  beside(kind: FormBeside, xr: number, y: number) {
    const w = kind === 'plan' ? 48 : 35, h = kind === 'photo' ? 45 : kind === 'plan' ? 42 : 35, x0 = xr - w, { x, form } = this, [a, b] = words(this.file.words[kind], this.locale);
    if (kind === 'photo') { // Empty photo frame with paste marks and corner mounts.
      this.frame(x0, y, w, h, 0.35); x.fillStyle = 'rgba(70,55,34,0.07)'; x.fillRect(this.px(x0), this.px(y), this.px(w), this.px(h));
      x.fillStyle = 'rgba(60,46,30,0.16)'; x.beginPath(); x.ellipse(this.px(x0 + w / 2), this.px(y + 17), this.px(7), this.px(9), 0, 0, 6.2832); x.fill(); x.beginPath(); x.ellipse(this.px(x0 + w / 2), this.px(y + h), this.px(14), this.px(15.5), 0, Math.PI, 0); x.fill();
      for (const [cx, cy, sx, sy] of [[x0, y, 1, 1], [x0 + w, y, -1, 1], [x0, y + h, 1, -1], [x0 + w, y + h, -1, -1]]) { x.fillStyle = 'rgba(74,52,30,0.55)'; x.beginPath(); x.moveTo(this.px(cx), this.px(cy)); x.lineTo(this.px(cx + sx * 6), this.px(cy)); x.lineTo(this.px(cx), this.px(cy + sy * 6)); x.fill(); }
      this.text(a, x0 + w / 2, y + h + 4.6, 2.7, { w: w + 4, align: 'center' }); this.text(b, x0 + w / 2, y + h + 8.6, 2.7, { w: w + 4, align: 'center' });
    } else if (kind === 'plan') { // House plan: walls, court, well.
      this.frame(x0, y, w, h, 0.3); x.strokeStyle = form.ink; x.globalAlpha = 0.75; x.lineWidth = this.px(0.5);
      const line = (...p: number[]) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(this.px(x0 + p[i]), this.px(y + p[i + 1])); x.stroke(); };
      line(7, 7, 41, 7, 41, 35, 7, 35, 7, 7); line(7, 18, 20, 18, 20, 7); line(28, 7, 28, 22, 41, 22); line(20, 24, 20, 35); x.lineWidth = this.px(0.2); for (let i = 0; i < 7; i++) line(20 + i * 1.3, 18 + i, 28, 18 + i * 0.4);
      x.beginPath(); x.arc(this.px(x0 + 24), this.px(y + 28), this.px(2.4), 0, 6.2832); x.stroke(); line(3, 12, 3, 4, 1.8, 6); line(3, 4, 4.2, 6); x.globalAlpha = 1;
      this.text(b ? `${a}  ·  ${b}` : a, x0 + w / 2, y + h + 4.6, 2.7, { w, align: 'center' });
    } else { x.strokeStyle = form.ink; x.globalAlpha = 0.5; this.frame(x0, y, w, h, 0.25); x.globalAlpha = 0.16; drawSeal(x, form.seal, this.px(x0 + w / 2), this.px(y + h / 2), this.px(13), this.px(0.35)); x.globalAlpha = 1; this.text(b ? `${a}  ·  ${b}` : a, x0 + w / 2, y + h + 4.6, 2.7, { w, align: 'center' }); }
    return { w: w + 6, h: h + (kind === 'photo' && b ? 9 : 6) };
  }
}

const HEIGHT = { fields: 16.5, grid: 10.5, para: 7 };
const drawForm = (x: X, W: number, H: number, form: PaperForm, locale: PaperLocale, file: PaperFormsFile) => {
  const w = form.size[0] * 1000, h = form.size[1] * 1000, mm = W / w, p = new Page(x, mm, form, locale, w, h, 15, file), M = p.M, R = w - M, room = R - M, two = locale !== 'en';
  if (form.stock === 'ledger') for (let i = 0; i < h / 7; i++) p.rule(0, 58 + i * 7, w, 58 + i * 7, 0.14, [], 'rgba(70,116,120,0.32)');
  if (form.stock === 'ledger') for (const q of [M - 3, M - 1.8]) p.rule(q, 0, q, h, 0.2, [], 'rgba(170,60,50,0.4)');
  if (form.border) { p.frame(7, 7, w - 14, h - 14, 0.9); p.frame(9, 9, w - 18, h - 18, 0.25); for (const [cx, cy] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { x.fillStyle = STOCK[form.stock].paper; x.fillRect(p.px(cx - 3), p.px(cy - 3), p.px(6), p.px(6)); x.strokeStyle = form.ink; x.lineWidth = p.px(0.4); x.save(); x.translate(p.px(cx), p.px(cy)); x.rotate(0.7854); for (const s of [3.4, 1.8]) x.strokeRect(-p.px(s / 2), -p.px(s / 2), p.px(s), p.px(s)); x.restore(); } }
  // Heading: geometric mark, office, title, second script, purpose, double rule.
  const top = form.border ? 15 : 11, [ta, tb] = words(form.title, locale), [oa] = words(file.office, locale), [sa, sb] = words(form.sub, locale);
  x.strokeStyle = form.ink; x.globalAlpha = 0.85; drawSeal(x, form.seal, p.px(M + 9), p.px(top + 10.5), p.px(9), p.px(0.32)); x.globalAlpha = 1;
  const tx = M + 23, tw = R - tx;
  p.text(oa, tx, top + 5, 3.5, { w: tw - 34, weight: 600 }); p.text(`№ ${form.serial}`, R, top + 5, 3.7, { align: 'right', weight: 600, color: '#8c2f25', face: SERIF });
  p.text(ta, tx, top + 14.5, 8.4, { w: tw, weight: 700, face: SERIF });
  p.text(two ? tb : sa, tx, top + 21.2, two ? 4.9 : 3.5, { w: tw, weight: two ? 600 : 400, face: two ? SERIF : CIVIC });
  if (two) p.text(`${sa}  ·  ${sb}`, tx, top + 26.6, 3, { w: tw });
  const y0 = top + (two ? 31 : 27); p.rule(M, y0, R, y0, 0.55, [], form.ink); p.rule(M, y0 + 1.1, R, y0 + 1.1, 0.18, [], form.ink);

  // Natural heights first; what is left over becomes even space between the blocks.
  const para = (t: L10n, width: number, size: number) => { x.font = `400 ${p.px(size)}px ${CIVIC}`; const [a, b] = words(t, locale), first = wrap(x, a, p.px(width)); x.font = `400 ${p.px(size * 0.86)}px ${CIVIC}`; return { a: first, b: b ? wrap(x, b, p.px(width)) : [] }; };
  const sizeOf = (b: PaperForm['blocks'][number]): number => {
    switch (b.type) {
      case 'fields': return Math.max(b.rows.length * HEIGHT.fields, b.beside ? (b.beside === 'photo' ? (two ? 54 : 51) : b.beside === 'plan' ? 48 : 41) : 0);
      case 'grid': return (Math.max(b.ruled ?? 0, b.rows.length) + 1) * HEIGHT.grid + (two ? 3.5 : 0);
      case 'para': { const t = para(b.text, room - (b.beside ? 42 : 0), 4.6); return Math.max((t.a.length + t.b.length * 0.86) * HEIGHT.para, b.beside ? 41 : 0); }
      case 'cite': return (b.name ? 34 : 16) + (two ? 8 : 0);
      case 'checks': return two ? 15 : 11;
      case 'index': return b.items.length * 11.5;
      case 'signs': return 24;
      default: return 5;
    }
  };
  const end = h - (form.border ? 17 : 13), sizes = form.blocks.map(sizeOf), sum = sizes.reduce((a, b) => a + b, 0), gap = Math.max(3, Math.min(30, (end - y0 - 6 - sum) / form.blocks.length));
  let y = y0 + 4 + gap * 0.6;
  form.blocks.forEach((b, i) => {
    const size = sizes[i], last = i === form.blocks.length - 1; if (last && b.type === 'signs') y = Math.max(y, end - 26);
    const side = 'beside' in b && b.beside ? p.beside(b.beside, R, y + 0.5) : null, W1 = room - (side?.w ?? 0);
    if (b.type === 'fields') b.rows.forEach((row, r) => {
      const ry = y + r * HEIGHT.fields, spans = row.reduce((s, f) => s + (f.span ?? 1), 0); let fx = M;
      row.forEach((f, k) => { const fw = (W1 * (f.span ?? 1)) / spans; p.label(f.label, fx, ry + 3.4, fw - 5); p.rule(fx, ry + 12.6, fx + fw - 4, ry + 12.6, 0.3, [0.6, 0.8], form.ink); p.typed(f.value, fx + 2, ry + 11.2, 6, fw - 9, 'left', r * 5 + k + i); fx += fw; });
    });
    if (b.type === 'grid') {
      const n = Math.max(b.ruled ?? 0, b.rows.length), rh = HEIGHT.grid, hh = rh + (two ? 3.5 : 0), wide = b.head.map((_, c) => (c === 0 || b.head.length === 2 ? 1.5 : 1)), all = wide.reduce((a, c) => a + c, 0); let cx = M;
      x.fillStyle = 'rgba(60,50,36,0.09)'; x.fillRect(p.px(M), p.px(y), p.px(room), p.px(hh)); p.frame(M, y, room, hh + n * rh, 0.4);
      for (let r = 0; r < n; r++) p.rule(M, y + hh + r * rh, R, y + hh + r * rh, r ? 0.18 : 0.35, [], form.ink);
      b.head.forEach((l, c) => { const cw = (room * wide[c]) / all, [a, s] = words(l, locale); if (c) p.rule(cx, y, cx, y + hh + n * rh, 0.2, [], form.ink); p.text(a, cx + cw / 2, y + (two ? 5.4 : 6), 3.5, { align: 'center', weight: 600, w: cw - 3 }); p.text(s, cx + cw / 2, y + 10.4, 3, { align: 'center', w: cw - 3 }); b.rows.forEach((row, r) => p.typed(row[c], c ? cx + cw / 2 : cx + 4, y + hh + r * rh + 7.3, 5.2, cw - 6, c ? 'center' : 'left', r * 4 + c)); cx += cw; });
    }
    if (b.type === 'para') { const t = para(b.text, W1, 4.6); t.a.forEach((l, k) => p.text(l, M, y + 4.4 + k * HEIGHT.para, 4.6, { w: W1 })); t.b.forEach((l, k) => p.text(l, M, y + 4.6 + t.a.length * HEIGHT.para + k * HEIGHT.para * 0.86, 3.95, { w: W1, alpha: 0.82 })); }
    if (b.type === 'cite') {
      const [a, s] = words(b.text, locale); p.text(a, w / 2, y + 5, b.name ? 4.6 : 5.6, { align: 'center', w: room }); p.text(s, w / 2, y + 10.6, 3.7, { align: 'center', w: room, alpha: 0.72 });
      if (b.name && b.after) { const o = two ? 8 : 0, [c, d] = words(b.after, locale); p.typed(b.name, w / 2, y + 17.5 + o, 10, room * 0.7, 'center', 3); p.rule(w / 2 - 48, y + 20 + o, w / 2 + 48, y + 20 + o, 0.28, [0.5, 0.9], form.ink); p.text(c, w / 2, y + 27 + o, 4.6, { align: 'center', w: room }); p.text(d, w / 2, y + 32.4 + o, 3.7, { align: 'center', w: room, alpha: 0.72 }); }
    }
    if (b.type === 'checks') b.items.forEach((l, k) => { const cx = M + (k * room) / b.items.length, [a, s] = words(l, locale); p.frame(cx, y + 1, 5.2, 5.2, 0.35); x.strokeStyle = TYPED; x.lineCap = 'round'; x.lineWidth = p.px(0.55); x.beginPath(); x.moveTo(p.px(cx + 1), p.px(y + 3.6)); x.lineTo(p.px(cx + 2.3), p.px(y + 5.4)); x.quadraticCurveTo(p.px(cx + 4), p.px(y + 1.6), p.px(cx + 6.8), p.px(y - 0.8 + 0.6 * k)); x.stroke(); p.text(a, cx + 8.5, y + 5, 3.7, { w: room / b.items.length - 10 }); p.text(s, cx + 8.5, y + 10, 3.2, { w: room / b.items.length - 10, alpha: 0.75 }); });
    if (b.type === 'index') b.items.forEach((l, k) => { const iy = y + k * 11.5, [a, s] = words(l, locale); p.text(String(k + 1), M + 4, iy + 6.4, 4.4, { face: SERIF, color: '#8c2f25', align: 'center' }); p.typed(a, M + 12, iy + 6.4, 5.2, 62, 'left', k); x.font = `500 ${p.px(5.2)}px ${SERIF}`; const from = M + 18 + x.measureText(a).width / mm; p.rule(Math.min(from, R - 60), iy + 6, R - (s ? 44 : 14), iy + 6, 0.3, [0.4, 1.3], form.ink); if (s) p.text(s, R, iy + 6.4, 4.2, { align: 'right', w: 42, alpha: 0.8 }); else p.text('✓', R - 4, iy + 6.4, 4.4, { align: 'right' }); });
    if (b.type === 'signs') b.items.forEach((l, k) => {
      const n = b.items.length, cw = room / n, cx = M + k * cw, sw = Math.min(cw - 8, 62), [a, s] = words(l, locale), path = signaturePath(k * 3 + form.id.length);
      if (k < n - 1 || n === 1) { x.strokeStyle = '#1d2c5e'; x.lineJoin = x.lineCap = 'round'; for (let q = 1; q < path.length; q++) { x.lineWidth = p.px(0.2 + 0.32 * path[q][2]); x.beginPath(); for (const e of [q - 1, q]) x.lineTo(p.px(cx + 4 + path[e][0] * sw * 0.72), p.px(y + 9 - path[e][1] * 8)); x.stroke(); } }
      p.rule(cx, y + 14, cx + sw, y + 14, 0.28, [], form.ink); p.text(a, cx, y + 18.4, 3.3, { w: sw }); p.text(s, cx, y + 22.6, 3, { w: sw, alpha: 0.78 });
    });
    if (b.type === 'tear') { x.fillStyle = 'rgba(40,28,14,0.75)'; for (let q = 0; q < w / 2.2; q++) { x.beginPath(); x.arc(p.px(q * 2.2 + 1), p.px(y + 2.5), p.px(0.5), 0, 6.2832); x.fill(); } }
    y += size + gap;
  });
  const [n1] = words(file.specimen, locale); p.text(n1, w / 2, h - (form.border ? 11.6 : 6.5), 2.6, { align: 'center', alpha: 0.6, w: room });
  return p;
};

export interface SheetMaps { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; width: number; height: number; stock: StockName }
const sheets = new Map<string, SheetMaps>();
const crease = (x: X, W: number, H: number, c: PaperForm['creases'], bump: boolean) => {
  const one = (at: number, across: boolean) => { for (const [o, col, w] of bump ? [[-3, 'rgba(255,255,255,0.35)', 5], [2, 'rgba(0,0,0,0.6)', 4]] as const : [[-1.5, 'rgba(255,248,226,0.4)', 2.4], [1.2, 'rgba(80,54,26,0.3)', 2]] as const) {
    x.strokeStyle = col; x.lineWidth = (w * W) / 1600; x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, j = ((noise(i / 5, at * 40, 9) - 0.5) * W) / 420 + (o * W) / 1600; if (across) x.lineTo(t * W, at * H + j); else x.lineTo(at * W + j, t * H); } x.stroke();
  } };
  c.h.forEach((q) => one(q, true)); c.v.forEach((q) => one(q, false));
};

/** Colour and relief of one printed sheet. `carbon` gives the blue duplicate that lay under the top copy. */
export const formSheet = (form: PaperForm, locale: PaperLocale, o: { carbon?: boolean; px?: number; /** Office name and small words; the example's when left out. */ file?: PaperFormsFile } = {}): SheetMaps => {
  const { carbon = false, px = 2048, file = PAPER } = o, key = [fileKey(file), form.id, locale, carbon, px].join(); let s = sheets.get(key); if (s) return s;
  const [w, h] = form.size, W = px, H = Math.round((px * h) / w), seed = 3 + form.id.length + form.id.charCodeAt(0) % 17, stock = carbon ? 'carbon' : form.stock, [c, x] = canvas(W, H);
  paintStock(x, W, H, stock, seed, form.wear); fibres(x, W, H, 2600, seed, 'rgba(96,66,34,0.2)', 'rgba(255,250,232,0.32)', W / 190);
  drawForm(x, W, H, carbon ? { ...form, stock: 'carbon', ink: '#1b2850' } : { ...form, ink: deeper(form.ink) }, locale, file);
  if (carbon) { x.globalAlpha = 0.28; paintStock(x, W, H, stock, seed + 2, form.wear); x.globalAlpha = 1; }
  crease(x, W, H, form.creases, false);
  if (form.wear > 0.52) coffeeRing(x, W * (form.stamp.at[0] > 0.6 ? -0.055 : 1.055), H * (0.64 + 0.06 * rnd(seed, 31)), W * 0.14, seed, form.wear); // Mostly off the sheet, on the side away from the stamp, so it stays in the margin.
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(28,34,78,${0.25 + 0.4 * rnd(i, seed)})`; x.beginPath(); x.arc(rnd(i, seed + 40) * W, rnd(i, seed + 41) * H, W * (0.0004 + 0.0016 * rnd(i, seed + 42) ** 3), 0, 6.2832); x.fill(); }
  // Relief: pulp, folds, and the dry seal pressed into the sheet.
  const [d, b] = canvas(W / 2, H / 2), w2 = W / 2, h2 = H / 2; b.fillStyle = '#808080'; b.fillRect(0, 0, w2, h2);
  fibres(b, w2, h2, 5200, seed + 1, 'rgba(40,40,40,0.35)', 'rgba(230,230,230,0.35)', w2 / 210); crease(b, w2, h2, form.creases, true);
  if (form.border && !carbon) { const ex = w2 * 0.17, ey = h2 * 0.8, er = (w2 / form.size[0]) * 0.0155, lw = er * 0.05; b.fillStyle = 'rgba(150,150,150,0.5)'; b.beginPath(); b.arc(ex, ey, er * 1.04, 0, 6.2832); b.fill(); b.strokeStyle = 'rgba(0,0,0,0.8)'; drawSeal(b, form.seal, ex + lw * 0.8, ey + lw * 0.8, er, lw); b.strokeStyle = '#ffffff'; drawSeal(b, form.seal, ex, ey, er, lw); }
  s = { map: texture(c), bump: texture(d, false), width: w, height: h, stock }; sheets.set(key, s); return s;
};

/** Empty sheet of the same paper, for piles, backs and envelopes. */
export const blankSheet = (stock: StockName, size: [number, number], seed = 1, ruled = false): SheetMaps => {
  const key = ['blank', stock, ...size, seed, ruled].join(); let s = sheets.get(key); if (s) return s;
  const W = 1024, H = Math.round((W * size[1]) / size[0]), [c, x] = canvas(W, H), [d, b] = canvas(W / 2, H / 2); paintStock(x, W, H, stock, seed, 0.7); fibres(x, W, H, 1300, seed, 'rgba(96,66,34,0.2)', 'rgba(255,250,232,0.3)', W / 150);
  if (ruled) for (let y = H * 0.08; y < H * 0.96; y += (W * 0.008) / size[0]) { x.fillStyle = 'rgba(70,104,130,0.38)'; x.fillRect(0, y, W, 1.6); }
  b.fillStyle = '#808080'; b.fillRect(0, 0, W, H); fibres(b, W / 2, H / 2, 2600, seed, 'rgba(40,40,40,0.35)', 'rgba(230,230,230,0.35)', W / 380);
  s = { map: texture(c), bump: texture(d, false), width: size[0], height: size[1], stock }; sheets.set(key, s); return s;
};

/** Khaki docket board: pulp card, rubbed corners, pasted label, file number, pencil note and a tired stamp. */
export const docketTexture = (form: PaperForm, locale: PaperLocale, size: [number, number], printed = true, file: PaperFormsFile = PAPER): THREE.CanvasTexture => {
  const key = ['docket', fileKey(file), form.id, locale, ...size, printed].join(), hit = sheets.get(key); if (hit) return hit.map;
  const [w, h] = [size[0] * 1000, size[1] * 1000], W = 1600, H = Math.round((W * h) / w), mm = W / w, [c, x] = canvas(W, H), n = canvas(320, Math.round((320 * h) / w)), im = n[1].createImageData(n[0].width, n[0].height), a = rgb('#a67c48'), b = rgb('#694624');
  for (let j = 0; j < n[0].height; j++) for (let i = 0; i < 320; i++) { const f = fbm(i / 40, j / 40, 5), near = Math.min(i, 320 - i, j, n[0].height - j) / 320, rub = 1 - step(0, 0.02 + 0.03 * f, near), t = 0.22 + 0.3 * step(0.3, 0.85, f), o = (j * 320 + i) * 4; for (let e = 0; e < 3; e++) im.data[o + e] = Math.min(255, mix(a[e], b[e], t) * (1 + 0.42 * rub)); im.data[o + 3] = 255; }
  n[1].putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(n[0], 0, 0, W, H); fibres(x, W, H, 5200, 8, 'rgba(58,36,14,0.3)', 'rgba(232,200,146,0.24)', W / 170);
  if (printed) {
    const p = new Page(x, mm, { ...form, ink: '#2e2317', stock: 'buff' }, locale, w, h, 0, file), lw = Math.min(w * 0.72, 150), lx = (w - lw) / 2, ly = h * 0.13, [ta, tb] = words(form.title, locale), [fa, fb] = words(file.words.file, locale);
    x.save(); x.translate(p.px(w / 2), p.px(ly + 24)); x.rotate(-0.012); x.translate(-p.px(w / 2), -p.px(ly + 24)); x.shadowColor = 'rgba(30,16,4,0.5)'; x.shadowBlur = p.px(1.6); x.shadowOffsetY = p.px(0.5); x.fillStyle = '#ddcfa9'; x.fillRect(p.px(lx), p.px(ly), p.px(lw), p.px(50)); x.shadowColor = 'transparent';
    p.frame(lx + 2.5, ly + 2.5, lw - 5, 45, 0.5); p.frame(lx + 3.8, ly + 3.8, lw - 7.6, 42.4, 0.18);
    p.text(words(file.office, locale)[0], w / 2, ly + 11, 4, { align: 'center', w: lw - 14, weight: 600 }); p.text(ta, w / 2, ly + 22.5, 9, { align: 'center', w: lw - 14, weight: 700, face: SERIF }); p.text(tb, w / 2, ly + 30.5, 5.4, { align: 'center', w: lw - 14, weight: 600, face: SERIF });
    p.rule(lx + 10, ly + 41.5, lx + lw - 10, ly + 41.5, 0.25, [0.5, 0.9]); p.text(fb ? `${fa} · ${fb}` : fa, lx + 10, ly + 40, 3.4); p.typed(form.serial, w / 2 + 12, ly + 40.2, 5.4, 60, 'center'); x.restore();
    x.save(); x.translate(p.px(w * 0.27), p.px(h * 0.76)); x.rotate(0.2); x.strokeStyle = '#4a2a5e'; x.globalAlpha = 0.34; drawSeal(x, form.seal, 0, 0, p.px(17), p.px(0.7)); x.restore();
    x.strokeStyle = 'rgba(58,56,54,0.6)'; x.lineWidth = p.px(0.4); x.lineCap = 'round'; signaturePath(4, 60).forEach((q, i, all) => { if (!i) return; x.beginPath(); for (const e of [all[i - 1], q]) x.lineTo(p.px(w * 0.6 + e[0] * 44), p.px(h * 0.84 - e[1] * 9)); x.stroke(); }); p.rule(w * 0.6, h * 0.875, w * 0.6 + 40, h * 0.872, 0.35, [], 'rgba(58,56,54,0.5)');
  }
  const t = texture(c); sheets.set(key, { map: t, bump: t, width: size[0], height: size[1], stock: 'buff' }); return t;
};

/** What the rubber die leaves behind: white where there is ink, thin where the rubber did not touch. */
export const stampMask = (form: PaperForm, locale: PaperLocale, file: PaperFormsFile = PAPER): THREE.CanvasTexture => {
  const key = ['stamp', fileKey(file), form.id, locale].join(), hit = sheets.get(key); if (hit) return hit.map;
  const N = 1024, [c, x] = canvas(N, N), r = N * 0.47, m = N / 2, [a, b] = words(form.legend, locale); x.fillStyle = x.strokeStyle = '#fff';
  drawSeal(x, form.seal, m, m, r, N * 0.009);
  // The words sit in a clear band across the middle, in one straight line, so joined letters stay whole.
  const bh = r * (b ? 0.56 : 0.42), bw = r * 2.02; x.globalCompositeOperation = 'destination-out'; x.fillRect(m - bw / 2, m - bh / 2 - N * 0.012, bw, bh + N * 0.024); x.globalCompositeOperation = 'source-over';
  x.lineWidth = N * 0.012; x.strokeRect(m - bw / 2 + 8, m - bh / 2, bw - 16, bh); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  fit(x, a, (p) => `700 ${p}px ${SERIF}`, bh * (b ? 0.5 : 0.62), bw * 0.88); x.fillText(a, m, m + (b ? -bh * 0.02 : bh * 0.21)); if (b) { fit(x, b, (p) => `700 ${p}px ${SERIF}`, bh * 0.34, bw * 0.86); x.fillText(b, m, m + bh * 0.36); }
  const im = x.getImageData(0, 0, N, N), d = im.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4 + 3; if (!d[o]) continue; const big = fbm(i / 150, j / 150, 21), fine = noise(i / 3.2, j / 3.2, 5), tilt = 0.12 * ((i + j) / N - 1); d[o] *= Math.min(1, 0.5 + 0.7 * big + tilt) * (fine > 0.8 - 0.25 * step(0.35, 0.65, 1 - big) ? 0.35 : 1); }
  x.putImageData(im, 0, 0); const t = texture(c); sheets.set(key, { map: t, bump: t, width: 1, height: 1, stock: 'cream' }); return t;
};

/** Invented perforated duty sticker: pattern and words, no value, no country. */
export const stickerTexture = (locale: PaperLocale, size = 512, file: PaperFormsFile = PAPER): THREE.CanvasTexture => {
  const key = `sticker,${fileKey(file)},${locale}`, hit = sheets.get(key); if (hit) return hit.map;
  const W = size, H = Math.round(size * 1.3), [c, x] = canvas(W, H), [a, b] = words(file.words.duty, locale), tooth = W / 14; x.fillStyle = '#e7dcc0'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#7c3a34'; x.fillRect(W * 0.1, H * 0.08, W * 0.8, H * 0.84); x.strokeStyle = '#e9dcc0'; x.lineWidth = W * 0.007; x.strokeRect(W * 0.135, H * 0.107, W * 0.73, H * 0.786);
  x.save(); x.beginPath(); x.rect(W * 0.15, H * 0.12, W * 0.7, H * 0.55); x.clip(); x.globalAlpha = 0.55; x.lineWidth = W * 0.0035; for (let k = 0; k < 26; k++) { x.beginPath(); for (let i = 0; i <= 60; i++) { const an = (i / 60) * 6.2832; x.lineTo(W / 2 + Math.cos(an) * W * (0.05 + k * 0.016) * (1 + 0.16 * Math.sin(an * 8 + k * 0.25)), H * 0.39 + Math.sin(an) * W * (0.05 + k * 0.016) * (1 + 0.16 * Math.sin(an * 8 + k * 0.25))); } x.stroke(); } x.restore();
  x.fillStyle = '#7c3a34'; x.beginPath(); x.arc(W / 2, H * 0.39, W * 0.17, 0, 6.2832); x.fill(); x.strokeStyle = '#e9dcc0'; drawSeal(x, 'diamond', W / 2, H * 0.39, W * 0.15, W * 0.006);
  x.fillStyle = '#f0e4c8'; x.textAlign = 'center'; fit(x, a, (p) => `700 ${p}px ${SERIF}`, H * 0.085, W * 0.66); x.fillText(a, W / 2, H * (b ? 0.755 : 0.79)); if (b) { fit(x, b, (p) => `600 ${p}px ${SERIF}`, H * 0.06, W * 0.62); x.fillText(b, W / 2, H * 0.845); }
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i <= 14; i++) for (const y of [0, H]) { x.beginPath(); x.arc(i * tooth, y, tooth * 0.3, 0, 6.2832); x.fill(); } for (let i = 0; i <= Math.round(H / tooth); i++) for (const q of [0, W]) { x.beginPath(); x.arc(q, (i * H) / Math.round(H / tooth), tooth * 0.3, 0, 6.2832); x.fill(); }
  const t = texture(c); sheets.set(key, { map: t, bump: t, width: 0.024, height: 0.031, stock: 'cream' }); return t;
};
