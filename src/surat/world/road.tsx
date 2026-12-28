import React, { useMemo } from 'react';
import * as THREE from 'three';
import { MirrorSurface } from '../../world/MirrorSurface';
import { surface, weathered } from '../../world/surfaces';
import { box, Heap, type V3 } from '../streetKit';
import { HeapView } from '../StreetLife';
import { CORNERS, grid, kerbPath, merged, onRoad, runs, steps } from './groundMesh';
import { BREAKER, BREAKER_Z, CORNER_RADIUS, CROSS_HALF_WIDTH, CROSS_REACH_X, CROSS_Z, FOOTPATH_INNER_X, getBreakerHeight, getRoadElevation, MEDIANS, POTHOLES, ROAD_HALF_WIDTH_M, ROAD_NORTH_Z, ROAD_SOUTH_Z } from './worldLayout';

/** One photographed asphalt tile covers this many metres. */
const TILE = 3.1;
const W = ROAD_HALF_WIDTH_M;

/** Carriageway, both arms of the cross street, rounded corners and the junction behind the camera, as one mesh. */
const buildRoad = () => {
  const xs = runs(steps(-W, -3.75, 0.24), steps(-3.75, -2.75, 0.1), steps(-2.75, 2.75, 0.5), steps(2.75, 3.75, 0.1), steps(3.75, W, 0.24));
  const zs: number[] = [];
  const holes = [...POTHOLES].sort((a, b) => b.z - a.z);
  let z = ROAD_SOUTH_Z;
  const crossIn = CROSS_Z + CROSS_HALF_WIDTH, crossOut = CROSS_Z - CROSS_HALF_WIDTH;
  for (const p of holes) { zs.push(...steps(z, p.z + p.rz * 1.25, 1.9), ...steps(p.z + p.rz * 1.25, p.z - p.rz * 1.25, 0.09)); z = p.z - p.rz * 1.25; }
  zs.push(...steps(z, crossIn, 1.9), ...steps(crossIn, crossOut, 0.42), ...steps(crossOut, ROAD_NORTH_Z, 3));
  const parts = [grid(xs, runs(zs), getRoadElevation, TILE)];
  for (const s of [-1, 1]) {
    const arm = runs(steps(W, FOOTPATH_INNER_X + CORNER_RADIUS, 0.6), steps(FOOTPATH_INNER_X + CORNER_RADIUS, CROSS_REACH_X, 6)).map((x) => s * x);
    parts.push(grid(s > 0 ? arm : arm.reverse(), steps(crossIn, crossOut, 0.42), getRoadElevation, TILE));
  }
  // Corner fillets run from the square corner of the two roads to under the kerb stones.
  for (const c of CORNERS) {
    const arc = kerbPath(c).filter((p) => Math.abs(p.nx) > 0.001 && Math.abs(p.nz) > 0.001 || Math.abs(Math.abs(p.z - CROSS_Z) - CROSS_HALF_WIDTH - CORNER_RADIUS) < 1e-6 && Math.abs(p.nz) < 0.001 || Math.abs(Math.abs(p.x) - FOOTPATH_INNER_X - CORNER_RADIUS) < 1e-6 && Math.abs(p.nx) < 0.001);
    const pos: number[] = [c[0] * W, 0, CROSS_Z + c[1] * CROSS_HALF_WIDTH], uv: number[] = [], idx: number[] = [];
    arc.forEach((p) => pos.push(p.x + p.nx * 0.12, 0, p.z + p.nz * 0.12));
    for (let i = 1; i < arc.length; i++) idx.push(...(c[0] * c[1] > 0 ? [0, i, i + 1] : [0, i + 1, i]));
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / TILE, -pos[i + 2] / TILE);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    parts.push(g);
  }
  parts.push(grid(steps(-36, 36, 9), [54.6, ROAD_SOUTH_Z], () => 0, TILE));
  return merged(parts);
};

/** Paint worn away by tyres: alpha noise in world metres. */
const paint = (color: string, wear: number) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  weathered(m, { stain: 0.3, scale: 1.4 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `diffuseColor.a *= smoothstep( ${(wear - 0.12).toFixed(2)}, ${(wear + 0.1).toFixed(2)}, an( vAge * 7.0 ) * 0.35 + an( vAge * 29.0 ) * 0.35 + an( vAge * 83.0 ) * 0.3 );\n#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => `road-paint-${wear}`;
  return m;
};

const buildPaint = () => {
  const out: THREE.BufferGeometry[] = [], broken = (z: number) => MEDIANS.every(([a, b]) => z > a + 1.6 || z < b - 1.6) && Math.abs(z - CROSS_Z) > 7;
  for (let z = 40; z > -132; z -= 5.2) if (broken(z) && Math.abs(z - 1.2) > 2.8 && Math.abs(z - BREAKER_Z) > 1.8) out.push(onRoad(0, z, 0.14, 2.5, 0.005));
  for (let x = 14; x < 64; x += 5.2) for (const s of [-1, 1]) out.push(onRoad(s * x, CROSS_Z, 2.5, 0.14, 0.005));
  // Zebra crossings: by the camera and at both mouths of the main street, with stop lines.
  for (const [z, d] of [[1.2, 2.2], [-25.6, 2], [-38.6, 2]]) for (let i = -4; i <= 4; i++) out.push(onRoad(i * 0.85, z, 0.45, d, 0.005));
  out.push(onRoad(-2.3, -23.2, 4, 0.28, 0.005), onRoad(2.3, -41, 4, 0.28, 0.005));
  for (const s of [-1, 1]) out.push(onRoad(s * 10.6, CROSS_Z - s * 2.05, 0.28, 3.6, 0.005));
  // Edge lines by the kerbs.
  for (const s of [-1, 1]) for (const [a, b] of [[40, -21.5], [-42.5, -130]]) out.push(onRoad(s * 4.28, (a + b) / 2, 0.1, a - b, 0.0045));
  return merged(out);
};

/** Asphalt with a real camber, worn paint and a rubber-marked speed breaker. When wet it mirrors the street. */
export const SuratRoad: React.FC<{ isWet?: boolean; time: number; wetness?: number; rain?: number }> = ({ isWet = false, time, wetness = 0.85, rain = 1 }) => {
  const geometry = useMemo(buildRoad, []);
  const material = useMemo(() => {
    const maps = surface('asphalt', [1, 1], 1.1, 1024);
    const m = new THREE.MeshStandardMaterial({ ...maps, roughness: 1, color: isWet ? '#85827d' : '#e0d8cb', normalScale: new THREE.Vector2(0.32, 0.32) });
    return isWet ? m : weathered(m, { stain: 0.55, scale: 0.28, dust: '#b09a7c' });
  }, [isWet]);
  const patch = useMemo(() => weathered(new THREE.MeshStandardMaterial({ ...surface('asphalt', [1, 1], 1, 1024), color: '#bdb6aa', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { stain: 0.5, scale: 0.9 }), []);
  const white = useMemo(() => paint('#d6d1c4', 0.27), []);
  const hump = useMemo(() => weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), { stain: 0.7, scale: 1.5 }), []);
  const lines = useMemo(buildPaint, []);
  const patches = useMemo(() => merged(([[-1.8, -6.5, 1.85, 2.4], [1.6, -15.2, 1.4, 3.1], [-2.4, -24.5, 2.1, 1.7], [0.9, -31, 1.6, 2.2], [-1.2, 8.5, 1.5, 3.4], [2.2, 14.4, 1.7, 2.1]] as const).map(([x, z, w, d], i) => onRoad(x, z, w, d, 0.003, i % 2 ? -0.02 : 0.03, TILE))), []);
  const breaker = useMemo(() => merged(Array.from({ length: 10 }, (_, i) => {
    const x0 = -BREAKER.reach + i * 0.82, z = Array.from({ length: 13 }, (_, k) => BREAKER_Z + BREAKER.half * Math.cos((k / 12) * Math.PI) * 0.9999);
    const g = grid([x0, x0 + 0.41, x0 + 0.82], z, (x, q) => getRoadElevation(x, q) + getBreakerHeight(Math.sign(x) * Math.min(Math.abs(x), BREAKER.reach - 1e-4), q) - 0.001), c = new THREE.Color(i % 2 ? '#2a2a2a' : '#b8932d'), n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  })), []);
  // Cast-iron manholes and gutter grates, sunk level with the tar around them.
  const iron = useMemo(() => {
    const h = new Heap(), up = (x: number, z: number) => getRoadElevation(x, z);
    for (const [x, z] of [[-0.9, -5.8], [1.2, -19], [-1.1, -46]]) h.place([x, up(x, z), z], 0, () => {
      h.add('matte', '#77726a', new THREE.CylinderGeometry(0.4, 0.4, 0.012, 40)).add('metal', '#4a4845', new THREE.CylinderGeometry(0.31, 0.31, 0.018, 40), ...[0.08, 0.15, 0.22, 0.29].map((r) => new THREE.TorusGeometry(r, 0.007, 5, 36).rotateX(Math.PI / 2).translate(0, 0.009, 0)), ...Array.from({ length: 12 }, (_, i) => box(0.05, 0.006, 0.008, [0.185, 0.011, 0], [0, 0, 0]).rotateY((i / 12) * 6.283)));
    });
    for (const s of [-1, 1]) for (const z of [9.5, -1.5, -10.8, -20.6, -44, -58]) h.place([s * 4.22, up(s * 4.22, z) + 0.004, z], 0, () => {
      h.add('matte', '#101010', box(0.4, 0.004, 0.7)).add('metal', '#4b4a48', box(0.03, 0.02, 0.76, [-0.21, 0, 0]), box(0.03, 0.02, 0.76, [0.21, 0, 0]), box(0.42, 0.02, 0.03, [0, 0, -0.365]), box(0.42, 0.02, 0.03, [0, 0, 0.365]), ...Array.from({ length: 11 }, (_, i) => box(0.4, 0.016, 0.022, [0, 0, -0.31 + i * 0.062])));
    });
    return h.build();
  }, []);

  return (
    <group name="SuratRoad">
      {isWet
        ? <MirrorSurface geometry={geometry} material={material} height={0.014} time={time} look={{ f0: 0.03, strength: 1, blur: 2.7, puddles: wetness, rain, pools: true }} />
        : <mesh geometry={geometry} material={material} receiveShadow />}
      {!isWet && <mesh geometry={patches} material={patch} receiveShadow />}
      <mesh geometry={lines} material={white} receiveShadow />
      <mesh geometry={breaker} material={hump} castShadow receiveShadow />
      <HeapView meshes={iron} />
    </group>
  );
};

/** Raised concrete medians with rounded, painted noses. */
export const RoadMedian: React.FC = () => {
  const meshes = useMemo(() => {
    const h = new Heap(), r = 0.21;
    for (const [a, b] of MEDIANS) {
      const shape = new THREE.Shape(), l = a - b;
      shape.absarc(0, l / 2 - r, r, 0, Math.PI, false); shape.absarc(0, -l / 2 + r, r, Math.PI, Math.PI * 2, false);
      h.add('matte', '#9e968b', new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, 0.02, (a + b) / 2));
      for (let z = a - 0.5, i = 0; z > b + 0.4; z -= 0.75, i++) h.add('matte', i % 2 ? '#2c2b2a' : '#b18f35', box(0.464, 0.12, 0.7, [0, 0.145, z] as V3));
    }
    return h.build();
  }, []);
  return <HeapView meshes={meshes} />;
};

