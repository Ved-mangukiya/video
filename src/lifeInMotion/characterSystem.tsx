import React from 'react';
import { Human, type Outfit } from '../humans/Human';
import type { CastName } from '../humans/humanMesh';
import { Newborn } from '../humans/Newborn';
import type { HumanAction } from '../humans/pose';
import { WARDROBE } from '../humans/wardrobe';

export type ProtagonistAge =
  | 'newborn'
  | 'infancy'
  | 'early-childhood'
  | 'school-years'
  | 'adolescence'
  | 'young-adulthood'
  | 'family-life'
  | 'old-age';

export type CharacterPose = 'sleep' | HumanAction;

/** Continuity bible: Arjun keeps one face from infancy to 76; only MakeHuman's age shapes change. */
export const ARJUN: Record<Exclude<ProtagonistAge, 'newborn'>, { who: CastName; outfit: Outfit; stoop: number }> = {
  infancy: { who: 'arjun_infant', outfit: WARDROBE.arjunInfant, stoop: 0.03 },
  'early-childhood': { who: 'arjun_child', outfit: WARDROBE.arjunChild, stoop: 0 },
  'school-years': { who: 'arjun_school', outfit: WARDROBE.arjunSchool, stoop: 0 },
  adolescence: { who: 'arjun_teen', outfit: WARDROBE.arjunTeen, stoop: 0.05 },
  'young-adulthood': { who: 'arjun_young', outfit: WARDROBE.arjunYoung, stoop: 0 },
  'family-life': { who: 'arjun_family', outfit: WARDROBE.arjunFamily, stoop: 0.02 },
  'old-age': { who: 'arjun_old', outfit: WARDROBE.arjunOld, stoop: 0.2 },
};

export const Protagonist3D: React.FC<{
  age: ProtagonistAge;
  position: [number, number, number];
  rotationY?: number;
  pose?: CharacterPose;
  time: number;
  phase?: number;
  /** Metres per second; must match how fast the caller moves the figure. */
  speed?: number;
  seat?: number;
  desk?: number;
  look?: [number, number, number];
  breeze?: [number, number, number];
}> = ({ age, position, rotationY = 0, pose = 'stand', time, phase = 0, ...rest }) => {
  if (age === 'newborn') return <Newborn position={position} rotationY={rotationY} time={time} phase={phase} />;
  const { who, outfit, stoop } = ARJUN[age];
  return (
    <Human
      name={`Protagonist_${age}`} who={who} outfit={outfit} action={pose === 'sleep' ? 'lie' : pose}
      position={position} rotationY={rotationY} time={time} phase={phase} stoop={stoop} {...rest}
    />
  );
};
