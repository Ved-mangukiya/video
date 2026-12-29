import React, { useLayoutEffect } from 'react';
import { Human } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import { setClothWind, StreetLife } from '../StreetLife';
import { Pigeons } from './pigeons';
import { ChaiStall } from './chaiStall';
import { Footpaths, GroundSkirt, useGroundSurfaces } from './footpath';
import { StreetLighting } from './lighting';
import { RoadMedian, SuratRoad } from './road';
import { DistantSuratSkyline } from './skyline';
import { StreetFurniture, SuratRoadSign } from './streetFurniture';
import { TownBlocks } from './townBlocks';
import { StreetTrees } from './vegetation';
import { setGlassRain } from './openings';
import { Rainfall, RoofDrips } from './rain';
import { MovingTraffic, ParkedVehicles } from './Vehicles';
import { assertProfileConsistency, MATERIALS } from './materials';
import type { LocaleCode } from './localizedSignage';
import { DEFAULT_WORLD, ENV_PRESETS, type SuratMood, type SuratWorldConfig } from './worldConfig';
import { getFootpathElevation, ROAD_SIGN } from './worldLayout';

const on = (x: number, z: number): [number, number, number] => [x, getFootpathElevation(x, z), z];

export interface SuratEnvironmentProps {
  time: number;
  locale?: LocaleCode;
  isWet?: boolean;
  /** 0 dry .. 1 soaked. */
  wetness?: number;
  rainIntensity?: number;
  mood?: SuratMood;
  worldConfig?: Partial<SuratWorldConfig>;
}

/** The whole Surat street: road and footpaths, town blocks on every side, traffic, trees, stalls and people. */
export const SuratEnvironment: React.FC<SuratEnvironmentProps> = ({ time, isWet = false, worldConfig, ...p }) => {
  const world = { ...DEFAULT_WORLD, ...worldConfig }, physics = worldConfig?.physics ?? ENV_PRESETS[isWet ? 'street-rain' : 'street-dry'];
  const locale = p.locale ?? worldConfig?.locale ?? 'hi', wetness = isWet ? p.wetness ?? physics.water.wetness : 0, mood = p.mood ?? worldConfig?.moodOverride ?? (isWet ? 'overcast-rain' : 'afternoon'), wind = physics.wind;
  assertProfileConsistency(world.activeProfile, MATERIALS);
  const surfaces = useGroundSurfaces(), falling = isWet && physics.rain.enabled ? p.rainIntensity ?? physics.rain.intensity : 0;
  setClothWind(time, wind.enabled ? wind.speedMps : 0);
  // The cloth material is shared with indoor scenes, where the air is still.
  useLayoutEffect(() => () => setClothWind(0, 0), []);
  setGlassRain(physics.rain.windowStreaks ? falling : 0, time);
  return (
    <group name="SuratFilmSet">
      <StreetLighting time={time} mood={mood} wetness={wetness} />
      <SuratRoad isWet={isWet} time={time} wetness={wetness} rain={p.rainIntensity ?? physics.rain.intensity} />
      <GroundSkirt surfaces={surfaces} />
      <RoadMedian />
      <Footpaths surfaces={surfaces} />
      <TownBlocks locale={locale} time={time} signage={world.signage} />
      <StreetFurniture time={time} wind={wind} lampsOn={mood !== 'afternoon'} />
      <Pigeons time={time} />
      <SuratRoadSign position={on(...ROAD_SIGN)} locale={locale} config={world.signage.roadSign} />
      <StreetTrees time={time} wind={wind} />
      <ChaiStall time={time} wind={wind} />
      <ParkedVehicles wetness={wetness} />
      {world.vehicles.enableMovingTraffic && <MovingTraffic time={time} wetness={wetness} />}
      <StreetLife time={time} locale={locale} wet={isWet} />

      {/* People on the footpaths. Walkers move at exactly the speed their feet expect. */}
      <Human name="NPC_ChaiSeller" detail={1} who="man_broad" outfit={{ ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#c7c3b4', placket: true, folds: 1.1 } }, bottom: { ...WARDROBE.chaiFriend.bottom, look: { color: '#5a5348' } }, hair: { style: 'short', moustache: true, seed: 21, density: 0.4 }, tone: '#6b4a35' }} action="stand" stoop={0.1} look={[0.22, 0.12, 0]} handR={[-0.2, 1.13, 0.38]} handL={[0.24, 0.93, 0.4]} position={on(-8.02, -6.88)} rotationY={1.5} time={time} phase={4.2} />
      <Human name="NPC_ChaiElder" detail={1} who="man_elder" outfit={WARDROBE.chaiElder} action="chai-sip" position={on(-6.45, -7.55)} rotationY={2.5} time={time} phase={0.3} stoop={0.05} breeze={[0.3, 0, 0.4]} />
      <Human name="NPC_ChaiFriend" detail={1} who="man_broad" outfit={WARDROBE.chaiFriend} action="conversation" position={on(-6.55, -8.65)} rotationY={-0.15} time={time} phase={1.4} />
      <Human name="NPC_WalkerWest" detail={1} who="man_slim" outfit={WARDROBE.walkerWest} action="walk" speed={0.95} position={on(-5.62, 0.2 - time * 0.95)} rotationY={Math.PI} time={time} phase={0.8} />
      <Human name="NPC_AutoPassenger" detail={1} who="woman_mid" outfit={WARDROBE.autoPassenger} action="stand" position={on(-4.92, 5.6)} rotationY={2.2} time={time} phase={2.2} breeze={[0.5, 0, 0.5]} />
      <Human name="NPC_WalkerEast" detail={1} who="woman_young" outfit={WARDROBE.walkerEast} action="walk" speed={0.9} position={on(7.35, -14.5 + time * 0.9)} time={time} phase={3.1} breeze={[0.4, 0, 0]} />

      {falling > 0 && <Rainfall time={time} intensity={falling} wind={wind} />}
      {falling > 0 && physics.rain.roofDrips && <RoofDrips time={time} />}
      <DistantSuratSkyline />
    </group>
  );
};
