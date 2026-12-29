import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildFigure, buildRunners, heldBy, lodAt, poseFigure, type Lod } from '../characters/bodyBuilder';
import { SOLE, type SashOptions, type TopOptions, type TrouserOptions } from './garments';
import type { HairSpec } from './hair';
import { getPerson, type CastName } from './humanMesh';
import { clearMaterial, clothMaterial, eyeMaterial, hairCardMaterial, hardMaterial, lashMaterial, skinMaterial, type ClothLook } from './materials';
import { paceOf, type PoseInput } from './pose';

export interface Outfit {
  top: TopOptions & { look: ClothLook };
  over?: TopOptions & { look: ClothLook };
  bottom?: TrouserOptions & { look: ClothLook };
  wrap?: { hem?: TopOptions['hem']; flare?: number; look: ClothLook };
  sashes?: Array<SashOptions & { look: ClothLook }>;
  tie?: string;
  /** Tailored jacket worn instead of `top` and `over`. */
  jacket?: { color: string; shirt: string; tie?: string; button?: string };
  trainers?: boolean;
  feet: 'shoes' | 'sandals' | 'bare';
  shoeLook?: Partial<ClothLook>;
  hair: HairSpec;
  hairColor: string;
  tone: string;
  iris?: string;
  stubble?: number;
  /** Worry in the face, 0..1. */
  strain?: number;
  bindi?: boolean;
  spectacles?: boolean;
  headphones?: boolean;
  backpack?: string;
  satchel?: string;
  cane?: boolean;
  badge?: boolean;
  stethoscope?: boolean;
  pocketPen?: boolean;
  watch?: boolean;
}

export interface HumanProps extends PoseInput {
  who: CastName;
  outfit: Outfit;
  position?: [number, number, number];
  rotationY?: number;
  /** Outdoor breeze in m/s, in the character's own axes. */
  breeze?: [number, number, number];
  name?: string;
  /** Overall size, for small differences between people who share a build. */
  scale?: number;
  castShadow?: boolean;
  /** Level of detail: 0 within 5 m, 1 up to 14 m, 2 beyond. Give the closest approach of a shot; without it the current distance decides. */
  detail?: Lod;
  /** Plain grey on everything, to judge shape alone. */
  clay?: boolean;
}

let shared: { cloth: THREE.Material; hard: THREE.Material; clear: THREE.Material; clay: THREE.Material } | null = null;
const common = () => (shared ??= { cloth: clothMaterial(), hard: hardMaterial(), clear: clearMaterial(), clay: new THREE.MeshStandardMaterial({ color: '#B8B3AA', roughness: 0.85, metalness: 0, side: THREE.DoubleSide }) });

/** A complete clothed person: MakeHuman body, hair, layered and simulated cloth, and what they carry. Six draw calls at most. */
export const Human: React.FC<HumanProps> = ({ who, outfit: worn, position = [0, 0, 0], rotationY = 0, breeze = [0, 0, 0], name, detail, scale = 1, clay = false, castShadow = true, ...given }) => {
  // An outfit written inside a scene is a new object in every frame. Building a person takes about a second, so only a change in what is worn counts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outfit = useMemo(() => worn, [JSON.stringify(worn)]);
  const camera = useThree((s) => s.camera), person = getPerson(who), wide = outfit.wrap || (outfit.top.hem !== 'waist' && outfit.top.hem !== 'hip'), skirted = outfit.wrap ? 0.012 : wide ? 0.006 : 0;
  const per = (x?: number) => (x === undefined ? x : x / scale), wrist = (p?: [number, number, number]) => p?.map((x) => x / scale) as [number, number, number] | undefined;
  // The figure is posed at its own size, so distances given in metres are divided by the scale. Heights of seats and desks
  // count from the ground, but the figure itself starts on top of its soles.
  const sole = outfit.feet === 'bare' ? 0 : SOLE, above = (y?: number) => (y === undefined ? y : y / scale - sole);
  const input: PoseInput = { armOut: wide || outfit.wrap ? 0.09 : 0.055, sole, lap: skirted, ...given, speed: per(given.speed), seat: above(given.seat), desk: above(given.desk), cushion: per(given.cushion), handL: wrist(given.handL), handR: wrist(given.handR), footL: wrist(given.footL), footR: wrist(given.footR) };
  const lod = detail ?? lodAt(camera.position.distanceTo(new THREE.Vector3(...position))), held = heldBy(outfit, input), carry = held.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const figure = useMemo(() => buildFigure(person, outfit, lod, held), [person, outfit, lod, carry]);
  const simKey = [input.action, input.phase, input.speed, input.stoop, input.seat, input.cushion, input.desk, ...breeze].join('|');
  // The cloth depends on the action, not on the current frame.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runners = useMemo(() => buildRunners(person, figure.cloth, input, breeze), [figure, simKey]);
  const left = input.settle?.from;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const before = useMemo(() => (left ? buildRunners(person, figure.cloth, { ...input, action: left }, breeze) : null), [figure, simKey, left]);
  const own = useMemo(() => ({
    skin: skinMaterial({ tone: outfit.tone, years: person.years, female: person.gender === 'female', hair: outfit.hair, hairColor: outfit.hairColor, stubble: outfit.stubble, strain: outfit.strain }), eye: eyeMaterial(outfit.iris ?? '#4a2c17', person.years),
    hair: hairCardMaterial(outfit.hairColor, figure.scalp.centre, figure.scalp.pole), lash: lashMaterial(person.gender === 'female' ? 0.95 : 0.7),
  }), [person, outfit, figure]);
  poseFigure(figure, input, runners, before);
  const m = common(), pace = paceOf(input), cs = Math.cos(rotationY), sn = Math.sin(rotationY), on = <T,>(x: T) => (clay ? m.clay : x);
  return (
    <group name={name ?? `Human_${who}`} position={[position[0] + (pace.x * cs + pace.z * sn) * scale, position[1] + (input.sole ?? 0) * scale, position[2] + (pace.z * cs - pace.x * sn) * scale]} rotation={[0, rotationY + pace.yaw, 0]} scale={scale} userData={{ triangles: figure.triangles, lod }}>
      <mesh geometry={figure.body.geo} material={on(own.skin)} castShadow={castShadow} receiveShadow />
      <mesh geometry={figure.eyes.geo} material={on(own.eye)} receiveShadow />
      {figure.lashes && !clay && <mesh geometry={figure.lashes.geo} material={own.lash} />}
      <mesh geometry={figure.hair} material={on(own.hair)} castShadow={castShadow} receiveShadow />
      <mesh geometry={figure.cloth.geo} material={on(m.cloth)} castShadow={castShadow} receiveShadow />
      {figure.hard.solid && <mesh geometry={figure.hard.solid.geo} material={on(m.hard)} castShadow={castShadow} receiveShadow />}
      {figure.hard.clear && <mesh geometry={figure.hard.clear.geo} material={m.clear} />}
    </group>
  );
};
