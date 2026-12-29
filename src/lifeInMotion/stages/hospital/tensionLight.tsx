import React, { useMemo } from 'react';
import * as THREE from 'three';
import { hashFloat01 } from '../../../surat/world/deterministicRng';
import { computeTubeFlicker, FLICKER_FIXTURE, TUBE_FIXTURES_Z } from '../hospitalFlicker';
import { CEILING, FLOOR, Z } from './layout';

const TUBE = '#e9f0f2', POWER = [7.5, 4.6, 4.2, 3.6, 3], ceiling = (z: number) => (z > Z.lobbyBack ? CEILING.lobby : z > Z.drop ? CEILING.corridor : CEILING.low);

/** Faint light in the air under a fitting, added straight to the picture: never more than a twentieth of full white. */
const shaftMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uPower: { value: 0.05 }, uColour: { value: new THREE.Color('#dbe6ea') } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - p.xyz; vH = uv.y; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform float uPower; uniform vec3 uColour; varying vec3 vN; varying vec3 vV; varying float vH;
    void main() { float edge = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 ); gl_FragColor = vec4( uColour * edge * smoothstep( 0.0, 0.85, vH ) * uPower, 1.0 ); }`,
});

/** Five ceiling fittings with dark gaps between their pools. Only the third has a tired ballast; it dips in light, air and floor together. */
export const TensionLights: React.FC<{ time: number }> = ({ time }) => {
  const { tubes, caps, shafts, shaftGeometry } = useMemo(() => ({
    tubes: TUBE_FIXTURES_Z.map(() => new THREE.MeshBasicMaterial({ color: TUBE })), caps: new THREE.MeshBasicMaterial({ color: '#5a534c', transparent: true, opacity: 0.55 }),
    shafts: TUBE_FIXTURES_Z.map(shaftMaterial), shaftGeometry: new THREE.CylinderGeometry(0.42, 1.25, 2.7, 40, 1, true).scale(1, 1, 0.62),
  }), []);
  return (
    <group name="TensionLights">
      {TUBE_FIXTURES_Z.map((z, i) => {
        const k = computeTubeFlicker(time, i), y = ceiling(z);
        tubes[i].color.set(TUBE).multiplyScalar(0.12 + 1.3 * k);
        shafts[i].uniforms.uPower.value = 0.045 * k;
        return (
          <group key={z} position={[0, y, z]}>
            {[-0.075, 0.075].map((d) => (
              <group key={d} position={[0, 0.02, d]} rotation={[0, 0, Math.PI / 2]}>
                <mesh material={tubes[i]}><cylinderGeometry args={[0.013, 0.013, 1.16, 14]} /></mesh>
                {i === FLICKER_FIXTURE && [-0.53, 0.53].map((e) => <mesh key={e} position={[0, e, 0]} material={caps}><cylinderGeometry args={[0.0134, 0.0134, 0.09, 14]} /></mesh>)}
              </group>
            ))}
            <pointLight position={[0, -0.3, 0]} intensity={POWER[i] * k} color="#e4edf2" distance={8.5} decay={2} />
            {i > 0 && i < 4 && <mesh geometry={shaftGeometry} material={shafts[i]} position={[0, -1.38, 0]} renderOrder={4} />}
          </group>
        );
      })}
      {/* Shadows under the father, the bench and the nurse come from the second fitting. */}
      <spotLight position={[0.15, CEILING.corridor - 0.12, TUBE_FIXTURES_Z[1] + 0.1]} intensity={4.2} color="#e4edf2" angle={1.12} penumbra={0.9} distance={8} decay={2} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-bias={-0.0006} shadow-radius={5} />
    </group>
  );
};

/** Dust hanging in the light: slow curling drift, only inside the pools and by the entrance. */
export const DustMotes: React.FC<{ time: number; count?: number; maxOpacity?: number }> = ({ time, count = 80, maxOpacity = 0.085 }) => {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(count * 3), seed = new Float32Array(count * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const spots = [-10.5, -15.5, -20.5, -2.2];
    for (let i = 0; i < count; i++) {
      const r = (k: number) => hashFloat01(i, 300 + k), z = spots[i % spots.length], drop = r(1), spread = 0.35 + 0.8 * drop, a = r(2) * 6.283, q = Math.sqrt(r(3)) * spread;
      at.set([Math.cos(a) * q, 2.95 - drop * 2.5, z + Math.sin(a) * q * 0.7], i * 3); seed.set([r(4), r(5), r(6), r(7)], i * 4);
    }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = count;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uMost: { value: maxOpacity } },
      vertexShader: `attribute vec3 aAt; attribute vec4 aSeed; uniform float uT; varying vec2 vP; varying float vA;
        void main() { vec4 s = aSeed * 6.283; float t = uT * ( 0.18 + 0.14 * aSeed.x );
          vec3 p = aAt + 0.16 * vec3( sin( t + s.x ) * cos( t * 0.63 + s.y ), 0.55 * sin( t * 0.8 + s.z ), cos( t * 0.9 + s.w ) * sin( t * 0.51 + s.x ) );
          vec4 v = viewMatrix * vec4( p, 1.0 ); float size = 0.004 + 0.005 * aSeed.y; v.xy += position.xy * size;
          vP = position.xy * 2.0; vA = mix( 0.45, 1.0, aSeed.z ) * smoothstep( 0.3, 1.2, - v.z ) * ( 0.7 + 0.3 * sin( t * 2.7 + s.w ) ); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform float uMost; varying vec2 vP; varying float vA; void main() { gl_FragColor = vec4( vec3( 0.93, 0.95, 0.93 ), smoothstep( 1.0, 0.1, dot( vP, vP ) ) * vA * uMost ); }',
    });
    return { geometry: g, material: m };
  }, [count, maxOpacity]);
  material.uniforms.uT.value = time;
  return <mesh name="DustMotes" geometry={geometry} material={material} position={[0, FLOOR - 0.16, 0]} frustumCulled={false} renderOrder={6} />;
};
