import React from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ARCHETYPES } from '../../characters/archetypes';
import { HumanFigure } from '../../characters/HumanFigure';
import { Ambulance } from '../../surat/vehicles';
import { setGlassRain, setRoomMood } from '../../surat/world/openings';
import { ENV_PRESETS } from '../../surat/world/worldConfig';
import { Outdoors, RoomInside, SKY, type RoomLook, type SkyLook } from '../../world/Atmosphere';
import { WallClock } from '../../world/Interior';
import { ImportedProps } from '../../world/importedModels';
import type { SignLocale } from '../signage';
import { lensMmToFovDeg } from '../worldConstants';
import { ContactShadows } from './hospital/clinicKit';
import { CorridorShell } from './hospital/corridorShell';
import { DripStand, EmergencyGurney, Furnishings, FURNITURE_SHADOWS, PatientMonitor } from './hospital/equipment';
import { HospitalExterior } from './hospital/exterior';
import { AMBULANCE_AT, BENCH, DRIP_STANDS, FATHER, FLOOR, GURNEY, HOSPITAL_PROPS, hospitalCamera, LOBBY_HALF, MONITOR, NURSE_SPEED, nurseAt, WING, Z } from './hospital/layout';
import { DustMotes, TensionLights } from './hospital/tensionLight';
import { WingDoors } from './hospital/wingDoors';

/** Late afternoon under heavy cloud: cool, flat daylight outside, so the warm light at the end stands out. */
const TENSE_SKY: SkyLook = { ...SKY.monsoon, zenith: '#66727d', mid: '#8b969c', horizon: '#b9bfbd', sun: '#ced7d5', sunDir: [12, 13, 14], sunIntensity: 1.5, cloud: 0.9, cloudLit: '#bfc6c8', cloudShade: '#6a737b', haze: '#a3abab', ambient: 1.75, fill: 0.35, density: 0.0075 };
const INSIDE: RoomLook = { wall: '#b3beb8', ceiling: '#c9cec9', floor: '#7d8582', window: '#cfdbe2', windowPower: 0.9, windowSide: [0, 0.05, 1], lamp: 1.5, ambient: 0.46 };
/** Bonnet lettering is reversed so a driver ahead reads it in the mirror. */
const AMBULANCE_SIGN = { en: { locale: 'en', mirrorHoodText: true }, hi: { locale: 'hi', mirrorHoodText: true } } as const;

/** Moves the film camera and its lens; every value comes from the time. */
export const HospitalCamera: React.FC<{ time: number; portrait?: boolean }> = ({ time, portrait = false }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, { eye, at, lens } = hospitalCamera(time);
  camera.position.set(...eye); camera.lookAt(...at); camera.fov = lensMmToFovDeg(lens, portrait); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  return null;
};

/**
 * STAGE 01, BIRTH: Tapi Memorial Hospital, Surat.
 * Storytelling rule: no childbirth or delivery-room imagery. Tension comes from the empty corridor, a tired
 * light, a waiting father, a nurse walking away and a door that never opens.
 */
export const Stage01Hospital: React.FC<{ time: number; locale?: SignLocale }> = ({ time, locale = 'en' }) => {
  const { water, hospitalDustMotes: dust } = ENV_PRESETS['hospital-tense'], cameraZ = useThree((s) => s.camera).position.z, nurse = nurseAt(time);
  setRoomMood(0.7); setGlassRain(0, 0);
  return (
    <group name="Stage01_Hospital_World">
      <Outdoors look={TENSE_SKY} time={time} range={17} ahead={11} wet={water.wetness * 0.6} />
      <HospitalExterior time={time} locale={locale} wetness={water.wetness} near={cameraZ > 2.5} />
      <Ambulance position={[AMBULANCE_AT.x, 0, AMBULANCE_AT.z]} rotationY={AMBULANCE_AT.yaw} timeSeconds={time} sirenActive dustAmount={0.12} wetness={water.wetness} spillIntensity={0.55} interiorDomeOn={false} signage={AMBULANCE_SIGN[locale]} />
      <RoomInside look={INSIDE}>
        <CorridorShell time={time} locale={locale} />
        <ImportedProps name="HospitalProps" places={HOSPITAL_PROPS} />
        <Furnishings />
        <EmergencyGurney position={GURNEY.at} rotationY={GURNEY.yaw} />
        {DRIP_STANDS.map((p, i) => <DripStand key={i} position={p} rotationY={i ? 0.4 : Math.PI - 0.3} />)}
        <PatientMonitor position={MONITOR} time={time} />
        <WingDoors position={[0, FLOOR, WING.z]} />
        <TensionLights time={time} />
        <WallClock at={[2.95, 2.55, Z.lobbyBack + 0.03]} hour={4.62} time={time} r={0.16} />
        <ContactShadows y={FLOOR + 0.0025} spots={[...FURNITURE_SHADOWS, { x: LOBBY_HALF - 0.24, z: -6.5, w: 0.8, d: 2.8, strength: 0.5 }]} />
        <group position={[nurse[0], 0, nurse[2]]}><ContactShadows y={FLOOR + 0.003} spots={[{ x: 0, z: 0, w: 0.8, d: 0.8, strength: 0.5 }]} /></group>
        <HumanFigure name="Nurse" as={ARCHETYPES.Nurse} detail={1} action="clipboard-walk" speed={NURSE_SPEED} position={nurse} rotationY={Math.PI} time={time} phase={0.5} />
        {/* Elbows on the knees, hands clasped, looking up at the far doors now and then. */}
        <HumanFigure name="WaitingFather" as={ARCHETYPES.Father} detail={0} action="bench-wait" seat={BENCH.seat} cushion={0.008} position={FATHER} rotationY={Math.PI / 2} time={time} phase={1.8} look={[0, 0.1, 0]} />
        <DustMotes time={time} count={dust.count} maxOpacity={dust.maxOpacity} />
      </RoomInside>
    </group>
  );
};
