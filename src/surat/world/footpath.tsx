import React, { useMemo } from 'react';
import * as THREE from 'three';
import { surface, weathered } from '../../world/surfaces';
import { getSuratPBR } from '../suratTextures';
import { CORNERS, grid, kerbPath, merged, runs, steps, sweep } from './groundMesh';
import { CURB_TOP_Y, CURB_WIDTH_M, FOOTPATH_OUTER_X, getFootpathElevation, getLaneDrop, LANES, LANE_Y, TRANSFORMER_YARD } from './worldLayout';
import { SPEC } from './materials';
import { hashFloat01 } from './deterministicRng';

/** Paver pattern repeats every 1.4 m. */
const PAVER = 1.4;

/** Materials of the ground and footpaths. Made once by the scene, before anything else is drawn. */
export const useGroundSurfaces = () => {
  const pavers = useMemo(() => getSuratPBR('paver-blocks', 1, 1, 512), []);
  const ground = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#8F877B', roughness: 0.96, ...surface('plaster', [60, 60]) }), { stain: 0.5, scale: 0.12 }), []);
  const paving = useMemo(() => weathered(new THREE.MeshStandardMaterial({ map: pavers.map, color: '#f4e6d1', normalMap: pavers.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: pavers.roughnessMap, roughness: SPEC['paver-blocks'].roughness }), { stain: 0.45, scale: 0.35, porosity: SPEC['paver-blocks'].porosity }), [pavers]);
  const curb = useMemo(() => {
    const m = weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...surface('plaster', [1, 1], 1.5) }), { stain: 0.75, scale: 0.8, porosity: SPEC['concrete-raw-rcc'].porosity }), before = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { // 6 mm mortar joints, chipped top edges, tyre scuffs and the dark line the gutter leaves.
      before(s, r);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float joint; varying float vJoint;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vJoint = joint;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vJoint;').replace('#include <roughnessmap_fragment>', `{
          float px = max( fwidth( vJoint ), 1e-4 ), seam = 1.0 - smoothstep( 0.003, 0.003 + px, abs( vJoint ) ); seam *= min( 1.0, 0.006 / px );
          float chip = smoothstep( 0.62, 0.74, an( vAge * 21.0 ) + 0.25 * smoothstep( 0.03, 0.0, abs( vAge.y - 0.155 ) ) );
          float scuff = smoothstep( 0.66, 0.8, an( vec3( vAge.x * 2.2 + vAge.z * 2.2, vAge.y * 34.0, 1.0 ) ) ) * smoothstep( 0.02, 0.06, vAge.y ) * smoothstep( 0.15, 0.1, vAge.y );
          float splash = smoothstep( 0.075, 0.02, vAge.y + 0.03 * an( vAge * 9.0 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.33, 0.31, 0.27 ), chip * 0.8 );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.022 ), scuff * 0.6 );
          diffuseColor.rgb *= ( 1.0 - 0.55 * splash ) * ( 1.0 - 0.6 * seam );
        }
        #include <roughnessmap_fragment>`);
    };
    m.customProgramCacheKey = () => 'kerb-stones';
    return m;
  }, []);
  const lane = useMemo(() => weathered(new THREE.MeshStandardMaterial({ color: '#a59b8c', roughness: 0.95, normalScale: new THREE.Vector2(0.4, 0.4), ...surface('plaster', [1, 1], 0.7) }), { stain: 0.7, scale: 0.5, porosity: SPEC['concrete-raw-rcc'].porosity }), []);
  return { ground, paving, curb, lane };
};
type GroundSurfaces = ReturnType<typeof useGroundSurfaces>;

/** Dusty open ground under and beyond the street. */
export const GroundSkirt: React.FC<{ surfaces: GroundSurfaces }> = ({ surfaces: { ground } }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.07, -55]} material={ground} receiveShadow>
    <planeGeometry args={[320, 320]} />
  </mesh>
);

/** Kerb stones painted in worn black and yellow, chipped here and there, dropping to the road at the lane mouths. */
const buildKerbs = () => {
  const yellow = new THREE.Color('#b8973f'), black = new THREE.Color('#34332f'), bare = new THREE.Color('#a0998e');
  return merged(CORNERS.flatMap((c, k) => {
    const path = kerbPath(c), top = (x: number, z: number) => CURB_TOP_Y + (0.032 - CURB_TOP_Y) * getLaneDrop(x, z);
    const colour = (i: number, p: { x: number; z: number }) => {
      const far = p.z > 22 || p.z < -58 || Math.abs(p.x) > 20, wear = hashFloat01(i + k * 911, 71);
      return bare.clone().lerp(i % 2 ? black : yellow, far ? 0 : 0.35 + 0.6 * wear).multiplyScalar(0.88 + 0.2 * hashFloat01(i, 72 + k));
    };
    const edge = [{ d: 0, y: () => -0.06 }, { d: 0.018, y: (x: number, z: number) => top(x, z) - 0.028 }, { d: 0.044, y: top }, { d: CURB_WIDTH_M, y: top }];
    return edge.slice(1).map((e, i) => sweep(c, path, edge[i], e, { tile: 1.6, colour }));
  }));
};

/** Paver footpaths falling 1.5 % to the kerb, both side lanes and the walk behind the camera. */
const buildPaving = () => {
  const y = getFootpathElevation;
  const parts = CORNERS.map((c) => sweep(c, kerbPath(c), { d: CURB_WIDTH_M, y }, { d: FOOTPATH_OUTER_X - 4.55 + 0.25, y }, { tile: PAVER }));
  parts.push(grid(steps(-36, 36, 12), [58, 54.6], () => 0.16, PAVER));
  parts.push(grid([TRANSFORMER_YARD.x - 2.3, 54], [-22.3, -24.8], () => 0.23, PAVER));
  return merged(parts);
};
const buildLanes = () => merged(LANES.map((l) => {
  const xs = runs(steps(8.3, 20, 2), steps(20, 8.6 + l.depth, 6)).map((x) => l.side * x), mid = (l.z0 + l.z1) / 2;
  // Smoothed concrete with a shallow open drain down the middle.
  return grid(l.side > 0 ? xs : xs.reverse(), [l.z1 + 0.05, mid + 0.22, mid + 0.14, mid - 0.14, mid - 0.22, l.z0 - 0.05], (_x, z) => (Math.abs(z - mid) < 0.2 ? LANE_Y - 0.05 : LANE_Y + 0.004), 2.4);
}));

export const Footpaths: React.FC<{ surfaces: GroundSurfaces }> = ({ surfaces: { paving, curb, lane } }) => {
  const kerbs = useMemo(buildKerbs, []), walk = useMemo(buildPaving, []), lanes = useMemo(buildLanes, []);
  return (
    <group name="Footpaths">
      <mesh geometry={walk} material={paving} receiveShadow />
      <mesh geometry={kerbs} material={curb} receiveShadow castShadow />
      <mesh geometry={lanes} material={lane} receiveShadow />
    </group>
  );
};
