import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap, rod, turned } from '../../../surat/streetKit';
import { signTexture, type LocaleCode, type SignId } from '../../../surat/world/localizedSignage';
import { useSign } from '../../../surat/world/signBoards';
import { Crease } from '../../../world/Interior';
import { MirrorSurface } from '../../../world/MirrorSurface';
import { TUBE_FIXTURES_Z } from '../hospitalFlicker';
import { ceilingMaterial, Clinic, joined, plasterMaterial, slab, soft } from './clinicKit';
import { CEILING, COUNTER, DOOR, FLOOR, HALF, LOBBY_HALF, MONITOR, PILASTERS_Z, RECESS, WARD_DOORS, WING, Z, type V3 } from './layout';
import { TERRAZZO_METRES, terrazzoMaterial } from './terrazzo';

const DADO = '#98aba2', DADO_DARK = '#7d9188', SKIRT = '#4b5150', FRAME = '#7c8783', STEEL = '#c8cece', LAMINATE = '#7d7165', T = 0.2;
const DOOR_TOP = FLOOR + DOOR.height, HOLE = DOOR.width + DOOR.frame * 2, DADO_LOW = 0.28, DADO_TOP = 1.38;
const ceilingAt = (z: number) => (z > Z.lobbyBack ? CEILING.lobby : z > Z.drop ? CEILING.corridor : CEILING.low);

/** Plaster above, laminate below, rubber crash rail and a steel handrail that returns to the wall at every opening. */
const dressWall = (h: Heap, s: -1 | 1, half: number, z0: number, z1: number, rail = true) => {
  const L = z0 - z1, zm = (z0 + z1) / 2, x = (off: number) => s * (half - off);
  if (L < 0.05) return;
  h.add('matte', SKIRT, box(0.03, 0.12, L, [x(0.012), FLOOR + 0.06, zm]), box(0.05, 0.02, L, [x(0.02), FLOOR + 0.01, zm]));
  h.add('matte', DADO, box(0.014, DADO_TOP - DADO_LOW, L, [x(0.004), (DADO_TOP + DADO_LOW) / 2, zm])).add('metal', '#aeb5b2', box(0.02, 0.022, L, [x(0.008), DADO_TOP + 0.008, zm]));
  for (let z = Math.ceil(z1 / 1.2) * 1.2; z < z0 - 0.04; z += 1.2) if (z > z1 + 0.04) h.add('matte', DADO_DARK, box(0.016, DADO_TOP - DADO_LOW, 0.007, [x(0.0045), (DADO_TOP + DADO_LOW) / 2, z]));
  h.add('matte', '#3f4644', soft(0.045, 0.11, L, [x(0.033), 0.8, zm], 0.014));
  // Scuffs from trolleys, all at wheel and rail height.
  for (let i = 0; i < L * 1.3; i++) { const q = Math.abs(Math.sin(i * 12.9 + z0 * 7 + s)) % 1, len = 0.1 + 0.35 * ((q * 7) % 1); h.add('matte', '#7b8983', box(0.0156, 0.004 + 0.006 * q, len, [x(0.0046), 0.36 + 0.3 * ((q * 13) % 1), z1 + len / 2 + (L - len) * q])); }
  if (!rail || L < 0.5) return;
  const a = z0 - 0.09, b = z1 + 0.09, y = 0.96, o = 0.092, r = 0.022, bend = (z: number, d: number) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x(o), y, z - d * 0.09), new THREE.Vector3(x(o), y, z), new THREE.Vector3(x(0.012), y, z)), 8, r, 12);
  h.add('metal', STEEL, rod([x(o), y, a - 0.09], [x(o), y, b + 0.09], r, 14), bend(a, 1), bend(b, -1));
  const n = Math.max(1, Math.round((a - b) / 1.5));
  for (let i = 0; i <= n; i++) { const z = a - 0.16 - ((a - b - 0.32) * i) / n; h.add('metal', STEEL, rod([x(o), y - 0.012, z], [x(0.02), y - 0.06, z], 0.008, 8), new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16).rotateZ(Math.PI / 2).translate(x(0.016), y - 0.06, z)); }
};

/** Closed ward door in its steel frame, set back into the wall. */
const wardDoor = (h: Heap, s: -1 | 1, z: number) => h.place([s * (HALF + DOOR.recess), FLOOR, z], (-s * Math.PI) / 2, () => {
  const w = DOOR.width, H = DOOR.height;
  h.add('matte', FRAME, ...[-1, 1].map((e) => box(DOOR.frame, H + DOOR.frame, 0.2, [e * (w / 2 + DOOR.frame / 2), (H + DOOR.frame) / 2, 0.0])), box(w + DOOR.frame * 2, DOOR.frame, 0.2, [0, H + DOOR.frame / 2 - 0.002, 0]));
  h.add('wood', LAMINATE, box(w - 0.008, H - 0.012, 0.044, [0, H / 2, 0])).add('metal', STEEL, box(w - 0.05, 0.28, 0.003, [0, 0.16, 0.0235]), box(0.16, 0.22, 0.004, [w / 2 - 0.12, 1.06, 0.024]));
  h.add('matte', '#3a4140', box(0.17, 0.74, 0.008, [-w / 2 + 0.2, 1.5, 0.023])).add('gloss', '#5e6b6a', box(0.13, 0.7, 0.01, [-w / 2 + 0.2, 1.5, 0.0235]));
  h.add('metal', STEEL, rod([w / 2 - 0.12, 1.06, 0.024], [w / 2 - 0.12, 1.06, 0.08], 0.011, 10), rod([w / 2 - 0.12, 1.06, 0.078], [w / 2 - 0.25, 1.06, 0.078], 0.0095, 10), ...[0.25, 1.06, 1.9].map((y) => rod([-w / 2 - 0.004, y - 0.05, 0.026], [-w / 2 - 0.004, y + 0.05, 0.026], 0.008, 8)));
  h.add('gloss', '#33474a', soft(0.2, 0.11, 0.008, [w / 2 + 0.24, 1.62, 0.09 - DOOR.recess + 0.082], 0.003));
});

/** Ceiling fittings, grilles, detectors and sprinkler heads. */
const ceilingKit = (h: Heap) => {
  const grid = (half: number, z0: number, z1: number, y: number) => {
    for (let x = 0.3; x < half; x += 0.6) for (const s of [-1, 1]) h.add('metal', '#b2b8b6', box(0.024, 0.016, z0 - z1, [s * x, y - 0.006, (z0 + z1) / 2]));
    for (let z = Math.floor(z0 / 0.6) * 0.6; z > z1; z -= 0.6) h.add('metal', '#b2b8b6', box(half * 2, 0.014, 0.024, [0, y - 0.0055, z]));
    for (const s of [-1, 1]) h.add('metal', '#b2b8b6', box(0.022, 0.03, z0 - z1, [s * (half - 0.011), y - 0.012, (z0 + z1) / 2]));
  };
  grid(LOBBY_HALF, Z.lobbyFront, Z.lobbyBack, CEILING.lobby); grid(HALF, Z.lobbyBack, Z.drop, CEILING.corridor); grid(HALF, Z.drop, Z.end, CEILING.low);
  for (const [x, z] of [[-2.1, -4.5], [1.2, -8.1], [-0.9, -13.2], [0.9, -18.3], [-0.9, -23.1]]) {
    const y = ceilingAt(z);
    h.add('matte', '#1f2324', box(0.54, 0.01, 0.54, [x, y - 0.004, z])).add('gloss', '#d3d7d3', ...[0.28, 0.21, 0.14, 0.07].map((r, i) => { const g = new THREE.CylinderGeometry(r * 1.05, r * 1.3, 0.024, 4, 1, true).rotateY(Math.PI / 4).scale(1.14, 1, 1.14); return g.translate(x, y - 0.014 - i * 0.003, z); }));
  }
  for (const [x, z] of [[1.6, -5.4], [0.9, -11.7], [-0.9, -16.2], [0.9, -24.3]]) { const y = ceilingAt(z); h.add('gloss', '#e4e6e1', turned([[0, -0.045], [0.03, -0.043], [0.052, -0.03], [0.055, 0]], 24, [x, y, z])).add('lamp', '#8a5a1c', new THREE.SphereGeometry(0.004, 8, 6).translate(x + 0.032, y - 0.041, z)); }
  for (const [x, z] of [[-1.5, -6.6], [0, -12.3], [0, -16.8], [0, -23.4]]) { const y = ceilingAt(z); h.add('metal', '#cfd3d2', turned([[0.012, -0.012], [0.04, -0.01], [0.044, 0]], 20, [x, y, z]), rod([x, y - 0.005, z], [x, y - 0.045, z], 0.006, 8), new THREE.CylinderGeometry(0.016, 0.016, 0.003, 14).translate(x, y - 0.048, z)); }
  // Troffers: bezel, dark cavity, louvre blades; the tubes themselves are drawn by TensionLights.
  for (const z of TUBE_FIXTURES_Z) {
    const y = ceilingAt(z);
    h.add('metal', '#a9afad', ...[-1, 1].flatMap((s) => [box(1.24, 0.02, 0.02, [0, y - 0.01, z + s * 0.16]), box(0.02, 0.02, 0.34, [s * 0.61, y - 0.01, z])]), ...Array.from({ length: 11 }, (_, i) => box(0.003, 0.034, 0.29, [-0.5 + i * 0.1, y - 0.004, z])), box(1.2, 0.034, 0.003, [0, y - 0.004, z])).add('gloss', '#c9cecb', box(1.2, 0.004, 0.3, [0, y + 0.045, z]));
  }
};

const buildShell = (h: Heap) => {
  // Corridor walls: dressing between openings, doors, pilasters.
  for (const s of [-1, 1] as const) {
    const holes = [...WARD_DOORS.filter((d) => d.side === s).map((d) => [d.z + HOLE / 2, d.z - HOLE / 2]), ...(s === RECESS.side ? [[RECESS.z0, RECESS.z1]] : []), ...PILASTERS_Z.map((z) => [z + 0.14, z - 0.14])].sort((a, b) => b[0] - a[0]);
    let from: number = Z.lobbyBack;
    for (const [a, b] of [...holes, [Z.end, Z.end]]) { dressWall(h, s, HALF, from, a); from = b; }
    WARD_DOORS.filter((d) => d.side === s).forEach((d) => wardDoor(h, s, d.z));
    for (const z of PILASTERS_Z) h.add('matte', '#cdd2cd', box(0.16, ceilingAt(z) - FLOOR, 0.28, [s * (HALF - 0.08), (ceilingAt(z) + FLOOR) / 2, z])).add('matte', DADO_DARK, box(0.168, DADO_TOP - FLOOR, 0.288, [s * (HALF - 0.08), (DADO_TOP + FLOOR) / 2, z])).add('metal', '#aeb5b2', ...[-1, 1].map((e) => box(0.018, DADO_TOP - FLOOR, 0.018, [s * (HALF - 0.158), (DADO_TOP + FLOOR) / 2, z + e * 0.137])));
    dressWall(h, s, LOBBY_HALF, Z.lobbyFront - 0.02, Z.lobbyBack, false);
    // Chamfered return where the lobby narrows to the corridor.
    h.add('matte', '#cdd2cd', box(0.34, CEILING.corridor - FLOOR, 0.05, [s * (HALF + 0.13), (CEILING.corridor + FLOOR) / 2, Z.lobbyBack + 0.02], [0, s * 0.5, 0])).add('matte', DADO, box(LOBBY_HALF - HALF - 0.24, DADO_TOP - DADO_LOW, 0.014, [s * (LOBBY_HALF + HALF + 0.24) / 2, (DADO_TOP + DADO_LOW) / 2, Z.lobbyBack + 0.006])).add('matte', SKIRT, box(LOBBY_HALF - HALF - 0.2, 0.12, 0.03, [s * (LOBBY_HALF + HALF + 0.2) / 2, FLOOR + 0.06, Z.lobbyBack + 0.014]));
  }
  // Recess behind the parked gurney.
  const r = RECESS, x = -HALF - r.depth, zm = (r.z0 + r.z1) / 2, L = r.z0 - r.z1;
  h.add('matte', DADO, box(0.014, DADO_TOP - FLOOR, L, [x + 0.004, (DADO_TOP + FLOOR) / 2, zm])).add('matte', '#3f4644', soft(0.045, 0.11, L - 0.05, [x + 0.033, 0.8, zm], 0.014)).add('metal', '#aeb5b2', ...[r.z0, r.z1].map((z) => box(0.03, 1.2, 0.03, [-HALF + 0.005, FLOOR + 0.62, z])));
  // Fascia lips of the two ceiling steps and a cornice line.
  h.add('metal', '#8f9694', box(HALF * 2, 0.03, 0.03, [0, CEILING.low + 0.004, Z.drop + 0.012]), box(HALF * 2 + 0.3, 0.03, 0.03, [0, CEILING.corridor + 0.004, Z.lobbyBack + 0.012]));
  // Worn guide stripe along the east side, expansion joints.
  h.add('matte', '#7fa3a0', box(0.07, 0.001, 18, [1.62, FLOOR + 0.0012, -18.4])).add('matte', '#5d6462', ...[-9.3, -15.2, -21].map((z) => box(HALF * 2, 0.0012, 0.012, [0, FLOOR + 0.0012, z])));
  // Vestibule wall ends and lobby header, slat panel and a plain teal cross behind the desk.
  h.add('matte', '#cdd2cd', box(LOBBY_HALF * 2, GLASS_HEAD - 2.9, 0.2, [0, (GLASS_HEAD + 2.9) / 2, Z.lobbyFront + 0.02]));
  for (let i = 0; i < 26; i++) h.add('wood', '#8d998f', box(0.03, 1.9, 0.06, [LOBBY_HALF - 0.03, 2.35 - 0.02, COUNTER.z0 - 0.3 - i * 0.115]));
  h.add('gloss', '#1f4e4a', soft(0.02, 0.62, 0.2, [LOBBY_HALF - 0.075, 2.5, -6.3], 0.006), soft(0.021, 0.2, 0.62, [LOBBY_HALF - 0.075, 2.5, -6.3], 0.006));
  ceilingKit(h);
};
const GLASS_HEAD = 3.73;

/** Solid walls and roofs, thick enough to keep the sun out. */
const buildPlaster = () => {
  const out: THREE.BufferGeometry[] = [], top = CEILING.lobby + 0.1;
  for (const s of [-1, 1]) {
    out.push(slab(T, top - FLOOR, Z.lobbyFront - Z.lobbyBack + T, [s * (LOBBY_HALF + T / 2), (top + FLOOR) / 2, (Z.lobbyFront + Z.lobbyBack) / 2]));
    out.push(slab(LOBBY_HALF - HALF, top - FLOOR, T, [s * (LOBBY_HALF + HALF) / 2, (top + FLOOR) / 2, Z.lobbyBack - T / 2]));
    const holes = [...WARD_DOORS.filter((d) => d.side === s).map((d) => ({ a: d.z + HOLE / 2, b: d.z - HOLE / 2, recess: false })), ...(s === RECESS.side ? [{ a: RECESS.z0, b: RECESS.z1, recess: true }] : [])].sort((p, q) => q.a - p.a);
    let from = Z.lobbyBack - T;
    const piece = (a: number, b: number, y0 = FLOOR) => { if (a - b > 0.01) out.push(slab(T, CEILING.corridor + 0.1 - y0, a - b, [s * (HALF + T / 2), (CEILING.corridor + 0.1 + y0) / 2, (a + b) / 2])); };
    for (const { a, b, recess } of holes) {
      piece(from, a); from = b;
      if (recess) { out.push(slab(T, 3.2, a - b + 0.4, [s * (HALF + RECESS.depth + T / 2), FLOOR + 1.6, (a + b) / 2])); piece(a, b, 2.5); for (const e of [a + 0.05, b - 0.05]) out.push(slab(RECESS.depth, 2.4, 0.1, [s * (HALF + RECESS.depth / 2), FLOOR + 1.2, e])); } else piece(a, b, DOOR_TOP + DOOR.frame);
    }
    piece(from, Z.end - 0.3);
    // Either side of the wing doors.
    const w = HALF - WING.width / 2 - 0.1;
    out.push(slab(w, CEILING.low + 0.1 - FLOOR, 0.24, [s * (HALF - w / 2), (CEILING.low + 0.1 + FLOOR) / 2, Z.end - 0.12]));
  }
  out.push(slab(WING.width + 0.2, CEILING.low + 0.1 - (FLOOR + WING.height + 0.1), 0.24, [0, (CEILING.low + 0.1 + FLOOR + WING.height + 0.1) / 2, Z.end - 0.12]));
  // Drops in the ceiling, seen from the front, and the roof slab.
  out.push(slab(HALF * 2, CEILING.corridor - CEILING.low, 0.06, [0, (CEILING.corridor + CEILING.low) / 2, Z.drop - 0.02]), slab(HALF * 2 + 0.02, CEILING.lobby - CEILING.corridor, 0.06, [0, (CEILING.lobby + CEILING.corridor) / 2, Z.lobbyBack - 0.02]));
  out.push(slab(LOBBY_HALF * 2 + 0.6, 0.12, 6.4, [0, CEILING.lobby + 0.2, -6.2]), slab(HALF * 2 + 1.2, 0.12, 19.6, [0, CEILING.corridor + 0.2, -18.9]));
  return joined(out);
};
const buildCeiling = () => {
  const plane = (w: number, z0: number, z1: number, y: number) => { const g = new THREE.PlaneGeometry(w, z0 - z1).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2), at = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, (at.getX(i) - 0.3) / 2.4, at.getZ(i) / 2.4); return g; };
  return joined([plane(LOBBY_HALF * 2, Z.lobbyFront, Z.lobbyBack, CEILING.lobby), plane(HALF * 2, Z.lobbyBack, Z.drop, CEILING.corridor), plane(HALF * 2, Z.drop, Z.end, CEILING.low)]);
};
/** One polished floor from the lobby to the far doors, laid on a common 600 mm grid. */
const buildFloor = () => {
  const plane = (w: number, z0: number, z1: number) => { const g = new THREE.PlaneGeometry(w, z0 - z1).rotateX(-Math.PI / 2).translate(0, FLOOR, (z0 + z1) / 2), at = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, (at.getX(i) - 0.3) / TERRAZZO_METRES, -at.getZ(i) / TERRAZZO_METRES); return g; };
  return joined([plane(LOBBY_HALF * 2, Z.lobbyFront + 0.1, Z.lobbyBack), plane((HALF + RECESS.depth) * 2, Z.lobbyBack, Z.end - 0.3)]);
};

const Plate: React.FC<{ sign: SignId; locale: LocaleCode; at: V3; size: [number, number]; ry?: number; lit?: number }> = ({ sign, locale, at, size, ry = 0, lit = 0 }) => {
  const map = signTexture(useSign(sign), locale, size[0] / size[1], size[0] > 1.1 ? 224 : 192);
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <mesh castShadow><boxGeometry args={[size[0] + 0.02, size[1] + 0.02, 0.024]} /><meshStandardMaterial color="#8d9492" metalness={0.8} roughness={0.38} /></mesh>
      <mesh position={[0, 0, 0.0125]}><planeGeometry args={size} /><meshStandardMaterial map={map} roughness={0.7} emissive="#ffffff" emissiveMap={map} emissiveIntensity={lit} /></mesh>
    </group>
  );
};

export const CorridorShell: React.FC<{ time: number; locale: LocaleCode }> = ({ time, locale }) => {
  const plaster = useMemo(buildPlaster, []), ceiling = useMemo(buildCeiling, []), floor = useMemo(buildFloor, []);
  return (
    <group name="CorridorShell">
      <MirrorSurface geometry={floor} material={terrazzoMaterial()} height={FLOOR} time={time} look={{ f0: 0.055, strength: 0.95, blur: 1.9, joints: true }} />
      <mesh geometry={plaster} material={plasterMaterial()} castShadow receiveShadow />
      <mesh geometry={ceiling} material={ceilingMaterial()} receiveShadow />
      <Clinic build={buildShell} shadow={false} />
      {/* Corners gather shade. */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Crease at={[s * (HALF - 0.02), FLOOR + 0.004, (Z.lobbyBack + Z.end) / 2]} rot={[-Math.PI / 2, 0, (s * Math.PI) / 2]} length={Z.lobbyBack - Z.end} depth={0.36} strength={0.34} />
          <Crease at={[s * (HALF - 0.004), CEILING.corridor - 0.002, (Z.lobbyBack + Z.drop) / 2]} rot={[0, (-s * Math.PI) / 2, Math.PI]} length={Z.lobbyBack - Z.drop} depth={0.5} strength={0.26} />
          <Crease at={[s * (HALF - 0.004), CEILING.low - 0.002, (Z.drop + Z.end) / 2]} rot={[0, (-s * Math.PI) / 2, Math.PI]} length={Z.drop - Z.end} depth={0.5} strength={0.3} />
          <Crease at={[s * (LOBBY_HALF - 0.02), FLOOR + 0.004, (Z.lobbyFront + Z.lobbyBack) / 2]} rot={[-Math.PI / 2, 0, (s * Math.PI) / 2]} length={Z.lobbyFront - Z.lobbyBack} depth={0.4} strength={0.34} />
        </group>
      ))}
      <Plate sign="hospital_reception_blade" locale={locale} at={[LOBBY_HALF - 0.08, 3.12, -6.3]} ry={-Math.PI / 2} size={[1.7, 0.3]} />
      <Plate sign="hospital_ward_dir" locale={locale} at={[-1.25, 2.72, -8.85]} size={[1.3, 0.26]} />
      {[-1.75, -0.75].map((x) => <mesh key={x} position={[x, 3.17, -8.85]}><cylinderGeometry args={[0.006, 0.006, 0.64, 8]} /><meshStandardMaterial color="#8d9492" metalness={0.9} roughness={0.35} /></mesh>)}
      <Plate sign="hospital_waiting" locale={locale} at={[-HALF + 0.016, 2.0, -10.15]} ry={Math.PI / 2} size={[0.95, 0.25]} />
      <Plate sign="hospital_silence" locale={locale} at={[HALF - 0.016, 2.02, -13.75]} ry={-Math.PI / 2} size={[1.0, 0.27]} />
      <Plate sign="hospital_exit_blade" locale={locale} at={[1.15, 2.68, -20.75]} size={[0.56, 0.2]} lit={0.5} />
      {[0.95, 1.35].map((x) => <mesh key={x} position={[x, 2.99, -20.75]}><cylinderGeometry args={[0.005, 0.005, 0.42, 8]} /><meshStandardMaterial color="#8d9492" metalness={0.9} roughness={0.35} /></mesh>)}
      <Plate sign="hospital_wing_door_plate" locale={locale} at={[0, FLOOR + WING.height + 0.36, Z.end + 0.04]} size={[1.44, 0.24]} />
    </group>
  );
};
export const MONITOR_ARM_FROM: V3 = [HALF, MONITOR[1] + 0.02, MONITOR[2] + 0.1];
