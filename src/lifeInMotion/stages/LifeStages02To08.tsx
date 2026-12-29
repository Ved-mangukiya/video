import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Human, type Outfit } from '../../humans/Human';
import { WARDROBE } from '../../humans/wardrobe';
import { SuratWindow } from '../../surat/SuratEnvironment';
import { getSuratPBR } from '../../surat/suratTextures';
import { AgedMaterial } from '../../world/AgedMaterial';
import { Indoors, Outdoors, SKY, SkyDome, Sun, type RoomLook } from '../../world/Atmosphere';
import { Curtain } from '../../world/Curtain';
import { Almirah, Block, Bookcase, Books, Chair, fabric, Grounding, HomeRoom, metal, Picture, plain, Plant, Rod, RoomCreases, Rug, Table, timber, Tumbler, Turned, WallClock, wallPaint, type V3 } from '../../world/Interior';
import { MirrorSurface } from '../../world/MirrorSurface';
import { surface, weathered } from '../../world/surfaces';
import { Tree } from '../../world/Tree';
import { Protagonist3D } from '../characterSystem';
import { AmbientBird, CeilingFan } from '../physicsSystems';

/** Point on a straight walk that starts at `from`, faces `ry` and moves at exactly `speed` m/s. */
const walkTo = (from: V3, ry: number, speed: number, time: number): V3 => [from[0] + Math.sin(ry) * speed * time, from[1], from[2] + Math.cos(ry) * speed * time];

/**
 * A stage can last any time, a room is a few metres wide. Both walkers therefore stop where they still stand well in the
 * picture; their steps and their place follow these clocks, so no foot slides. `walkOn` is for the films that end before
 * the walk does: their sound has steps up to the last frame.
 */
interface Walk { time: number; walkOn?: boolean }
/** The boy brakes as one foot passes the other and then stands, the way the nurse does in hospital/layout.ts. */
const BOY_STOP = 5.75, BOY_BRAKE = 0.7, BOY_STANDS = BOY_STOP + 0.1, BOY_SETTLE = 0.55;
const boyClock = (time: number) => { const x = Math.min(BOY_BRAKE, time - BOY_STOP + BOY_BRAKE / 2); return x <= 0 ? time : BOY_STOP - BOY_BRAKE / 2 + x - (x * x) / (2 * BOY_BRAKE); };
/** The old man has no standing pose with his stick. He rests between two steps, both feet and the stick on the ground (7.17 to 7.29 s of his walk), and sways 8 mm. */
const OLD_STOP = 7.1;
const oldClock = (time: number) => { const x = time - OLD_STOP; return x <= 0 ? time : OLD_STOP + 0.12 * (1 - Math.exp(-x / 0.12)) + 0.05 * (1 - Math.exp(-x / 2)) * Math.sin(1.2 * x); };

const canvasMap = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

const Paper: React.FC<{ at: V3; size: [number, number]; ry?: number; map?: THREE.Texture; color?: string }> = ({ at, size, ry = 0, map, color = '#ece7da' }) => (
  <mesh position={at} rotation={[-Math.PI / 2, 0, ry]} castShadow receiveShadow><boxGeometry args={[size[0], size[1], 0.0015]} /><meshStandardMaterial color={map ? '#ffffff' : color} map={map ?? null} roughness={0.92} /></mesh>
);

const DeskLamp: React.FC<{ at: V3; ry?: number }> = ({ at, ry = 0 }) => {
  const m = plain('#2f4238', 0.35);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <mesh position={[0, 0.012, 0]} material={m} castShadow><cylinderGeometry args={[0.075, 0.08, 0.024, 36]} /></mesh>
      <Rod a={[0, 0.02, 0]} b={[0, 0.22, -0.07]} r={0.006} m={metal()} /><Rod a={[0, 0.22, -0.07]} b={[0, 0.4, 0.08]} r={0.006} m={metal()} />
      <group position={[0, 0.39, 0.1]} rotation={[0.55, 0, 0]}><Turned at={[0, -0.05, 0]} profile={SHADE} m={m} /><mesh position={[0, -0.025, 0]}><sphereGeometry args={[0.022, 18, 14]} /><meshStandardMaterial color="#fff4dd" emissive="#ffdfae" emissiveIntensity={1.4} /></mesh><pointLight position={[0, -0.06, 0]} color="#ffdfae" intensity={0.3} distance={1.5} decay={2} /></group>
    </group>
  );
};
const SHADE: Array<[number, number]> = [[0.078, -0.01], [0.074, 0.01], [0.045, 0.06], [0.022, 0.08], [0.02, 0.1], [0, 0.1], [0.018, 0.078], [0.042, 0.057], [0.071, 0.008], [0.078, -0.01]];

const Laptop: React.FC<{ at: V3; ry?: number }> = ({ at, ry = 0 }) => {
  const screen = useMemo(() => canvasMap(320, 200, (x) => {
    x.fillStyle = '#d9dcd6'; x.fillRect(0, 0, 320, 200); x.fillStyle = '#4a5560'; x.fillRect(0, 0, 320, 14); x.fillStyle = '#8d959a';
    for (let i = 0; i < 13; i++) x.fillRect(24, 28 + i * 12, 110 + ((i * 47) % 130), 4);
  }), []);
  const m = metal('#8f9496', 0.38);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Block at={[0, 0.009, 0]} size={[0.33, 0.014, 0.23]} m={m} round={0.005} />
      {Array.from({ length: 5 }, (_, r) => <Block key={r} at={[0, 0.017, -0.075 + r * 0.021]} size={[0.28, 0.002, 0.016]} m={plain('#1d1e20', 0.6)} />)}
      <group position={[0, 0.014, -0.115]} rotation={[-0.32, 0, 0]}><Block at={[0, 0.112, 0]} size={[0.33, 0.215, 0.007]} m={m} round={0.003} /><mesh position={[0, 0.112, 0.0045]}><planeGeometry args={[0.31, 0.19]} /><meshStandardMaterial map={screen} emissiveMap={screen} emissive="#ffffff" emissiveIntensity={0.42} roughness={0.2} /></mesh></group>
    </group>
  );
};

/** STAGE 02, INFANCY: first home. */
export const Stage02InfancyHome: React.FC<{ time: number }> = ({ time }) => {
  const m = timber('teak'), a = timber('teak', true);
  return (
    <group name="Stage02_InfancyHome">
      <HomeRoom time={time} wall="#d6c9b0" curtain="#e3dac6" wind={1.1} />
      {/* Slatted cradle: mattress top at 0.5 m */}
      <group position={[-0.4, 0, -1.2]}>
        <Grounding size={[1.5, 2]} strength={0.6} />
        <Block at={[0, 0.4, 0]} size={[0.8, 0.04, 1.3]} m={a} />
        <Block at={[0, 0.455, 0]} size={[0.76, 0.1, 1.26]} m={fabric('#e6dfd0')} round={0.04} />
        {[-1, 1].flatMap((x) => [-1, 1].map((z) => <group key={`${x}${z}`}><Rod a={[x * 0.42, 0, z * 0.67]} b={[x * 0.42, 0.93, z * 0.67]} r={0.024} m={m} /><mesh position={[x * 0.42, 0.95, z * 0.67]} material={m} castShadow><sphereGeometry args={[0.034, 20, 16]} /></mesh></group>))}
        {[-1, 1].map((x) => <group key={x}>{[0.36, x > 0 ? 0.68 : 0.84].map((y) => <Rod key={y} a={[x * 0.42, y, -0.67]} b={[x * 0.42, y, 0.67]} r={0.015} m={a} />)}{Array.from({ length: 11 }, (_, i) => <Rod key={i} a={[x * 0.42, 0.36, -0.56 + i * 0.112]} b={[x * 0.42, x > 0 ? 0.68 : 0.84, -0.56 + i * 0.112]} r={0.008} m={m} />)}</group>)}
        {[-1, 1].map((z) => <group key={z}>{[0.36, 0.84].map((y) => <Rod key={y} a={[-0.42, y, z * 0.67]} b={[0.42, y, z * 0.67]} r={0.015} m={a} />)}{Array.from({ length: 6 }, (_, i) => <Rod key={i} a={[-0.3 + i * 0.12, 0.36, z * 0.67]} b={[-0.3 + i * 0.12, 0.84, z * 0.67]} r={0.008} m={m} />)}</group>)}
        <Protagonist3D age="newborn" position={[0, 0.505, -0.05]} time={time} />
      </group>
      <Almirah at={[3.0, 0, -3.35]} />
      <Picture at={[-2.75, 1.75, -3.69]} seed={1} /><Picture at={[-4.19, 1.8, -0.9]} ry={Math.PI / 2} seed={2} size={[0.66, 0.46]} />
      <WallClock at={[-4.19, 2.25, 0.3]} ry={Math.PI / 2} hour={8.4} time={time} />
      <Table at={[1.5, 0, -2.75]} size={[0.6, 0.55, 0.45]}>
        <Turned at={[-0.12, 0, 0.03]} profile={BOTTLE} m={plain('#e8e4d8', 0.3)} />
        <Tumbler at={[0.12, 0, 0.06]} />
        <Block at={[0.05, 0.03, -0.11]} size={[0.24, 0.05, 0.16]} m={fabric('#a9bcc2')} round={0.018} />
      </Table>
      <Plant at={[-3.35, 0, -3.1]} time={time} seed={3} k={1.2} />
      <Rug at={[0.1, -0.4]} size={[2.6, 1.7]} color="#7a3f31" accent="#d8c39a" />
      <Human name="Mother" who="mother" outfit={WARDROBE.mother} action="stand" position={[0.66, 0.01, -0.95]} rotationY={-1.75} time={time} phase={0.7} stoop={0.07} look={[0.34, 0, 0]} breeze={[0.1, 0, 0.2]} />
    </group>
  );
};
const BOTTLE: Array<[number, number]> = [[0, 0], [0.027, 0], [0.029, 0.006], [0.028, 0.1], [0.024, 0.115], [0.027, 0.118], [0.027, 0.138], [0.012, 0.142], [0.007, 0.165], [0, 0.17]];

/** STAGE 03, EARLY CHILDHOOD: courtyard with washing on the line. */
export const Stage03Childhood: React.FC<Walk> = ({ time, walkOn = false }) => {
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 16, 16, 512), []);
  const ground = useMemo(() => weathered(new THREE.MeshStandardMaterial({ map: pavers.map, normalMap: pavers.normalMap, roughness: 0.92 }), { stain: 0.5, scale: 0.5 }), [pavers]);
  const brick = useMemo(() => getSuratPBR('brick-weathered', 6, 1, 512), []);
  const toy = (c: string) => plain(c, 0.55);
  const ry = 1.15, speed = 0.52, walked = walkOn ? time : boyClock(time), stands = !walkOn && time >= BOY_STANDS;
  return (
    <group name="Stage03_EarlyChildhood">
      <Outdoors look={SKY.morning} time={time} range={9} ahead={6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={ground} receiveShadow><planeGeometry args={[18, 18]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow><planeGeometry args={[200, 200]} /><AgedMaterial color="#8f8570" roughness={1} stain={0.5} ageScale={0.2} /></mesh>
      {/* Compound wall, coping and iron gate */}
      <mesh position={[-1.6, 0.8, -6.5]} castShadow receiveShadow><boxGeometry args={[12.8, 1.6, 0.26]} /><AgedMaterial map={brick.map} normalMap={brick.normalMap} roughness={0.95} stain={0.4} damp={0.5} /></mesh>
      <mesh position={[-1.6, 1.64, -6.5]} castShadow receiveShadow><boxGeometry args={[12.9, 0.08, 0.38]} /><AgedMaterial color="#b3ab9b" roughness={0.93} stain={0.6} ageScale={2} /></mesh>
      {[4.95, 7.4].map((x) => <mesh key={x} position={[x, 1.05, -6.5]} castShadow receiveShadow><boxGeometry args={[0.42, 2.1, 0.42]} /><AgedMaterial color="#c6b699" roughness={0.93} stain={0.5} damp={0.5} /></mesh>)}
      {Array.from({ length: 14 }, (_, i) => <Rod key={i} a={[5.3 + i * 0.137, 0.12, -6.5]} b={[5.3 + i * 0.137, 1.75 + 0.12 * Math.sin((i / 13) * Math.PI), -6.5]} r={0.009} m={metal('#2e3a34', 0.5)} />)}
      {[0.2, 1.1, 1.7].map((y) => <Rod key={y} a={[5.2, y, -6.5]} b={[7.2, y, -6.5]} r={0.014} m={metal('#2e3a34', 0.5)} />)}
      {/* House wall with a shuttered window and a shady step */}
      <mesh position={[-6.2, 2.4, -1.6]} castShadow receiveShadow><boxGeometry args={[0.4, 4.8, 9.6]} /><AgedMaterial {...surface('plaster', [6, 3], 0.8)} color="#d2b483" roughness={1} stain={0.42} damp={0.5} /></mesh>
      <SuratWindow position={[-5.99, 1.75, -3.6]} rotationY={Math.PI / 2} variant={1} hasShutters />
      <Block at={[-5.75, 0.12, -0.6]} size={[0.6, 0.24, 2]} m={wallPaint('#a79d8b', 0.5)} />
      {/* Washing line: two sheets of simulated cloth */}
      <Rod a={[-5.95, 2.17, -4.4]} b={[3.4, 2.17, -4.9]} r={0.004} m={plain('#d5cfbd', 0.8)} />
      <Rod a={[3.4, 0, -4.9]} b={[3.4, 2.3, -4.9]} r={0.03} m={metal('#77756f', 0.55)} />
      <Curtain position={[-2.9, 2.145, -4.56]} rotationY={0.053} width={1.5} height={1.35} color="#e8e1d2" time={time} wind={2.4} washing />
      <Curtain position={[-0.7, 2.145, -4.68]} rotationY={0.053} width={1.1} height={1.05} color="#8fa7ae" time={time} wind={2.4} washing phase={1.7} />
      <Tree position={[2.2, 0, -9.6]} time={time} seed={1} scale={1.15} /><Tree position={[-5.2, 0, -10.5]} time={time} seed={3} scale={1.25} rotationY={2} />
      <Plant at={[-5.45, 0, -2.3]} time={time} seed={1} k={1.25} /><Plant at={[-5.4, 0, -4.9]} time={time} seed={5} k={1} /><Plant at={[4.3, 0, -5.95]} time={time} seed={7} k={1.3} />
      {/* Well-used toys */}
      <Block at={[-0.85, 0.07, -1.9]} size={[0.14, 0.14, 0.14]} m={toy('#97492f')} rot={[0, 0.3, 0]} round={0.012} /><Block at={[-0.66, 0.06, -1.72]} size={[0.12, 0.12, 0.12]} m={toy('#4d6b52')} rot={[0, -0.4, 0]} round={0.012} /><Block at={[-0.83, 0.2, -1.88]} size={[0.12, 0.12, 0.12]} m={toy('#c29a42')} rot={[0, 0.75, 0]} round={0.012} />
      <group position={[1.35, 0.12, -2.4]} rotation={[0.4, 0.6, 0.3]}><mesh castShadow receiveShadow><sphereGeometry args={[0.12, 40, 28]} /><meshPhysicalMaterial color="#a8452f" roughness={0.45} clearcoat={0.3} /></mesh><mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.1195, 0.004, 8, 60]} /><meshStandardMaterial color="#e5d8bd" roughness={0.6} /></mesh></group>
      <AmbientBird position={[2.2, 1.78, -6.5]} rotationY={-0.6} time={time} /><AmbientBird position={[1.85, 1.78, -6.48]} rotationY={0.7} time={time} phase={1.5} />
      <Protagonist3D age="early-childhood" position={walkTo([-2.0, 0, -1.75], ry, speed, walked)} rotationY={ry} pose={stands ? 'stand' : 'walk'} speed={speed} time={stands ? time : walked} settle={stands ? { from: 'walk', time: walked, mix: Math.min(1, (time - BOY_STANDS) / BOY_SETTLE) } : undefined} breeze={[0.2, 0, 0.3]} />
      <Human name="Mother" who="mother" outfit={WARDROBE.mother} action="stand" position={[-3.3, 0, -3.3]} rotationY={0.95} time={time} phase={0.7} look={[0.16, 0, 0]} breeze={[0.3, 0, 0.5]} />
    </group>
  );
};

const CLASS_LOOK: RoomLook = { wall: '#d3c8ae', ceiling: '#e3ddcd', floor: '#98907f', window: '#e4edf4', windowPower: 8, windowSide: [1, 0.1, 0.1], ambient: 1 };
/** The bag comes off when he sits down. */
const SEATED_ARJUN: Outfit = { ...WARDROBE.arjunSchool, backpack: undefined };
const uniform = (hair: Outfit['hair'], tone: string): Outfit => ({ ...WARDROBE.arjunSchool, backpack: undefined, tie: undefined, hair, tone });
const CLASSMATE_BOY = uniform({ style: 'crop' }, '#7f5c42');
const CLASSMATE_GIRL: Outfit = { ...uniform({ style: 'ponytail' }, '#a17a5b'), top: { ...WARDROBE.arjunSchool.top, look: { color: '#e9e7df', placket: true } } };

/** STAGE 04, SCHOOL YEARS: sunlit classroom. */
export const Stage04School: React.FC<{ time: number }> = ({ time }) => {
  const W = 4.6, H = 3.4, back = -4.5, front = 4;
  const board = useMemo(() => canvasMap(1024, 340, (x) => {
    x.fillStyle = '#26382f'; x.fillRect(0, 0, 1024, 340);
    for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(225,232,222,${0.012 + 0.02 * ((i * 37 % 17) / 17)})`; x.lineWidth = 16 + (i * 13) % 34; x.beginPath(); const y = (i * 61) % 340; x.moveTo((i * 97) % 900, y); x.quadraticCurveTo((i * 97) % 900 + 160, y + 24, (i * 97) % 900 + 320, y - 8); x.stroke(); }
    // Geometry lesson: figures only, so the board needs no translation.
    x.strokeStyle = 'rgba(236,238,228,0.82)'; x.lineWidth = 3; x.beginPath(); x.moveTo(110, 262); x.lineTo(330, 262); x.lineTo(110, 92); x.closePath(); x.stroke(); x.strokeRect(110, 240, 22, 22);
    x.beginPath(); x.arc(520, 176, 84, 0, 6.29); x.moveTo(520, 176); x.lineTo(594, 136); x.stroke();
    x.font = 'italic 34px Georgia, serif'; x.fillStyle = 'rgba(236,238,228,0.82)'; x.fillText('a² + b² = c²', 690, 130); x.fillText('A = πr²', 690, 196); x.fillText('a', 82, 184); x.fillText('b', 212, 296); x.fillText('c', 232, 166); x.fillText('r', 548, 144);
  }), []);
  const paint = wallPaint('#d9cba9', 0.2), white = wallPaint('#e7e1d2', 0.1), dado = wallPaint('#8a9a86', 0.25);
  const floor = useMemo(() => new THREE.PlaneGeometry(W * 2, front - back), []);
  const tiles = useMemo(() => new THREE.MeshStandardMaterial({ ...surface('terrazzo', [8, 7.4], 0.25, 512), color: '#cfc6b6', roughness: 1 }), []);
  const mid = (front + back) / 2, L = front - back;
  return (
    <group name="Stage04_SchoolYears">
      <Indoors look={CLASS_LOOK} backdrop="#dfe3e2" /><SkyDome look={SKY.morning} time={time} />
      <Sun dir={[0.85, 0.62, 0.22]} color="#ffe6c0" intensity={7} range={7} ahead={4.5} />
      <MirrorSurface geometry={floor} material={tiles} height={0} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, mid]} time={time} look={{ f0: 0.03, strength: 0.5, blur: 3.8 }} resolution={720} />
      <Block at={[0, H / 2, back - 0.12]} size={[W * 2 + 0.5, H, 0.24]} m={paint} /><Block at={[0, H / 2, front + 0.12]} size={[W * 2 + 0.5, H, 0.24]} m={paint} />
      <Block at={[-W - 0.12, H / 2, mid]} size={[0.24, H, L]} m={paint} /><Block at={[0, H + 0.1, mid]} size={[W * 2 + 0.5, 0.2, L + 0.5]} m={white} />
      {/* Window wall: piers, sill wall and lintel around three openings */}
      <Block at={[W + 0.12, 0.5, mid]} size={[0.24, 1, L]} m={paint} /><Block at={[W + 0.12, 2.95, mid]} size={[0.24, 0.9, L]} m={paint} />
      {[-4.15, -1.7, 0.75, 3.35].map((z, i) => <Block key={z} at={[W + 0.12, 1.75, z]} size={[0.24, 1.5, i === 3 ? 1.3 : 0.75]} m={paint} />)}
      {[-2.925, -0.475, 1.73].map((z) => <group key={z}>{[-0.8, 0, 0.8].map((d) => <Block key={d} at={[W + 0.1, 1.75, z + d]} size={[0.06, 1.5, 0.05]} m={timber('darkwood')} />)}{Array.from({ length: 9 }, (_, i) => <Rod key={i} a={[W + 0.16, 1.1 + i * 0.16, z - 0.85]} b={[W + 0.16, 1.1 + i * 0.16, z + 0.85]} r={0.006} m={metal('#4c4a46', 0.5)} />)}</group>)}
      <Block at={[0, 0.6, back + 0.004]} size={[W * 2, 1.2, 0.008]} m={dado} /><Block at={[-W + 0.004, 0.6, mid]} size={[0.008, 1.2, L]} m={dado} />
      <RoomCreases x={W} zBack={back} zFront={front} h={H} />
      <Tree position={[8.6, -1.5, -3.5]} time={time} seed={2} scale={1.1} /><Tree position={[9.6, -1.5, 2]} time={time} seed={1} scale={1.1} />
      {/* Chalkboard and teacher's table */}
      <Block at={[-0.3, 1.72, back + 0.03]} size={[4.0, 1.4, 0.05]} m={timber('darkwood', true)} />
      <mesh position={[-0.3, 1.72, back + 0.058]} receiveShadow><planeGeometry args={[3.86, 1.26]} /><meshStandardMaterial map={board} roughness={0.92} /></mesh>
      <Block at={[-0.3, 1.0, back + 0.09]} size={[3.9, 0.025, 0.1]} m={timber('teak', true)} />{[-0.9, -0.72, 0.4].map((x) => <Rod key={x} a={[x, 1.02, back + 0.1]} b={[x + 0.06, 1.02, back + 0.11]} r={0.005} m={plain('#eeece4', 0.95)} />)}
      <Picture at={[2.9, 1.95, back + 0.01]} seed={6} size={[0.8, 0.56]} /><WallClock at={[2.9, 2.65, back + 0.01]} hour={10.3} time={time} /><Picture at={[-W + 0.01, 1.9, -1.5]} ry={Math.PI / 2} seed={7} size={[0.9, 0.62]} />
      <Table at={[-2.7, 0, -3.35]} size={[1.2, 0.76, 0.6]}><Books at={[0.3, 0, -0.1]} length={0.3} seed={9} /><Paper at={[-0.2, 0.002, 0.05]} size={[0.21, 0.3]} ry={0.2} /></Table>
      {/* Desk-bench sets: desk 0.68 m, bench 0.40 m */}
      {[-1.9, 0, 1.9].flatMap((x) => [-2.0, -0.4].map((z) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <Grounding at={[0, 0.2]} size={[1.7, 1.5]} strength={0.55} />
          <Block at={[0, 0.665, 0]} size={[1.16, 0.03, 0.4]} m={timber('teak', true, '#d9c4aa')} round={0.008} rot={[0.05, 0, 0]} />
          <Block at={[0, 0.5, 0.0]} size={[1.06, 0.016, 0.32]} m={timber('teak', true, '#b39a7f')} />
          <Block at={[0, 0.39, 0.56]} size={[1.14, 0.03, 0.27]} m={timber('teak', true, '#d9c4aa')} round={0.008} />
          {[-0.5, 0.5].map((s) => <group key={s}><Rod a={[s, 0.65, -0.14]} b={[s, 0, -0.18]} r={0.014} m={metal('#4b5550', 0.5)} /><Rod a={[s, 0.65, 0.12]} b={[s, 0.03, 0.12]} r={0.014} m={metal('#4b5550', 0.5)} /><Rod a={[s, 0.03, -0.18]} b={[s, 0.03, 0.66]} r={0.014} m={metal('#4b5550', 0.5)} /><Rod a={[s, 0.38, 0.6]} b={[s, 0.03, 0.62]} r={0.014} m={metal('#4b5550', 0.5)} /></group>)}
          <Paper at={[0.02, 0.688, 0.03]} size={[0.3, 0.21]} ry={0.05} />
        </group>
      )))}
      <Tumbler at={[0.42, 0.69, -0.46]} /><Books at={[-0.4, 0.686, -0.44]} length={0.12} seed={12} />
      <CeilingFan position={[0, 2.98, -1.4]} time={time} speed={2.9} />
      <Human name="Protagonist_school-years" who="arjun_school" outfit={SEATED_ARJUN} position={[0, 0, 0.14]} rotationY={Math.PI} action="study" seat={0.405} desk={0.69} time={time} look={[-0.1, -0.5, 0]} />
      <Human name="Classmate_A" who="daughter" outfit={CLASSMATE_GIRL} action="study" seat={0.405} desk={0.69} position={[-1.9, 0, -1.46]} rotationY={Math.PI} time={time} phase={2.1} />
      <Human name="Classmate_B" who="arjun_school" outfit={CLASSMATE_BOY} action="study" seat={0.405} desk={0.69} position={[1.9, 0, -1.46]} rotationY={Math.PI} time={time} phase={4.3} />
      <Human name="Teacher" who="woman_mid" outfit={WARDROBE.autoPassenger} action="conversation" position={[-1.75, 0, -3.35]} rotationY={0.35} time={time} phase={1.1} />
    </group>
  );
};

/** STAGE 05, ADOLESCENCE: study by the window. */
export const Stage05Adolescence: React.FC<{ time: number }> = ({ time }) => (
  <group name="Stage05_Adolescence">
    <HomeRoom time={time} wall="#b9bfb2" curtain="#8f9fa6" look={SKY.lateAfternoon} sunColor="#ffdcae" sunDir={[0.5, 0.55, -0.7]} wind={1.2} />
    <Table at={[0, 0, -2.75]} size={[1.6, 0.74, 0.7]}>
      <Laptop at={[-0.32, 0, -0.08]} ry={0.35} /><DeskLamp at={[0.62, 0, -0.16]} ry={-0.9} />
      <Paper at={[0.08, 0.002, 0.16]} size={[0.3, 0.21]} ry={0.06} /><Paper at={[0.07, 0.004, 0.15]} size={[0.28, 0.2]} ry={-0.05} color="#f0ecdf" />
      <Books at={[0.36, 0, -0.2]} length={0.2} seed={21} /><Block at={[-0.66, 0.02, 0.1]} size={[0.17, 0.035, 0.23]} m={plain('#6c2f2a', 0.7)} rot={[0, 0.2, 0]} /><Block at={[-0.65, 0.052, 0.1]} size={[0.16, 0.026, 0.22]} m={plain('#2f4a5a', 0.7)} rot={[0, -0.1, 0]} />
    </Table>
    <Chair at={[0, 0, -2.08]} ry={Math.PI} cushion="#4d5a52" />
    <Bookcase at={[-2.9, 0, -3.5]} />
    {/* Bed along the wall */}
    <group position={[-3.15, 0, 0.1]}>
      <Grounding size={[2.2, 3.2]} strength={0.7} />
      <Block at={[0, 0.27, 0]} size={[1.5, 0.12, 2.05]} m={timber('darkwood', true)} /><Block at={[0, 0.42, 0]} size={[1.44, 0.2, 1.98]} m={fabric('#ddd6c6')} round={0.07} /><Block at={[0, 0.46, 0.3]} size={[1.5, 0.17, 1.42]} m={fabric('#5d6f78')} round={0.07} />
      <Block at={[0, 0.58, -0.72]} size={[0.7, 0.14, 0.42]} m={fabric('#e4dfd2')} round={0.065} rot={[0.1, 0.06, 0]} /><Block at={[0, 0.62, -1.04]} size={[1.54, 1.0, 0.06]} m={timber('darkwood')} round={0.015} />
      {[-0.68, 0.68].flatMap((x) => [-0.95, 0.95].map((z) => <Block key={`${x}${z}`} at={[x, 0.11, z]} size={[0.08, 0.22, 0.08]} m={timber('darkwood')} />))}
    </group>
    <Almirah at={[3.0, 0, -3.35]} />
    <Picture at={[-4.19, 1.75, 0]} ry={Math.PI / 2} seed={11} size={[0.9, 0.6]} /><WallClock at={[1.95, 2.25, -3.69]} hour={17.2} time={time} />
    <Plant at={[1.95, 0, -3.25]} time={time} seed={6} k={0.95} />
    <Protagonist3D age="adolescence" position={[0, 0, -2.06]} rotationY={Math.PI} pose="study" seat={0.475} desk={0.742} time={time} look={[0, -0.12, 0]} />
  </group>
);

/** STAGE 06, YOUNG ADULTHOOD: architect's studio, late sun behind him. */
export const Stage06YoungAdulthood: React.FC<{ time: number }> = ({ time }) => {
  const plan = useMemo(() => canvasMap(900, 620, (x) => {
    x.fillStyle = '#ebe7dc'; x.fillRect(0, 0, 900, 620); x.strokeStyle = '#3a4248'; x.lineWidth = 7; x.strokeRect(90, 80, 560, 420);
    x.lineWidth = 6; [[90, 260, 330, 260], [330, 80, 330, 330], [460, 260, 650, 260], [460, 260, 460, 500], [330, 400, 330, 500]].forEach(([a, b, c, d]) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); });
    x.lineWidth = 1.4; x.strokeStyle = '#6d767b'; [[330, 330, 70, Math.PI / 2, Math.PI], [460, 500, 60, Math.PI, 4.71]].forEach(([a, b, r, s, e]) => { x.beginPath(); x.arc(a, b, r, s, e); x.stroke(); });
    for (let i = 0; i < 12; i++) x.strokeRect(480 + i * 13, 420, 13, 80); x.strokeRect(130, 110, 120, 90); x.strokeRect(120, 330, 90, 130); x.strokeRect(520, 110, 90, 60);
    for (const y of [545, 565]) { x.beginPath(); x.moveTo(90, y); x.lineTo(650, y); x.stroke(); } for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(90 + i * 140, 538); x.lineTo(90 + i * 140, 572); x.stroke(); }
    x.strokeRect(700, 80, 160, 460); for (let i = 0; i < 8; i++) x.strokeRect(712, 100 + i * 52, 136, 34);
  }), []);
  const card = plain('#e6e0d2', 0.9);
  return (
    <group name="Stage06_YoungAdulthood">
      <HomeRoom time={time} wall="#c3bdb0" curtain="#d9d2c2" look={SKY.goldenHour} sunColor="#ffd9a6" sunDir={[-0.42, 0.55, -0.74]} floor="planks" floorTint="#e3d6c4" wind={0.8} fan={false} />
      <group position={[0, 0, -1.75]} rotation={[0, 0.3, 0]}>
        <Chair at={[0, 0, -0.04]} cushion="#3b3f42" wood="darkwood" />
        <Protagonist3D age="young-adulthood" position={[0, 0, 0]} pose="study" seat={0.475} desk={0.745} time={time} look={[0.02, 0.05, 0]} />
        <Table at={[0, 0, 0.72]} size={[1.9, 0.74, 0.86]}>
          <Paper at={[0.02, 0.002, -0.14]} size={[0.84, 0.58]} ry={Math.PI + 0.04} map={plan} />
          <Rod a={[0.32, 0.007, -0.22]} b={[0.2, 0.007, -0.05]} r={0.0038} m={plain('#b8862d', 0.5)} /><Block at={[-0.24, 0.006, 0.1]} size={[0.32, 0.004, 0.032]} m={plain('#d8c98d', 0.4)} rot={[0, 0.2, 0]} />
          <Laptop at={[-0.68, 0, -0.1]} ry={Math.PI - 0.5} />
          {/* White card massing model */}
          <group position={[0.68, 0, 0.12]} rotation={[0, -0.3, 0]}><Block at={[0, 0.008, 0]} size={[0.38, 0.016, 0.3]} m={card} /><Block at={[-0.07, 0.076, -0.03]} size={[0.13, 0.12, 0.13]} m={card} /><Block at={[-0.07, 0.142, -0.03]} size={[0.16, 0.007, 0.16]} m={card} /><Block at={[0.07, 0.046, 0.02]} size={[0.14, 0.06, 0.17]} m={card} /><Block at={[0.07, 0.081, 0.02]} size={[0.17, 0.007, 0.2]} m={card} />{[-0.04, 0, 0.04].map((x) => <Rod key={x} a={[0.07 + x, 0.016, 0.125]} b={[0.07 + x, 0.08, 0.115]} r={0.0025} m={card} />)}</group>
          <Tumbler at={[0.42, 0, -0.3]} />{[0, 1, 2, 3].map((i) => <Rod key={i} a={[0.42, 0.01, -0.3]} b={[0.42 + 0.03 * Math.sin(i * 1.9), 0.17, -0.3 + 0.03 * Math.cos(i * 1.9)]} r={0.0035} m={plain(['#a33b2c', '#2f4a5a', '#c29a42', '#22262a'][i], 0.5)} />)}
          {[0, 1, 2].map((i) => <Rod key={i} a={[-0.5 + i * 0.045, 0.024, 0.33]} b={[0.14 + i * 0.045, 0.024, 0.35]} r={0.022} m={plain('#e4ddcb', 0.9)} />)}
        </Table>
      </group>
      <Bookcase at={[-2.9, 0, -3.5]} /><Plant at={[2.0, 0, -3.15]} time={time} seed={8} k={1.5} />
      {[[2.35, 1.95], [3.15, 1.95], [2.75, 1.35]].map(([x, y], i) => <mesh key={i} position={[x, y, -3.694]} rotation={[0, 0, (i - 1) * 0.015]} receiveShadow><planeGeometry args={[0.7, 0.48]} /><meshStandardMaterial map={plan} roughness={0.92} /></mesh>)}
    </group>
  );
};

const JUG: Array<[number, number]> = [[0, 0], [0.05, 0], [0.056, 0.01], [0.078, 0.07], [0.074, 0.12], [0.045, 0.17], [0.043, 0.2], [0.055, 0.225], [0.051, 0.224], [0.038, 0.19], [0, 0.18]];
const THALI: Array<[number, number]> = [[0, 0], [0.14, 0], [0.148, 0.02], [0.151, 0.021], [0.144, 0.005], [0, 0.004]];
const KATORI: Array<[number, number]> = [[0, 0], [0.028, 0], [0.04, 0.034], [0.042, 0.035], [0.034, 0.024], [0, 0.022]];
const Meal: React.FC<{ at: V3; ry?: number }> = ({ at, ry = 0 }) => (
  <group position={at} rotation={[0, ry, 0]}>
    <Turned at={[0, 0.001, 0]} profile={THALI} m={metal('#c6caca', 0.24)} />
    {[[-0.075, -0.055, '#a8641f'], [0.0, -0.09, '#5d6b2c'], [0.075, -0.055, '#d9cda9']].map(([x, z, c]) => <group key={x} position={[x as number, 0.006, z as number]}><Turned at={[0, 0, 0]} profile={KATORI} m={metal('#c6caca', 0.24)} /><mesh position={[0, 0.0255, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.0345, 28]} /><meshPhysicalMaterial color={c as string} roughness={0.4} clearcoat={0.3} /></mesh></group>)}
    {[0, 1, 2].map((i) => <mesh key={i} position={[0.004 * i, 0.009 + i * 0.004, 0.05]} rotation={[0.02 * i, i, 0.02]} castShadow receiveShadow><cylinderGeometry args={[0.063, 0.063, 0.0035, 30]} /><AgedMaterial color="#cda873" roughness={0.95} stain={0.9} ageScale={26} damp={0} /></mesh>)}
    <Tumbler at={[0.2, 0, -0.06]} />
  </group>
);

/** STAGE 07, FAMILY LIFE: evening meal. */
export const Stage07FamilyLife: React.FC<{ time: number }> = ({ time }) => (
  <group name="Stage07_FamilyLife">
    <HomeRoom time={time} wall="#d3b78c" curtain="#c98f5a" look={SKY.goldenHour} sunColor="#ffcf92" sunPower={7.5} sunDir={[0.46, 0.46, -0.76]} wind={0.8} />
    <Table at={[-0.05, 0, -1.05]} size={[1.6, 0.75, 0.9]}>
      <mesh position={[0, 0.002, 0]} receiveShadow><boxGeometry args={[1.3, 0.003, 0.34]} /><primitive object={fabric('#8a3b2c')} attach="material" /></mesh>
      <Meal at={[-0.52, 0, 0.0]} ry={-Math.PI / 2} /><Meal at={[0.05, 0, -0.24]} ry={Math.PI} /><Meal at={[0.52, 0, 0]} ry={Math.PI / 2} />
      <Turned at={[-0.1, 0, 0.2]} profile={JUG} m={metal('#b07a45', 0.28)} />
      <Turned at={[0.22, 0, 0.2]} profile={KATORI} m={metal('#b07a45', 0.3)} />
    </Table>
    <Chair at={[-1.23, 0, -1.05]} ry={Math.PI / 2} cushion="#6b4436" /><Chair at={[0, 0, -1.9]} ry={0} cushion="#6b4436" /><Chair at={[1.13, 0, -1.05]} ry={-Math.PI / 2} cushion="#6b4436" /><Chair at={[-0.15, 0, 0.02]} ry={Math.PI + 0.25} cushion="#6b4436" />
    <Protagonist3D age="family-life" position={[-1.2, 0, -1.05]} rotationY={Math.PI / 2} pose="sit" seat={0.475} time={time} phase={0.2} look={[0.04, 0.12, 0]} />
    <Human name="Wife" who="mother" outfit={{ ...WARDROBE.wife, hair: { style: 'braid' } }} action="sit" seat={0.475} position={[0, 0, -1.88]} time={time} phase={1.3} look={[0.05, 0.4, 0]} />
    <Human name="Daughter" who="daughter" outfit={WARDROBE.daughter} action="sit" seat={0.475} position={[1.1, 0, -1.05]} rotationY={-Math.PI / 2} time={time} phase={2.1} look={[0.02, -0.1, 0]} />
    <Almirah at={[3.0, 0, -3.35]} />
    <Picture at={[-1.95, 1.95, -3.69]} seed={21} size={[0.5, 0.36]} /><Picture at={[-2.65, 1.95, -3.69]} seed={22} size={[0.5, 0.36]} /><Picture at={[-2.3, 1.45, -3.69]} seed={23} size={[0.6, 0.42]} />
    <Plant at={[-3.45, 0, -3.05]} time={time} seed={5} k={1.4} /><WallClock at={[-4.19, 2.2, -1]} ry={Math.PI / 2} hour={18.1} time={time} />
  </group>
);

/** STAGE 08, OLD AGE: a slow walk past the evening window. No death imagery. */
export const Stage08OldAge: React.FC<Walk> = ({ time, walkOn = false }) => {
  const ry = 1.3, speed = 0.16, walked = walkOn ? time : oldClock(time), wood = timber('darkwood'), a = timber('darkwood', true), seat = fabric('#6f4a34');
  return (
    <group name="Stage08_OldAge">
      <HomeRoom time={time} wall="#c6ac82" curtain="#dcc9a3" look={SKY.goldenHour} sunColor="#ffc27c" sunPower={8} sunDir={[0.5, 0.36, -0.78]} wind={0.7} floorTint="#e6d9c3" ambient={0.85} />
      {/* His armchair */}
      <group position={[-1.75, 0, -1.55]} rotation={[0, 0.7, 0]}>
        <Grounding size={[1.3, 1.3]} strength={0.7} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Rod a={[s * 0.32, 0, 0.3]} b={[s * 0.32, 0.62, 0.3]} r={0.026} m={wood} /><Rod a={[s * 0.32, 0, -0.34]} b={[s * 0.31, 0.45, -0.28]} r={0.026} m={wood} /><Rod a={[s * 0.31, 0.45, -0.28]} b={[s * 0.3, 1.08, -0.44]} r={0.024} m={wood} />
            <Block at={[s * 0.32, 0.635, -0.01]} size={[0.085, 0.035, 0.72]} m={a} round={0.014} /><Rod a={[s * 0.32, 0.22, 0.3]} b={[s * 0.32, 0.22, -0.31]} r={0.014} m={wood} />
          </group>
        ))}
        <Block at={[0, 0.36, 0]} size={[0.62, 0.06, 0.62]} m={a} /><Block at={[0, 0.445, 0.01]} size={[0.58, 0.13, 0.6]} m={seat} round={0.05} /><Block at={[0, 0.79, -0.31]} size={[0.56, 0.62, 0.12]} m={seat} round={0.05} rot={[-0.24, 0, 0]} /><Block at={[0, 1.08, -0.44]} size={[0.68, 0.07, 0.035]} m={a} round={0.012} rot={[-0.24, 0, 0]} />
        <Block at={[0.05, 0.56, -0.16]} size={[0.36, 0.13, 0.3]} m={fabric('#a98f63')} round={0.06} rot={[-1.15, 0.1, 0.1]} />
      </group>
      <Table at={[-2.65, 0, -1.15]} size={[0.46, 0.55, 0.46]} wood="darkwood"><Tumbler at={[0.08, 0, 0.05]} /><Books at={[-0.06, 0, -0.08]} length={0.12} seed={31} /></Table>
      <Almirah at={[3.0, 0, -3.35]} wood="darkwood" />
      <WallClock at={[1.9, 2.3, -3.69]} hour={17.75} time={time} r={0.17} />
      {[[-1.95, 1.95], [-2.6, 1.95], [-1.95, 1.45], [-2.6, 1.45]].map(([x, y], i) => <Picture key={i} at={[x, y, -3.69]} seed={31 + i} size={[0.46, 0.34]} />)}
      <Picture at={[-4.19, 1.75, -1]} ry={Math.PI / 2} seed={36} size={[0.8, 0.56]} />
      <Plant at={[1.85, 0, -3.2]} time={time} seed={9} k={1} />
      <Rug at={[0, -1.5]} size={[3, 1.9]} color="#6a3428" accent="#cdb48a" />
      <AmbientBird position={[0.42, 1.0, -3.72]} rotationY={-0.6} time={time} />
      <Protagonist3D age="old-age" position={walkTo([-0.55, 0.011, -2.35], ry, speed, walked)} rotationY={ry} pose="cane-walk" speed={speed} time={walked} look={[0.02, 0.12, 0]} />
    </group>
  );
};
