import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Heap, rod, turned } from '../streetKit';
import { HeapView } from '../StreetLife';
import { hashFloat01 } from './deterministicRng';
import { HERO_PLOTS, PLINTH_Y } from './worldLayout';

/** One rock pigeon standing at the origin, beak to +Z. */
const bird = (h: Heap, peck: number) => {
  h.add('matte', '#6f7682', turned([[0, -0.13], [0.018, -0.1], [0.046, -0.03], [0.055, 0.03], [0.04, 0.08], [0.02, 0.1], [0, 0.102]], 10).rotateX(1.15).translate(0, 0.115, 0));
  h.add('matte', '#4d535e', new THREE.SphereGeometry(1, 8, 6).scale(0.058, 0.03, 0.095).rotateX(-0.3).translate(0, 0.128, -0.02), new THREE.BoxGeometry(0.05, 0.008, 0.09).rotateX(-0.35).translate(0, 0.085, -0.14));
  h.add('gloss', '#3f5a52', rod([0, 0.14, 0.07], [0, 0.2 - peck * 0.09, 0.095 + peck * 0.05], 0.027, 8, 0.018));
  h.add('matte', '#5d6470', new THREE.SphereGeometry(0.023, 8, 6).translate(0, 0.21 - peck * 0.1, 0.1 + peck * 0.055)).add('matte', '#2c2a28', rod([0, 0.207 - peck * 0.1, 0.118 + peck * 0.055], [0, 0.198 - peck * 0.12, 0.142 + peck * 0.05], 0.005, 5, 0.002));
  h.add('matte', '#a0513f', ...[-1, 1].map((e) => rod([e * 0.02, 0.08, 0.01], [e * 0.022, 0, 0.012], 0.004, 5)));
};

/** Three pigeons on the parapets by the camera; now and then one turns its body round. */
export const Pigeons: React.FC<{ time: number }> = ({ time }) => {
  const flock = useMemo(() => [0, 0.55, 0].map((peck) => { const h = new Heap(); bird(h, peck); return h.build(); }), []);
  const spots = useMemo(() => [['TapiChaiArcade', 2.6], ['TapiChaiArcade', 3.05], ['EastResidence', -3.4]].map(([id, along]) => {
    const p = HERO_PLOTS.find((q) => q.id === id)!, west = p.face === 'E';
    return [p.x + (west ? 0.02 : -0.02), PLINTH_Y + p.floors * p.floorH + 0.97, p.z + (along as number)] as [number, number, number];
  }), []);
  return (
    <group name="Pigeons">
      {spots.map((at, i) => { // Rests for some seconds, then turns in a third of one.
        const beat = 3.1 + i * 1.3, n = Math.floor(time / beat), u = Math.min(1, (time - n * beat) / 0.33), to = (k: number) => (i < 2 ? 1.57 : -1.57) + (hashFloat01(k, 90 + i) - 0.5) * 2.2;
        return <group key={i} position={at} rotation={[0, THREE.MathUtils.lerp(to(n - 1), to(n), u * u * (3 - 2 * u)), 0]}><HeapView meshes={flock[i]} /></group>;
      })}
    </group>
  );
};
