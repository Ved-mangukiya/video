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
import { paperShotCount, PaperTransitionDemo, PaperWorldQA } from './paperWorld/PaperQA';
import { StreetWorldQA } from './surat/world/WorldQA';
import { calculateMasterMetadata, MasterComposition, type MasterProps } from './compositions/MasterComposition';
import { MODEL_SHELF_FRAMES, ModelShelf } from './compositions/ModelShelf';
import { CAMERA_PRESET_FRAMES, CameraPresetQA } from './compositions/CameraPresetQA';
import { AcceptanceScene } from './compositions/acceptance/AcceptanceScenes';
import { FONT_STRESS_FRAMES, FontStress } from './compositions/FontStress';
import { resolveStudioConfig } from './config/resolveConfig';
import { StudioConfigInput, VideoCompositionProps } from './types';

const typedConfig = resolveStudioConfig(studioConfig as StudioConfigInput);
const master: Omit<MasterProps, 'orientation'> = { locale: 'hi', configPath: 'config/studio.config.json', showSafeAreaGuides: false };

export const RemotionRoot: React.FC = () => {
  const fps = typedConfig.timing.fps || 30;
  const durationInFrames = Math.round(typedConfig.timing.demoDurationSec * fps);

  const defaultPortrait: VideoCompositionProps = {
    orientation: 'portrait',
    locale: 'hi',
    config: typedConfig,
  };
  const defaultLandscape: VideoCompositionProps = {
    orientation: 'landscape',
    locale: 'hi',
    config: typedConfig,
  };

  const vehicleQA: VehiclesQAProps = { vehicleFilter: 'all', detail: 'hero', dustAmount: 0.25, wetness: 0, locale: 'hi' };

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
        durationInFrames={10}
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
        defaultProps={{ locale: 'hi' as const }}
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
        defaultProps={{ portrait: true, locale: 'hi' as const }}
        durationInFrames={10}
        fps={fps}
        width={1080}
        height={1920}
      />
      <Composition
        id="SuratWorldQA-Landscape"
        component={StreetWorldQA}
        defaultProps={{ portrait: false, locale: 'hi' as const }}
        durationInFrames={15}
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

      {/* The client films. Length, languages, branding and stages come from one JSON file. */}
      <Composition id="Master-Portrait" component={MasterComposition} durationInFrames={1} fps={30} width={1080} height={1920} defaultProps={{ ...master, orientation: 'portrait' as const }} calculateMetadata={calculateMasterMetadata} />
      <Composition id="Master-Landscape" component={MasterComposition} durationInFrames={1} fps={30} width={1920} height={1080} defaultProps={{ ...master, orientation: 'landscape' as const }} calculateMetadata={calculateMasterMetadata} />
      <Composition id="ModelShelf-Landscape" component={ModelShelf} durationInFrames={MODEL_SHELF_FRAMES} fps={30} width={1920} height={1080} />
      <Composition id="FontStress-Landscape" component={FontStress} durationInFrames={FONT_STRESS_FRAMES} fps={30} width={1920} height={1080} />
      <Composition id="FontStress-Portrait" component={FontStress} durationInFrames={FONT_STRESS_FRAMES} fps={30} width={1080} height={1920} />

      {/* Camera presets: one per frame, each in its own scene. */}
      <Composition id="CameraPresetQA-Portrait" component={CameraPresetQA} durationInFrames={CAMERA_PRESET_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ orientation: 'portrait' as const }} />
      <Composition id="CameraPresetQA-Landscape" component={CameraPresetQA} durationInFrames={CAMERA_PRESET_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ orientation: 'landscape' as const }} />

      {/* Acceptance tests 5 to 7: forest, water and snow, rock-cut hall. */}
      <Composition id="Test05-Forest" component={AcceptanceScene} durationInFrames={180} fps={30} width={1920} height={1080} defaultProps={{ id: 'test-05-forest' as const, cost: false }} />
      <Composition id="Test06-WaterSnow" component={AcceptanceScene} durationInFrames={180} fps={30} width={1920} height={1080} defaultProps={{ id: 'test-06-water-snow' as const, cost: false }} />
      <Composition id="Test07-RockCutTemple-Portrait" component={AcceptanceScene} durationInFrames={180} fps={30} width={1080} height={1920} defaultProps={{ id: 'test-07-rock-cut-temple' as const, cost: false }} />

      {/* Paper, stamps and the records office: one shot per frame, then a six second transition. */}
      <Composition id="PaperWorldQA-Landscape" component={PaperWorldQA} durationInFrames={paperShotCount(false)} fps={30} width={1920} height={1080} defaultProps={{ portrait: false }} />
      <Composition id="PaperWorldQA-Portrait" component={PaperWorldQA} durationInFrames={paperShotCount(true)} fps={30} width={1080} height={1920} defaultProps={{ portrait: true }} />
      <Composition id="PaperTransitionDemo-Landscape" component={PaperTransitionDemo} durationInFrames={180} fps={30} width={1920} height={1080} />
    </>
  );
};
