import * as THREE from 'three';
import type { ShopKind } from '../streetKit';
import { paintBoard, SIGNS, type LocaleCode, type SignId, type SignPlateConfig } from './localizedSignage';

const BOARD: Record<ShopKind, SignId> = { cloth: 'shop_loom_textiles', kirana: 'shop_kirana', medical: 'shop_medical_chemist', sweets: 'shop_sweets', hardware: 'shop_hardware_paints', books: 'shop_books', tailor: 'shop_tailor_gali', footwear: 'shop_footwear', chai: 'shop_chai_arcade' };
const KINDS = Object.keys(BOARD) as ShopKind[];
/** Strips are painted this many times wider than high; narrower boards show only the middle, so letters never stretch. */
const WIDE = 8, WORDS = 4, H = 224;

/** Rectangle showing one shop's board from the sheet. */
export const makeSignQuad = (kind: ShopKind, w: number, h: number) => {
  const g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv') as THREE.BufferAttribute, i = KINDS.indexOf(kind), span = Math.min(1, w / h / WIDE);
  for (let k = 0; k < 4; k++) uv.setXY(k, 0.5 + (uv.getX(k) - 0.5) * span, 1 - (i + 0.985 - uv.getY(k) * 0.97) / KINDS.length);
  return g;
};
/** A client's own boards, by the ids in `localizedSignage.ts`. */
export type SignOverrides = Partial<Record<string, SignPlateConfig>>;
const atlases = new Map<string, THREE.CanvasTexture>();
/** All shop boards on one sheet, so a whole street of signs is a single draw. */
export const signAtlas = (locale: LocaleCode, shops: SignOverrides = {}) => {
  const key = locale + JSON.stringify(shops);
  let t = atlases.get(key);
  if (t) return t;
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = WIDE * H; c.height = H * KINDS.length;
  KINDS.forEach((k, i) => { x.save(); x.translate(0, i * H); x.beginPath(); x.rect(0, 0, c.width, H); x.clip(); paintBoard(x, shops[BOARD[k]] ?? SIGNS[BOARD[k]], locale, c.width, H, WORDS * H, false); x.restore(); });
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  atlases.set(key, t);
  return t;
};
