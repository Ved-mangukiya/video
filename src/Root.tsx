import React from 'react';
import { Composition } from 'remotion';
import studioConfig from '../config/studio.config.json';
import { DiagnosticTimeline2D } from './compositions/DiagnosticTimeline2D';
import { WrapperScene3D } from './compositions/WrapperScene3D';
import { StudioConfig, VideoCompositionProps } from './types';

const typedConfig = studioConfig as StudioConfig;

export const RemotionRoot: React.FC = () => {
  const fps = typedConfig.timing.fps || 30;
  const durationInFrames = Math.round(typedConfig.timing.demoDurationSec * fps);

  const defaultPortrait: VideoCompositionProps = {
    orientation: 'portrait',
    locale: 'en',
    config: typedConfig,
  };
  const defaultLandscape: VideoCompositionProps = {
    orientation: 'landscape',
    locale: 'en',
    config: typedConfig,
  };

  return (
    <>
      <Composition
        id="WrapperScene3D-Portrait"
        component={WrapperScene3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1080}
        height={1920}
        defaultProps={defaultPortrait}
      />
      <Composition
        id="WrapperScene3D-Landscape"
        component={WrapperScene3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={defaultLandscape}
      />
      <Composition
        id="DiagnosticTimeline2D-Portrait"
        component={DiagnosticTimeline2D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1080}
        height={1920}
        defaultProps={defaultPortrait}
      />
      <Composition
        id="DiagnosticTimeline2D-Landscape"
        component={DiagnosticTimeline2D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={defaultLandscape}
      />
    </>
  );
};
