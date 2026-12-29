/**
 * Position-based cloth with a fixed 60 Hz step that always starts from the same
 * settled state, so any frame can be rendered first and still match its neighbours.
 */
export interface Capsule {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  ra: number; rb: number;
}

export interface ClothSpec {
  rest: Float32Array;
  /** 0 keeps the particle glued to its animated target, 1 is free cloth. */
  free: Float32Array;
  /** Pairs of particle indices and a stiffness per pair (0..1). */
  edges: Uint32Array;
  stiffness: Float32Array;
  /** Animated targets for pinned particles (and gentle shape guide) at a time. */
  targets: (time: number, out: Float32Array) => void;
  colliders: (time: number) => Capsule[];
  /** Air velocity in m/s. */
  wind: (time: number, x: number, y: number, z: number, out: [number, number, number]) => void;
  drag: number;
  /** Pull towards the animated target shape per second for free particles. */
  shape?: number;
  floor?: number;
  preroll?: number;
  /** Solid blocks such as a seat: cloth inside is moved out through the top or the front. */
  blocks?: Array<{ x: number; top: number; bottom: number; front: number; back: number }>;
  /** Cloth may not swing behind this z (a wall behind a curtain). */
  minZ?: number;
}

export const CLOTH_DT = 1 / 60;
const ITERATIONS = 8;

class Segment {
  private x: Float32Array;
  private v: Float32Array;
  private readonly length: Float32Array;
  private readonly target: Float32Array;
  private readonly prev: Float32Array;
  private step = 0;
  private readonly history = new Map<number, Float32Array>();

  constructor(private readonly spec: ClothSpec, private readonly start: number) {
    this.x = new Float32Array(spec.rest.length);
    this.v = new Float32Array(spec.rest.length);
    this.target = new Float32Array(spec.rest.length);
    this.prev = new Float32Array(spec.rest.length);
    this.length = new Float32Array(spec.edges.length / 2);
    for (let e = 0; e < this.length.length; e++) {
      const a = spec.edges[e * 2] * 3, b = spec.edges[e * 2 + 1] * 3;
      this.length[e] = Math.hypot(spec.rest[a] - spec.rest[b], spec.rest[a + 1] - spec.rest[b + 1], spec.rest[a + 2] - spec.rest[b + 2]);
    }
    spec.targets(this.start, this.x);
  }

  at(time: number): Float32Array {
    const wanted = Math.max(0, Math.round((time - this.start) / CLOTH_DT));
    const seen = this.history.get(wanted);
    if (seen) return seen;
    if (wanted < this.step) {
      this.step = 0;
      this.v.fill(0);
      this.spec.targets(this.start, this.x);
    }
    while (this.step < wanted) this.advance();
    const copy = this.x.slice();
    if (this.history.size > 40) this.history.clear();
    this.history.set(wanted, copy);
    return copy;
  }

  private advance(): void {
    const { spec, x, v, length } = this;
    this.step += 1;
    const time = this.start + this.step * CLOTH_DT;
    const count = x.length / 3;
    const { edges, free, stiffness } = spec;
    const target = this.target;
    spec.targets(time, target);
    const capsules = spec.colliders(time);
    const prev = this.prev;
    prev.set(x);
    const air: [number, number, number] = [0, 0, 0];
    const guide = 1 - Math.exp(-(spec.shape ?? 0) * CLOTH_DT);
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      if (spec.free[i] === 0) {
        x[o] = target[o]; x[o + 1] = target[o + 1]; x[o + 2] = target[o + 2];
        continue;
      }
      spec.wind(time, x[o], x[o + 1], x[o + 2], air);
      const k = Math.min(0.9, spec.drag * CLOTH_DT);
      v[o] += (air[0] - v[o]) * k;
      v[o + 1] += (air[1] - v[o + 1]) * k - 9.81 * CLOTH_DT;
      v[o + 2] += (air[2] - v[o + 2]) * k;
      for (let a = 0; a < 3; a++) {
        x[o + a] += v[o + a] * CLOTH_DT;
        x[o + a] += (target[o + a] - x[o + a]) * guide;
      }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (let e = 0; e < length.length; e++) {
        const ia = edges[e * 2], ib = edges[e * 2 + 1];
        const wa = free[ia], wb = free[ib];
        const w = wa + wb;
        if (w === 0) continue;
        const a = ia * 3, b = ib * 3;
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const s = ((d - length[e]) / d / w) * stiffness[e];
        x[a] += dx * s * wa; x[a + 1] += dy * s * wa; x[a + 2] += dz * s * wa;
        x[b] -= dx * s * wb; x[b + 1] -= dy * s * wb; x[b + 2] -= dz * s * wb;
      }
      if (it % 4 === 3 || it === ITERATIONS - 1) this.collide(capsules);
    }
    for (let i = 0; i < x.length; i++) v[i] = ((x[i] - prev[i]) / CLOTH_DT) * 0.992;
  }

  private collide(capsules: Capsule[]): void {
    const { spec, x } = this;
    for (let i = 0; i < x.length / 3; i++) {
      if (spec.free[i] === 0) continue;
      const o = i * 3;
      for (const c of capsules) {
        const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az;
        const t = Math.min(1, Math.max(0, ((x[o] - c.ax) * dx + (x[o + 1] - c.ay) * dy + (x[o + 2] - c.az) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
        const px = c.ax + dx * t, py = c.ay + dy * t, pz = c.az + dz * t;
        const nx = x[o] - px, ny = x[o + 1] - py, nz = x[o + 2] - pz;
        const d2 = nx * nx + ny * ny + nz * nz;
        const r = c.ra + (c.rb - c.ra) * t;
        if (d2 < r * r) {
          const s = r / (Math.sqrt(d2) || 1e-6);
          x[o] = px + nx * s; x[o + 1] = py + ny * s; x[o + 2] = pz + nz * s;
        }
      }
      if (spec.floor !== undefined && x[o + 1] < spec.floor) x[o + 1] = spec.floor;
      for (const b of spec.blocks ?? []) if (Math.abs(x[o]) < b.x && x[o + 1] < b.top && x[o + 1] > b.bottom && x[o + 2] < b.front && x[o + 2] > b.back) {
        if (b.top - x[o + 1] < b.front - x[o + 2]) x[o + 1] = b.top; else x[o + 2] = b.front;
      }
      if (spec.minZ !== undefined && x[o + 2] < spec.minZ) x[o + 2] = spec.minZ;
    }
  }
}

const WINDOW = 3, FADE = 0.6;

/**
 * Film time is covered by overlapping simulations that start at fixed moments and cross-fade.
 * A render worker that opens at minute three simulates about four seconds, not three minutes,
 * and still gets exactly the cloth its neighbours got.
 */
export class ClothRunner {
  private readonly segments = new Map<number, Segment>();
  constructor(private readonly spec: ClothSpec) {}

  private segment(k: number): Segment {
    let s = this.segments.get(k);
    if (!s) {
      s = new Segment(this.spec, k * WINDOW - (this.spec.preroll ?? 1.2) - (k > 0 ? FADE : 0));
      this.segments.set(k, s);
      for (const old of this.segments.keys()) if (Math.abs(old - k) > 1) this.segments.delete(old);
    }
    return s;
  }

  at(time: number): Float32Array {
    const k = Math.max(0, Math.floor(time / WINDOW));
    const now = this.segment(k).at(time);
    const left = (k + 1) * WINDOW - time;
    if (left >= FADE) return now;
    const next = this.segment(k + 1).at(time);
    const t = 1 - left / FADE, w = t * t * (3 - 2 * t);
    return now.map((v, i) => v + (next[i] - v) * w);
  }
}

/** A slit between a column and the next one, from this row down. */
export interface Slit { col: number; row: number }
/** Structural, shear and bend edges for a rows x cols grid; `loop` joins the last column to the first. No edge crosses a slit. */
export const gridEdges = (rows: number, cols: number, loop: boolean, bend = 0.25, slits: Slit[] = []) => {
  const edges: number[] = [];
  const stiffness: number[] = [];
  const id = (r: number, c: number) => r * cols + (loop ? (c + cols) % cols : c);
  const add = (r0: number, c0: number, r1: number, c1: number, s: number) => {
    if (r1 >= rows || c0 < 0 || (!loop && (c1 >= cols || c1 < 0))) return;
    const from = Math.min(c0, c1), to = Math.max(c0, c1);
    for (const s1 of slits) if (Math.max(r0, r1) >= s1.row) for (let c = from; c < to; c++) if ((c + cols) % cols === s1.col) return;
    edges.push(id(r0, c0), id(r1, c1)); stiffness.push(s);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      add(r, c, r, c + 1, 0.95); add(r, c, r + 1, c, 1);
      add(r, c, r + 1, c + 1, 0.45); add(r, c, r + 1, c - 1, 0.45);
      add(r, c, r, c + 2, bend); add(r, c, r + 2, c, bend);
    }
  return { edges: Uint32Array.from(edges), stiffness: Float32Array.from(stiffness) };
};
