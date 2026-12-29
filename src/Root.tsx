import React from 'react';
import { Composition } from 'remotion';
import studioConfig from '../config/studio.config.json';
import {
  ALifeInMotionFilm,
  CharacterLineup3D,
  Stage01HospitalFilm,
  Stage08OldAgeFilm,
  SuratWetRain3D,
} from './compositions/ALifeInMotion';
import { DiagnosticTimeline2D } from './compositions/DiagnosticTimeline2D';
import { PropsShowcase3D } from './compositions/PropsShowcase3D';
import { SuratStreet3D } from './compositions/SuratStreet3D';
import { WrapperScene3D } from './compositions/WrapperScene3D';
import { VehiclesQA, type VehiclesQAProps } from './surat/vehicles/VehiclesQA';
import { HospitalWorldQA } from './lifeInMotion/stages/hospital/HospitalQA';
import { CharacterQA } from './characters/CharacterQA';
import { StreetWorldQA } from './surat/world/WorldQA';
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

  const vehicleQA: VehiclesQAProps = { vehicleFilter: 'all', detail: 'hero', dustAmount: 0.25, wetness: 0, locale: 'en' };

  return (
    <>
      <Composition id="VehiclesQA-Landscape" component={VehiclesQA} durationInFrames={40} fps={30} width={1920} height={1080} defaultProps={vehicleQA} />
      <Composition id="VehiclesQA-Portrait" component={VehiclesQA} durationInFrames={40} fps={30} width={1080} height={1920} defaultProps={vehicleQA} />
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
        id="ALifeInMotion-Landscape"
        component={ALifeInMotionFilm}
        durationInFrames={70 * fps}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="Stage01-Hospital-Landscape"
        component={Stage01HospitalFilm}
        durationInFrames={12 * fps}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="Stage01-Hospital-Portrait"
        component={Stage01HospitalFilm}
        defaultProps={{ portrait: true, locale: 'hi' as const }}
        durationInFrames={12 * fps}
        fps={fps}
        width={1080}
        height={1920}
      />
      <Composition
        id="HospitalWorldQA-Portrait"
        component={HospitalWorldQA}
        defaultProps={{ portrait: true }}
        durationInFrames={8}
        fps={fps}
        width={1080}
        height={1920}
      />
      <Composition
        id="HospitalWorldQA-Landscape"
        component={HospitalWorldQA}
        defaultProps={{ portrait: false }}
        durationInFrames={2}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="Stage08-OldAge-Landscape"
        component={Stage08OldAgeFilm}
        durationInFrames={8 * fps}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="CharacterQA-Landscape"
        component={CharacterQA}
        durationInFrames={60}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="CharacterQA-Portrait"
        component={CharacterQA}
        defaultProps={{ portrait: true }}
        durationInFrames={10}
        fps={fps}
        width={1080}
        height={1920}
      />
      <Composition
        id="CharacterLineup-Landscape"
        component={CharacterLineup3D}
        durationInFrames={4 * fps}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="SuratStreet3D-WetRain-Landscape"
        component={SuratWetRain3D}
        defaultProps={{ locale: 'en' as const }}
        durationInFrames={10 * fps}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="SuratStreet3D-Landscape"
        component={SuratStreet3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={defaultLandscape}
      />
      <Composition
        id="SuratStreet3D-Portrait"
        component={SuratStreet3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1080}
        height={1920}
        defaultProps={defaultPortrait}
      />
      <Composition
        id="SuratWorldQA-Portrait"
        component={StreetWorldQA}
        defaultProps={{ portrait: true, locale: 'en' as const }}
        durationInFrames={10}
        fps={fps}
        width={1080}
        height={1920}
      />
      <Composition
        id="SuratWorldQA-Landscape"
        component={StreetWorldQA}
        defaultProps={{ portrait: false, locale: 'en' as const }}
        durationInFrames={9}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="PropsShowcase3D-Landscape"
        component={PropsShowcase3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={defaultLandscape}
      />
      <Composition
        id="PropsShowcase3D-Portrait"
        component={PropsShowcase3D}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1080}
        height={1920}
        defaultProps={defaultPortrait}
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
