import React, { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { parseVoiceLine } from '../../libraries/audio/voiceTags';
import { DEFAULT_COLORS, DEFAULT_FONTS, DEFAULT_SAFE_AREA, FRAME_SIZE } from '../config/defaults';
import type { BrandColors, CaptionLine, FontSlots, SafeAreaMargins, VideoOrientation } from '../types';
import { fontStack, useStudioFonts } from '../utils/loadFonts';

interface SubtitleOverlayProps {
  captions: CaptionLine[];
  orientation: VideoOrientation;
  /** Colour of the word being spoken. */
  accentColor: string;
  safeArea?: SafeAreaMargins;
  colors?: BrandColors;
  fonts?: FontSlots;
}

/** Burned-in captions. Voice directions in [brackets] never reach the screen; the word being spoken is lit. */
export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({ captions, orientation, accentColor, safeArea, colors = DEFAULT_COLORS, fonts = DEFAULT_FONTS }) => {
  const t = useCurrentFrame() / useVideoConfig().fps, ready = useStudioFonts(fonts);
  const active = captions.find((c) => t >= c.startSec && t < c.endSec);
  const line = useMemo(() => {
    const words = active ? parseVoiceLine(active.raw).cleanText.split(/\s+/).filter(Boolean) : [];
    // Long words take longer to say. Every word gets a short lead of its own.
    const ends: number[] = []; let sum = 0;
    for (const w of words) ends.push((sum += [...w].length + 2));
    return { words, ends: ends.map((e) => e / sum), long: words.join(' ').length > 90 };
  }, [active]);
  if (!active || !ready || !line.words.length) return null;

  const progress = (t - active.startSec) / Math.max(0.2, active.endSec - active.startSec), now = line.ends.findIndex((e) => progress < e);
  const portrait = orientation === 'portrait', safe = safeArea ?? DEFAULT_SAFE_AREA[orientation], indic = /[\u0900-\u0AFF]/.test(active.raw);
  const size = (portrait ? 42 : 36) * (line.long ? 0.88 : 1), room = Math.min(portrait ? FRAME_SIZE.portrait.width - safe.leftPx - safe.rightPx : 1240, 1240) - 48;
  // Roughly how wide the text is, so the backing can fit the evened-out lines. Marks take no width of their own.
  const width = line.words.join(' ').replace(/\p{M}/gu, '').length * size * (indic ? 0.64 : 0.6), rows = Math.ceil(width / room), box = rows > 1 ? Math.min(room, (width / rows) * 1.12) + 48 : undefined;
  return (
    <div style={{ position: 'absolute', zIndex: 36, bottom: safe.bottomPx, left: safe.leftPx, right: safe.rightPx, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ boxSizing: 'border-box', maxWidth: box ?? '100%', padding: portrait ? '14px 24px 16px' : '10px 24px 12px', borderRadius: 6, background: colors.captionBg, color: colors.textPrimary, fontFamily: fontStack(fonts, 'body'), fontSize: size, fontWeight: 600, lineHeight: indic ? 1.5 : 1.34, textAlign: 'center', textWrap: 'balance' }}>
        {/* Plain inline words with real spaces: the line breaks and joins letters as it would in running text. */}
        {line.words.map((word, i) => <React.Fragment key={i}>{i > 0 && ' '}<span style={{ whiteSpace: 'nowrap', color: i === now ? accentColor : undefined, opacity: i > now && now >= 0 ? 0.66 : 1 }}>{word}</span></React.Fragment>)}
      </div>
    </div>
  );
};
