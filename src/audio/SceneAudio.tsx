import React from 'react';
import { getStaticFiles, Html5Audio, staticFile } from 'remotion';

/** Mixes made by scripts/audio/build_all.sh from AUDIO/scene_cues.json. Each one starts at its composition's first frame. */
export type SceneMix = 'a-life-in-motion' | 'hospital' | 'old-age' | 'street' | 'street-portrait' | 'street-rain';

/** Plays a composition's stereo mix. Renders nothing when the mix has not been built (public/audio/ is not in Git). */
export const SceneAudio: React.FC<{ mix: SceneMix; volume?: number }> = ({ mix, volume = 1 }) => {
  const file = `audio/${mix}.m4a`;
  return getStaticFiles().some((f) => f.name === file) ? <Html5Audio src={staticFile(file)} volume={volume} /> : null;
};
