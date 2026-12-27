import catalog from './sfxCatalog.json';

export interface SfxPreset {
  id: string;
  category: string;
  categoryLabel: string;
  name: string;
  description: string;
  synthType: string;
  durationSec: number;
  baseFreqHz: number;
  endFreqHz: number;
  filterType: string;
  reverbTailSec: number;
  panStart: number;
  panEnd: number;
  tags: string[];
}

export interface SfxCatalog {
  version: string;
  totalPresets: number;
  categories: { id: string; label: string; count: number }[];
  presets: SfxPreset[];
}

export const SFX_CATALOG = catalog as SfxCatalog;

export function findSfxByCategory(categoryId: string): SfxPreset[] {
  return SFX_CATALOG.presets.filter((p) => p.category === categoryId);
}

export function getSfxPreset(id: string): SfxPreset | undefined {
  return SFX_CATALOG.presets.find((p) => p.id === id);
}
