import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import { useEffect, useState } from 'react';
import { DEFAULT_FONTS } from '../config/defaults';
import type { FontAssetSpec, FontSlot, FontSlots } from '../types';

export const ALL_FONT_SLOTS: readonly FontSlot[] = ['body', 'serifForm', 'signageModern', 'signageCivic', 'displayRetro'];
/** What the text over the picture uses. */
export const OVERLAY_SLOTS: readonly FontSlot[] = ['body', 'serifForm'];

const FORMAT = { ttf: 'truetype', otf: 'opentype', woff2: 'woff2' } as const;
const loads = new Map<string, Promise<void>>();

const loadFace = (family: string, w: FontAssetSpec['weights'][number]) => {
  const key = `${family}|${w.weight}|${w.path}`;
  let job = loads.get(key);
  if (!job) loads.set(key, (job = (async () => {
    const face = new FontFace(family, `url("${staticFile(w.path)}") format("${FORMAT[w.format]}")`, { weight: String(w.weight) });
    document.fonts.add(await face.load());
    if (face.status !== 'loaded') throw new Error(`Font ${w.path} did not load (${face.status}).`);
  })()));
  return job;
};

const specsFor = (fonts: FontSlots, slots: readonly FontSlot[]) => {
  const all = [fonts.latin, fonts.devanagari, fonts.gujarati, ...fonts.extra], names = new Set(slots.flatMap((s) => fonts[s]));
  // The body families stand behind every other slot, so no script is ever left without letters.
  for (const f of fonts.body) names.add(f);
  return all.filter((f) => names.has(f.family));
};

/** Loads the files behind the given slots. Also the way to wait for them before drawing text on a canvas. */
export const loadStudioFonts = async (fonts: FontSlots = DEFAULT_FONTS, slots: readonly FontSlot[] = ALL_FONT_SLOTS) => {
  await Promise.all(specsFor(fonts, slots).flatMap((f) => f.weights.map((w) => loadFace(f.family, w))));
  await document.fonts.ready;
};

/** CSS font-family for a slot. */
export const fontStack = (fonts: FontSlots, slot: FontSlot) => [...new Set([...fonts[slot], ...fonts.body])].map((f) => `"${f}"`).join(', ') + ', sans-serif';

/** True once the fonts are in. Holds the frame until then; a font that cannot be read stops the render. */
export const useStudioFonts = (fonts: FontSlots = DEFAULT_FONTS, slots: readonly FontSlot[] = OVERLAY_SLOTS): boolean => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('loading-bundled-fonts'));
  useEffect(() => {
    let live = true;
    loadStudioFonts(fonts, slots).then(() => { if (live) setReady(true); }, (e: unknown) => cancelRender(e));
    return () => { live = false; continueRender(handle); };
    // The fonts of a film do not change while it plays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready) continueRender(handle); }, [ready, handle]);
  return ready;
};
