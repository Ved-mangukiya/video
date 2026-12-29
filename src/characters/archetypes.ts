import type { Outfit } from '../humans/Human';
import type { CastName } from '../humans/humanMesh';
import { hash } from '../humans/pose';
import { WARDROBE } from '../humans/wardrobe';

/** A person of the film: a MakeHuman body with its own proportions, dressed. Every one goes through the same builder. */
export interface Role { who: CastName; outfit: Outfit; stoop: number; scale?: number }

/** Continuity: Arjun keeps one face from infancy to 76; only MakeHuman's age shapes change. */
export const ARJUN: Record<'infancy' | 'early-childhood' | 'school-years' | 'adolescence' | 'young-adulthood' | 'family-life' | 'old-age', Role> = {
  infancy: { who: 'arjun_infant', outfit: WARDROBE.arjunInfant, stoop: 0.03 },
  'early-childhood': { who: 'arjun_child', outfit: WARDROBE.arjunChild, stoop: 0 },
  'school-years': { who: 'arjun_school', outfit: WARDROBE.arjunSchool, stoop: 0 },
  adolescence: { who: 'arjun_teen', outfit: WARDROBE.arjunTeen, stoop: 0.05 },
  'young-adulthood': { who: 'arjun_young', outfit: WARDROBE.arjunYoung, stoop: 0 },
  'family-life': { who: 'arjun_family', outfit: WARDROBE.arjunFamily, stoop: 0.02 },
  'old-age': { who: 'arjun_old', outfit: WARDROBE.arjunOld, stoop: 0.2 },
};

export type Archetype = 'Mother' | 'Father' | 'Nurse' | 'Doctor' | 'Youth' | 'Senior';
export const ARCHETYPES: Record<Archetype, Role> = {
  Mother: { who: 'mother', outfit: WARDROBE.mother, stoop: 0 },
  Father: { who: 'father', outfit: WARDROBE.father, stoop: 0.03 },
  Nurse: { who: 'nurse', outfit: WARDROBE.nurse, stoop: 0 },
  Doctor: { who: 'man_broad', outfit: WARDROBE.doctor, stoop: 0, scale: 1.023 },
  Youth: { who: 'man_slim', outfit: WARDROBE.youth, stoop: 0 },
  Senior: { who: 'man_elder', outfit: WARDROBE.senior, stoop: 0.12 },
};

/** The father on the hospital night: damp forehead, drawn brows. */
export const WORRIED_FATHER: Role = { ...ARCHETYPES.Father, outfit: { ...ARCHETYPES.Father.outfit, strain: 1 } };

// Fitzpatrick III to VI, warm undertones, in sRGB.
const TONES = ['#b18a6d', '#a37c60', '#976e52', '#875f45', '#75503a', '#61412e'];
const SHIRTS = ['#7d8f86', '#c7c3b4', '#8a7a5c', '#5e7486', '#a98f6a', '#8c4f42', '#d6cbb2', '#56684f'], DRAPES = ['#5d7f8f', '#a8475a', '#c9a35a', '#3f6f63', '#7d4a63', '#b5653f'], TROUSERS = ['#3b4554', '#57504a', '#2f3640', '#6a5f50'], ACCENT = ['#ead9b8', '#6d2840', '#e6d3a6', '#3f5a46'];
export interface Npc extends Role { scale: number; shirt: string; female: boolean }
/**
 * A passer-by worked out from a name and a number, so the same person appears in every render.
 * `near` lists people standing close by: nobody shares height, shirt and hair with a neighbour.
 */
export const npcOf = (name: string, seed = 0, near: Npc[] = [], female?: boolean): Npc => {
  let base = seed * 37 + 11;
  for (const c of name) base = (base * 31 + c.charCodeAt(0)) % 99991;
  for (let turn = 0; ; turn++) {
    const r = (n: number) => hash(base + n * 5.17 + turn * 71.3), pick = <T,>(from: readonly T[], n: number) => from[Math.floor(r(n) * from.length)], woman = female ?? r(0) < 0.45, tone = pick(TONES, 1), hairSeed = Math.floor(r(2) * 90);
    const who: CastName = woman ? pick(['woman_mid', 'woman_young'] as const, 3) : pick(['man_slim', 'man_broad', 'man_elder'] as const, 3), old = who === 'man_elder' || r(4) > 0.8, shirt = pick(woman ? DRAPES : SHIRTS, 5), accent = pick(ACCENT, 6);
    const saree = who === 'woman_mid' && r(7) < 0.7, kurta = !woman && r(7) < 0.4;
    const base_: Outfit = woman ? (saree ? WARDROBE.autoPassenger : WARDROBE.walkerEast) : kurta ? WARDROBE.chaiElder : WARDROBE.walkerWest;
    const hair: Outfit['hair'] = woman ? { style: pick(saree ? (['bun', 'braid'] as const) : (['braid', 'ponytail'] as const), 8), seed: hairSeed } : { style: old ? 'receding' : pick(['short', 'short', 'crop'] as const, 8), seed: hairSeed, moustache: r(9) < 0.55, beard: r(10) < 0.2 };
    const outfit: Outfit = {
      ...base_, tone, hair, hairColor: old ? '#8d8984' : '#17110e', stubble: woman ? 0 : 0.15 + 0.3 * r(11), feet: r(12) < (woman ? 0.15 : 0.5) ? 'shoes' : 'sandals', shoeLook: r(13) < 0.5 ? { color: '#2a211c' } : { color: '#6a4a30' },
      satchel: !woman && r(14) < 0.3 ? '#5a3820' : undefined, spectacles: r(15) < (old ? 0.5 : 0.15), watch: r(16) < 0.5, bindi: woman && r(17) < 0.7,
      top: { ...base_.top, look: { ...base_.top.look, ...(saree ? { color: accent } : woman ? { color: shirt, accent } : { color: shirt }) } },
      ...(base_.bottom && !woman && !kurta ? { bottom: { ...base_.bottom, look: { ...base_.bottom.look, color: pick(TROUSERS, 18) } } } : {}),
      ...(base_.wrap ? { wrap: { ...base_.wrap, look: { ...base_.wrap.look, color: shirt, accent } } } : {}),
      ...(base_.sashes ? { sashes: base_.sashes.map((s) => ({ ...s, look: { ...s.look, color: saree ? shirt : accent, accent: saree ? accent : shirt } })) } : {}),
    };
    // Bodies already differ in height, so the scale only has to spread them: men 1.57 to 1.86 m, women 1.50 to 1.68 m.
    const scale = woman ? 0.955 + 0.09 * r(19) : 0.96 + 0.1 * r(19), npc: Npc = { who, outfit, scale, stoop: old ? 0.06 + 0.08 * r(20) : 0.02 * r(20), shirt, female: woman };
    if (turn > 20 || !near.some((n) => n.shirt === shirt || (n.who === who && Math.abs(n.scale - scale) < 0.012) || (n.who === who && n.outfit.hair.style === hair.style && n.outfit.hair.seed === hair.seed))) return npc;
  }
};
