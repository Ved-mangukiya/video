import React from 'react';
import { Img, staticFile } from 'remotion';

/** A picture from public/, or a data: link for placeholders drawn in code. */
export const assetSrc = (path: string) => (path.startsWith('data:') ? path : staticFile(path));

/** Largest box per logo shape, for a header line of height 1. A tall logo may be taller than the line, a wide one flatter. */
const BOX = { auto: [3.4, 1], square: [1, 1], wide: [3.6, 1], tall: [0.7, 1.45] } as const;

/** The logo at its own proportions, or the short text that stands in for it, or nothing. */
export const BrandLogo: React.FC<{ image: string; text: string; hint?: keyof typeof BOX; backing?: string; height: number; color: string; font: string }> = ({ image, text, hint = 'auto', backing, height, color, font }) => {
  const [w, h] = BOX[hint];
  if (image) {
    const pad = backing ? Math.round(height * 0.12) : 0;
    return <Img src={assetSrc(image)} style={{ flex: 'none', boxSizing: 'border-box', maxWidth: height * w, maxHeight: height * h, width: 'auto', height: 'auto', objectFit: 'contain', background: backing || undefined, padding: pad, borderRadius: backing ? 6 : 0 }} />;
  }
  return text ? <div style={{ flex: 'none', fontFamily: font, fontWeight: 700, fontSize: height * 0.62, lineHeight: 1.1, color }}>{text}</div> : null;
};
