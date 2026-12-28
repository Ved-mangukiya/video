import { useScans } from '../../world/scans';

/**
 * Photographed CC0 surfaces are optional. When the small set in `public/cc0` has been downloaded it is used;
 * otherwise every surface falls back to its generated version, so a fresh clone or a worker without network
 * still renders. The large 2K-8K sets for Blender live on Google Drive (`scripts/fetch_cc0_assets.py`).
 */
export const useCc0Cache = (): boolean => useScans();
/** How often a texture repeats across a surface, from real sizes in metres. */
export const calcRepeat = (widthM: number, heightM: number, tileW_M: number, tileH_M: number): [number, number] => [Math.max(1, widthM / tileW_M), Math.max(1, heightM / tileH_M)];
