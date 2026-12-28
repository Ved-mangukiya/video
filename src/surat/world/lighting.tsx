import React from 'react';
import { Outdoors, SKY } from '../../world/Atmosphere';

/** Sky, sun, bounce light, haze and image-based reflections, all driven by one sky description. */
export const StreetLighting: React.FC<{ time: number; wet: boolean }> = ({ time, wet }) => (
  <Outdoors look={wet ? SKY.monsoon : SKY.lateAfternoon} time={time} range={18} ahead={13} />
);
