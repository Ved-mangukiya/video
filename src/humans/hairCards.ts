import * as THREE from 'three';
import { BODY, BONE, SKIN_INDEX, triangulate, type Person } from './humanMesh';
import { growFace, growHair, headShape, scalpField, type HairSpec, type Strand } from './hair';
import { hash } from './pose';
import { compact, simplify } from './simplify';

/**
 * A head of hair inside a triangle budget: a shell that follows the scalp, broad locks lying on it, and solid
 * shapes for buns and braids. Single hairs are drawn by the material on all three.
 */
export interface HairBudget { shell: number; locks: number; steps: number; face: number; round: number }

/** aHair: across the lock 0..1, along it 0..1, a number of its own, and the kind (0 shell, 1 lock, 2 solid). */
class Sheet {
  pos: number[] = []; nor: number[] = []; hair: number[] = []; shade: number[] = []; idx: number[] = [];
  add(p: THREE.Vector3, n: THREE.Vector3, h: [number, number, number, number], shade: number) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.hair.push(...h); this.shade.push(shade); return this.pos.length / 3 - 1; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aHair', new THREE.Float32BufferAttribute(this.hair, 4)); g.setAttribute('aShade', new THREE.Float32BufferAttribute(this.shade, 1)); g.setIndex(this.idx);
    return g;
  }
}

const THICK: Record<string, [number, number]> = { short: [0.0125, 0.0075], school: [0.011, 0.007], crop: [0.0045, 0.0035], receding: [0.008, 0.006], baby: [0.0045, 0.0035], bun: [0.0075, 0.007], ponytail: [0.0075, 0.007], braid: [0.0075, 0.007] };

const shell = (out: Sheet, p: Person, spec: HairSpec, target: number) => {
  const { centre, scale } = headShape(p, spec), [top, side] = THICK[spec.style], uv = BODY.cornerUv, vert = BODY.cornerVert, all = triangulate(BODY.quads), keep: number[] = [];
  const field = (c: number) => scalpField(uv[c * 2], uv[c * 2 + 1], spec.style), head = (c: number) => { const b = SKIN_INDEX[vert[c] * 4]; return b >= BONE.neck01 && b < BONE['clavicle.L']; };
  for (let i = 0; i < all.length; i += 3) if ([0, 1, 2].every((k) => head(all[i + k])) && [0, 1, 2].some((k) => field(all[i + k]) > -0.004)) keep.push(all[i], all[i + 1], all[i + 2]);
  // Keep the hairline finely divided: the edge of the hair is drawn there.
  const nearEdge = new Map<number, number>(); for (const c of keep) { const f = field(c); nearEdge.set(vert[c], Math.max(nearEdge.get(vert[c]) ?? 1, Math.abs(f) < 0.03 ? 40 : 1)); }
  const { ids, index } = compact(simplify({ pos: p.rest, tris: Uint32Array.from(keep), cornerVert: vert, cornerUv: uv, target, weight: (v) => nearEdge.get(v) ?? 1 }));
  const normal = new Map<number, THREE.Vector3>(), P = (v: number) => new THREE.Vector3().fromArray(p.rest, v * 3);
  for (let i = 0; i < keep.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => vert[keep[i + k]]), n = P(b).sub(P(a)).cross(P(c).sub(P(a))); for (const v of [a, b, c]) normal.set(v, (normal.get(v) ?? new THREE.Vector3()).add(n)); }
  const at = Array.from(ids, (c) => {
    const v = vert[c], q = P(v), n = normal.get(v)!.clone().normalize(), f = field(c), high = Math.max(0, q.clone().sub(centre).normalize().y);
    // Full thickness a little inside the hairline, nothing at the edge.
    const rise = Math.sqrt(Math.min(1, Math.max(0, f / 0.03)));
    return out.add(q.addScaledVector(n, (side + (top - side) * high) * rise * scale - 0.0004), n, [0, Math.min(1, Math.max(0, 0.5 + f / 0.024)), 0, 0], 0.86);
  });
  for (const i of index) out.idx.push(at[i]);
};

const locks = (out: Sheet, strands: Strand[], width: number, taper: number) => {
  strands.forEach((s, id) => {
    const base = out.pos.length / 3, last = s.pts.length - 1;
    s.pts.forEach((q, i) => {
      const dir = s.pts[Math.min(last, i + 1)].clone().sub(s.pts[Math.max(0, i - 1)]).normalize(), side = dir.clone().cross(s.normal).normalize(), n = side.clone().cross(dir).normalize(), t = i / last;
      if (n.dot(s.normal) < 0) n.negate();
      const w = width * (0.75 + 0.5 * hash(id * 3.3)) * (1 - taper * t * t) * 0.5;
      for (const e of [-1, 1]) out.add(q.clone().addScaledVector(side, e * w), n.clone().addScaledVector(side, e * 0.5).normalize(), [(e + 1) / 2, t, hash(id * 7.7 + 1), 1], s.shade);
      if (i > 0) out.idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2);
    });
  });
};

const tube = (out: Sheet, path: (t: number) => THREE.Vector3, radius: (t: number) => number, steps: number, round: number, twist: number, closed = false) => {
  const pts = Array.from({ length: steps + 1 }, (_, i) => path(i / steps)), base = out.pos.length / 3, seed = hash(base);
  pts.forEach((c, i) => {
    const dir = (closed && i === steps ? pts[1] : pts[Math.min(steps, i + 1)]).clone().sub(closed && i === 0 ? pts[steps - 1] : pts[Math.max(0, i - 1)]).normalize();
    const e1 = dir.clone().cross(new THREE.Vector3(0.2, 0.1, 1)).normalize(), e2 = dir.clone().cross(e1), r = radius(i / steps);
    for (let j = 0; j <= round; j++) { const a = (j / round) * Math.PI * 2, n = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)); out.add(c.clone().addScaledVector(n, r), n, [j / round + twist * (i / steps), i / steps, seed, 2], 0.95); }
    if (i > 0) for (let j = 0; j < round; j++) { const a = base + (i - 1) * (round + 1) + j, b = a + round + 1; out.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  });
};

export const buildHairCards = (p: Person, spec: HairSpec, budget: HairBudget): THREE.BufferGeometry => {
  const out = new Sheet(), { scale, knot, knotDir, tied } = headShape(p, spec), V3 = THREE.Vector3;
  shell(out, p, spec, budget.shell);
  if (budget.locks) {
    const all = growHair(p, spec, Math.round(budget.locks * 1.25)), take = Math.min(all.length, budget.locks), grown = Array.from({ length: take }, (_, i) => all[Math.floor((i * all.length) / take)]);
    const ears = Array.from(new Set(BODY.cornerVert)).filter((v) => SKIN_INDEX[v * 4] === BONE.head && Math.abs(p.rest[v * 3]) > 0.069 * scale).map((v) => new V3().fromArray(p.rest, v * 3));
    // Hair is combed around the ears, never across them.
    for (let i = grown.length - 1; i >= 0; i--) if (grown[i].pts.some((q) => ears.some((e) => e.distanceToSquared(q) < (0.009 * scale) ** 2))) grown.splice(i, 1);
    for (const s of grown) { const n = s.pts.length - 1; s.pts = Array.from({ length: budget.steps + 1 }, (_, i) => { const x = (i / budget.steps) * n, a = Math.floor(x); return a >= n ? s.pts[n] : s.pts[a].clone().lerp(s.pts[a + 1], x - a); }); }
    locks(out, grown, (tied ? 0.012 : spec.style === 'crop' ? 0.007 : spec.style === 'baby' ? 0.008 : 0.0115) * scale, tied ? 0.3 : 0.45);
  }
  const n = budget.round;
  if (spec.style === 'bun') {
    const c = knot.clone().addScaledVector(knotDir, 0.012 * scale);
    for (let ring = 0; ring < 2; ring++) tube(out, (t) => { const a = t * Math.PI * 2, r = (0.021 - ring * 0.013) * scale; return c.clone().add(new V3(Math.cos(a) * r, Math.sin(a) * r, -ring * 0.011 * scale)); }, () => (0.0155 - ring * 0.001) * scale, n * 2, n, 1.6, true);
  } else if (spec.style === 'ponytail' || spec.style === 'braid') {
    const L = (spec.style === 'braid' ? 0.36 : 0.2) * scale, spine = (t: number) => knot.clone().add(new V3(0, -L * t + 0.01 * scale * Math.sin(Math.min(1, t * 4) * Math.PI), (-0.03 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.55) - 0.012) * scale));
    if (spec.style === 'ponytail') tube(out, spine, (t) => (0.019 * Math.sin(Math.PI * Math.min(1, 0.32 + t * 0.66)) + 0.0012) * scale, n, n, 0.4);
    else for (let b = 0; b < 3; b++) tube(out, (t) => { const a = t * Math.PI * 9 + (b * Math.PI * 2) / 3; return spine(t).add(new V3(Math.sin(a) * 0.0115, 0, Math.sin(2 * a) * 0.006).multiplyScalar(scale * (1 - 0.35 * t))); }, (t) => 0.0098 * scale * (1 - 0.45 * t), n * 3, Math.max(4, n - 4), 0.8);
  }
  if (budget.face && (spec.moustache || spec.beard)) {
    const face = growFace(p, spec, 0.02, false), step = Math.max(1, face.length / budget.face);
    const few = Array.from({ length: Math.min(face.length, budget.face) }, (_, i) => face[Math.floor(i * step)]);
    locks(out, few, 0.0042 * scale, 0.5);
  }
  return out.geometry();
};
