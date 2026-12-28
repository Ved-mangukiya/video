import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Human } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import { Ambulance } from '../../surat/vehicles';
import { SuratWindow } from '../../surat/SuratEnvironment';
import { createShopSignTexture, createSkylineFacadeTexture, getSuratPBR } from '../../surat/suratTextures';
import { AgedMaterial } from '../../world/AgedMaterial';
import { Outdoors, RoomInside, SKY, type RoomLook } from '../../world/Atmosphere';
import { Block, Grounding, Plant, plain, metal, Rod, RoomCreases, timber, Turned, wallPaint, WallClock, type V3 } from '../../world/Interior';
import { MirrorSurface } from '../../world/MirrorSurface';
import { surface, weathered } from '../../world/surfaces';
import { Tree } from '../../world/Tree';
import { HOSPITAL_SIGNS, type SignLocale } from '../signage';

const FLOOR = 0.16, HALF = 2, NEAR = -4.1, FAR = -28, TALL = 3.05;
/** Bonnet lettering is reversed so a driver ahead reads it in the mirror. */
const AMBULANCE_SIGN = { en: { locale: 'en', mirrorHoodText: true }, hi: { locale: 'hi', mirrorHoodText: true } } as const;
const CORRIDOR: RoomLook = { wall: '#c3ccc6', ceiling: '#d9ddd8', floor: '#8c938f', window: '#e4ecf2', windowPower: 1.5, windowSide: [0, 0.05, 1], lamp: 2.6, ambient: 0.5 };

const Board: React.FC<{ at: V3; size: [number, number]; text: [string, string]; ry?: number; bg?: string; fg?: string; accent?: string }> = ({ at, size, text, ry = 0, bg = '#e9ebe6', fg = '#1f3a3a', accent = '#7f3434' }) => {
  const tex = useMemo(() => createShopSignTexture(text[0], text[1], bg, fg, accent), [text, bg, fg, accent]);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Block at={[0, 0, 0]} size={[size[0] + 0.03, size[1] + 0.03, 0.03]} m={plain('#7d8382', 0.4)} />
      <mesh position={[0, 0, 0.017]} receiveShadow><planeGeometry args={size} /><meshStandardMaterial map={tex} roughness={0.85} envMapIntensity={0.6} /></mesh>
    </group>
  );
};

/** Bent sheet-steel waiting bench, four places, seat 0.46 m. Faces local +z. */
const WaitingBench: React.FC<{ at: V3; ry: number }> = ({ at, ry }) => {
  const seat = useMemo(() => {
    const top = [[0.27, 0.43], [0.255, 0.455], [0.1, 0.45], [-0.1, 0.445], [-0.17, 0.47], [-0.21, 0.56], [-0.255, 0.78], [-0.285, 0.87]];
    const curve = new THREE.CatmullRomCurve3(top.map(([z, y]) => new THREE.Vector3(z, y, 0))).getPoints(48);
    const s = new THREE.Shape(); curve.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y))); [...curve].reverse().forEach((p) => s.lineTo(p.x - 0.004, p.y - 0.007)); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2 }).rotateY(-Math.PI / 2).translate(0.25, 0, 0);
  }, []);
  const steel = metal('#a9b0af', 0.34), dark = metal('#5d6362', 0.42);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Grounding size={[2.7, 1]} strength={0.6} />
      {[-0.81, -0.27, 0.27, 0.81].map((x) => <mesh key={x} geometry={seat} material={steel} position={[x, 0, 0]} castShadow receiveShadow />)}
      <Block at={[0, 0.415, 0]} size={[2.1, 0.045, 0.06]} m={dark} />
      {[-0.86, 0.86].map((x) => <group key={x}><Rod a={[x, 0.41, 0]} b={[x, 0.03, 0]} r={0.022} m={dark} /><Rod a={[x, 0.022, -0.27]} b={[x, 0.022, 0.27]} r={0.018} m={dark} /></group>)}
      {[-1.08, 0, 1.08].map((x) => <group key={x}><Rod a={[x, 0.43, 0.14]} b={[x, 0.65, 0.16]} r={0.011} m={dark} /><Rod a={[x, 0.65, 0.18]} b={[x, 0.65, -0.2]} r={0.013} m={dark} /></group>)}
    </group>
  );
};

/** Closed flush door with kick plate, lever and a frosted vision panel. Faces local +z. */
const WardDoor: React.FC<{ at: V3; ry: number; width?: number; glow?: string }> = ({ at, ry, width = 1.05, glow }) => (
  <group position={at} rotation={[0, ry, 0]}>
    {[-1, 1].map((s) => <Block key={s} at={[s * (width / 2 + 0.04), 1.08, 0.02]} size={[0.08, 2.24, 0.1]} m={plain('#7c8783', 0.4)} />)}
    <Block at={[0, 2.2, 0.02]} size={[width + 0.16, 0.08, 0.1]} m={plain('#7c8783', 0.4)} />
    <Block at={[0, 1.08, 0.012]} size={[width, 2.15, 0.045]} m={timber('teak', false, '#c9b39a')} />
    <Block at={[0, 0.17, 0.037]} size={[width - 0.05, 0.3, 0.004]} m={metal('#aeb4b2', 0.36)} />
    <mesh position={[0, 1.55, 0.0365]}><planeGeometry args={[0.22, 0.62]} /><meshPhysicalMaterial color="#9aa6a4" roughness={0.45} clearcoat={0.6} emissive={glow ?? '#000000'} emissiveIntensity={glow ? 0.9 : 0} /></mesh>
    {[-1, 1].map((s) => <Block key={s} at={[s * 0.12, 1.55, 0.042]} size={[0.02, 0.66, 0.014]} m={metal('#8f9694', 0.4)} />)}
    {[-1, 1].map((s) => <Block key={s} at={[0, 1.55 + s * 0.32, 0.042]} size={[0.26, 0.02, 0.014]} m={metal('#8f9694', 0.4)} />)}
    <Rod a={[width / 2 - 0.09, 1.02, 0.035]} b={[width / 2 - 0.09, 1.02, 0.085]} r={0.011} m={metal()} /><Rod a={[width / 2 - 0.09, 1.02, 0.083]} b={[width / 2 - 0.22, 1.02, 0.083]} r={0.0095} m={metal()} />
  </group>
);

/** Wheeled patient trolley, empty and freshly made. */
const Trolley: React.FC<{ at: V3; ry?: number }> = ({ at, ry = 0 }) => {
  const steel = metal('#b3b9b8', 0.3);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Grounding size={[1, 2.4]} strength={0.65} />
      <Block at={[0, 0.76, 0]} size={[0.62, 0.1, 1.86]} m={plain('#42565c', 0.55)} round={0.035} />
      <Block at={[0, 0.8, 0.22]} size={[0.635, 0.035, 1.36]} m={plain('#d8ddd9', 0.95)} round={0.015} />
      <Block at={[0, 0.845, -0.7]} size={[0.46, 0.09, 0.3]} m={plain('#e3e6e1', 0.95)} round={0.042} />
      <Block at={[0, 0.24, 0]} size={[0.5, 0.02, 1.5]} m={steel} round={0.006} />
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => (
        <group key={`${x}${z}`}>
          <Rod a={[x * 0.27, 0.72, z * 0.78]} b={[x * 0.27, 0.12, z * 0.78]} r={0.015} m={steel} />
          <mesh position={[x * 0.27, 0.062, z * 0.78]} rotation={[0, 0.3 * x, Math.PI / 2]} material={plain('#1d1e1f', 0.7)} castShadow><cylinderGeometry args={[0.062, 0.062, 0.03, 26]} /></mesh>
        </group>
      )))}
      {[-1, 1].map((x) => <group key={x}><Rod a={[x * 0.33, 0.95, -0.55]} b={[x * 0.33, 0.95, 0.6]} r={0.01} m={steel} />{[-0.55, 0.02, 0.6].map((z) => <Rod key={z} a={[x * 0.33, 0.95, z]} b={[x * 0.32, 0.74, z]} r={0.008} m={steel} />)}</group>)}
    </group>
  );
};

const DripStand: React.FC<{ at: V3 }> = ({ at }) => {
  const steel = metal('#bcc2c1', 0.25);
  return (
    <group position={at}>
      <Grounding size={[0.8, 0.8]} strength={0.4} />
      <Rod a={[0, 0.07, 0]} b={[0, 1.95, 0]} r={0.011} m={steel} />
      {Array.from({ length: 5 }, (_, i) => { const a = i * 1.2566, x = Math.sin(a) * 0.27, z = Math.cos(a) * 0.27; return <group key={i}><Rod a={[0, 0.085, 0]} b={[x, 0.065, z]} r={0.011} m={steel} /><mesh position={[x, 0.027, z]} material={plain('#1d1e1f', 0.7)}><sphereGeometry args={[0.027, 16, 12]} /></mesh></group>; })}
      {[-1, 1].map((s) => <Rod key={s} a={[0, 1.94, 0]} b={[s * 0.13, 1.98, 0]} r={0.005} m={steel} />)}
      <Turned at={[0.12, 1.66, 0]} profile={BOTTLE} m={fluid} />
      <Rod a={[0.12, 1.66, 0]} b={[0.05, 1.05, 0.03]} r={0.0022} m={fluid} />
    </group>
  );
};
const BOTTLE: Array<[number, number]> = [[0, 0], [0.012, 0], [0.014, 0.025], [0.04, 0.05], [0.043, 0.07], [0.043, 0.24], [0.034, 0.265], [0.008, 0.275], [0.006, 0.3], [0, 0.3]];
const fluid = new THREE.MeshPhysicalMaterial({ color: '#dfe9e6', transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1 });

const Extinguisher: React.FC<{ at: V3 }> = ({ at }) => (
  <group position={at}>
    <Turned at={[0, 0, 0]} profile={EXT} m={plain('#8e2220', 0.28)} />
    <Block at={[0, 0.5, 0]} size={[0.035, 0.05, 0.11]} m={plain('#1f1f20', 0.45)} /><Rod a={[0, 0.48, 0.05]} b={[0.075, 0.14, 0.05]} r={0.008} m={plain('#1f1f20', 0.6)} />
    <Block at={[0, 0.27, 0.0755]} size={[0.09, 0.15, 0.003]} m={plain('#d9d3c2', 0.5)} />
  </group>
);
const EXT: Array<[number, number]> = [[0, 0], [0.07, 0], [0.075, 0.01], [0.075, 0.36], [0.062, 0.41], [0.025, 0.44], [0.022, 0.48], [0, 0.48]];

/** Quiet corridor. The far door stays shut throughout: the birth itself is only ever heard. */
const Corridor: React.FC<{ time: number; locale: SignLocale }> = ({ time, locale }) => {
  const signs = HOSPITAL_SIGNS[locale], L = NEAR - FAR, mid = (NEAR + FAR) / 2;
  const floorGeo = useMemo(() => new THREE.PlaneGeometry(HALF * 2, NEAR - FAR + 2.4), []);
  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ ...surface('ceramic', [1.65, 10.9], 0.5, 1024), roughness: 1, color: '#c9cfca' }), []);
  const upper = wallPaint('#ccd2cb', 0.14), dado = useMemo(() => weathered(new THREE.MeshPhysicalMaterial({ color: '#7f978c', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 }), { stain: 0.18, scale: 0.8, damp: 0.12 }), []);
  const ceiling = wallPaint('#d5d8d2', 0.16);
  const nurseZ = -10.5 - time * 0.55;
  return (
    <RoomInside look={CORRIDOR}>
      <MirrorSurface geometry={floorGeo} material={floorMat} height={FLOOR} rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR, mid + 1.2]} time={time} look={{ f0: 0.05, strength: 0.85, blur: 2.6 }} />
      <Block at={[0, FLOOR + TALL + 0.12, mid]} size={[HALF * 2 + 0.6, 0.24, L + 0.3]} m={ceiling} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block at={[s * (HALF + 0.12), FLOOR + TALL / 2, mid]} size={[0.24, TALL, L + 0.2]} m={upper} />
          <Block at={[s * (HALF - 0.006), FLOOR + 0.62, mid]} size={[0.012, 1.24, L]} m={dado} />
          <Block at={[s * (HALF - 0.012), FLOOR + 1.255, mid]} size={[0.024, 0.035, L]} m={plain('#58675f', 0.4)} />
          <Block at={[s * (HALF - 0.012), FLOOR + 0.06, mid]} size={[0.024, 0.12, L]} m={plain('#4d5753', 0.4)} />
          <Rod a={[s * (HALF - 0.075), FLOOR + 0.92, NEAR - 0.3]} b={[s * (HALF - 0.075), FLOOR + 0.92, FAR + 0.2]} r={0.019} m={metal('#aab1ae', 0.3)} />
          {Array.from({ length: 12 }, (_, i) => <Rod key={i} a={[s * (HALF - 0.075), FLOOR + 0.92, NEAR - 0.8 - i * 2]} b={[s * (HALF - 0.005), FLOOR + 0.88, NEAR - 0.8 - i * 2]} r={0.007} m={metal('#aab1ae', 0.3)} />)}
        </group>
      ))}
      <group position={[0, 0, 0]}><RoomCreases x={HALF} zBack={FAR} zFront={NEAR} h={TALL} y={FLOOR} strength={0.3} /></group>
      {/* Beams break up the ceiling; tube fittings leave darker gaps between them */}
      {[-6, -10.5, -15, -19.5, -24].map((z) => <Block key={z} at={[0, FLOOR + TALL - 0.09, z]} size={[HALF * 2, 0.18, 0.28]} m={ceiling} />)}
      {[-8.2, -12.7, -17.2, -21.7].map((z, i) => (
        <group key={z} position={[0, FLOOR + TALL - 0.05, z]}>
          <Block at={[0, 0, 0]} size={[1.26, 0.05, 0.15]} m={plain('#d9dcd8', 0.4)} round={0.01} />
          {[-0.035, 0.035].map((d) => <mesh key={d} position={[0, -0.04, d]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.013, 0.013, 1.18, 14]} /><meshBasicMaterial color={i === 3 ? '#8d918c' : '#f7fbf6'} /></mesh>)}
          {i !== 3 && <pointLight position={[0, -0.35, 0]} intensity={[5.2, 4.2, 3][i]} color="#eef5ef" distance={11} decay={2} />}
        </group>
      ))}
      <spotLight position={[0, FLOOR + 2.85, -9.6]} target-position={[-1.2, FLOOR, -9.4]} intensity={9} angle={1.15} penumbra={0.9} distance={7} color="#eef5ef" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-bias={-0.0006} shadow-radius={6} />

      {[-7.2, -13.4, -18.8].map((z) => <WardDoor key={z} at={[HALF - 0.012, FLOOR, z]} ry={-Math.PI / 2} />)}
      {[-14.4, -20.6].map((z) => <WardDoor key={z} at={[-HALF + 0.012, FLOOR, z]} ry={Math.PI / 2} />)}
      <Board at={[-HALF + 0.03, FLOOR + 2.02, -9.3]} ry={Math.PI / 2} size={[1.12, 0.28]} text={signs.waiting} />
      <Board at={[HALF - 0.03, FLOOR + 2.0, -10.4]} ry={-Math.PI / 2} size={[1.2, 0.3]} text={signs.silence} bg="#e6e2d4" fg="#5b2222" accent="#48524e" />
      <Board at={[-HALF + 0.03, FLOOR + 1.95, -5.6]} ry={Math.PI / 2} size={[1.12, 0.28]} text={signs.reception} />
      <WaitingBench at={[-1.58, FLOOR, -9.3]} ry={Math.PI / 2} />
      <WaitingBench at={[-1.58, FLOOR, -12.1]} ry={Math.PI / 2} />
      <DripStand at={[1.55, FLOOR, -11.6]} />
      <Trolley at={[1.45, FLOOR, -16.1]} ry={0.03} />
      <Extinguisher at={[1.86, FLOOR + 0.55, -9]} />
      <Plant at={[-1.55, FLOOR, -7.3]} time={0} seed={4} k={0.9} />
      <Block at={[HALF - 0.075, FLOOR + 1.36, -12.35]} size={[0.11, 0.25, 0.12]} m={plain('#dfe3df', 0.35)} round={0.02} />
      <WallClock at={[0, FLOOR + 2.66, FAR + 0.02]} hour={3.62} time={time} r={0.17} />

      {/* Shut double doors of the maternity wing, warm light beneath */}
      <Block at={[0, FLOOR + TALL / 2, FAR - 0.12]} size={[HALF * 2 + 0.4, TALL, 0.24]} m={upper} />
      {[-0.47, 0.47].map((x) => <WardDoor key={x} at={[x, FLOOR + 0.012, FAR + 0.02]} ry={x > 0 ? 0 : 0} width={0.9} glow="#a88656" />)}
      <Board at={[0, FLOOR + 2.4, FAR + 0.03]} size={[1.2, 0.27]} text={signs.wing} bg="#dfe4e0" />
      <mesh position={[0, FLOOR + 0.007, FAR + 0.09]}><planeGeometry args={[1.8, 0.013]} /><meshBasicMaterial color="#ffd9a0" /></mesh>
      <pointLight position={[0, FLOOR + 0.3, FAR + 0.7]} intensity={0.22} color="#ffc986" distance={3} decay={2} />

      <Grounding at={[0.35, nurseZ]} size={[0.8, 0.8]} y={FLOOR + 0.006} strength={0.5} />
      <Human name="Nurse" who="nurse" outfit={WARDROBE.nurse} action="walk" speed={0.55} position={[0.35, FLOOR, nurseZ]} rotationY={Math.PI} time={time} phase={0.5} />
      <Human name="WaitingFather" who="father" outfit={WARDROBE.father} action="sit" seat={0.462} position={[-1.52, FLOOR, -9.03]} rotationY={Math.PI / 2} time={time} phase={1.8} stoop={0.16} look={[0.24, 0, 0]} />
    </RoomInside>
  );
};

/** Boundary wall with coping and gate piers, and the neighbourhood beyond it (which casts no shadow, to keep the morning sun on the forecourt). */
const Compound: React.FC = () => {
  const blocks = useMemo(() => ([['#A8977C', 5, 4], ['#8F9390', 6, 4], ['#A9805C', 4, 4]] as const).map(([c, f, n]) => createSkylineFacadeTexture(c, f, n)), []);
  const wall = <AgedMaterial {...surface('plaster', [8, 1], 0.9)} color="#bfb6a2" roughness={0.95} stain={0.7} ageScale={0.8} damp={0.7} />;
  const cap = <AgedMaterial color="#a49c8c" roughness={0.93} stain={0.6} ageScale={1.4} />;
  return (
    <group name="Compound">
      {([[17.2, 6, 0.24, 28], [-17.2, 6, 0.24, 28], [14.2, -8, 6, 0.24], [-14.2, -8, 6, 0.24]] as const).map(([x, z, w, d]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.95, 0]} castShadow receiveShadow><boxGeometry args={[w, 1.9, d]} />{wall}</mesh>
          <mesh position={[0, 1.94, 0]} castShadow receiveShadow><boxGeometry args={[w + 0.12, 0.09, d + 0.12]} />{cap}</mesh>
          {d > 1 && Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[0, 1.02, -d / 2 + 0.3 + i * ((d - 0.6) / 7)]} castShadow receiveShadow><boxGeometry args={[0.38, 2.04, 0.38]} />{cap}</mesh>)}
        </group>
      ))}
      {([[27, -4, 13, 16, 12, 0], [29, 12, 14, 13, 13, 1], [27, 28, 12, 19, 12, 2], [-27, -2, 13, 13, 12, 2], [-29, 14, 14, 19, 13, 0], [-27, 30, 12, 13, 12, 1], [31, -24, 15, 22, 14, 1], [-30, -22, 14, 16, 14, 0]] as const).map(([x, z, w, h, d, t]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]} receiveShadow><boxGeometry args={[w, h, d]} /><meshStandardMaterial map={blocks[t]} roughness={0.93} /></mesh>
          <mesh position={[0, h + 0.4, 0]}><boxGeometry args={[w + 0.3, 0.8, d + 0.3]} />{cap}</mesh>
          <mesh position={[w * 0.2, h + 1.6, 0]}><cylinderGeometry args={[0.7, 0.7, 1.3, 16]} /><meshStandardMaterial color="#2d3033" roughness={0.7} /></mesh>
        </group>
      ))}
    </group>
  );
};

const Facade: React.FC<{ locale: SignLocale }> = ({ locale }) => {
  const wall = <AgedMaterial color="#d6d2c5" roughness={0.93} {...surface('plaster', [5, 6], 0.8)} stain={0.42} ageScale={0.55} damp={0.4} />;
  const slab = <AgedMaterial color="#b9b5aa" roughness={0.92} stain={0.55} ageScale={1.1} damp={0} />;
  return (
    <group position={[0, 0, -3]}>
      {[-6.5, 6.5].map((wx) => (
        <group key={wx} position={[wx, 0, 0]}>
          <mesh position={[0, 5.2, 0]} castShadow receiveShadow><boxGeometry args={[9, 10.4, 2.2]} />{wall}</mesh>
          <mesh position={[0, 0.45, 1.13]} receiveShadow castShadow><boxGeometry args={[9.04, 0.9, 0.08]} /><AgedMaterial color="#6d7670" roughness={0.85} stain={0.5} damp={0.6} /></mesh>
          {[3.6, 6.9, 10.1].map((y) => <mesh key={y} position={[0, y, 1.2]} castShadow receiveShadow><boxGeometry args={[9.1, 0.2, 0.42]} />{slab}</mesh>)}
          <mesh position={[0, 10.75, 1.0]} castShadow receiveShadow><boxGeometry args={[9.1, 0.8, 0.18]} />{wall}</mesh>
          {[1.95, 5.2, 8.45].map((y, f) => [-2.8, 0, 2.8].map((x, i) => <SuratWindow key={`${y}${x}`} position={[x, y, 1.11]} width={1.6} height={1.45} variant={(f * 3 + i + (wx > 0 ? 2 : 0)) % 4} hasHood hoodColor="#b9b5aa" />))}
          {/* Air-conditioner units, brackets and rainwater pipes */}
          {[[-1.4, 4.75], [1.4, 8.0]].map(([x, y]) => (
            <group key={x} position={[x, y, 1.36]}>
              <Block at={[0, 0, 0]} size={[0.8, 0.54, 0.3]} m={plain('#d3d1c8', 0.55)} round={0.02} />
              <mesh position={[-0.12, 0, 0.152]}><ringGeometry args={[0.03, 0.22, 40]} /><meshStandardMaterial color="#3a3c3c" roughness={0.6} /></mesh>
              {[0.07, 0.11, 0.15, 0.19].map((r) => <mesh key={r} position={[-0.12, 0, 0.156]}><torusGeometry args={[r, 0.0035, 6, 40]} /><meshStandardMaterial color="#c9c7be" /></mesh>)}
              {[-0.3, 0.3].map((b) => <Rod key={b} a={[b, -0.29, 0.13]} b={[b, -0.29, -0.24]} r={0.012} m={metal('#5d5a55', 0.6)} />)}
            </group>
          ))}
          <Rod a={[wx > 0 ? 4.2 : -4.2, 0.1, 1.2]} b={[wx > 0 ? 4.2 : -4.2, 10.3, 1.2]} r={0.055} m={plain('#a49f93', 0.7)} />
        </group>
      ))}
      <mesh position={[0, 6.9, 0]} castShadow receiveShadow><boxGeometry args={[4.02, 7.0, 2.18]} />{wall}</mesh>
      <mesh position={[0, 3.31, 0]} receiveShadow><boxGeometry args={[4.02, 0.2, 2.18]} />{wall}</mesh>
      {[6.6, 8.9].map((y) => <SuratWindow key={y} position={[0, y, 1.1]} width={2.2} height={1.3} variant={1} hoodColor="#b9b5aa" />)}
      {/* Drop-off canopy */}
      <mesh position={[0, 3.65, 2.6]} castShadow receiveShadow><boxGeometry args={[9.6, 0.34, 4.6]} /><AgedMaterial {...surface('plaster', [4, 2], 0.9)} color="#cdc9bd" roughness={0.9} stain={0.45} ageScale={0.7} damp={0} /></mesh>
      {[-4.2, 4.2].map((x) => <group key={x}><mesh position={[x, 1.82, 4.4]} castShadow receiveShadow><cylinderGeometry args={[0.2, 0.2, 3.5, 32]} /><AgedMaterial color="#cbc6b8" roughness={0.88} stain={0.4} damp={0.5} /></mesh><mesh position={[x, 0.24, 4.4]} castShadow><cylinderGeometry args={[0.27, 0.29, 0.26, 32]} />{slab}</mesh></group>)}
      {[-2.6, 0, 2.6].map((x) => <mesh key={x} position={[x, 3.465, 2.8]}><cylinderGeometry args={[0.13, 0.13, 0.03, 28]} /><meshStandardMaterial color="#f4efe2" emissive="#fff0d2" emissiveIntensity={0.8} /></mesh>)}
      <Board at={[0, 4.62, 4.75]} size={[6.2, 1.55]} text={HOSPITAL_SIGNS[locale].name} />
      {[-2.6, 2.6].map((x) => <Rod key={x} a={[x, 4.4, 4.7]} b={[x, 3.8, 4.2]} r={0.025} m={metal('#6b6b67', 0.5)} />)}
      {/* Folded-back glass entrance doors */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.95, 0.16, 0.95]} rotation={[0, s * 1.32, 0]}>
          <mesh position={[-s * 0.5, 1.45, 0]}><planeGeometry args={[0.94, 2.8]} /><meshPhysicalMaterial color="#cfdcda" transparent opacity={0.2} roughness={0.03} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} /></mesh>
          {[0, 1].map((e) => <Rod key={e} a={[-s * e, 0.02, 0]} b={[-s * e, 2.9, 0]} r={0.022} m={metal('#8d9391', 0.35)} />)}
          {[0.04, 2.88].map((y) => <Rod key={y} a={[0, y, 0]} b={[-s, y, 0]} r={0.022} m={metal('#8d9391', 0.35)} />)}
          <Rod a={[-s * 0.9, 0.9, 0.05]} b={[-s * 0.9, 1.35, 0.05]} r={0.013} m={metal()} />
        </group>
      ))}
    </group>
  );
};

/**
 * STAGE 01, BIRTH: Tapi Memorial Hospital, Surat.
 * Storytelling rule: no childbirth or delivery-room imagery. Tension comes from the empty
 * corridor, a waiting father, a nurse walking away and a door that never opens.
 */
export const Stage01Hospital: React.FC<{ time: number; locale?: SignLocale }> = ({ time, locale = 'en' }) => {
  const asphalt = useMemo(() => weathered(new THREE.MeshStandardMaterial({ ...surface('asphalt', [13, 8], 1.1, 1024), color: '#c4bcb0', roughness: 1, normalScale: new THREE.Vector2(0.5, 0.5) }), { stain: 0.55, scale: 0.3, dust: '#b09a7c' }), []);
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 20, 6, 512), []);
  const apron = useMemo(() => weathered(new THREE.MeshStandardMaterial({ map: pavers.map, normalMap: pavers.normalMap, roughness: 0.9 }), { stain: 0.45, scale: 0.5 }), [pavers]);
  const kerb = <AgedMaterial color="#a8a195" roughness={0.92} stain={0.6} ageScale={1.6} />;
  return (
    <group name="Stage01_Hospital_World">
      <Outdoors look={SKY.morning} time={time} range={17} ahead={11} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12]} material={asphalt} receiveShadow><planeGeometry args={[40, 25]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow><planeGeometry args={[260, 260]} /><AgedMaterial color="#9a8d79" roughness={1} stain={0.5} ageScale={0.2} /></mesh>
      <mesh position={[0, 0.08, -0.4]} material={apron} receiveShadow castShadow><boxGeometry args={[22, 0.16, 6.4]} /></mesh>
      <mesh position={[0, 0.085, 2.86]} receiveShadow castShadow><boxGeometry args={[22.1, 0.17, 0.16]} />{kerb}</mesh>
      {/* Wheelchair ramp */}
      <mesh position={[0, 0.075, 3.62]} rotation={[0.107, 0, 0]} receiveShadow><boxGeometry args={[2.4, 0.03, 1.5]} /><AgedMaterial color="#aaa396" roughness={0.95} stain={0.4} /></mesh>
      {/* Planting beds with real trees either side of the forecourt */}
      {[[-12.5, 5.5, 5, 8], [13.2, 6.5, 4.4, 9]].map(([x, z, w, d], i) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.12, 0]} receiveShadow castShadow><boxGeometry args={[w, 0.24, d]} />{kerb}</mesh>
          <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[w - 0.3, d - 0.3]} /><AgedMaterial {...surface('grass', [3, 5], 1.5)} roughness={1} stain={0.6} ageScale={1} /></mesh>
          <Tree position={[0.4, 0.22, 1.5]} time={time} seed={i + 1} scale={1.15} rotationY={i * 2} />
          <Tree position={[-0.5, 0.22, -2.4]} time={time} seed={3 - i} scale={0.95} rotationY={1 + i} />
        </group>
      ))}
      {[-3.9, 3.9].map((x, i) => <Plant key={x} at={[x * 0.72, 0.16, 0.4]} time={time} seed={i + 1} k={1.15} />)}
      <Ambulance position={[6.3, 0, 6.2]} rotationY={-0.3} timeSeconds={time} sirenActive dustAmount={0.18} spillIntensity={0.4} interiorDomeOn={false} signage={AMBULANCE_SIGN[locale]} />
      <Compound />
      <Facade locale={locale} />
      <Corridor time={time} locale={locale} />
    </group>
  );
};
