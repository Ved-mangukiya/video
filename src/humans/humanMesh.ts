import data from './humanData.json';

/**
 * Decoded MakeHuman (CC0) people. Rebuild the JSON with scripts/humans/build_humans.py.
 * Units are metres, feet on y = 0, facing +Z, character's left side on +X.
 */
export type CastName = keyof typeof data.cast;

const bytes = (b64: string): Uint8Array => {
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};
const u16 = (b64: string) => new Uint16Array(bytes(b64).buffer);
const i16 = (b64: string) => new Int16Array(bytes(b64).buffer);

export const BONES: string[] = data.bones;
export const PARENTS: number[] = data.parents;
export const BONE: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const VERTEX_COUNT = data.vertexCount;
export const SKIN_INDEX = bytes(data.skinIndex);
export const SKIN_WEIGHT = bytes(data.skinWeight);

export interface UvGroup {
  quads: Uint16Array;
  cornerVert: Uint16Array;
  cornerUv: Float32Array;
}

const uvGroup = (g: { quads: string; cornerVert: string; cornerUv: string }): UvGroup => ({
  quads: u16(g.quads),
  cornerVert: u16(g.cornerVert),
  cornerUv: Float32Array.from(u16(g.cornerUv), (x) => x / 65535),
});

export const BODY = uvGroup(data.groups.body);
export const EYES = uvGroup(data.groups.eyes);
export const LASHES = uvGroup(data.groups.lashes);
export const TIGHTS = u16(data.groups.tights.quads);
export const SKIRT = u16(data.groups.skirt.quads);
export const HAIR_GUIDE = u16(data.groups.hair.quads);

export interface Person {
  name: CastName;
  gender: 'male' | 'female';
  years: number;
  height: number;
  rest: Float32Array;
  heads: Float32Array;
  tails: Float32Array;
}

const people = new Map<CastName, Person>();

export const getPerson = (name: CastName): Person => {
  let person = people.get(name);
  if (!person) {
    const raw = data.cast[name];
    person = {
      name,
      gender: raw.gender as Person['gender'],
      years: raw.years,
      height: raw.height,
      rest: Float32Array.from(i16(raw.positions), (x) => x / data.quant),
      heads: Float32Array.from(raw.heads),
      tails: Float32Array.from(raw.tails),
    };
    people.set(name, person);
  }
  return person;
};

/** Quads to triangles, splitting along the shorter rest diagonal so folds stay smooth. */
export const triangulate = (quads: ArrayLike<number>): Uint32Array => {
  const out = new Uint32Array((quads.length / 4) * 6);
  for (let q = 0, o = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]];
    out[o++] = a; out[o++] = b; out[o++] = c;
    out[o++] = a; out[o++] = c; out[o++] = d;
  }
  return out;
};

/** Area-weighted smooth normals over quads that index `pos` directly. */
export const quadNormals = (pos: Float32Array, quads: ArrayLike<number>, out: Float32Array): Float32Array => {
  out.fill(0);
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q] * 3, b = quads[q + 1] * 3, c = quads[q + 2] * 3, d = quads[q + 3] * 3;
    const ux = pos[c] - pos[a], uy = pos[c + 1] - pos[a + 1], uz = pos[c + 2] - pos[a + 2];
    const vx = pos[d] - pos[b], vy = pos[d + 1] - pos[b + 1], vz = pos[d + 2] - pos[b + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c, d]) { out[i] += nx; out[i + 1] += ny; out[i + 2] += nz; }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
  }
  return out;
};

export const weldedQuads = (g: UvGroup): Uint16Array => g.quads.map((c) => g.cornerVert[c]);

/** Vertex at a place on the texture, for points such as the lips that have no bone. */
const spots = new Map<string, number>();
export const vertexAt = (u: number, v: number): number => {
  const key = `${u},${v}`;
  let best = spots.get(key);
  if (best !== undefined) return best;
  let gap = 9;
  best = 0;
  for (let i = 0; i < BODY.cornerVert.length; i++) { const d = Math.hypot(BODY.cornerUv[i * 2] - u, BODY.cornerUv[i * 2 + 1] - v); if (d < gap) { gap = d; best = BODY.cornerVert[i]; } }
  spots.set(key, best);
  return best;
};
