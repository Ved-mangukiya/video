import React, { useMemo } from 'react';
import { npcOf } from '../characters/archetypes';
import { HumanFigure } from '../characters/HumanFigure';
import type { Outfit } from '../humans/Human';

export type StickmanPose = 'walk' | 'stand-relaxed' | 'chai-sip' | 'conversation';
export interface StickmanNPCProps {
  name: string; position: [number, number, number]; rotationY?: number; pose?: StickmanPose; time: number; phase?: number; heightScale?: number;
  shirtColor: string; pantsColor: string; stoleColor?: string; hasBag?: boolean; isKurta?: boolean;
}
/** A street passer-by described by a few colours. The old name is kept for callers; the person is a full figure. */
export const StickmanNPC: React.FC<StickmanNPCProps> = ({ name, position, rotationY, pose = 'stand-relaxed', time, phase, heightScale = 1, shirtColor, pantsColor, stoleColor, hasBag, isKurta }) => {
  const role = useMemo(() => {
    const npc = npcOf(name, 0, [], !!stoleColor), o = npc.outfit;
    const outfit: Outfit = {
      ...o, wrap: undefined, satchel: hasBag ? '#5a3820' : undefined,
      top: isKurta || stoleColor ? { ...o.top, sleeve: 1.85, hem: 'knee', slit: 0.24, collar: 'band', flare: 0.05, look: { color: shirtColor, placket: true } } : { ...o.top, sleeve: 1.4, hem: 'hip', slit: undefined, collar: 'shirt', look: { color: shirtColor, placket: true } },
      bottom: { length: 'full', look: { color: pantsColor } }, sashes: stoleColor ? [{ style: 'shoulder', side: -1, width: 0.15, drop: 0.7, offset: 0.024, look: { color: stoleColor } }] : undefined,
    };
    return { ...npc, outfit, scale: npc.scale * heightScale };
  }, [name, heightScale, shirtColor, pantsColor, stoleColor, hasBag, isKurta]);
  return <HumanFigure name={name} as={role} action={pose === 'stand-relaxed' ? 'stand' : pose} position={position} rotationY={rotationY} time={time} phase={phase} />;
};
