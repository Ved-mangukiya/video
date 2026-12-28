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

/** Drops gather on an edge, let go one by one and speed up on the way down. */
export const RoofDrips: React.FC<{ time: number }> = ({ time }) => {
  const [geometry, look] = useMemo(() => {
    const from: number[] = [];
    const edge = (x: number, y: number, z0: number, z1: number, each: number, salt: number) => {
      for (let i = 0, n = Math.round((z1 - z0) * each); i < n; i++) { const z = z0 + (z1 - z0) * hashFloat01(i, salt); from.push(x, y, z, getGroundElevation(x, z)); }
    };
    HERO_PLOTS.forEach((p, k) => {
      const s = Math.sign(p.x), half = p.width / 2 - 0.5;
      edge(s * (FOOTPATH_OUTER_X - 0.93), PLINTH_Y + p.floorH - 0.08, p.z - half, p.z + half, 1.6, 500 + k);
    });
    edge(TEA_STALL.x + 0.86, 0.165 + 1.88, TEA_STALL.z - 1.2, TEA_STALL.z + 1.2, 5, 530);
    const n = from.length / 4;
    return [quads(seedsFor(n, 540), Float32Array.from(from)), material(/* glsl */ `
      attribute vec4 aFrom;
      void main() {
        float drop = max( 0.1, aFrom.y - aFrom.w ), period = 0.9 + 2.2 * aSeed.x, t = mod( uTime + aSeed.y * period, period );
        float y = aFrom.y - 4.9 * t * t, speed = max( 0.5, 9.8 * t );
        streak( vec3( aFrom.x, max( y, aFrom.w ), aFrom.z ), vec3( 0.0, - speed / 60.0, 0.0 ), 0.75 * step( aFrom.y - drop, y ) );
      }`, { uWidth: { value: 0.007 } })] as const;
  }, []);
  look.uniforms.uTime.value = time;
  return <mesh name="RoofDrips" geometry={geometry} material={look} frustumCulled={false} renderOrder={6} />;
};
