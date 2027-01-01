import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Human } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import { ImportedVehicle, modelOf, type ModelName } from '../../world/importedModels';
import { STREET_PROPS } from '../StreetLife';
import { AutoRickshawGJ05, CommuterBike, CommuterScooter, ParkedSedan } from '../SuratVehicles';
import { Contact, NumberPlate } from '../vehicles/shared/Assembly';
import { getFootpathElevation, LANE_PARKED, LANE_Y, PARKED, type Parked, VEHICLE_SIZE, type VehicleKind } from './worldLayout';
import { MOVERS, moverAt, settle } from './traffic';

type Common = { wetness: number; detail?: 'hero' | 'far'; /** Metres from the lens. */ range?: number; wheelAngle?: number; distanceMeters?: number; steer?: number; lean?: number; lights?: { headlights?: boolean }; timeSeconds?: number; kickstandDeployed?: boolean };
/** Downloaded models (config/imported_models.json) for the kinds we have not built ourselves. The street drives and parks our own; only the coach is downloaded. */
const READY: Partial<Record<VehicleKind, ModelName>> = { hatchback: 'hatchback', boxyHatch: 'boxyHatch', compactHatch: 'compactHatch', saloon: 'sedan', ambassador: 'ambassador', coach: 'coach', cargo: 'cargoAuto', autoGreen: 'autoGreen', covered: 'coveredCar' };
const STREET_VEHICLES = Array.from(new Set([...PARKED, ...LANE_PARKED, ...MOVERS].flatMap((v) => READY[v.kind] ?? [])));
const Model: React.FC<{ kind: VehicleKind; body?: string; plate?: string } & Common> = ({ kind, body, plate, ...p }) => {
  const paint = { ...(body ? { bodyColor: body } : {}), ...(plate ? { plateNumber: plate } : {}) };
  const ready = READY[kind];
  const m = ready && modelOf(ready), v = VEHICLE_SIZE[kind];
  if (ready && m) return (
    <group>
      <ImportedVehicle model={ready} paint={body} wetness={p.wetness} wheelAngle={p.wheelAngle} steer={p.steer} far={(p.range ?? 0) > (p.wheelAngle === undefined ? 16 : 34)} />
      <Contact size={[v.w * 1.32, v.l * 1.16]} strength={0.95} tyres={[-1, 1].flatMap((x) => [v.front, v.rear].map((z) => [x * v.track, z, v.wheelR * 1.3, v.wheelR * 2] as [number, number, number, number]))} />
      {plate && <NumberPlate prefix="GJ 05" number={plate} commercial={kind === 'coach'} at={[{ p: [0, 0.47, m.nose + 0.012], size: [0.46, 0.11] }, { p: [0, 0.5, m.tail - 0.012], r: [0, Math.PI, 0], size: [0.46, 0.11] }]} />}
    </group>
  );
  // Without the downloaded files the street falls back to its own models; a coach has none.
  if (kind === 'coach') return null;
  if (kind === 'cargo' || kind === 'autoGreen') return <AutoRickshawGJ05 {...p} {...paint} detail="far" />;
  return kind === 'auto' ? <AutoRickshawGJ05 {...p} {...paint} /> : kind === 'scooter' ? <CommuterScooter {...p} {...paint} /> : kind === 'bike' ? <CommuterBike {...p} {...paint} /> : <ParkedSedan {...p} {...paint} />;
};

/** Full detail within 9 m of the lens. The camera is set before the vehicles render, so every worker decides alike. */
const useRange = (x: number, z: number) => { const { x: cx, z: cz } = useThree((s) => s.camera).position; return Math.hypot(cx - x, cz - z); };
const Stand: React.FC<{ v: Parked; wetness: number; y?: number }> = ({ v, wetness, y }) => {
  const r = y === undefined ? settle(v.kind, v.x, v.z, v.yaw) : { y, pitch: 0, roll: 0 };
  const range = useRange(v.x, v.z);
  return <group name={`Parked_${v.id}`} position={[v.x, r.y, v.z]} rotation={[r.pitch, v.yaw, r.roll, 'YXZ']}><Model kind={v.kind} body={v.body} plate={v.plate} wetness={wetness} range={range} detail={v.far || range > 9 ? 'far' : 'hero'} /></group>;
};
export const ParkedVehicles: React.FC<{ wetness: number }> = ({ wetness }) => (
  <group name="ParkedVehicles">
    {PARKED.map((v) => <Stand key={v.id} v={v} wetness={wetness} />)}
    {LANE_PARKED.map((v) => <Stand key={v.id} v={v} wetness={wetness} y={Math.max(LANE_Y + 0.004, v.x > 0 ? 0 : getFootpathElevation(v.x, v.z) * 0)} />)}
  </group>
);

const DRIVER = { ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, sleeve: 1.2, look: { color: '#a68f5e', placket: true, folds: 1.1 } }, bottom: { ...WARDROBE.chaiFriend.bottom, look: { color: '#8d7a52' } }, hair: { style: 'short' as const, moustache: true, seed: 12, density: 0.4 }, tone: '#77543c' };
const RIDER = { ...WARDROBE.walkerWest, satchel: undefined, top: { ...WARDROBE.walkerWest.top, look: { color: '#b7c1c4', accent: '#6b7f8a', pattern: 'stripe' as const, placket: true, folds: 1.2 } }, bottom: { length: 'full' as const, look: { color: '#2f3640' } }, hair: { style: 'short' as const, seed: 17, density: 0.4 }, tone: '#96704f' };

/** Fine spray thrown up behind the back wheels on a wet road. */
const TyreMist: React.FC<{ kind: VehicleKind; time: number; wetness: number; speed: number }> = ({ kind, time, wetness, speed }) => {
  const v = VEHICLE_SIZE[kind];
  const m = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uT, uA; varying vec2 vUv;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { // u runs back from the wheel, v up from the road.
        float top = 0.25 + 0.75 * sqrt( vUv.x ), body = n( vec2( vUv.x * 5.0 - uT * 7.0, vUv.y * 4.0 + uT ) ) * 0.6 + n( vec2( vUv.x * 13.0 - uT * 11.0, vUv.y * 9.0 ) ) * 0.4;
        float a = smoothstep( top, top * 0.2, vUv.y ) * smoothstep( 0.0, 0.08, vUv.x ) * smoothstep( 1.0, 0.25, vUv.x ) * ( 0.35 + 0.65 * body );
        gl_FragColor = vec4( vec3( 0.62, 0.65, 0.67 ), a * uA );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), []);
  m.uniforms.uT.value = time; m.uniforms.uA.value = 0.16 * Math.min(1, wetness / 0.6) * Math.min(1, speed / 5);
  const long = 1.3, high = v.wheelR * 1.5;
  // Two crossed-looking sheets per wheel line, trailing towards -Z.
  return <group>{(v.track ? [-v.track, v.track] : [0]).flatMap((x) => [-0.05, 0.05].map((o) => <mesh key={`${x}${o}`} material={m} position={[x + o, high / 2 + 0.01, v.rear - v.wheelR * 0.5 - long / 2]} rotation={[0, Math.PI / 2 + o * 2.4, 0]} renderOrder={4}><planeGeometry args={[long, high]} /></mesh>))}</group>;
};

/** Moving traffic with people on board. Wheels turn by exactly the distance driven. */
export const MovingTraffic: React.FC<{ time: number; wetness: number }> = ({ time, wetness }) => {
  const { x: cx, z: cz } = useThree((s) => s.camera).position;
  return (
  <group name="MovingTraffic">
    {MOVERS.map((m) => {
      const p = moverAt(m, time);
      return (
        <group key={m.id} name={m.id} position={[p.x, p.y, p.z]} rotation={[p.pitch, p.yaw, p.roll, 'YXZ']}>
          <Model kind={m.kind} body={m.body} plate={m.plate} wetness={wetness} range={Math.hypot(cx - p.x, cz - p.z)} detail={Math.hypot(cx - p.x, cz - p.z) < 9 ? 'hero' : 'far'} wheelAngle={p.wheelAngle} distanceMeters={p.s} steer={p.steer} lean={p.lean} lights={{ headlights: wetness > 0.3 }} timeSeconds={time} kickstandDeployed={false} />
          {wetness > 0.3 && <TyreMist kind={m.kind} time={time + m.start} wetness={wetness} speed={m.speed} />}
          {m.kind === 'auto' && <Human name="Rider_AutoDriver" detail={1} who="man_broad" outfit={DRIVER} action="sit" seat={0.595} stoop={0.12} position={[0, 0, 0.16]} time={time} phase={0.9} look={[0.02, 0, 0]} handL={[0.235, 1.04, 0.36]} handR={[-0.235, 1.04, 0.36]} footL={[0.15, 0.24, 0.46]} footR={[-0.15, 0.24, 0.46]} breeze={[0, 0, -1.2]} />}
          {m.kind === 'scooter' && <group rotation={[0, 0, -p.lean]}><Human name="Rider_Scooter" detail={1} who="man_slim" outfit={RIDER} action="sit" seat={0.765} stoop={0.16} position={[0, 0, -0.16]} time={time} phase={2.4} look={[0.02, 0, 0]} handL={[0.27, 1.0, 0.42]} handR={[-0.27, 1.0, 0.42]} footL={[0.13, 0.3, 0.38]} footR={[-0.13, 0.3, 0.36]} breeze={[0, 0, -2.2]} /></group>}
        </group>
      );
    })}
  </group>
  );
};

/** Every ready-made model the street uses, for the canvas to load first. */
export const STREET_MODELS: readonly ModelName[] = [...STREET_VEHICLES, ...STREET_PROPS];
