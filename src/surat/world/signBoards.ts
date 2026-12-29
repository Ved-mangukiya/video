import { createContext, useContext } from 'react';
import type { SignboardEntry } from '../../types';
import type { RoadDirectionalSignConfig } from './localizedSignage';
import { ROAD_SIGN_PRIMARY, SIGNS, type SignId, type SignPlateConfig } from './localizedSignage';
import type { SignOverrides } from './signSheet';

/** Boards from the film's config, by the ids in `localizedSignage.ts`. Whatever is not named there keeps its invented words. */
export const SignBoards = createContext<SignOverrides>({});
export const useSign = (id: SignId): SignPlateConfig => useContext(SignBoards)[id] ?? SIGNS[id];

const ROAD = ROAD_SIGN_PRIMARY.id, isSlot = (id: string): boolean => id in SIGNS || id === ROAD;
const words = (t: SignboardEntry['text'] | undefined, was?: SignPlateConfig['primary']): SignPlateConfig['primary'] | undefined => {
  if (t === undefined) return was;
  if (typeof t === 'string') return { en: t, hi: t, subScript: 'gu' };
  return { en: t.en ?? t.hi ?? '', hi: t.hi ?? t.gu ?? '', ...(t.gu ? { gu: t.gu } : {}), subScript: 'gu' };
};
const plate = (id: string, e: SignboardEntry): SignPlateConfig => {
  const was: SignPlateConfig | undefined = SIGNS[id as SignId], ink = e.fgColorHex;
  // The small line keeps its own colour only while the board keeps its background.
  return { id, bgHex: e.bgColorHex ?? was?.bgHex ?? ROAD_SIGN_PRIMARY.bgHex, textHex: ink ?? was?.textHex ?? '#e9e5d8', accentHex: ink ?? was?.accentHex, weathering: was?.weathering ?? 0.2, primary: words(e.text)!, secondary: words(e.subtext) };
};

/** `branding.signboards` of a config, with one stage's own choices on top. Throws when a board does not exist. */
export const boardsFromConfig = (entries: Record<string, SignboardEntry>, overrides: Record<string, string> = {}): SignOverrides => {
  const out: SignOverrides = {};
  const put = (slot: string, key: string, where: string) => {
    if (!isSlot(slot)) throw new Error(`${where}: there is no board called "${slot}". Choose one of: ${[...Object.keys(SIGNS), ROAD].join(', ')}.`);
    out[slot] = plate(slot, entries[key]);
  };
  for (const [key, e] of Object.entries(entries)) put(e.slotId || key, key, `branding.signboards.${key}.slotId`);
  for (const [slot, key] of Object.entries(overrides)) if (entries[key]) put(slot, key, 'signboardOverrides');
  return out;
};

/** The road sign has three lines; a config fills the first two. */
export const useRoadSign = (own?: RoadDirectionalSignConfig): RoadDirectionalSignConfig | undefined => {
  const s = useContext(SignBoards)[ROAD];
  return s ? { ...ROAD_SIGN_PRIMARY, ...own, bgHex: s.bgHex, topLine: s.primary, midLine: s.secondary ?? ROAD_SIGN_PRIMARY.midLine } : own;
};
