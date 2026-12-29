import React, { useMemo } from 'react';
import * as THREE from 'three';
import { BODY, BONE, getPerson, SKIN_INDEX, triangulate, weldedQuads, quadNormals } from './humanMesh';
import { solvePose, skin } from './pose';
import { headShape } from './hair';
import { buildHairCards } from './hairCards';
import { simplify } from './simplify';
import { clothMaterial, hairCardMaterial, skinMaterial } from './materials';

const noise = (x: number, y: number) => Math.sin(x * 1.7 + Math.sin(y * 2.3) * 1.3) * 0.5 + Math.sin(y * 3.1 + x * 0.9) * 0.3 + Math.sin(x * 4.3 - y * 1.9) * 0.2;

/** A sleeping newborn, always fully swaddled: only the face shows. Lies along +Z with the head at +Z. */
export const Newborn: React.FC<{ position: [number, number, number]; rotationY?: number; time: number; phase?: number }> = ({ position, rotationY = 0, time, phase = 0 }) => {
  const built = useMemo(() => {
    const p = getPerson('arjun_infant');
    const pose = solvePose(p, { action: 'lie', time: 0.4 });
    const pos = skin(p, pose, p.rest, new Float32Array(p.rest.length));
    const nor = quadNormals(pos, weldedQuads(BODY), new Float32Array(pos.length));
    const FACE = new Set(['neck03', 'head', 'jaw', 'eye.L', 'eye.R', 'orbicularis03.L', 'orbicularis03.R'].map((b) => BONE[b])), keep: number[] = [];
    for (let q = 0; q < BODY.quads.length; q += 4) { const f = [0, 1, 2, 3].map((j) => BODY.quads[q + j]); if (f.every((c) => FACE.has(SKIN_INDEX[BODY.cornerVert[c] * 4]))) keep.push(...f); }
    const head = new THREE.BufferGeometry();
    const P = new Float32Array(BODY.cornerVert.length * 3), N = new Float32Array(P.length);
    BODY.cornerVert.forEach((v, i) => { for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos[v * 3 + k]; N[i * 3 + k] = nor[v * 3 + k]; } });
    head.setAttribute('position', new THREE.BufferAttribute(P, 3));
    head.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    head.setAttribute('uv', new THREE.BufferAttribute(BODY.cornerUv, 2));
    head.setIndex(new THREE.BufferAttribute(simplify({ pos: p.rest, tris: triangulate(keep), cornerVert: BODY.cornerVert, cornerUv: BODY.cornerUv, target: 4200 }), 1));

    // Blanket: a soft tapered cocoon with a hood lip around the face and diagonal wrap folds.
    const rows = 48, body = 40, cols = 48;
    const cloth: number[] = [], fold: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) {
      const t = Math.min(1, r / body);
      // Past the rim the cloth rolls over and runs in snugly around the head.
      const roll = Math.max(0, (r - body) / (rows - body)), inward = 1 - 0.42 * Math.sin(roll * Math.PI * 0.5), back = 0.008 * Math.sin(Math.min(1, roll * 3) * Math.PI) - 0.055 * roll;
      const z = -0.27 + 0.5 * t;
      const taper = Math.pow(Math.sin(Math.min(1, 0.06 + t * 1.25) * Math.PI * 0.5), 0.55) * (0.72 + 0.28 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.9));
      const hood = Math.max(0, (t - 0.72) / 0.28);
      for (let c = 0; c <= cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const up = Math.max(0, Math.sin(a));
        const f = noise(t * 9 + Math.cos(a) * 2.2, a * 1.5) * 0.0045 + 0.0035 * Math.sin(t * 26 + Math.cos(a) * 5);
        const rx = (0.103 * taper * (1 - 0.27 * hood * hood) + f) * inward, ry = (0.074 * taper * (1 + 0.04 * hood) + f) * inward;
        const flat = Math.sin(a) < 0 ? 0.72 : 1;
        cloth.push(Math.cos(a) * rx, 0.068 + Math.sin(a) * ry * flat, z + back - up * hood * 0.112);
        fold.push(0.35, 0, 0);
        if (r < rows && c < cols) { const i = r * (cols + 1) + c; idx.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1); }
      }
    }
    const wrap = new THREE.BufferGeometry();
    wrap.setAttribute('position', new THREE.Float32BufferAttribute(cloth, 3));
    wrap.setIndex(idx);
    wrap.computeVertexNormals();
    wrap.setAttribute('aRest', wrap.getAttribute('position'));
    wrap.setAttribute('aRestN', wrap.getAttribute('normal'));
    wrap.setAttribute('aFold', new THREE.Float32BufferAttribute(fold, 3));
    const hairSpec = { style: 'baby' as const };
    const hair = buildHairCards(p, hairSpec, { shell: 700, locks: 220, steps: 3, face: 0, round: 6 }), { centre } = headShape(p, hairSpec);
    hair.setAttribute('aRest', hair.getAttribute('position'));
    const skull = pose.joint[BONE.head];
    const o = new THREE.Vector3().fromArray(p.heads, BONE.head * 3).applyQuaternion(pose.rot[BONE.head]);
    return {
      head, wrap, strands: hair, skull, hairAt: skull.clone().sub(o), hairQ: pose.rot[BONE.head],
      skin: skinMaterial({ tone: '#c08f72', years: 0, female: false, hair: hairSpec, hairColor: '#2a1d16' }),
      hair: hairCardMaterial('#2a1d16', centre, new THREE.Vector3(0.1, 0.93, -0.36).normalize()),
      cloth: clothMaterial({ color: '#ded3bd', accent: '#a9b7a6', folds: 0.9, weave: 'wool' }),
    };
  }, []);
  const breath = 1 + 0.012 * Math.sin(time * 2.6 + phase);
  const s = 0.74;
  return (
    <group name="Newborn" position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={built.wrap} material={built.cloth} scale={[1, breath, 1]} castShadow receiveShadow />
      <group position={[0, 0.066, 0.115]} rotation={[0, 0, Math.PI]} scale={[s, s, s]}>
        <group rotation={[Math.PI / 2 - 0.28, 0, 0]}>
          <group position={[-built.skull.x, -built.skull.y, -built.skull.z]}>
            <mesh geometry={built.head} material={built.skin} castShadow receiveShadow />
            <group position={built.hairAt} quaternion={built.hairQ}>
              <mesh geometry={built.strands} material={built.hair} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
