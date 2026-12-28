import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Human } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import { box, Heap } from '../streetKit';
import { HeapView } from '../StreetLife';
import { AutoRickshawGJ05, CommuterBike, CommuterScooter, ParkedSedan } from '../SuratVehicles';
import { getFootpathElevation, LANE_PARKED, LANE_Y, PARKED, type Parked, type VehicleKind } from './worldLayout';
import { MOVERS, moverAt, settle } from './traffic';

type Common = { wetness: number; detail?: 'hero' | 'far'; wheelAngle?: number; distanceMeters?: number; steer?: number; lean?: number; lights?: { headlights?: boolean }; timeSeconds?: number; kickstandDeployed?: boolean };
const Model: React.FC<{ kind: VehicleKind; body?: string; plate?: string } & Common> = ({ kind, body, plate, ...p }) => {
  const paint = { ...(body ? { bodyColor: body } : {}), ...(plate ? { plateNumber: plate } : {}) };
  return kind === 'auto' ? <AutoRickshawGJ05 {...p} {...paint} /> : kind === 'scooter' ? <CommuterScooter {...p} {...paint} /> : kind === 'bike' ? <CommuterBike {...p} {...paint} /> : <ParkedSedan {...p} {...paint} />;
};

const Stand: React.FC<{ v: Parked; wetness: number; y?: number }> = ({ v, wetness, y }) => {
  const r = y === undefined ? settle(v.kind, v.x, v.z, v.yaw) : { y, pitch: 0, roll: 0 };
  return <group name={`Parked_${v.id}`} position={[v.x, r.y, v.z]} rotation={[r.pitch, v.yaw, r.roll, 'YXZ']}><Model kind={v.kind} body={v.body} plate={v.plate} wetness={wetness} detail={v.far ? 'far' : 'hero'} /></group>;
};
export const ParkedVehicles: React.FC<{ wetness: number }> = ({ wetness }) => (
  <group name="ParkedVehicles">
    {PARKED.map((v) => <Stand key={v.id} v={v} wetness={wetness} />)}
    {LANE_PARKED.map((v) => <Stand key={v.id} v={v} wetness={wetness} y={Math.max(LANE_Y + 0.004, v.x > 0 ? 0 : getFootpathElevation(v.x, v.z) * 0)} />)}
  </group>
);

/** Driver seen only through a windscreen thirty metres off: shoulders, arms and head. */
const FarDriver: React.FC = () => {
  const meshes = useMemo(() => {
    const h = new Heap();
    h.add('cloth', '#6f7f8c', new THREE.SphereGeometry(0.2, 14, 10).scale(1.1, 1.4, 0.72).translate(0, 0.24, 0), box(0.34, 0.1, 0.42, [0, 0.0, 0.16]), new THREE.CapsuleGeometry(0.05, 0.36, 4, 8).rotateX(1.15).translate(-0.17, 0.3, 0.2), new THREE.CapsuleGeometry(0.05, 0.36, 4, 8).rotateX(1.15).translate(0.17, 0.3, 0.2));
    h.add('matte', '#8a6248', new THREE.SphereGeometry(0.095, 14, 12).scale(0.86, 1.18, 1).translate(0, 0.66, 0.02), new THREE.CylinderGeometry(0.05, 0.055, 0.12, 10).translate(0, 0.52, 0)).add('matte', '#1c1512', new THREE.SphereGeometry(0.104, 14, 10, 0, 6.3, 0, 1.6).scale(0.9, 1.15, 1.04).translate(0, 0.67, -0.012));
    return h.build();
  }, []);
  return <HeapView meshes={meshes} />;
};

const DRIVER = { ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, sleeve: 1.2, look: { color: '#a68f5e', placket: true, folds: 1.1 } }, bottom: { ...WARDROBE.chaiFriend.bottom, look: { color: '#8d7a52' } }, hair: { style: 'short' as const, moustache: true, seed: 12, density: 0.4 }, tone: '#77543c' };
const RIDER = { ...WARDROBE.walkerWest, satchel: undefined, top: { ...WARDROBE.walkerWest.top, look: { color: '#b7c1c4', accent: '#6b7f8a', pattern: 'stripe' as const, placket: true, folds: 1.2 } }, bottom: { length: 'full' as const, look: { color: '#2f3640' } }, hair: { style: 'short' as const, seed: 17, density: 0.4 }, tone: '#96704f' };

/** Moving traffic with people on board. Wheels turn by exactly the distance driven. */
export const MovingTraffic: React.FC<{ time: number; wetness: number }> = ({ time, wetness }) => (
  <group name="MovingTraffic">
    {MOVERS.map((m) => {
      const p = moverAt(m, time);
      return (
        <group key={m.id} name={m.id} position={[p.x, p.y, p.z]} rotation={[p.pitch, p.yaw, p.roll, 'YXZ']}>
          <Model kind={m.kind} body={m.body} plate={m.plate} wetness={wetness} detail={m.kind === 'sedan' ? 'far' : 'hero'} wheelAngle={p.wheelAngle} distanceMeters={p.s} steer={p.steer} lean={p.lean} lights={{ headlights: wetness > 0.3 }} timeSeconds={time} kickstandDeployed={false} />
          {m.kind === 'auto' && <Human name="Rider_AutoDriver" who="man_broad" outfit={DRIVER} action="sit" seat={0.54} stoop={0.12} position={[0, 0, 0.16]} time={time} phase={0.9} look={[0.02, 0, 0]} handL={[0.235, 1.04, 0.36]} handR={[-0.235, 1.04, 0.36]} footL={[0.15, 0.24, 0.46]} footR={[-0.15, 0.24, 0.46]} breeze={[0, 0, -1.2]} />}
          {m.kind === 'scooter' && <group rotation={[0, 0, -p.lean]}><Human name="Rider_Scooter" who="man_slim" outfit={RIDER} action="sit" seat={0.765} stoop={0.16} position={[0, 0, -0.16]} time={time} phase={2.4} look={[0.02, 0, 0]} handL={[0.27, 1.0, 0.42]} handR={[-0.27, 1.0, 0.42]} footL={[0.13, 0.3, 0.38]} footR={[-0.13, 0.3, 0.36]} breeze={[0, 0, -2.2]} /></group>}
          {m.kind === 'sedan' && <group position={[-0.36, 0.42, -0.02]}><FarDriver /></group>}
        </group>
      );
    })}
  </group>
);
