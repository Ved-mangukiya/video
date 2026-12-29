import React from 'react';
import { Outdoors, SKY, type SkyLook } from '../../world/Atmosphere';
import { setRoomMood } from './openings';
import type { SuratMood } from './worldConfig';

const LOOKS: Record<SuratMood, { look: SkyLook; rooms: number }> = {
  afternoon: { look: { ...SKY.lateAfternoon, density: 0.0068 }, rooms: 0 },
  'golden-hour': { look: SKY.goldenHour, rooms: 0.45 },
  'overcast-rain': { look: { ...SKY.monsoon, density: 0.0115 }, rooms: 0.8 },
};

/** Sky, sun, bounce light, haze and image-based reflections, all driven by one sky description. */
export const StreetLighting: React.FC<{ time: number; mood: SuratMood; wetness: number }> = ({ time, mood, wetness }) => {
  setRoomMood(LOOKS[mood].rooms);
  return <Outdoors look={LOOKS[mood].look} time={time} range={18} ahead={13} wet={wetness} />;
};
