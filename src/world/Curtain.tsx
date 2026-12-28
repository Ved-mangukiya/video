import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ClothRunner, gridEdges } from '../humans/clothSim';
import { quadNormals, triangulate } from '../humans/humanMesh';
import { subdivide } from '../humans/surface';

const ROWS = 20, COLS = 31;

/**
 * Pleated curtain hung from rings and moved by real cloth simulation. `lit` describes the window in
 * world metres so sunlight glows through the weave only where the sun actually reaches it.
 */
export const Curtain: React.FC<{
  position: [number, number, number]; rotationY?: number; width: number; height: number; color: string; time: number;
  /** Air entering through the window, m/s. */
  wind?: number; phase?: number;
  /** Fewer folds and clothes-pegs instead of rings, for washing on a line. */
  washing?: boolean;
  lit?: { center: [number, number]; half: [number, number]; wallZ: number; sheer: number };
}> = ({ position, rotationY = 0, width, height, color, time, wind = 1, phase = 0, lit, washing = false }) => {
  const sim = useMemo(() => {
    const rest = new Float32Array(ROWS * COLS * 3), free = new Float32Array(ROWS * COLS), quads: number[] = [];
    const pleats = washing ? 1.5 : Math.max(3, Math.round(width / 0.15));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, u = c / (COLS - 1), v = r / (ROWS - 1);
      rest.set([(u - 0.5) * width * (1 + 0.05 * v), -v * height, 0.034 * Math.sin(u * pleats * Math.PI * 2) * (0.75 + 0.35 * v)], i * 3);
      free[i] = r === 0 ? 0 : 1;
      if (r < ROWS - 1 && c < COLS - 1) quads.push(i, i + COLS, i + COLS + 1, i + 1);
    }
    const one = subdivide(quads, ROWS * COLS);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(one.count * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(one.count * 3), 3));
    geo.setIndex(new THREE.BufferAttribute(triangulate(one.quads), 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -height / 2, 0), height);
    const runner = new ClothRunner({
      rest, free, ...gridEdges(ROWS, COLS, false, 0.3),
      targets: (_t, out) => out.set(rest),
      colliders: () => [],
      wind: (t, x, y, _z, out) => {
        const T = t + phase;
        const gust = 0.5 + 0.38 * Math.sin(T * 0.83) + 0.27 * Math.sin(T * 1.91 + 1.1 + x * 1.7) + 0.16 * Math.sin(T * 4.3 + y * 3.1 + x * 2.3);
        out[0] = 0.12 * wind * Math.sin(T * 0.6 + y); out[1] = 0; out[2] = wind * Math.max(-0.15, gust);
      },
      drag: 3.1, shape: washing ? 0.12 : 0.35, minZ: washing ? undefined : -0.07, preroll: 1.4,
    });
    return { one, geo, runner };
  }, [width, height, wind, phase, washing]);
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(color) });
    m.onBeforeCompile = (s) => {
      s.uniforms.uWin = { value: lit ? new THREE.Vector4(...lit.center, ...lit.half) : new THREE.Vector4(0, 0, 0, 0) };
      s.uniforms.uWall = { value: new THREE.Vector2(lit?.wallZ ?? 0, lit?.sheer ?? 0) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vW; varying vec3 vL;').replace('#include <project_vertex>', '#include <project_vertex>\n vW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vL = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vW; varying vec3 vL; uniform vec4 uWin; uniform vec2 uWall;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float f = 1.0 - smoothstep( 0.0004, 0.002, fwidth( vL.y ) ); diffuseColor.rgb *= 1.0 + 0.09 * f * sin( vL.x * 2600.0 ) * sin( vL.y * 2600.0 ) + 0.006 * sin( vL.y * 420.0 + sin( vL.x * 90.0 ) ); }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          if ( uWall.y > 0.0 ) {
            vec3 sunW = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
            float k = ( uWall.x - vW.z ) / min( sunW.z, -0.05 );
            vec2 hit = vW.xy + sunW.xy * k;
            vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.05 ), uWin.zw - abs( hit - uWin.xy ) );
            float through = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 ) * 0.75 + 0.2;
            reflectedLight.directDiffuse += BRDF_Lambert( diffuseColor.rgb ) * directionalLights[ 0 ].color * through * uWall.y * e.x * e.y;
            vec2 open = smoothstep( vec2( 0.0 ), vec2( 0.12 ), uWin.zw - abs( vW.xy - uWin.xy ) );
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.8, 0.9, 1.0 ) * uWall.y * 0.45 * open.x * open.y;
          }
          #endif`);
    };
    m.customProgramCacheKey = () => 'curtain';
    return m;
  }, [color, lit]);
  const { one, geo, runner } = sim;
  const fine = one.apply(runner.at(time));
  const p = geo.getAttribute('position') as THREE.BufferAttribute, n = geo.getAttribute('normal') as THREE.BufferAttribute;
  (p.array as Float32Array).set(fine);
  quadNormals(fine, one.quads, n.array as Float32Array);
  p.needsUpdate = true; n.needsUpdate = true;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={material} castShadow receiveShadow />
      {washing && [0.02, 0.35, 0.67, 0.98].map((u) => <mesh key={u} position={[(u - 0.5) * width, 0.005, 0.034 * Math.sin(u * 1.5 * Math.PI * 2) * 0.75]} castShadow><boxGeometry args={[0.012, 0.075, 0.016]} /><meshStandardMaterial color="#c49a62" roughness={0.8} /></mesh>)}
      {!washing && Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[(i / 6 - 0.5) * width, 0.022, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.024, 0.0035, 8, 20]} /><meshStandardMaterial color="#8d6b39" metalness={0.9} roughness={0.35} /></mesh>
      ))}
    </group>
  );
};
