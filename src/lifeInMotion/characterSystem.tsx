import React from 'react';
import { ARJUN } from '../characters/archetypes';
import { HumanFigure } from '../characters/HumanFigure';
import type { Lod } from '../characters/bodyBuilder';
import { Newborn } from '../humans/Newborn';
import type { HumanAction, PoseInput } from '../humans/pose';

export { ARJUN };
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
  /** The action this one takes over from, so a walk ends in a stance instead of jumping into it. */
  settle?: PoseInput['settle'];
  breeze?: [number, number, number];
  detail?: Lod;
  clay?: boolean;
}> = ({ age, position, rotationY = 0, pose = 'stand', time, phase = 0, ...rest }) => {
  if (age === 'newborn') return <Newborn position={position} rotationY={rotationY} time={time} phase={phase} />;
  return (
    <HumanFigure
      name={`Protagonist_${age}`} as={ARJUN[age]} action={pose === 'sleep' ? 'lie' : pose}
      position={position} rotationY={rotationY} time={time} phase={phase} {...rest}
    />
  );
};
