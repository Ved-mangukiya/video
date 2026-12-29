import data from './readyClothes.json';
import { SKIN_INDEX, SKIN_WEIGHT, type Person } from './humanMesh';

/**
 * Ready-made MakeHuman garments (CC0), rebuilt with scripts/humans/build_clothes.py.
 * Every point hangs on three points of the body, so one garment fits every person and every age.
 */
export type ReadyName = keyof typeof data.pieces;
interface Piece { refs: Uint16Array; weights: Int16Array; offsets: Int16Array; scale: Array<[number, number, number]>; quads: Uint16Array; shade: Uint8Array; zone: Uint8Array }

const bytes = (b64: string) => { const raw = atob(b64), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; };
const pieces = new Map<ReadyName, Piece>();
const pieceOf = (name: ReadyName): Piece => {
  let p = pieces.get(name);
  if (!p) { const r = data.pieces[name]; pieces.set(name, (p = { refs: new Uint16Array(bytes(r.refs).buffer), weights: new Int16Array(bytes(r.weights).buffer), offsets: new Int16Array(bytes(r.offsets).buffer), scale: r.scale as Piece['scale'], quads: new Uint16Array(bytes(r.quads).buffer), shade: bytes(r.shade), zone: bytes(r.zone) })); }
  return p;
};

/** Parts of one garment that carry their own colour (see build_clothes.py). */
export const ZONE = { cloth: 0, shirt: 1, button: 2, sock: 3, sole: 4, tie: 5 } as const;
/** `loose` scales the distance between body and cloth at a point given on the body. `shade` is the light and dark of the garment's own picture. */
export const fitReady = (person: Person, name: ReadyName, loose: (x: number, y: number, z: number) => number = () => 1) => {
  const g = pieceOf(name), n = g.refs.length / 3, R = person.rest, pos: number[] = [], index: number[] = [], weight: number[] = [], shade = Float32Array.from(g.shade, (c) => c / 100), zone = Uint8Array.from(g.zone);
  const size = g.scale.map(([a, b, d], k) => Math.abs(R[a * 3 + k] - R[b * 3 + k]) / d);
  for (let v = 0; v < n; v++) {
    const on = [0, 0, 0], bones = new Map<number, number>();
    for (let j = 0; j < 3; j++) {
      const r = g.refs[v * 3 + j], w = g.weights[v * 3 + j] / 8192;
      for (let k = 0; k < 3; k++) on[k] += w * R[r * 3 + k];
      for (let k = 0; k < 4; k++) if (SKIN_WEIGHT[r * 4 + k]) bones.set(SKIN_INDEX[r * 4 + k], (bones.get(SKIN_INDEX[r * 4 + k]) ?? 0) + Math.max(0, w) * SKIN_WEIGHT[r * 4 + k]);
    }
    const e = loose(on[0], on[1], on[2]);
    for (let k = 0; k < 3; k++) pos.push(on[k] + (g.offsets[v * 3 + k] / 8192) * size[k] * e);
    const top = Array.from(bones).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, b) => s + b[1], 0) || 1;
    for (let j = 0; j < 4; j++) { index.push(top[j]?.[0] ?? 0); weight.push(top[j] ? Math.round((255 * top[j][1]) / sum) : 0); }
  }
  return { pos, quads: Array.from(g.quads), index, weight, shade, zone };
};
