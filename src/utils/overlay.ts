import { createElement, type ReactNode } from 'react';
import { Easing, interpolate, useVideoConfig } from 'remotion';
import { localize } from '../config/localize';
import type { LocalizedString, StudioConfig, VideoLocale, VideoOrientation } from '../types';
import { fontStack, useStudioFonts } from './loadFonts';

/** Letters over a moving picture: a tight edge for bright spots and a soft one for the ground behind. */
export const FILM_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.6), 0 3px 22px rgba(0, 0, 0, 0.5)';
export const settle = Easing.bezier(0.16, 1, 0.3, 1);
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
/** 0 to 1 between two frames, fast at first and soft at the end. */
export const rise = (frame: number, from: number, to: number) => interpolate(frame, [from, Math.max(from + 1, to)], [0, 1], { ...clamp, easing: settle });


/** Everything a text overlay needs: words for this film, room, typefaces, and whether those are loaded. */
export const useOverlay = (config: StudioConfig, orientation: VideoOrientation, locale?: VideoLocale) => {
  const { branding: b, safeArea } = config, props = useVideoConfig().props as { locale?: VideoLocale } | undefined;
  const film = locale ?? props?.locale ?? 'hi', ready = useStudioFonts(b.fonts), indic = film !== 'en';
  return {
    ready, locale: film, portrait: orientation === 'portrait', safe: safeArea[orientation], colors: b.colors,
    t: (text: LocalizedString | undefined) => localize(text, film),
    serif: fontStack(b.fonts, 'serifForm'), sans: fontStack(b.fonts, 'body'),
    /** Marks above and below the line need more room in Hindi and Gujarati. */
    leading: (latin: number) => (indic ? Math.max(1.45, latin) : latin),
  };
};

/** Type size for a headline: full size up to `room` letters, then smaller so it stays within a few lines. */
export const fitSize = (text: string, size: number, room: number, least = 0.58) => Math.round(size * Math.max(least, Math.min(1, Math.sqrt(room / Math.max(1, text.length)))));

/** Keeps hyphenated words such as कौन-सा on one line in large type. */
export const whole = (text: string): ReactNode[] => text.split(/([^\s-]+(?:-[^\s-]+)+)/).map((part, i) => (i % 2 ? createElement('span', { key: i, style: { whiteSpace: 'nowrap' } }, part) : part));
