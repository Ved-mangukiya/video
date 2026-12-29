import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import { Newborn } from '../humans/Newborn';
import { SOLE } from '../humans/garments';
import { getPerson } from '../humans/humanMesh';
import { lensMmToFovDeg } from '../lifeInMotion/worldConstants';
import { LensCamera, RenderStats } from '../surat/world/WorldQA';
import { Indoors, Sun, type RoomLook } from '../world/Atmosphere';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { ARCHETYPES, ARJUN, npcOf, type Role } from './archetypes';
import { footAt, stridePeriod } from './gait';
import { HumanFigure, type FigureProps } from './HumanFigure';

type P3 = [number, number, number];
interface Actor extends Omit<FigureProps, 'as' | 'time' | 'name'> { as: Role | 'newborn' }
interface Shot { file: string; portrait?: boolean; eye: P3; at: P3; lens: number; time?: number; clay?: boolean; /** 4600 K ceiling strips instead of the studio key. */ strips?: boolean; bench?: boolean; bed?: boolean; desk?: boolean; people: Actor[]; strip?: boolean }

const A = ARCHETYPES, J = ARJUN, AGES: Array<Role | 'newborn'> = ['newborn', J.infancy, J['early-childhood'], J['school-years'], J.adolescence, J['young-adulthood'], J['family-life'], J['old-age']], CAST = [A.Mother, A.Father, A.Nurse, A.Doctor, A.Youth, A.Senior];
const DEG = Math.PI / 180, VIEWS = { front: 0, left: 90, right: -90, back: 180, hero: 35 } as const;
const row = (roles: Array<Role | 'newborn'>, yaw: number, gap: number, action: (r: Role | 'newborn') => Actor['action'] = () => 'stand'): Actor[] => roles.map((as, i) => ({ as, action: action(as), position: [(i - (roles.length - 1) / 2) * gap, 0, 0], rotationY: yaw * DEG, phase: i * 0.7 }));
const standing = (r: Role | 'newborn') => (r === J['old-age'] ? 'cane-walk' : r === J.infancy ? 'crawl' : 'stand') as Actor['action'];
/** The same head from the front, three quarters and the side. */
const face = (file: string, as: Role, more: Partial<Shot> = {}): Shot => { const h = getPerson(as.who).height * (as.scale ?? 1), y = h * 0.925 - as.stoop * 0.1; return { file: `face_${file}`, eye: [0, y, 2.35], at: [0, y, 0], lens: 85, people: [0, 35, 90].map((a, i) => ({ as, action: 'stand', position: [(i - 1) * 0.47, 0, 0], rotationY: a * DEG, phase: 0.4 })), ...more }; };
const BENCH = 0.44;
const extra = npcOf('WaitingRelative', 4, [], true);

export const CHARACTER_SHOTS: Shot[] = [
  ...(Object.keys(VIEWS) as Array<keyof typeof VIEWS>).flatMap((v): Shot[] => [
    { file: `cast_${v}`, eye: [0, 1, 11.5], at: [0, 0.86, 0], lens: 85, people: row(CAST, VIEWS[v], 0.82) },
    { file: `arjun_${v}`, eye: [0, 1, 12.6], at: [0, 0.82, 0], lens: 85, people: row(AGES, VIEWS[v], 0.78, standing) },
  ]),
  { file: 'cast_clay', eye: [0, 1, 11.5], at: [0, 0.86, 0], lens: 85, clay: true, people: row(CAST, 35, 0.82) },
  { file: 'arjun_clay', eye: [0, 1, 12.6], at: [0, 0.82, 0], lens: 85, clay: true, people: row(AGES, 35, 0.78, standing) },
  { file: 'cast_strips', eye: [0, 1, 11.5], at: [0, 0.86, 0], lens: 85, strips: true, people: row(CAST, 20, 0.82) },
  face('arjun_child', J['early-childhood']), face('arjun_school', J['school-years']), face('arjun_young', J['young-adulthood']), face('arjun_family', J['family-life']), face('arjun_old', J['old-age']),
  face('mother', A.Mother), face('father', A.Father, { strips: true }), face('nurse', A.Nurse, { strips: true }), face('doctor', A.Doctor, { strips: true }),
  { file: 'hand_relaxed', eye: [0.75, 0.85, 1.0], at: [0.26, 0.8, 0], lens: 85, people: [{ as: A.Youth, action: 'stand' }] },
  { file: 'hand_clasped', eye: [0.25, 1.35, 1.3], at: [0, 1.07, 0.2], lens: 85, strips: true, time: 1, people: [{ as: A.Father, action: 'anxious-pace', position: [0, 0, 0] }] },
  { file: 'hand_clipboard', eye: [0.55, 1.45, 1.35], at: [0.1, 1.12, 0.2], lens: 85, strips: true, people: [{ as: A.Nurse, action: 'clipboard-walk', speed: 1.32 }] },
  { file: 'hand_chai', eye: [-0.75, 1.35, 1.3], at: [-0.12, 1.25, 0.2], lens: 85, people: [{ as: A.Senior, action: 'chai-sip' }] },
  { file: 'hand_cane', eye: [-0.85, 1.05, 1.1], at: [-0.25, 0.86, 0.12], lens: 85, people: [{ as: J['old-age'], action: 'cane-walk', speed: 0.42 }] },
  { file: 'hand_pen', eye: [-0.35, 1.25, 1.25], at: [-0.05, 0.78, 0.35], lens: 85, desk: true, people: [{ as: J['young-adulthood'], action: 'study', seat: 0.475, desk: 0.745 }] },
  { file: 'hand_stamp', eye: [-0.35, 1.25, 1.25], at: [-0.05, 0.78, 0.35], lens: 85, desk: true, people: [{ as: J['young-adulthood'], action: 'study', tool: 'stamp', seat: 0.475, desk: 0.745 }] },
  { file: 'clip_armpit', eye: [0.95, 1.45, 1.05], at: [0.16, 1.3, 0], lens: 85, time: 0.55, people: [{ as: A.Father, action: 'walk', speed: 1.15 }] },
  { file: 'clip_elbow', eye: [-1.0, 1.3, 0.85], at: [-0.22, 1.2, 0.05], lens: 85, people: [{ as: A.Senior, action: 'chai-sip' }] },
  { file: 'clip_kurta_slit', eye: [1.9, 0.75, 0.5], at: [0, 0.62, 0], lens: 85, time: 0.62, people: [{ as: A.Senior, action: 'walk', speed: 1.0 }] },
  { file: 'clip_saree_lap', eye: [1.35, 1.05, 1.7], at: [0, 0.55, 0.15], lens: 70, bench: true, people: [{ as: A.Mother, action: 'sit', seat: BENCH }] },
  { file: 'clip_coat_vent', eye: [-0.8, 0.95, -2.2], at: [0, 0.8, 0], lens: 70, time: 0.5, people: [{ as: A.Doctor, action: 'calm-walk', speed: 1.05 }] },
  { file: 'wear_backpack', eye: [0.5, 1.25, 1.7], at: [0, 1.02, 0], lens: 70, people: [{ as: J['school-years'], action: 'stand' }] },
  { file: 'wear_backpack_back', eye: [0.6, 1.5, -1.6], at: [0, 1.25, 0], lens: 70, people: [{ as: A.Youth, action: 'stand' }] },
  { file: 'wear_stethoscope', eye: [0.7, 1.75, 1.3], at: [0, 1.36, 0], lens: 70, people: [{ as: A.Doctor, action: 'stand' }] },
  { file: 'wear_waistcoat', eye: [1.1, 1.35, 1.3], at: [0, 1.12, 0], lens: 70, people: [{ as: J['old-age'], action: 'cane-walk', speed: 0.42 }] },
  { file: 'feet_shoes', eye: [0.7, 0.08, 0.95], at: [0, 0.075, 0.03], lens: 60, people: [{ as: A.Father, action: 'stand' }] },
  { file: 'feet_trainers', eye: [0.75, 0.25, -1.0], at: [0, 0.14, 0], lens: 60, time: 0.5, people: [{ as: A.Nurse, action: 'clipboard-walk', speed: 1.32 }] },
  { file: 'feet_sandals', eye: [0.7, 0.08, 0.95], at: [0, 0.075, 0.03], lens: 60, people: [{ as: A.Senior, action: 'stand' }] },
  { file: 'pose_bench', eye: [2.1, 1.1, 2.2], at: [0, 0.7, 0], lens: 60, strips: true, bench: true, people: [{ as: A.Father, action: 'bench-wait', seat: BENCH, cushion: 0.008, position: [-0.34, 0, 0] }, { as: extra, action: 'sit', seat: BENCH, position: [0.45, 0, 0] }] },
  { file: 'pose_rest', eye: [2.6, 1.5, 2.1], at: [0, 0.62, 0.45], lens: 50, bed: true, people: [{ as: A.Mother, action: 'serene-rest', seat: 0.5 }] },
  { file: 'walk_strip', eye: [0, 0.98, 27], at: [0, 0.98, 0], lens: 118, strip: true, people: [] },
  { file: 'group_street', portrait: true, eye: [0.2, 1.4, 5.6], at: [0, 0.95, 0], lens: 40, time: 1.3, people: [{ as: J['young-adulthood'], action: 'conversation', position: [-0.62, 0, 0.2], rotationY: 0.75 }, { as: A.Senior, action: 'chai-sip', position: [0.42, 0, -0.1], rotationY: -0.7 }, { as: A.Mother, action: 'walk', speed: 0.9, position: [0.1, 0, -1.5], rotationY: 0.2 }] },
  { file: 'crowd', eye: [0, 1.5, 12], at: [0, 0.9, 0], lens: 70, people: ['Asha', 'Bhavik', 'Chirag', 'Deepa', 'Esha', 'Farid', 'Gopal', 'Hetal', 'Iqbal'].reduce<{ list: ReturnType<typeof npcOf>[]; out: Actor[] }>((s, n, i) => { const as = npcOf(n, i, s.list.slice(-2)); s.list.push(as); s.out.push({ as, action: i % 3 === 1 ? 'walk' : i % 3 ? 'conversation' : 'stand', speed: 1, position: [(i - 4) * 0.78, 0, (i % 2) * -0.5], rotationY: 0.25 - 0.06 * i, phase: i }); return s; }, { list: [], out: [] }).out },
];

const STUDIO: RoomLook = { wall: '#d8d3ca', ceiling: '#e6e2da', floor: '#b9b2a6', window: '#fff6e8', windowPower: 1.3, windowSide: [0.7, 0.45, 0.8], ambient: 0.62 };
const WARD: RoomLook = { wall: '#b3beb8', ceiling: '#c9cec9', floor: '#7d8582', window: '#cfdbe2', windowPower: 0.5, windowSide: [0, 0.05, 1], lamp: 2.6, ambient: 0.7 };

const Grid: React.FC = () => {
  const [fine, bold] = useMemo(() => [0.1, 1].map((step) => { const pts: number[] = [], n = Math.round(6 / step); for (let i = -n; i <= n; i++) { if (step < 1 && i % 10 === 0) continue; const x = i * step; pts.push(x, 0, -6, x, 0, 6, -6, 0, x, 6, 0, x); } return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); }), []);
  return <group position={[0, 0.0006, 0]}><lineSegments geometry={fine}><lineBasicMaterial color="#8f887c" transparent opacity={0.28} /></lineSegments><lineSegments geometry={bold}><lineBasicMaterial color="#5e584e" transparent opacity={0.6} /></lineSegments></group>;
};

/** Eight moments of one stride from the side; pins mark where the planted foot is locked to the ground. */
const WalkStrip: React.FC = () => {
  const role = A.Father, speed = 1.15, person = getPerson(role.who), T = stridePeriod(person, speed);
  return (
    <group>
      {Array.from({ length: 8 }, (_, i) => {
        const time = (i / 8) * T, x = (i - 3.5) * 1.02;
        return (
          <group key={i}>
            <HumanFigure as={role} action="walk" speed={speed} time={time} position={[x, 0, 0]} rotationY={Math.PI / 2} detail={0} />
            {(['L', 'R'] as const).map((s) => { const f = footAt({ person, action: 'walk', speed, phase: 0, sole: SOLE, width: 0.052 * (person.height / 1.75), toeOut: 6.5 * DEG }, s, time); return f.planted ? <mesh key={s} position={[x + f.mark.z, -0.05, s === 'L' ? -0.1 : 0.1]}><coneGeometry args={[0.016, 0.06, 12]} /><meshBasicMaterial color={s === 'L' ? '#b3452f' : '#2f6fb3'} /></mesh> : null; })}
          </group>
        );
      })}
      {/* Wall ruler: a line every 0.2 m of height, 0.1 m of distance. */}
      {Array.from({ length: 10 }, (_, i) => <mesh key={`h${i}`} position={[0, i * 0.2, -0.8]}><planeGeometry args={[8.6, i % 5 ? 0.003 : 0.008]} /><meshBasicMaterial color="#7d766a" /></mesh>)}
      {Array.from({ length: 85 }, (_, i) => <mesh key={`v${i}`} position={[(i - 42) * 0.1, 0.9, -0.81]}><planeGeometry args={[i % 10 === 2 ? 0.006 : 0.002, 1.8]} /><meshBasicMaterial color="#a39b8e" /></mesh>)}
    </group>
  );
};

/** One picture per frame, so a single browser renders the whole set. */
export const CharacterQA: React.FC<{ portrait?: boolean; only?: string }> = ({ portrait = false, only }) => {
  const f = useCurrentFrame(), names = only?.split(','), shots = CHARACTER_SHOTS.filter((s) => !!s.portrait === portrait && (!names || names.some((n) => s.file.includes(n)))), shot = shots[Math.min(shots.length - 1, f)], fov = lensMmToFovDeg(shot.lens, portrait), time = shot.time ?? 0.35;
  return (
    <AbsoluteFill style={{ backgroundColor: '#D8D3CA' }}>
      <CinemaCanvas key={shot.strips ? 'strips' : 'studio'} fov={fov}>
        <LensCamera position={shot.eye} lookAt={shot.at} fov={fov} />
        <Indoors look={shot.strips ? WARD : STUDIO} backdrop={shot.strips ? '#aab4b1' : '#d8d3ca'} />
        {shot.strips ? <Sun dir={[0.6, 6, 1.6]} color="#eef1ea" intensity={1.5} range={5} ahead={shot.eye[2]} softness={5} /> : <Sun dir={[4, 6, 6]} color="#fff1dd" intensity={1.7} range={5} ahead={shot.eye[2]} softness={3} />}
        {shot.strips && [-1.2, 1.2].map((x) => <mesh key={x} position={[x, 2.75, 0.5]}><boxGeometry args={[0.12, 0.05, 5]} /><meshBasicMaterial color="#fbfff8" toneMapped={false} /></mesh>)}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#cfc9be" roughness={0.95} /></mesh>
        <Grid />
        {shot.bench && <mesh position={[0, BENCH - 0.03, -0.02]} castShadow receiveShadow><boxGeometry args={[1.9, 0.06, 0.5]} /><meshStandardMaterial color="#7d8a88" roughness={0.6} /></mesh>}
        {shot.bed && <><mesh position={[0, 0.36, 0.55]} castShadow receiveShadow><boxGeometry args={[0.95, 0.26, 2.05]} /><meshStandardMaterial color="#dfe3df" roughness={0.9} /></mesh><mesh position={[0, 0.78, -0.42]} rotation={[-0.62, 0, 0]} castShadow receiveShadow><boxGeometry args={[0.9, 0.72, 0.14]} /><meshStandardMaterial color="#e6e8e2" roughness={0.9} /></mesh></>}
        {shot.desk && <><mesh position={[0, 0.725, 0.62]} castShadow receiveShadow><boxGeometry args={[1.4, 0.04, 0.8]} /><meshStandardMaterial color="#8a5f3c" roughness={0.6} /></mesh><mesh position={[-0.02, 0.7465, 0.5]}><boxGeometry args={[0.21, 0.002, 0.297]} /><meshStandardMaterial color="#efe6d2" roughness={0.95} /></mesh></>}
        {shot.strip && <WalkStrip />}
        {shot.people.map(({ as, ...p }, i) => as === 'newborn' ? <Newborn key={i} position={p.position ?? [0, 0, 0]} rotationY={p.rotationY ?? 0} time={time} phase={0} /> : <HumanFigure key={`${shot.file}${i}`} as={as} time={time} clay={shot.clay} detail={shot.file === 'crowd' ? 1 : 0} {...p} />)}
        <RenderStats label={shot.file} />
      </CinemaCanvas>
    </AbsoluteFill>
  );
};
