import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { BODY, BONE, EYES, getPerson, LASHES, quadNormals, SKIN_INDEX, SKIN_WEIGHT, triangulate, weldedQuads, type CastName, type Person } from './humanMesh';
import { hash, skin, solvePose, type PoseInput, type SolvedPose } from './pose';
import { hemHeight, landmarks, limb, makeSash, makeShoes, makeTie, makeTop, makeTrousers, makeWrap, SOLE, type Garment, type P3, type SashOptions, type TopOptions, type TrouserOptions } from './garments';
import { subdivide, relax } from './surface';
import { ClothRunner, gridEdges, type Capsule } from './clothSim';
import { buildHair, FACE_V, type HairSpec } from './hair';
import { clothMaterial, eyeMaterial, hairMaterial, lashMaterial, skinMaterial, type ClothLook } from './materials';

export interface Outfit {
  top: TopOptions & { look: ClothLook };
  over?: TopOptions & { look: ClothLook };
  bottom?: TrouserOptions & { look: ClothLook };
  wrap?: { hem?: TopOptions['hem']; flare?: number; look: ClothLook };
  sashes?: Array<SashOptions & { look: ClothLook }>;
  tie?: string;
  feet: 'shoes' | 'sandals' | 'bare';
  shoeLook?: ClothLook;
  hair: HairSpec;
  hairColor: string;
  tone: string;
  iris?: string;
  stubble?: number;
  bindi?: boolean;
  spectacles?: boolean;
  headphones?: boolean;
  backpack?: string;
  satchel?: string;
  cane?: boolean;
  badge?: boolean;
}

export interface HumanProps extends PoseInput {
  who: CastName;
  outfit: Outfit;
  position?: [number, number, number];
  rotationY?: number;
  /** Outdoor breeze in m/s, in the character's own axes. */
  breeze?: [number, number, number];
  name?: string;
  castShadow?: boolean;
}

const BODY_WELDED = weldedQuads(BODY);
const EYES_WELDED = weldedQuads(EYES);

const spread = (g: THREE.BufferGeometry, corner: ArrayLike<number>, pos: Float32Array, nor: Float32Array) => {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  const P = p.array as Float32Array, N = n.array as Float32Array;
  for (let i = 0; i < corner.length; i++) {
    const v = corner[i] * 3;
    P[i * 3] = pos[v]; P[i * 3 + 1] = pos[v + 1]; P[i * 3 + 2] = pos[v + 2];
    N[i * 3] = nor[v]; N[i * 3 + 1] = nor[v + 1]; N[i * 3 + 2] = nor[v + 2];
  }
  p.needsUpdate = true; n.needsUpdate = true;
};
const blank = (count: number) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  // Skinned bounds change every frame; a fixed generous sphere keeps culling correct.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.8);
  return g;
};

/** Drops skin that clothing covers, so nothing pokes through and nobody is ever undressed. */
const visibleBody = (p: Person, o: Outfit): Uint32Array => {
  const { neck, crotch, k } = landmarks(p);
  const j = (b: string): P3 => [p.heads[BONE[b] * 3], p.heads[BONE[b] * 3 + 1], p.heads[BONE[b] * 3 + 2]];
  const sleeve = Math.max(o.top.sleeve, o.over?.sleeve ?? 0);
  const legEnd = o.wrap ? 1.9 : { short: 0.72, knee: 1.05, full: 1.965 }[o.bottom?.length ?? 'full'];
  const slope = o.top.collar === 'vneck' ? 0.75 : 0.42;
  const hidden = (v: number) => {
    const pos: P3 = [p.rest[v * 3], p.rest[v * 3 + 1], p.rest[v * 3 + 2]];
    const s = pos[0] >= 0 ? 'L' : 'R';
    const bone = SKIN_INDEX[v * 4];
    if (bone < BONE['clavicle.L'] && bone >= BONE.neck01 && pos[1] > neck[1] + 0.03 * k) return false;
    if (pos[1] < crotch - 0.05 * k && Math.abs(pos[0]) < 0.35 * k) {
      const t = limb(pos, j('upperleg01.' + s), j('lowerleg01.' + s), j('foot.' + s)).t;
      return t < legEnd - 0.1 || (o.feet === 'shoes' && pos[1] < j('foot.L')[1] + 0.004 * k);
    }
    const arm = limb(pos, j('upperarm01.' + s), j('lowerarm01.' + s), j('wrist.' + s));
    if (Math.abs(pos[0]) > Math.abs(j('upperarm01.L')[0]) * 0.95 && arm.t > 0) return arm.t < sleeve - 0.1;
    return pos[1] + slope * pos[2] < neck[1] - 0.022 * k + slope * neck[2];
  };
  const hide = new Map<number, boolean>();
  const keep: number[] = [];
  for (let q = 0; q < BODY.quads.length; q += 4) {
    const f = [BODY.quads[q], BODY.quads[q + 1], BODY.quads[q + 2], BODY.quads[q + 3]];
    const all = f.every((c) => { const v = BODY.cornerVert[c]; if (!hide.has(v)) hide.set(v, hidden(v)); return hide.get(v); });
    if (!all) keep.push(...f);
  }
  return triangulate(keep);
};

const legCapsules = (p: Person, pose: SolvedPose, pad: number): Capsule[] => {
  const k = p.height / 1.75;
  const cap = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): Capsule => ({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: ra * k + pad, rb: rb * k + pad });
  const j = (b: string) => pose.joint[BONE[b]];
  const back = new THREE.Vector3(0, -0.02, -0.028).multiplyScalar(k).applyQuaternion(pose.rot[BONE.root]);
  const out: Capsule[] = [cap(j('upperleg01.L').clone().add(back).setX(j('upperleg01.L').x * 0.8), j('upperleg01.R').clone().add(back).setX(j('upperleg01.R').x * 0.8), 0.098, 0.098)];
  for (const s of ['L', 'R']) out.push(cap(j('upperleg01.' + s), j('lowerleg01.' + s), 0.092, 0.066), cap(j('lowerleg01.' + s), j('foot.' + s), 0.062, 0.048));
  const spine = new THREE.Vector3(0, 0, -0.012 * k);
  out.push(cap(j('spine04').clone().add(spine), j('spine01').clone().add(spine), 0.108, 0.118));
  return out;
};

interface ClothPiece { garment: Garment; look: ClothLook; simulate: boolean; wrap?: boolean }

const Cloth: React.FC<{ person: Person; pose: SolvedPose; input: PoseInput; piece: ClothPiece; breeze: [number, number, number]; simKey: string }> = ({ person, pose, input, piece, breeze, simKey }) => {
  const { garment: g } = piece;
  const built = useMemo(() => {
    const count = g.rest.length / 3;
    const one = subdivide(g.quads, count);
    const restFine = one.apply(g.rest);
    const restN = quadNormals(restFine, one.quads, new Float32Array(restFine.length));
    // Folds gather at elbows, cuffs, knees and ankles. Third value marks sleeves.
    const J = (b: string): P3 => [person.heads[BONE[b] * 3], person.heads[BONE[b] * 3 + 1], person.heads[BONE[b] * 3 + 2]];
    const fold = new Float32Array(count * 3);
    const { crotch, k } = landmarks(person);
    const near = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
    const shoulderX = J('upperarm01.L')[0];
    for (let v = 0; v < count; v++) {
      const pos: P3 = [g.rest[v * 3], g.rest[v * 3 + 1], g.rest[v * 3 + 2]];
      const s = pos[0] >= 0 ? 'L' : 'R';
      if (Math.abs(pos[0]) > shoulderX * 0.8 && pos[1] > crotch - 0.05) {
        const a = limb(pos, J('upperarm01.' + s), J('lowerarm01.' + s), J('wrist.' + s));
        const inside = Math.min(1, Math.max(0, a.t * 5));
        fold[v * 3] = inside * Math.min(1, 0.15 + near(a.t, 1, 0.3) + 0.8 * near(a.t, 1.85, 0.16) + 0.35 * near(a.t, 0.2, 0.2));
        fold[v * 3 + 2] = a.t > 0.02 ? 1 : 0;
      } else if (pos[1] < crotch && !piece.simulate) {
        const a = limb(pos, J('upperleg01.' + s), J('lowerleg01.' + s), J('foot.' + s));
        fold[v * 3 + 1] = Math.min(1, 0.1 + 0.8 * near(a.t, 1.02, 0.2) + 0.95 * near(a.t, 1.88, 0.17)) * Math.min(1, (crotch - pos[1]) / (0.06 * k));
      }
    }
    const geo = blank(one.count);
    geo.setIndex(new THREE.BufferAttribute(triangulate(one.quads), 1));
    geo.setAttribute('aRest', new THREE.BufferAttribute(restFine, 3));
    geo.setAttribute('aRestN', new THREE.BufferAttribute(restN, 3));
    geo.setAttribute('aFold', new THREE.BufferAttribute(one.apply(fold, 3), 3));
    return { one, geo, posed: new Float32Array(g.rest.length) };
  }, [g, person, piece.simulate]);

  const material = useMemo(() => clothMaterial(piece.look), [piece.look]);

  const runner = useMemo(() => {
    const h = g.hang;
    if (!h || !piece.simulate) return null;
    const n = h.ids.length;
    const rest = new Float32Array(n * 3), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), free = new Float32Array(n);
    h.ids.forEach((v, i) => {
      rest.set(g.rest.subarray(v * 3, v * 3 + 3), i * 3);
      idx.set(g.index.subarray(v * 4, v * 4 + 4), i * 4);
      wgt.set(g.weight.subarray(v * 4, v * 4 + 4), i * 4);
      free[i] = i < h.cols ? 0 : 1;
    });
    let poseAt: SolvedPose = pose, stamp = Number.NaN;
    const solve = (t: number) => { if (t !== stamp) { poseAt = solvePose(person, { ...input, time: t }); stamp = t; } return poseAt; };
    const seated = input.action === 'sit' || input.action === 'study';
    const forward = input.action === 'walk' || input.action === 'cane-walk' ? -(input.speed ?? 0.8) : 0;
    return new ClothRunner({
      rest, free, ...gridEdges(h.rows, h.cols, h.loop, h.loop ? 0.3 : 0.2),
      targets: (t, out) => { skin(person, solve(t), rest, out, idx, wgt); },
      colliders: (t) => legCapsules(person, solve(t), h.loop ? 0.014 : 0.034),
      wind: (t, x, y, z, out) => {
        const gust = 0.55 + 0.45 * Math.sin(t * 1.3 + x * 2.1) * Math.sin(t * 0.47 + 1.3) + 0.2 * Math.sin(t * 3.1 + y * 4 + z * 2);
        out[0] = breeze[0] * gust; out[1] = breeze[1] * gust; out[2] = breeze[2] * gust + forward;
      },
      drag: 2.6, shape: seated ? 14 : h.loop ? 1.6 : 0.8, floor: 0.012,
    });
    // The solver depends on the action, not on the current frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, person, simKey]);

  const { posed, one, geo } = built;
  skin(person, pose, g.rest, posed, g.index, g.weight);
  relax(posed, g.near, 2, (v) => (g.border[v] ? 0 : 0.35));
  if (runner && g.hang) {
    const x = runner.at(input.time);
    g.hang.ids.forEach((v, i) => { if (i >= g.hang!.cols) for (let k = 0; k < 3; k++) posed[v * 3 + k] = x[i * 3 + k]; });
  }
  const fine = one.apply(posed);
  const p = geo.getAttribute('position') as THREE.BufferAttribute, n = geo.getAttribute('normal') as THREE.BufferAttribute;
  (p.array as Float32Array).set(fine);
  quadNormals(fine, one.quads, n.array as Float32Array);
  p.needsUpdate = true; n.needsUpdate = true;
  return <mesh geometry={geo} material={material} castShadow receiveShadow />;
};

/** Children are placed in rest-pose metres and follow one bone. */
const OnBone: React.FC<{ person: Person; pose: SolvedPose; bone: string; children: React.ReactNode }> = ({ person, pose, bone, children }) => {
  const b = BONE[bone];
  const q = pose.rot[b];
  const o = new THREE.Vector3().fromArray(person.heads, b * 3).applyQuaternion(q);
  return <group position={pose.joint[b].clone().sub(o)} quaternion={q}>{children}</group>;
};

const Rod: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; r: number; color: string; metal?: number; rough?: number }> = ({ a, b, r, color, metal = 0, rough = 0.5 }) => (
  <mesh castShadow position={a.clone().add(b).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())}>
    <cylinderGeometry args={[r, r * 0.9, a.distanceTo(b), 12]} />
    <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
  </mesh>
);

const faceCorner = (u: number, v: number) => {
  let best = 0, score = 9;
  for (let i = 0; i < BODY.cornerVert.length; i++) { const d = Math.hypot(BODY.cornerUv[i * 2] - u, BODY.cornerUv[i * 2 + 1] - v); if (d < score) { score = d; best = BODY.cornerVert[i]; } }
  return best;
};

const grip = (pose: SolvedPose, s: 'L' | 'R') =>
  pose.tail[BONE['finger1-3.' + s]].clone().add(pose.joint[BONE['finger2-3.' + s]]).add(pose.joint[BONE['finger3-2.' + s]]).multiplyScalar(1 / 3);

const Accessories: React.FC<{ person: Person; pose: SolvedPose; outfit: Outfit; input: PoseInput }> = ({ person, pose, outfit: o, input }) => {
  const k = person.height / 1.75;
  const rest = (b: string) => new THREE.Vector3().fromArray(person.heads, BONE[b] * 3);
  const eyeL = rest('eye.L'), eyeR = rest('eye.R');
  const { shoulder, waist } = landmarks(person);
  const headTop = person.height, mid = (headTop + rest('head').y) / 2;
  const bindi = useMemo(() => new THREE.Vector3().fromArray(person.rest, faceCorner(0.8185, FACE_V) * 3), [person]);
  const earX = useMemo(() => { let m = 0; for (const v of BODY.cornerVert) if (SKIN_INDEX[v * 4] === BONE.head) m = Math.max(m, person.rest[v * 3]); return m; }, [person]);
  const gR = grip(pose, 'R'), gL = grip(pose, 'L');
  const eyeZ = eyeL.z + 0.031 * Math.sqrt(k);
  const lens = 0.0225 * Math.sqrt(k);
  return (
    <group>
      {o.spectacles && (
        <OnBone person={person} pose={pose} bone="head">
          {[eyeL, eyeR].map((e, i) => (
            <group key={i} position={[e.x * 1.03, e.y - 0.004, eyeZ]} rotation={[-0.08, (i ? -1 : 1) * 0.1, 0]}>
              <mesh castShadow scale={[1.12, 0.88, 1]}><torusGeometry args={[lens, 0.0013, 8, 36]} /><meshStandardMaterial color="#2a211a" roughness={0.35} metalness={0.4} /></mesh>
              <mesh scale={[1.12, 0.88, 1]}><circleGeometry args={[lens, 28]} /><meshPhysicalMaterial color="#ffffff" transparent opacity={0.1} roughness={0.02} specularIntensity={1} depthWrite={false} /></mesh>
              <Rod a={new THREE.Vector3((i ? -1 : 1) * lens * 1.1, 0.004, 0)} b={new THREE.Vector3((i ? -1 : 1) * (earX - 0.011 - Math.abs(e.x)), 0.01, -0.085 * Math.sqrt(k))} r={0.0013} color="#2a211a" />
            </group>
          ))}
          <Rod a={new THREE.Vector3(-(eyeL.x * 1.03 - lens * 1.1), eyeL.y + 0.001, eyeZ + 0.001)} b={new THREE.Vector3(eyeL.x * 1.03 - lens * 1.1, eyeL.y + 0.001, eyeZ + 0.001)} r={0.0014} color="#2a211a" />
        </OnBone>
      )}
      {o.bindi && (
        <OnBone person={person} pose={pose} bone="head">
          <mesh position={[0, bindi.y, bindi.z + 0.0012]}><circleGeometry args={[0.0036, 18]} /><meshStandardMaterial color="#7a1016" roughness={0.7} /></mesh>
        </OnBone>
      )}
      {o.headphones && (
        <OnBone person={person} pose={pose} bone="head">
          <mesh castShadow position={[0, mid + 0.008, eyeL.z - 0.075]} scale={[(earX + 0.006) / 0.1, (headTop - mid + 0.012) / 0.1, 1]}><torusGeometry args={[0.1, 0.0075, 10, 40, Math.PI]} /><meshStandardMaterial color="#202226" roughness={0.45} /></mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (earX + 0.001), mid - 0.006, eyeL.z - 0.075]} rotation={[0, 0, Math.PI / 2]}>
              <mesh castShadow><cylinderGeometry args={[0.037, 0.037, 0.022, 28]} /><meshStandardMaterial color="#26282c" roughness={0.4} /></mesh>
              <mesh position={[0, s * 0.013, 0]}><torusGeometry args={[0.024, 0.012, 10, 24]} /><meshStandardMaterial color="#141416" roughness={0.8} /></mesh>
            </group>
          ))}
        </OnBone>
      )}
      {o.backpack && (
        <OnBone person={person} pose={pose} bone="spine02">
          <group position={[0, (shoulder[1] + waist) / 2 - 0.005 * k, -0.185 * k]}>
            <RoundedBox args={[0.29 * k, 0.4 * k, 0.13 * k]} radius={0.045 * k} smoothness={5} castShadow receiveShadow><meshStandardMaterial color={o.backpack} roughness={0.85} /></RoundedBox>
            <RoundedBox args={[0.23 * k, 0.19 * k, 0.06 * k]} radius={0.026 * k} smoothness={5} position={[0, -0.075 * k, -0.075 * k]} castShadow><meshStandardMaterial color={o.backpack} roughness={0.8} /></RoundedBox>
            <mesh position={[0, 0.026 * k, -0.103 * k]}><boxGeometry args={[0.2 * k, 0.004, 0.004]} /><meshStandardMaterial color="#b9b2a4" metalness={0.8} roughness={0.35} /></mesh>
            <mesh position={[0, 0.205 * k, -0.005]}><torusGeometry args={[0.028 * k, 0.006 * k, 8, 20, Math.PI]} /><meshStandardMaterial color="#22252a" roughness={0.9} /></mesh>
          </group>
        </OnBone>
      )}
      {o.satchel && (
        <OnBone person={person} pose={pose} bone="root">
          <group position={[-0.225 * k, waist - 0.16 * k, 0.01]} rotation={[0, 0, -0.04]}>
            <RoundedBox args={[0.085 * k, 0.24 * k, 0.33 * k]} radius={0.02} smoothness={4} castShadow><meshStandardMaterial color={o.satchel} roughness={0.5} /></RoundedBox>
            <RoundedBox args={[0.02, 0.15 * k, 0.33 * k]} radius={0.009} position={[-0.043 * k, 0.05 * k, 0]} castShadow><meshStandardMaterial color={o.satchel} roughness={0.42} /></RoundedBox>
            <mesh position={[-0.056 * k, -0.02 * k, 0]}><boxGeometry args={[0.004, 0.02, 0.03]} /><meshStandardMaterial color="#b08a4a" metalness={0.9} roughness={0.3} /></mesh>
          </group>
        </OnBone>
      )}
      {o.cane && (() => {
        const tip = new THREE.Vector3(gR.x - 0.02 * k, 0.004 - SOLE, gR.z + 0.1 * k);
        const top = gR.clone().add(new THREE.Vector3(0, 0.03 * k, -0.005));
        return (
          <group>
            <Rod a={top} b={tip} r={0.0105} color="#4a2f1c" rough={0.32} />
            <mesh castShadow position={top.clone().add(new THREE.Vector3(0, 0, 0.034))} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.034, 0.0105, 10, 24, Math.PI]} /><meshStandardMaterial color="#4a2f1c" roughness={0.32} /></mesh>
            <mesh position={tip.clone().add(new THREE.Vector3(0, 0.012, 0))}><cylinderGeometry args={[0.013, 0.015, 0.026, 14]} /><meshStandardMaterial color="#1b1a19" roughness={0.9} /></mesh>
          </group>
        );
      })()}
      {input.action === 'chai-sip' && (
        <group position={gR} rotation={[-0.45 * Math.max(0, Math.min(1, (gR.y - pose.joint[BONE.spine01].y) / (0.12 * k))), 0, 0]}>
          <mesh castShadow><cylinderGeometry args={[0.028, 0.021, 0.078, 24, 1, true]} /><meshPhysicalMaterial color="#eef4f2" transparent opacity={0.32} roughness={0.05} side={THREE.DoubleSide} specularIntensity={1} /></mesh>
          <mesh position={[0, -0.006, 0]}><cylinderGeometry args={[0.0255, 0.0205, 0.058, 24]} /><meshStandardMaterial color="#9a5a2c" roughness={0.25} /></mesh>
        </group>
      )}
      {input.action === 'clipboard' && (() => {
        const c = gL.clone().lerp(gR, 0.35).add(new THREE.Vector3(0, 0.0, 0.0));
        return (
          <group position={c} rotation={[-0.75, 0.05, 0]}>
            <RoundedBox args={[0.225, 0.315, 0.005]} radius={0.0024} castShadow><meshStandardMaterial color="#6b4a2f" roughness={0.6} /></RoundedBox>
            <mesh position={[0, -0.008, 0.0042]}><planeGeometry args={[0.205, 0.285]} /><meshStandardMaterial color="#f1eee4" roughness={0.9} /></mesh>
            {Array.from({ length: 11 }, (_, i) => <mesh key={i} position={[-0.012 - 0.02 * hash(i), 0.09 - i * 0.02, 0.0046]}><planeGeometry args={[0.15 - 0.04 * hash(i), 0.0016]} /><meshStandardMaterial color="#5a6470" roughness={1} /></mesh>)}
            <mesh position={[0, 0.147, 0.008]} castShadow><boxGeometry args={[0.09, 0.024, 0.01]} /><meshStandardMaterial color="#b8bcc0" metalness={0.9} roughness={0.3} /></mesh>
          </group>
        );
      })()}
      {input.action === 'study' && <Rod a={gR.clone().add(new THREE.Vector3(0.012, -0.035, 0.02))} b={gR.clone().add(new THREE.Vector3(-0.035, 0.075, -0.045))} r={0.0036} color="#20304e" />}
      {o.badge && (
        <OnBone person={person} pose={pose} bone="spine02">
          <mesh position={[0.075 * k, (shoulder[1] * 2 + waist) / 3, 0.142 * k]} rotation={[-0.1, 0.25, 0]}><boxGeometry args={[0.052, 0.034, 0.003]} /><meshStandardMaterial color="#e9ecec" roughness={0.35} /></mesh>
        </OnBone>
      )}
      {o.feet === 'sandals' && (['L', 'R'] as const).map((s) => {
        const f = rest('foot.' + s), t = new THREE.Vector3().fromArray(person.tails, BONE['toe3-1.' + s] * 3);
        const dir = t.clone().sub(f).setY(0), len = dir.length() + 0.085 * k;
        const c = f.clone().add(t).multiplyScalar(0.5).setY(0).addScaledVector(dir.clone().normalize(), -0.016 * k);
        return (
          <OnBone key={s} person={person} pose={pose} bone={'foot.' + s}>
            <group position={c} rotation={[0, Math.atan2(dir.x, dir.z), 0]}>
              <RoundedBox args={[0.098 * k, SOLE, len]} radius={0.006} position={[0, -SOLE / 2, 0]} castShadow><meshStandardMaterial color="#5b3b22" roughness={0.6} /></RoundedBox>
              {[0.05, 0.012].map((z, i) => <mesh key={i} position={[0, 0.012 * k, z * k]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.75 + i * 0.35]} castShadow><cylinderGeometry args={[0.047 * k, 0.049 * k, 0.024 * k, 24, 1, true, -Math.PI / 2, Math.PI]} /><meshStandardMaterial color="#4a2d18" roughness={0.55} side={THREE.DoubleSide} /></mesh>)}
            </group>
          </OnBone>
        );
      })}
    </group>
  );
};

const buildParts = (person: Person, outfit: Outfit) => {
    const body = blank(BODY.cornerVert.length);
    body.setAttribute('uv', new THREE.BufferAttribute(BODY.cornerUv, 2));
    body.setIndex(new THREE.BufferAttribute(visibleBody(person, outfit), 1));
    const eyes = blank(EYES.cornerVert.length);
    const uv = new Float32Array(EYES.cornerVert.length * 2);
    const side = (v: number) => (person.rest[v * 3] > 0 ? 'eye.L' : 'eye.R');
    const centre: Record<string, { c: THREE.Vector3; r: number; n: number }> = { 'eye.L': { c: new THREE.Vector3(), r: 0, n: 0 }, 'eye.R': { c: new THREE.Vector3(), r: 0, n: 0 } };
    const seen = new Set(EYES.cornerVert);
    const lo: Record<string, THREE.Box3> = { 'eye.L': new THREE.Box3(), 'eye.R': new THREE.Box3() };
    seen.forEach((v) => lo[side(v)].expandByPoint(new THREE.Vector3().fromArray(person.rest, v * 3)));
    for (const s of ['eye.L', 'eye.R']) { lo[s].getCenter(centre[s].c); centre[s].r = (lo[s].max.x - lo[s].min.x) / 2; }
    EYES.cornerVert.forEach((v, i) => {
      const e = centre[side(v)];
      const front = person.rest[v * 3 + 2] > e.c.z - e.r * 0.1;
      uv[i * 2] = front ? 0.5 + ((person.rest[v * 3] - e.c.x) / e.r) * 0.49 : 0.01;
      uv[i * 2 + 1] = front ? 0.5 + ((person.rest[v * 3 + 1] - e.c.y) / e.r) * 0.49 : 0.01;
    });
    eyes.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    eyes.setIndex(new THREE.BufferAttribute(triangulate(EYES.quads), 1));
    const lashes = blank(LASHES.cornerVert.length);
    lashes.setIndex(new THREE.BufferAttribute(triangulate(LASHES.quads), 1));
    const eyeLash = new Float32Array(LASHES.cornerVert.length * 2);
    LASHES.cornerVert.forEach((v, i) => {
      // Hairs run away from the eyeball: 0 at the lid, 1 at the tip.
      const e = centre[side(v)];
      const d = Math.hypot(person.rest[v * 3] - e.c.x, person.rest[v * 3 + 1] - e.c.y, person.rest[v * 3 + 2] - e.c.z) / e.r;
      eyeLash[i * 2] = (person.rest[v * 3] - e.c.x) / e.r;
      eyeLash[i * 2 + 1] = Math.min(1, Math.max(0, (d - 1.02) / 0.42));
    });
    lashes.setAttribute('aLash', new THREE.BufferAttribute(eyeLash, 2));
    const strands = buildHair(person, outfit.hair);

    const cloth: ClothPiece[] = [];
    const { waist, k } = landmarks(person);
    const belt = outfit.top.hem === 'waist' && outfit.feet === 'shoes' ? { beltY: waist + (0.012 - 0.032) * k } : {};
    if (outfit.bottom) cloth.push({ garment: makeTrousers(person, outfit.bottom), look: { ...outfit.bottom.look, ...belt }, simulate: false });
    if (outfit.wrap) cloth.push({ garment: makeWrap(person, outfit.wrap.hem, outfit.wrap.flare), look: { ...outfit.wrap.look, hemY: 0.03 }, simulate: true, wrap: true });
    const long = (t: TopOptions) => t.hem === 'thigh' || t.hem === 'knee' || t.hem === 'calf' || t.hem === 'ankle';
    cloth.push({ garment: makeTop(person, outfit.top), look: { ...outfit.top.look, ...(long(outfit.top) ? { placketEnd: waist + 0.12 * k, hemY: (hemHeight(person, outfit.top.hem)) } : {}) }, simulate: long(outfit.top) });
    if (outfit.over) cloth.push({ garment: makeTop(person, { ease: 0.021, ...outfit.over }), look: outfit.over.look, simulate: long(outfit.over) });
    for (const s of outfit.sashes ?? []) cloth.push({ garment: makeSash(person, s), look: s.look, simulate: true });
    if (outfit.backpack) for (const side of [1, -1] as const) cloth.push({ garment: makeSash(person, { style: 'strap', side, width: 0.045, offset: 0.024 }), look: { color: outfit.backpack, weave: 'denim', folds: 0.1 }, simulate: false });
    if (outfit.tie) cloth.push({ garment: makeTie(person), look: { color: outfit.tie, weave: 'silk', folds: 0.15 }, simulate: false });
    if (outfit.feet === 'shoes') cloth.push({ garment: makeShoes(person), look: { color: '#2a211c', weave: 'leather', folds: 0.12, soleY: -0.004, ...outfit.shoeLook }, simulate: false });

    const materials = {
      skin: skinMaterial({ tone: outfit.tone, years: person.years, female: person.gender === 'female', hair: outfit.hair, hairColor: outfit.hairColor, stubble: outfit.stubble }),
      eye: eyeMaterial(outfit.iris ?? '#4a2c17', person.years),
      hair: hairMaterial(outfit.hairColor),
lash: lashMaterial(person.gender === 'female' ? 0.95 : 0.7),
    };
    return { body, eyes, lashes, strands, cloth, materials, posed: new Float32Array(person.rest.length), normals: new Float32Array(person.rest.length) };
};

/** A complete clothed person: MakeHuman body, strand hair, tailored and simulated cloth. */
export const Human: React.FC<HumanProps> = ({ who, outfit, position = [0, 0, 0], rotationY = 0, breeze = [0, 0, 0], name, ...given }) => {
  const wide = outfit.wrap || (outfit.top.hem !== 'waist' && outfit.top.hem !== 'hip');
  const input: PoseInput = { armOut: wide ? 0.2 : 0.11, ...given };
  const person = getPerson(who);
  const pose = solvePose(person, input);
  const simKey = [input.action, input.phase, input.speed, input.stoop, input.seat, ...breeze].join('|');

  const parts = useMemo(() => buildParts(person, outfit), [person, outfit]);

  const { posed, normals } = parts;
  skin(person, pose, person.rest, posed, SKIN_INDEX, SKIN_WEIGHT);
  quadNormals(posed, BODY_WELDED, normals);
  spread(parts.body, BODY.cornerVert, posed, normals);
  spread(parts.lashes, LASHES.cornerVert, posed, normals.fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)));
  quadNormals(posed, EYES_WELDED, normals);
  spread(parts.eyes, EYES.cornerVert, posed, normals);

  return (
    <group name={name ?? `Human_${who}`} position={[position[0], position[1] + (outfit.feet === 'bare' ? 0 : SOLE), position[2]]} rotation={[0, rotationY, 0]}>
      <mesh geometry={parts.body} material={parts.materials.skin} castShadow receiveShadow />
      <mesh geometry={parts.eyes} material={parts.materials.eye} receiveShadow />
      <mesh geometry={parts.lashes} material={parts.materials.lash} />
      <OnBone person={person} pose={pose} bone="head">
        <mesh geometry={parts.strands.hair} material={parts.materials.hair} castShadow receiveShadow />
        <mesh geometry={parts.strands.brows} material={parts.materials.hair} receiveShadow />
      </OnBone>
      {parts.cloth.map((piece, i) => <Cloth key={i} person={person} pose={pose} input={input} piece={piece} breeze={breeze} simKey={simKey} />)}
      <Accessories person={person} pose={pose} outfit={outfit} input={input} />
    </group>
  );
};
