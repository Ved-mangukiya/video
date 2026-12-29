import React, { useMemo } from 'react';
import * as THREE from 'three';
import { hashFloat01 } from './deterministicRng';
import { CROSS_Z, FOOTPATH_OUTER_X, HERO_PLOTS, PLINTH_Y, TEA_STALL, getGroundElevation, sampleWind, type WindConfig } from './worldLayout';

/**
 * Falling rain and the drops that run off awnings and balconies. Every drop's place depends only on its number and
 * the time, so any render worker can draw any frame. Streaks are as long as a drop falls while the shutter is open.
 */
const STREAK = /* glsl */ `
  attribute vec4 aSeed; varying float vAlong, vAcross, vFade;
  uniform float uTime, uWidth, uPixel;
  void streak( vec3 at, vec3 fall, float strength ) {
    vec3 eye = at - cameraPosition; float away = length( eye );
    vec3 side = normalize( cross( fall, eye ) );
    // Never thinner than most of a pixel; what is lost in width is taken off the strength instead.
    float thin = uPixel * away, w = max( uWidth, thin );
    vAcross = position.x * 2.0; vAlong = position.y + 0.5; vFade = strength * min( 1.0, uWidth / thin ) ;
    gl_Position = projectionMatrix * viewMatrix * vec4( at + side * position.x * w + fall * position.y, 1.0 );
  }`;
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor; varying float vAlong, vAcross, vFade;
  void main() {
    gl_FragColor = vec4( uColor, vFade * ( 1.0 - vAcross * vAcross ) * smoothstep( 0.0, 0.25, vAlong ) * smoothstep( 1.0, 0.7, vAlong ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const quads = (seeds: Float32Array, extra?: Float32Array) => {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.getAttribute('position'));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  if (extra) g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(extra, 4));
  g.instanceCount = seeds.length / 4;
  return g;
};
const seedsFor = (n: number, salt: number) => Float32Array.from({ length: n * 4 }, (_, i) => hashFloat01(i >> 2, salt + (i & 3) * 17));
const material = (vertexShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  vertexShader: STREAK + vertexShader, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 }, uWidth: { value: 0.0052 }, uPixel: { value: 0.0009 }, uColor: { value: new THREE.Color('#dfe6ea') }, ...uniforms },
});

/** A block of rain that goes along with the camera while each drop keeps its own place in the street. */
export const Rainfall: React.FC<{ time: number; intensity: number; wind: WindConfig }> = ({ time, intensity, wind }) => {
  const count = Math.round(7500 * Math.min(1, Math.max(0, intensity)));
  const geometry = useMemo(() => quads(seedsFor(count, 401)), [count]);
  const look = useMemo(() => material(/* glsl */ `
    uniform vec3 uFall; const vec3 BOX = vec3( 18.0, 11.0, 22.0 );
    void main() {
      vec3 v = uFall * ( 0.85 + 0.3 * aSeed.w ), low = cameraPosition - BOX * vec3( 0.5, 0.42, 0.5 );
      vec3 at = low + mod( aSeed.xyz * BOX + v * uTime - low, BOX );
      bool crossing = abs( at.z - ${CROSS_Z.toFixed(1)} ) < 6.0;
      // Dry under awnings, balconies and the tea seller's tarpaulin.
      float open = crossing ? 1.0 : 1.0 - smoothstep( 6.7, 7.0, abs( at.x ) );
      if ( at.x < - 6.1 && abs( at.z - ${TEA_STALL.z.toFixed(1)} ) < 1.6 ) open = 0.0;
      float away = distance( at, cameraPosition );
      streak( at, v / 48.0, 0.5 * open * step( 0.03, at.y ) * smoothstep( 0.7, 1.6, away ) );
    }`, { uFall: { value: new THREE.Vector3() } }), []);
  const push = sampleWind(0, 4, 0, 0, { ...wind, gustiness: 0 });
  look.uniforms.uTime.value = time;
  look.uniforms.uFall.value.set(push.x * 0.55, -7.6, push.z * 0.55);
  return <mesh name="Rainfall" geometry={geometry} material={look} frustumCulled={false} renderOrder={6} />;
};

/** A line that drops fall from; `ground` is the height they land on, or a function of the place. */
export interface DripEdge { from: [number, number, number]; to: [number, number, number]; ground: number | ((x: number, z: number) => number); /** Drops per metre. */ each: number }

/** Drops gather on an edge, let go one by one, speed up on the way down and leave a ring where they land. */
export const Drips: React.FC<{ time: number; edges: DripEdge[] }> = ({ time, edges }) => {
  const [geometry, look, ringGeometry, ring] = useMemo(() => {
    const from: number[] = [];
    edges.forEach(({ from: a, to: b, ground, each }, k) => {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * each));
      for (let i = 0; i < n; i++) { const q = hashFloat01(i, 500 + k), at = a.map((v, c) => v + (b[c] - v) * q); from.push(at[0], at[1], at[2], typeof ground === 'number' ? ground : ground(at[0], at[2])); }
    });
    const n = from.length / 4, seeds = seedsFor(n, 540), places = Float32Array.from(from), wait = 'float drop = max( 0.1, aFrom.y - aFrom.w ), period = 0.9 + 2.2 * aSeed.x, t = mod( uTime + aSeed.y * period, period );';
    return [quads(seeds, places), material(/* glsl */ `
      attribute vec4 aFrom;
      void main() {
        ${wait}
        float y = aFrom.y - 4.9 * t * t, speed = max( 0.5, 9.8 * t );
        streak( vec3( aFrom.x, max( y, aFrom.w ), aFrom.z ), vec3( 0.0, - speed / 60.0, 0.0 ), 0.75 * step( aFrom.y - drop, y ) );
      }`, { uWidth: { value: 0.007 } }), quads(seeds, places), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#dfe6ea') } },
      vertexShader: /* glsl */ `attribute vec4 aSeed, aFrom; uniform float uTime; varying vec2 vP; varying float vAge, vNear;
        void main() {
          ${wait}
          // Second hit of the same drop may start before this ring has gone, so the age wraps with the period.
          vAge = mod( t - sqrt( drop / 4.9 ), period ) / 0.55; vP = position.xy * 2.0;
          float r = 0.03 + 0.13 * vAge; vec3 at = vec3( aFrom.x + vP.x * r, aFrom.w + 0.008, aFrom.z + vP.y * r );
          vNear = smoothstep( 16.0, 6.0, distance( at, cameraPosition ) ); gl_Position = projectionMatrix * viewMatrix * vec4( vAge < 1.0 ? at : vec3( 0.0, -99.0, 0.0 ), 1.0 ); }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; varying vec2 vP; varying float vAge, vNear;
        void main() { float r = length( vP ), a = exp( - pow( ( r - 0.8 ) * 9.0, 2.0 ) ) + 0.6 * exp( - pow( ( r - 0.45 ) * 11.0, 2.0 ) );
          gl_FragColor = vec4( uColor, a * ( 1.0 - vAge ) * ( 1.0 - vAge ) * 0.42 * vNear );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` , side: THREE.DoubleSide })] as const;
  }, [edges]);
  look.uniforms.uTime.value = time; ring.uniforms.uTime.value = time;
  return (
    <group name="Drips">
      <mesh geometry={geometry} material={look} frustumCulled={false} renderOrder={6} />
      <mesh name="SplashRings" geometry={ringGeometry} material={ring} frustumCulled={false} renderOrder={5} />
    </group>
  );
};

const STREET_EDGES: DripEdge[] = [
  ...HERO_PLOTS.map((p): DripEdge => { const x = Math.sign(p.x) * (FOOTPATH_OUTER_X - 0.93), y = PLINTH_Y + p.floorH - 0.08, half = p.width / 2 - 0.5; return { from: [x, y, p.z - half], to: [x, y, p.z + half], ground: getGroundElevation, each: 1.6 }; }),
  { from: [TEA_STALL.x + 0.86, 0.165 + 1.88, TEA_STALL.z - 1.2], to: [TEA_STALL.x + 0.86, 0.165 + 1.88, TEA_STALL.z + 1.2], ground: getGroundElevation, each: 5 },
];
/** Awnings, balconies and the tea seller's tarpaulin drip on after a shower. */
export const RoofDrips: React.FC<{ time: number }> = ({ time }) => <Drips time={time} edges={STREET_EDGES} />;
