import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { useScans } from '../../world/scans';
import { Ambulance } from './Ambulance';
import { AutoRickshaw } from './AutoRickshaw';
import { CommuterBike } from './CommuterBike';
import { CommuterScooter } from './CommuterScooter';
import { CompactSedan } from './CompactSedan';
import { VehiclesEnvProvider } from './shared/envMap';
import { auditVehicle, type VehicleAudit } from './shared/geometryAudit';
import type { AmbulanceProps, EnvPreset, V3, VehicleDetailLevel, VehicleLocale } from './types';

interface Entry { name: string; Body: React.FC<AmbulanceProps>; radius: number; size: V3; base: number; wheel: { x: number; z: number; r: number }; macro: [V3, V3]; upright?: boolean; mirrors?: boolean }
const VEHICLES: Entry[] = [
  { name: 'Auto-rickshaw', Body: AutoRickshaw, radius: 1.65, size: [2.635, 1.3, 1.7], base: 2, wheel: { x: 0, z: 1, r: 0.21 }, macro: [[0.62, 1.32, 0.02], [0, 0.88, 0.72]] },
  { name: 'Commuter scooter', Body: CommuterScooter, radius: 1.15, size: [1.833, 0.697, 1.156], base: 1.26, wheel: { x: 0, z: 0.63, r: 0.217 }, macro: [[-0.48, 1.24, -0.05], [0, 0.88, 0.38]], upright: true },
  { name: 'Commuter motorcycle', Body: CommuterBike, radius: 1.25, size: [2.0, 0.72, 1.052], base: 1.236, wheel: { x: 0, z: 0.618, r: 0.308 }, macro: [[0.48, 1.18, -0.18], [0, 0.78, 0.34]], upright: true },
  { name: 'Compact sedan', Body: CompactSedan, radius: 2.28, size: [3.995, 1.735, 1.515], base: 2.45, wheel: { x: 0.76, z: 1.225, r: 0.31 }, macro: [[0.05, 1.24, -0.22], [-0.3, 0.86, 0.6]], mirrors: true },
  { name: 'Ambulance', Body: Ambulance, radius: 2.95, size: [4.95, 1.975, 2.48], base: 3.05, wheel: { x: 0.83, z: 1.525, r: 0.352 }, macro: [[0.58, 1.72, 0.72], [-0.42, 1.36, 1.78]], mirrors: true },
];
const VIEWS = ['Front three-quarter', 'Side, 1 m grid', 'Rear three-quarter', 'Plan, 1 m grid', 'Wheel contact', 'Detail', 'Clay', 'Wireframe'];

export type VehiclesQAProps = {
  vehicleFilter: string; detail: VehicleDetailLevel; dustAmount: number; wetness: number; locale: VehicleLocale; envPreset?: EnvPreset;
  sirenActive?: boolean; rampDeployPhase?: number; rearDoorsOpenPhase?: number; steer?: number; bodyColor?: string; timeSeconds?: number;
  /** Extra camera for close inspection, in vehicle space. */
  eye?: V3; target?: V3; fov?: number; indicScript?: 'devanagari' | 'gujarati'; extra?: Record<string, unknown>;
};

const Camera: React.FC<{ eye: V3; target: V3; fov?: number; ortho?: number }> = ({ eye, target, fov = 36, ortho }) => {
  const set = useThree((s) => s.set), size = useThree((s) => s.size);
  const cam = useMemo(() => {
    const a = size.width / size.height, h = ortho ?? 1;
    const c = ortho ? new THREE.OrthographicCamera((-h * a) / 2, (h * a) / 2, h / 2, -h / 2, 0.05, 40) : new THREE.PerspectiveCamera(fov, a, 0.05, 60);
    c.position.set(...eye);
    if (eye[0] === 0 && Math.abs(eye[2]) < 0.01) c.up.set(0, 0, -1);
    c.lookAt(...target); c.updateMatrixWorld(); c.updateProjectionMatrix();
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify([eye, target, fov, ortho, size.width, size.height])]);
  useLayoutEffect(() => set({ camera: cam as THREE.PerspectiveCamera & { manual?: boolean } }), [cam, set]);
  return null;
};
const Grid: React.FC<{ wall: boolean }> = ({ wall }) => {
  const [major, minor] = useMemo(() => {
    const a: number[] = [], b: number[] = [];
    for (let i = -16; i <= 16; i++) { const v = i / 4, to = i % 4 ? b : a; to.push(v, 0.001, -4, v, 0.001, 4, -4, 0.001, v, 4, 0.001, v); }
    if (wall) for (let i = 0; i <= 5; i++) a.push(-2, i / 2, -4, -2, i / 2, 4);
    if (wall) for (let i = -4; i <= 4; i++) b.push(-2, 0, i, -2, 2.5, i);
    return [a, b].map((p) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)));
  }, [wall]);
  return <><lineSegments geometry={major}><lineBasicMaterial color="#3a3d42" /></lineSegments><lineSegments geometry={minor}><lineBasicMaterial color="#585c62" transparent opacity={0.6} /></lineSegments></>;
};
const Override: React.FC<{ mode: 'clay' | 'wire' | null }> = ({ mode }) => {
  const scene = useThree((s) => s.scene);
  scene.overrideMaterial = useMemo(() => mode === 'clay' ? new THREE.MeshStandardMaterial({ color: '#9a9a9a', roughness: 0.78 }) : mode === 'wire' ? new THREE.MeshBasicMaterial({ color: '#11161c', wireframe: true }) : null, [mode]);
  return null;
};
const Audited: React.FC<{ onDone: (a: VehicleAudit) => void; children: React.ReactNode }> = ({ onDone, children }) => {
  const ref = useRef<THREE.Group>(null), done = useRef(onDone);
  useLayoutEffect(() => { if (ref.current) done.current(auditVehicle(ref.current)); }, []);
  return <group ref={ref}>{children}</group>;
};

/** Permanent studio check for every vehicle: eight fixed views, true measurements printed in the frame. */
export const VehiclesQA: React.FC<VehiclesQAProps> = (props) => {
  const { vehicleFilter, detail, dustAmount, wetness, locale, envPreset = 'studio-qa', eye, target, fov } = props;
  const frame = useCurrentFrame(), { width, height, fps } = useVideoConfig(), ready = useScans(), tall = height > width;
  const only = VEHICLES.findIndex((v) => v.name.toLowerCase().includes(vehicleFilter.toLowerCase()));
  const index = only >= 0 ? only : Math.min(VEHICLES.length - 1, Math.floor(frame / 8)), view = frame % 8;
  const v = VEHICLES[index], [W, H] = [v.size[1], v.size[2]], L = v.size[0], S = v.radius, back = tall ? 1.42 : 1;
  const [stored, setAudit] = useState<(VehicleAudit & { of: string }) | null>(null), [handle] = useState(() => delayRender('Measuring vehicle'));
  const audit = stored?.of === v.name ? stored : null;
  useEffect(() => { if (audit) { console.log(`[vehicle-audit] ${v.name} ${detail} ${JSON.stringify(audit)}`); continueRender(handle); } }, [audit, handle, v.name, detail]);
  const wz = v.wheel.z, wx = v.wheel.x, q = back;
  const shots: Array<{ eye: V3; target: V3; fov?: number; ortho?: number }> = [
    { eye: [S * 1.95 * q, S * 0.82 * q, S * 2.15 * q], target: [0, H * 0.44, L * 0.04] },
    { eye: [S * 3.2, H * 0.48, 0], target: [0, H * 0.48, 0], ortho: Math.max(H * 1.28, (L * 1.2 * height) / width) },
    { eye: [-S * 1.9 * q, S * 0.86 * q, -S * 2.15 * q], target: [0, H * 0.46, -L * 0.04] },
    { eye: [0, S * 3.6, 0.001], target: [0, 0, 0], ortho: Math.max(L * 1.2, (W * 1.6 * height) / width) },
    { eye: [wx + 0.95 * q, v.wheel.r * 0.72, wz + 0.42 * q], target: [wx, v.wheel.r * 0.58, wz], fov: 50 },
    { eye: v.macro[0], target: v.macro[1], fov: tall ? 48 : 32 },
    { eye: [S * 1.95 * q, S * 0.82 * q, S * 2.15 * q], target: [0, H * 0.44, 0] },
    { eye: [S * 1.95 * q, S * 0.82 * q, S * 2.15 * q], target: [0, H * 0.44, 0] },
  ];
  const shot = eye && target ? { eye, target, fov } : shots[view], mode = eye ? null : view === 6 ? 'clay' : view === 7 ? 'wire' : null;
  const sweep = useMemo(() => { const p: THREE.Vector2[] = [new THREE.Vector2(0.001, 0), new THREE.Vector2(9, 0)]; for (let i = 1; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); p.push(new THREE.Vector2(9 + Math.sin(a) * 3, 3 - Math.cos(a) * 3)); } p.push(new THREE.Vector2(12, 12)); return new THREE.LatheGeometry(p, 64); }, []);
  const plan = [v.size[0], v.size[1], v.size[2]], got = audit && [audit.size[2], v.mirrors ? audit.shellWidth : audit.size[0], audit.size[1]];
  const row = (label: string, i: number) => { if (!got) return null; const d = (got[i] / plan[i] - 1) * 100; return <span key={label} style={{ marginRight: 26, color: Math.abs(d) <= 3 ? '#1c4a2c' : '#8a1f16' }}>{label} {got[i].toFixed(3)} m ({d >= 0 ? '+' : ''}{d.toFixed(1)}%)</span>; };
  const Body = v.Body;
  return (
    <AbsoluteFill style={{ backgroundColor: '#787b80' }}>
      {ready && (
        <ThreeCanvas width={width} height={height} shadows="soft" gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 }}>
          <VehiclesEnvProvider preset={envPreset} />
          <Camera {...shot} />
          <Override mode={mode} />
          <color attach="background" args={['#787b80']} />
          {mode !== 'wire' && !shot.ortho && <mesh geometry={sweep} receiveShadow><meshStandardMaterial color="#6c6f74" roughness={wetness > 0.4 ? 0.28 : 0.92} side={THREE.DoubleSide} envMapIntensity={0.7} /></mesh>}
          {(shot.ortho || view === 4) && !eye && <Grid wall={view === 1} />}
          <directionalLight color="#fff8ee" intensity={2.6} position={[8, 10, 7]} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-camera-near={2} shadow-camera-far={28} shadow-bias={-0.00025} shadow-normalBias={0.018} />
          <directionalLight color="#dce8f6" intensity={0.95} position={[-9, 5, 4]} />
          <directionalLight color="#ffffff" intensity={1.35} position={[-4, 6, -9]} />
          <hemisphereLight intensity={0.45} color="#dfe4ea" groundColor="#54504a" />
          <Audited key={v.name} onDone={(a) => setAudit({ ...a, of: v.name })}>
            <Body detail={detail} dustAmount={dustAmount} wetness={wetness} signage={{ locale, indicScript: props.indicScript }} sirenActive={props.sirenActive} rampDeployPhase={props.rampDeployPhase} rearDoorsOpenPhase={props.rearDoorsOpenPhase} steer={props.steer}
              {...(props.bodyColor ? { bodyColor: props.bodyColor } : {})} {...(v.upright ? { kickstandDeployed: view === 2 || view === 5 || view === 6 } : {})} timeSeconds={props.timeSeconds ?? frame / fps} showContactShadow={mode === null && view !== 4 && !shot.ortho} {...props.extra} />
          </Audited>
        </ThreeCanvas>
      )}
      <div style={{ position: 'absolute', top: 24, left: 28, right: 28, fontFamily: '"Noto Sans", Arial, sans-serif', fontWeight: 700, fontSize: tall ? 25 : 22, lineHeight: 1.45, color: '#15181b' }}>
        <div>{v.name} · {eye ? 'Close inspection' : VIEWS[view]} · {detail} · {locale} · frame {frame}</div>
        {audit && <div>{row('Length', 0)}{row(v.mirrors ? 'Width without mirrors' : 'Width', 1)}{row('Height', 2)}</div>}
        {audit && <div>{Math.round(audit.triangles).toLocaleString('en')} triangles · {audit.calls} draw calls · lowest point {(audit.min[1] * 1000).toFixed(1)} mm · broken vertices {audit.badNumbers} · slivers {audit.slivers} · parts through a tyre: {audit.wheelClash === 'none' ? 'none' : audit.wheelClash.split(', ').length}</div>}
      </div>
    </AbsoluteFill>
  );
};
