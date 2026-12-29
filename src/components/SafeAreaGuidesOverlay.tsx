import React from 'react';
import { AbsoluteFill } from 'remotion';
import { DEFAULT_FONTS, FRAME_SIZE } from '../config/defaults';
import type { SafeAreaMargins, VideoOrientation } from '../types';
import { fontStack, useStudioFonts } from '../utils/loadFonts';

const EDGE = '#22D3EE', FONT = fontStack(DEFAULT_FONTS, 'body');
const hatch = (rgb: string) => `repeating-linear-gradient(45deg, rgba(${rgb}, 0.34) 0 10px, rgba(${rgb}, 0.14) 10px 20px)`;

/** For checking only: which parts of the frame an app covers with its own buttons. Never in a delivered film. */
export const SafeAreaGuidesOverlay: React.FC<{ safeArea: SafeAreaMargins; orientation: VideoOrientation }> = ({ safeArea: s, orientation }) => {
  const { width, height } = FRAME_SIZE[orientation], ready = useStudioFonts();
  const x0 = s.leftPx, x1 = width - s.rightPx, y0 = s.topPx, y1 = height - s.bottomPx, w = x1 - x0, h = y1 - y0;
  if (!ready) return null;
  const band = (left: number, top: number, bw: number, bh: number, rgb: string) => <div style={{ position: 'absolute', left, top, width: bw, height: bh, background: hatch(rgb) }} />;
  const tag = (left: number, top: number, text: string, shift = '0, 0') => <div style={{ position: 'absolute', left, top, transform: `translate(${shift})`, whiteSpace: 'nowrap', padding: '3px 9px', background: '#06222B', color: EDGE, font: `600 20px ${FONT}`, fontVariantNumeric: 'tabular-nums' }}>{text}</div>;
  const line = (style: React.CSSProperties) => <div style={{ position: 'absolute', background: 'rgba(255, 255, 255, 0.45)', ...style }} />;
  return (
    <AbsoluteFill style={{ zIndex: 90, pointerEvents: 'none' }}>
      {/* Red: covered by the app's text. Amber: covered by its buttons, or lost at the edge. */}
      {band(0, 0, width, y0, '239, 68, 68')}
      {band(0, y1, width, s.bottomPx, '239, 68, 68')}
      {band(0, y0, x0, h, '245, 158, 11')}
      {band(x1, y0, s.rightPx, h, '245, 158, 11')}
      {[1, 2].map((i) => <React.Fragment key={i}>{line({ left: x0 + (w * i) / 3, top: y0, width: 1, height: h })}{line({ left: x0, top: y0 + (h * i) / 3, width: w, height: 1 })}</React.Fragment>)}
      <div style={{ position: 'absolute', boxSizing: 'border-box', left: x0, top: y0, width: w, height: h, border: `2px dashed ${EDGE}` }} />
      {tag(x0, y0, `${x0}, ${y0}`, '0, -100%')}
      {tag(x1, y0, `${x1}, ${y0}`, '-100%, -100%')}
      {tag(x0, y1, `${x0}, ${y1}`)}
      {tag(x1, y1, `${x1}, ${y1}`, '-100%, 0')}
      {tag((x0 + x1) / 2, y1, `safe ${w} x ${h}`, '-50%, 0')}
    </AbsoluteFill>
  );
};
