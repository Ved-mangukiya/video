import React from 'react';
import { Outdoors, SKY, type SkyLook } from '../../world/Atmosphere';
import { setRoomMood } from './openings';
import type { SuratMood } from './worldConfig';

const LOOKS: Record<SuratMood, { look: SkyLook; rooms: number }> = {
  afternoon: { look: { ...SKY.lateAfternoon, density: 0.0068 }, rooms: 0 },
  'golden-hour': { look: { ...SKY.lateAfternoon, zenith: '#4a6a96', mid: '#a9a7ab', horizon: '#ecc794', sun: '#ffc98a', sunDir: [19, 7.2, 9], sunIntensity: 4.6, haze: '#d8c2a2', ambient: 1.05, density: 0.0075 }, rooms: 0.45 },
  'overcast-rain': { look: { ...SKY.monsoon, density: 0.0115 }, rooms: 0.8 },
};

/** Sky, sun, bounce light, haze and image-based reflections, all driven by one sky description. */
export const StreetLighting: React.FC<{ time: number; mood: SuratMood; wetness: number }> = ({ time, mood, wetness }) => {
  setRoomMood(LOOKS[mood].rooms);
  return <Outdoors look={LOOKS[mood].look} time={time} range={18} ahead={13} wet={wetness} />;
};
