import * as THREE from 'three';
import type { Outfit } from '../humans/Human';
import { landmarks, limb, neckSlope, type P3 } from '../humans/garments';
import { headShape, scalpField } from '../humans/hair';
import { buildHairCards, type HairBudget } from '../humans/hairCards';
import { BODY, BONE, BONES, EYES, LASHES, quadNormals, SKIN_INDEX, SKIN_WEIGHT, triangulate, weldedQuads, type Person } from '../humans/humanMesh';
import { legLength, settlePose, type PoseInput, type PropName, type SolvedPose } from '../humans/pose';
import { compact, simplify } from '../humans/simplify';
import { buildHardParts, poseHardParts, type HardParts } from './accessories';
import { buildRunners, buildWardrobe, dress, poseWardrobe, seatOf, type Wardrobe } from './clothingShells';

/** Triangles for a whole person: hair, eyes, clothes and everything they carry included. */
export const LOD_BUDGET = [15000, 6000, 2500] as const;
export type Lod = 0 | 1 | 2;
/** Near the camera, across the street, and beyond. */
export const lodAt = (distance: number): Lod => (distance < 5 ? 0 : distance <= 14 ? 1 : 2);
const HAIR: HairBudget[] = [{ shell: 760, locks: 250, steps: 4, face: 150, round: 10 }, { shell: 360, locks: 110, steps: 2, face: 0, round: 6 }, { shell: 170, locks: 0, steps: 1, face: 0, round: 5 }];

/** Lengths measured on the mesh, never scaled from an adult. */
export const buildSkeletonMetrics = (p: Person) => {
  const h = (b: string) => new THREE.Vector3().fromArray(p.heads, BONE[b] * 3), len = (a: string, b: string) => h(a).distanceTo(h(b));
  let chin = 9, wide = 0, hips = 0;
  for (const v of new Set(BODY.cornerVert)) {
    const b = BONES[SKIN_INDEX[v * 4]], x = p.rest[v * 3], y = p.rest[v * 3 + 1];
    if ((b === 'jaw' || b === 'head') && p.rest[v * 3 + 2] > h('head').z + 0.03 * p.height / 1.75) chin = Math.min(chin, y);
    if (b === 'shoulder01.L' || b === 'upperarm01.L') wide = Math.max(wide, Math.min(x, h('upperarm01.L').x * 1.25));
    if ((b === 'root' || b === 'upperleg01.L') && y > h('upperleg01.L').y - 0.02) hips = Math.max(hips, x);
  }
  return { height: p.height, headHeight: p.height - chin, headsTall: p.height / (p.height - chin), hipY: h('upperleg01.L').y, shoulderWidth: wide * 2, pelvisWidth: hips * 2, armLength: len('upperarm01.L', 'lowerarm01.L') + len('lowerarm01.L', 'wrist.L') + len('wrist.L', 'finger3-1.L'), legLength: legLength(p) };
};

/** Names used by the scene audits, mapped to the mesh skeleton. */
const JOINTS: Record<string, string> = { Pelvis: 'root', Spine_01: 'spine05', Spine_02: 'spine03', Spine_03: 'spine01', Neck_01: 'neck01', Neck_02: 'neck03', Head: 'head', Jaw: 'jaw', Clavicle: 'clavicle', Shoulder: 'upperarm01', Elbow: 'lowerarm01', Wrist: 'wrist', Hand: 'finger3-1', Hip: 'upperleg01', Knee: 'lowerleg01', Ankle: 'foot', FootBall: 'toe3-1', Eye: 'eye', Lid_Upper: 'orbicularis03', Thumb_01: 'finger1-1', Thumb_02: 'finger1-2', Fingers_Index: 'finger2-1', Fingers_Rest: 'finger3-1' };
/** Joint by its common name (`Knee_L`, `Head`), a mesh bone name, or `PropSocket_R` for what the hand holds; in the figure's own space. */
export const getWorldJointPosition = (pose: SolvedPose, name: string): THREE.Vector3 => {
  const side = /_([LR])$/.exec(name)?.[1];
  if (name.startsWith('PropSocket')) { const held = Object.values(pose.props)[0]; return held ? held.p.clone() : getWorldJointPosition(pose, `Hand_${side}`); }
  if (name in BONE) return pose.joint[BONE[name]].clone();
  const base = JOINTS[name] ?? (side ? JOINTS[name.slice(0, -2)] : undefined);
  if (!base) throw new Error(`Unknown joint ${name}`);
  return pose.joint[BONE[side ? `${base}.${side}` : base]].clone();
};

/** Drops skin that clothing or hair covers, so nothing pokes through and nobody is ever undressed. */
const visibleBody = (p: Person, o: Outfit): Uint32Array => {
  const { neck, crotch, k } = landmarks(p), j = (b: string): P3 => [p.heads[BONE[b] * 3], p.heads[BONE[b] * 3 + 1], p.heads[BONE[b] * 3 + 2]];
  const sleeve = Math.max(o.top.sleeve, o.over?.sleeve ?? 0), legEnd = o.wrap ? 1.8 : { short: 0.72, knee: 1.05, full: 1.965 }[o.bottom?.length ?? 'full'], slope = neckSlope(o.top.collar);
  const hidden = (v: number) => {
    const pos: P3 = [p.rest[v * 3], p.rest[v * 3 + 1], p.rest[v * 3 + 2]], s = pos[0] >= 0 ? 'L' : 'R', bone = SKIN_INDEX[v * 4];
    if (bone < BONE['clavicle.L'] && bone >= BONE.neck01 && pos[1] > neck[1] + 0.012 * k) return false;
    if (pos[1] < crotch - 0.05 * k && Math.abs(pos[0]) < 0.35 * k) return limb(pos, j('upperleg01.' + s), j('lowerleg01.' + s), j('foot.' + s)).t < legEnd - 0.1 || (o.feet === 'shoes' && legEnd > 1.9) || (o.feet === 'shoes' && pos[1] < j('foot.L')[1] + 0.004 * k);
    const arm = limb(pos, j('upperarm01.' + s), j('lowerarm01.' + s), j('wrist.' + s));
    if (Math.abs(pos[0]) > Math.abs(j('upperarm01.L')[0]) * 0.95 && arm.t > 0) return arm.t < sleeve - 0.1;
    // A shirt worn with the top button open shows the throat.
    if (o.top.collar === 'shirt' && p.gender === 'male' && !o.jacket && pos[2] > neck[2] && Math.abs(pos[0]) < 0.06 * k && pos[1] > neck[1] - 0.1 * k) return false;
    const ready = !!o.jacket || (o.top.collar === 'shirt' && p.gender === 'male');
    return pos[1] + slope * pos[2] < neck[1] + (ready ? (Math.abs(pos[0]) > 0.062 * k ? 0.03 : 0.004) : -0.026) * k + slope * neck[2];
  };
  const memo = new Map<number, boolean>(), keep: number[] = [];
  const gone = (c: number) => {
    const v = BODY.cornerVert[c], b = SKIN_INDEX[v * 4];
    if (b >= BONE.neck01 && b < BONE['clavicle.L'] && scalpField(BODY.cornerUv[c * 2], BODY.cornerUv[c * 2 + 1], o.hair.style) > 0.06) return true;
    if (!memo.has(v)) memo.set(v, hidden(v));
    return memo.get(v)!;
  };
  for (let q = 0; q < BODY.quads.length; q += 4) { const f = [0, 1, 2, 3].map((i) => BODY.quads[q + i]); if (!f.every(gone)) keep.push(...f); }
  return triangulate(keep);
};

/** Skinned surface: only the corners that are drawn, with their rest normals. */
interface Surface { geo: THREE.BufferGeometry; rest: Float32Array; restN: Float32Array; index: Uint8Array; weight: Uint8Array; triangles: number }
const surfaceOf = (p: Person, tris: Uint32Array, cornerVert: ArrayLike<number>, normals: Float32Array, uv?: Float32Array): Surface => {
  const { ids, index } = compact(tris), n = ids.length, geo = new THREE.BufferGeometry(), s: Surface = { geo, rest: new Float32Array(n * 3), restN: new Float32Array(n * 3), index: new Uint8Array(n * 4), weight: new Uint8Array(n * 4), triangles: tris.length / 3 };
  const map = uv ? new Float32Array(n * 2) : null;
  ids.forEach((c, i) => {
    const v = cornerVert[c];
    for (let a = 0; a < 3; a++) { s.rest[i * 3 + a] = p.rest[v * 3 + a]; s.restN[i * 3 + a] = normals[v * 3 + a]; }
    for (let a = 0; a < 4; a++) { s.index[i * 4 + a] = SKIN_INDEX[v * 4 + a]; s.weight[i * 4 + a] = SKIN_WEIGHT[v * 4 + a]; }
    if (map && uv) { map[i * 2] = uv[c * 2]; map[i * 2 + 1] = uv[c * 2 + 1]; }
  });
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  if (map) geo.setAttribute('uv', new THREE.BufferAttribute(map, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  // Skinned bounds change every frame; a fixed generous sphere keeps culling correct.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.9);
  return s;
};
const boneRows = (p: Person, pose: SolvedPose) => {
  const m = new Float32Array(BONES.length * 12), mat = new THREE.Matrix4(), off = new THREE.Vector3();
  BONES.forEach((_, i) => { const e = mat.makeRotationFromQuaternion(pose.rot[i]).elements; off.fromArray(p.heads, i * 3).applyQuaternion(pose.rot[i]); m.set([e[0], e[4], e[8], pose.joint[i].x - off.x, e[1], e[5], e[9], pose.joint[i].y - off.y, e[2], e[6], e[10], pose.joint[i].z - off.z], i * 12); });
  return m;
};
const poseSurface = (s: Surface, m: Float32Array) => {
  const P = s.geo.getAttribute('position') as THREE.BufferAttribute, N = s.geo.getAttribute('normal') as THREE.BufferAttribute, p = P.array as Float32Array, n = N.array as Float32Array;
  for (let v = 0; v < s.rest.length / 3; v++) {
    const o = v * 3, x = s.rest[o], y = s.rest[o + 1], z = s.rest[o + 2], a = s.restN[o], b = s.restN[o + 1], c = s.restN[o + 2];
    for (let r = 0; r < 3; r++) {
      let q = 0, w = 0;
      for (let j = 0; j < 4; j++) { const t = s.weight[v * 4 + j] / 255; if (t) { const e = s.index[v * 4 + j] * 12 + r * 4; q += t * (m[e] * x + m[e + 1] * y + m[e + 2] * z + m[e + 3]); w += t * (m[e] * a + m[e + 1] * b + m[e + 2] * c); } }
      p[o + r] = q; n[o + r] = w;
    }
  }
  P.needsUpdate = true; N.needsUpdate = true;
};

/** Where detail matters on skin: face first, then hands. */
const detailAt = (p: Person, lod: Lod) => {
  const eye = p.heads[BONE['eye.L'] * 3 + 1], headZ = p.heads[BONE.head * 3 + 2], k = p.height / 1.75;
  return (v: number) => {
    const b = BONES[SKIN_INDEX[v * 4]], x = Math.abs(p.rest[v * 3]), y = p.rest[v * 3 + 1], z = p.rest[v * 3 + 2];
    if (/^(eye|orb)/.test(b)) return 14;
    if (b === 'head' || b === 'jaw') { if (z < headZ + 0.05 * k) return x > 0.066 * k ? 3 : 0.8; const mouth = Math.exp(-(((y - eye + 0.068 * k) / (0.02 * k)) ** 2) - (x / (0.03 * k)) ** 2), lids = Math.exp(-(((y - eye) / (0.016 * k)) ** 2) - ((x - 0.032 * k) / (0.022 * k)) ** 2); return 4 + 8 * mouth + 10 * lids; }
    if (/^(finger|wrist)/.test(b)) return [2.2, 1.2, 0.6][lod];
    return 1;
  };
};

export interface Figure { person: Person; body: Surface; eyes: Surface; lashes: Surface | null; hair: THREE.BufferGeometry; hairRest: { p: Float32Array; n: Float32Array }; cloth: Wardrobe; hard: HardParts; scalp: { centre: THREE.Vector3; pole: THREE.Vector3 }; triangles: Record<'body' | 'eyes' | 'lashes' | 'hair' | 'cloth' | 'hard' | 'total', number> }

/** What an action puts into the hands. */
export const heldBy = (o: Outfit, input: Pick<PoseInput, 'action' | 'tool'>): PropName[] => input.action === 'chai-sip' ? ['glass'] : input.action === 'study' ? [input.tool ?? 'pen'] : input.action === 'clipboard' || input.action === 'clipboard-walk' ? ['clipboard'] : o.cane && input.action === 'cane-walk' ? ['cane'] : [];

/** The one builder behind every person in the film, whatever their age, job or distance. */
export const buildFigure = (person: Person, outfit: Outfit, lod: Lod, held: PropName[]): Figure => {
  const normals = quadNormals(person.rest, weldedQuads(BODY), new Float32Array(person.rest.length)), eyeN = quadNormals(person.rest, weldedQuads(EYES), new Float32Array(person.rest.length));
  const hair = buildHairCards(person, outfit.hair, HAIR[lod]), hard = buildHardParts(person, outfit, held, lod);
  const eyeAll = triangulate(EYES.quads), eyeTris = lod ? simplify({ pos: person.rest, tris: eyeAll, cornerVert: EYES.cornerVert, target: lod === 1 ? 110 : 56 }) : eyeAll;
  const uv = new Float32Array(EYES.cornerVert.length * 2), box = { L: new THREE.Box3(), R: new THREE.Box3() }, side = (v: number) => (person.rest[v * 3] > 0 ? 'L' : 'R');
  for (const v of new Set(EYES.cornerVert)) box[side(v)].expandByPoint(new THREE.Vector3().fromArray(person.rest, v * 3));
  const ball = (v: number) => { const b = box[side(v)]; return { c: b.getCenter(new THREE.Vector3()), r: (b.max.x - b.min.x) / 2 }; };
  EYES.cornerVert.forEach((v, i) => { const { c, r } = ball(v), front = person.rest[v * 3 + 2] > c.z - r * 0.1; uv[i * 2] = front ? 0.5 + ((person.rest[v * 3] - c.x) / r) * 0.49 : 0.01; uv[i * 2 + 1] = front ? 0.5 + ((person.rest[v * 3 + 1] - c.y) / r) * 0.49 : 0.01; });
  const eyes = surfaceOf(person, eyeTris, EYES.cornerVert, eyeN, uv);
  let lashes: Surface | null = null;
  if (lod === 0) {
    const up = new Float32Array(person.rest.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), lash = new Float32Array(LASHES.cornerVert.length * 2);
    // Hairs run away from the eyeball: 0 at the lid, 1 at the tip.
    LASHES.cornerVert.forEach((v, i) => { const { c, r } = ball(v), d = new THREE.Vector3().fromArray(person.rest, v * 3).distanceTo(c) / r; lash[i * 2] = (person.rest[v * 3] - c.x) / r; lash[i * 2 + 1] = Math.min(1, Math.max(0, (d - 1.02) / 0.42)); });
    lashes = surfaceOf(person, triangulate(LASHES.quads), LASHES.cornerVert, up, lash);
    lashes.geo.setAttribute('aLash', lashes.geo.getAttribute('uv')); lashes.geo.deleteAttribute('uv');
  }
  const hairTris = hair.index!.count / 3, hardTris = (hard.solid?.triangles ?? 0) + (hard.clear?.triangles ?? 0), lashTris = lashes?.triangles ?? 0;
  // What is left is shared between skin and cloth; a figure never goes over its budget.
  const left = LOD_BUDGET[lod] - 120 - hairTris - hardTris - lashTris - eyes.triangles, skinTris = visibleBody(person, outfit), shells = dress(person, outfit, lod);
  const clothFull = shells.reduce((s, x) => s + x.garment.quads.length / 2, 0), cloth = buildWardrobe(person, shells, Math.max(left * [0.5, 0.56, 0.56][lod], left - skinTris.length / 3, 0) > clothFull ? clothFull : Math.floor(Math.max(left * [0.5, 0.56, 0.56][lod], left - skinTris.length / 3)));
  const body = surfaceOf(person, simplify({ pos: person.rest, tris: skinTris, cornerVert: BODY.cornerVert, cornerUv: BODY.cornerUv, target: Math.floor(left - cloth.triangles), weight: detailAt(person, lod) }), BODY.cornerVert, normals, BODY.cornerUv);
  const { centre, knotDir, tied } = headShape(person, outfit.hair), hp = Float32Array.from(hair.getAttribute('position').array), hn = Float32Array.from(hair.getAttribute('normal').array);
  hair.setAttribute('aRest', new THREE.BufferAttribute(hp, 3)); hair.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hp.length), 3)); hair.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(hp.length), 3));
  hair.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.9);
  const t = { body: body.triangles, eyes: eyes.triangles, lashes: lashTris, hair: hairTris, cloth: cloth.triangles, hard: hardTris };
  return { person, body, eyes, lashes, hair, hairRest: { p: hp, n: hn }, cloth, hard, scalp: { centre, pole: tied ? knotDir : new THREE.Vector3(0.1, 0.93, -0.36).normalize() }, triangles: { ...t, total: Object.values(t).reduce((a, b) => a + b, 0) } };
};

export type Runners = ReturnType<typeof buildRunners>;
/** Moves a figure to a moment. Everything is worked out from the time, so frames can be drawn in any order. */
export const poseFigure = (f: Figure, input: PoseInput, runners: Runners, before: Runners | null = null): SolvedPose => {
  const pose = settlePose(f.person, { ...input, outline: f.cloth.outline }), rows = boneRows(f.person, pose), seat = seatOf(f.person, input);
  poseSurface(f.body, rows); poseSurface(f.eyes, rows); if (f.lashes) poseSurface(f.lashes, rows);
  if (seat) { const p = f.body.geo.getAttribute('position').array as Float32Array; for (let i = 0; i < p.length; i += 3) if (p[i + 1] < seat.top + 0.001 && p[i + 1] > seat.top - 0.05 && p[i + 2] < seat.front) p[i + 1] = seat.top + 0.001; }
  const head = BONE.head * 12, P = f.hair.getAttribute('position') as THREE.BufferAttribute, N = f.hair.getAttribute('normal') as THREE.BufferAttribute, p = P.array as Float32Array, n = N.array as Float32Array, { p: a, n: b } = f.hairRest;
  for (let i = 0; i < a.length; i += 3) for (let r = 0; r < 3; r++) { const e = head + r * 4; p[i + r] = rows[e] * a[i] + rows[e + 1] * a[i + 1] + rows[e + 2] * a[i + 2] + rows[e + 3]; n[i + r] = rows[e] * b[i] + rows[e + 1] * b[i + 1] + rows[e + 2] * b[i + 2]; }
  P.needsUpdate = true; N.needsUpdate = true;
  poseWardrobe(f.person, f.cloth, pose, input, runners, before);
  for (const r of [f.hard.solid, f.hard.clear]) if (r) poseHardParts(f.person, r, pose);
  return pose;
};
export { buildRunners };
