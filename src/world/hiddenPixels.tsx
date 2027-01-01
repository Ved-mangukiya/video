import { useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { getInputProps } from 'remotion';

/** On unless REMOTION_HIDDEN_PIXELS=off, or the input prop {"hiddenPixels":"off"}. */
const isOn = () => (typeof process === 'undefined' ? undefined : process.env?.REMOTION_HIDDEN_PIXELS) !== 'off' && getInputProps().hiddenPixels !== 'off';

/**
 * Leaves out work that nobody can see. Mounted once in CinemaCanvas.
 *
 * A scene with a mirror (hospital floor, wet road) is drawn twice or more per frame, and three.js would make the same
 * shadow pictures again each time. Here the first pass of a frame makes them and the others use them.
 * They are made new for every frame, so parallel workers agree. The sun and the props do not move between the passes:
 * scripts/check_culling.mjs watches that. What was tried and left out: DOCUMENTATION/RENDER_SPEED_GUIDE.md.
 */
export const HiddenPixels: React.FC = () => {
  const gl = useThree((s) => s.gl);
  // Before every other useFrame, so the first pass of this frame, mirror or main, makes the shadows.
  useFrame(() => { gl.shadowMap.autoUpdate = !isOn(); gl.shadowMap.needsUpdate = true; }, -1000);
  useLayoutEffect(() => () => { gl.shadowMap.autoUpdate = true; }, [gl]);
  return null;
};
