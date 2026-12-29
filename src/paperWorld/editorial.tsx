import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { cell } from '../world/noise';
import { words, type L10n, type PaperLocale } from './forms';
import { SERIF } from './paperStock';
import { clamp, easeOut, smooth, span, type V3 } from './motion';

/** Where a point of the scene lands on the picture, 0..1 from the top left. */
export const screenPoint = (p: V3, eye: V3, at: V3, fov: number, aspect: number): [number, number] => {
  const c = new THREE.PerspectiveCamera(fov, aspect, 0.01, 50); c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld(); const v = new THREE.Vector3(...p).project(c); return [(v.x + 1) / 2, (1 - v.y) / 2];
};
export interface Pointer { /** On the paper, 0..1 of the picture. */ from: [number, number]; /** Where the words start. */ to: [number, number]; label: L10n; note?: L10n; /** Seconds before it draws itself. */ delay?: number }
/** Hairlines from form fields to short labels. Ink on the picture: no boxes, no panels. */
export const HairlinePointers: React.FC<{ items: Pointer[]; locale: PaperLocale; time: number; color?: string; shade?: string }> = ({ items, locale, time, color = '#f3ead2', shade = 'rgba(46,28,14,0.72)' }) => {
  const { width: W, height: H } = useVideoConfig(), u = Math.min(W, H) / 1080;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        {items.map(({ from, to, delay = 0 }, i) => {
          const t = time - delay, a = [from[0] * W, from[1] * H], b = [to[0] * W, to[1] * H], right = b[0] > a[0], bend = [a[0] + (right ? 1 : -1) * Math.min(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0]) * 0.8), b[1]], l1 = Math.hypot(bend[0] - a[0], bend[1] - a[1]), l2 = Math.abs(b[0] - bend[0]), draw = smooth(span(t, 0.12, 0.75)) * (l1 + l2), r = 5.5 * u * easeOut(span(t, 0, 0.25));
          // A dark line under the light one keeps it readable on pale paper as well as on dark wood.
          return <g key={i} fill="none">{([[shade, 4.4], [color, 1.8]] as const).map(([ink, w]) => <g key={ink} stroke={ink} strokeWidth={w * u}><circle cx={a[0]} cy={a[1]} r={r} /><circle cx={a[0]} cy={a[1]} r={r * 0.24} fill={ink} /><path d={`M${a[0]} ${a[1]}L${bend[0]} ${bend[1]}L${b[0]} ${b[1]}`} strokeDasharray={`${Math.max(0, draw - r)} ${l1 + l2 + 10}`} strokeDashoffset={-r} /></g>)}</g>;
        })}
      </svg>
      {items.map(({ from, to, label, note, delay = 0 }, i) => {
        const right = to[0] > from[0], k = smooth(span(time - delay, 0.6, 1.05)), [a, b] = words(label, locale), n = note && words(note, locale)[0];
        return (
          <div key={i} style={{ position: 'absolute', left: right ? to[0] * W + 12 * u : undefined, right: right ? undefined : (1 - to[0]) * W + 12 * u, top: to[1] * H, transform: `translateY(-0.72em) translateX(${(1 - k) * (right ? -14 : 14) * u}px)`, opacity: k, textAlign: right ? 'left' : 'right', color, fontFamily: SERIF, fontSize: 34 * u, lineHeight: 1.25, fontWeight: 600, textShadow: '0 1px 10px rgba(20,12,4,0.55)' }}>
            {a}{b && <div style={{ fontSize: 26 * u, fontWeight: 400 }}>{b}</div>}{n && <div style={{ fontSize: 22 * u, fontWeight: 400, opacity: 0.8 }}>{n}</div>}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Shows its content through an opening with cut corners. `open` 0 a slit down the middle .. 1 the whole picture. */
export const ChamferCut: React.FC<{ open: number; cut?: number; children: React.ReactNode }> = ({ open, cut = 0.06, children }) => {
  const { width: W, height: H } = useVideoConfig(), k = clamp(open), c = cut * Math.min(W, H) * (1 - span(k, 0.8, 1)), x = ((1 - k) * W) / 2, y = 0.12 * H * (1 - k), r = W - x, b = H - y, q = Math.min(c, (r - x) / 2);
  // A thin card edge and a soft shadow, so the opening reads as a mounted picture and not as a hole in the video.
  const edge = k > 0.995 ? undefined : `drop-shadow(0 0 ${W / 960}px #e9dcbb) drop-shadow(0 ${H / 120}px ${H / 60}px rgba(16,8,2,0.6))`;
  return <AbsoluteFill style={{ filter: edge }}><AbsoluteFill style={{ clipPath: `polygon(${x + q}px ${y}px, ${r - q}px ${y}px, ${r}px ${y + q}px, ${r}px ${b - q}px, ${r - q}px ${b}px, ${x + q}px ${b}px, ${x}px ${b - q}px, ${x}px ${y + q}px)` }}>{children}</AbsoluteFill></AbsoluteFill>;
};

let grain: string | null = null;
const grainTile = () => { if (grain) return grain; const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 256; const im = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = 255 * (0.62 * cell(i & 255, i >> 8, 3) + 0.38 * cell((i >> 1) & 127, i >> 9, 6)); im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0); grain = c.toDataURL(); return grain; };
/** Paper and film grain. Moves to a new place every second frame, in the same order on every machine. */
export const PaperGrain: React.FC<{ strength?: number }> = ({ strength = 0.1 }) => { const f = Math.floor(useCurrentFrame() / 2); return <AbsoluteFill style={{ pointerEvents: 'none', opacity: strength, mixBlendMode: 'overlay', backgroundImage: `url(${grainTile()})`, backgroundPosition: `${Math.floor(cell(f & 255, 1, 2) * 256)}px ${Math.floor(cell(f & 255, 2, 2) * 256)}px` }} />; };
/** One hard-edged cone of light from a corner; everything outside it falls off. */
export const LightConeShade: React.FC<{ from?: [number, number]; angle?: number; spread?: number; strength?: number }> = ({ from = [0.02, -0.12], angle = 128, spread = 46, strength = 0.42 }) => {
  const x = `${from[0] * 100}%`, y = `${from[1] * 100}%`, d = `rgba(16,9,4,${strength})`;
  return <AbsoluteFill style={{ pointerEvents: 'none', background: `conic-gradient(from ${angle - spread}deg at ${x} ${y}, ${d} 0deg, rgba(16,9,4,0) 24deg, rgba(16,9,4,0) ${spread * 2 - 20}deg, ${d} ${spread * 2}deg, ${d} 360deg)` }} />;
};
