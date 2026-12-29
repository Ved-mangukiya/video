import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Heap, box, rod, turned } from '../../../surat/streetKit';
import { Drips, type DripEdge } from '../../../surat/world/rain';
import { Clinic, glowTexture, soft } from './clinicKit';
import { FLOOR, SIGN_BOX, STREET_LAMPS, Z } from './layout';

const HEAD = 6.3, REACH = 1.55, SODIUM = '#ffb06a';

const poles = (h: Heap) => STREET_LAMPS.forEach(({ x, z, arm }) => {
  h.add('metal', '#6e7674', turned([[0, 0], [0.17, 0], [0.17, 0.02], [0.095, 0.05], [0.09, 0.9], [0.075, 0.95], [0.05, HEAD - 0.2], [0, HEAD - 0.18]], 18, [x, 0, z]), rod([x, HEAD - 0.3, z], [x + arm * REACH * 0.5, HEAD + 0.02, z], 0.032, 10), rod([x + arm * REACH * 0.5, HEAD + 0.02, z], [x + arm * (REACH - 0.2), HEAD + 0.05, z], 0.03, 10));
  h.add('gloss', '#4d5554', soft(0.62, 0.1, 0.24, [x + arm * REACH, HEAD + 0.05, z], 0.04)).add('lamp', '#ffe0b4', box(0.46, 0.012, 0.17, [x + arm * REACH, HEAD - 0.005, z])).add('matte', '#59605e', box(0.13, 0.34, 0.02, [x, 1.15, z + 0.082]));
});

/** Damp air lit by a lamp: a soft cone, brightest under the head, that never hides what is behind it. */
const coneMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColour: { value: new THREE.Color(SODIUM) }, uPower: { value: 0.075 }, uTime: { value: 0 } },
  vertexShader: 'varying vec3 vN, vV, vW; varying float vH; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - p.xyz; vH = uv.y; vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform float uPower, uTime; uniform vec3 uColour; varying vec3 vN, vV, vW; varying float vH;
    float h3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
    float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 1.0, 0.0 );
      return mix( mix( mix( h3( i ), h3( i + e.xyy ), f.x ), mix( h3( i + e.yxy ), h3( i + e.xxy ), f.x ), f.y ), mix( mix( h3( i + e.yyx ), h3( i + e.xyx ), f.x ), mix( h3( i + e.yxx ), h3( i + vec3( 1.0 ) ), f.x ), f.y ), f.z ); }
    void main() { float edge = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.8 ), mist = 0.6 + 0.8 * n3( vW * 0.9 + vec3( uTime * 0.12, - uTime * 0.03, uTime * 0.07 ) );
      gl_FragColor = vec4( uColour * edge * mist * smoothstep( 0.0, 1.0, vH ) * vH * uPower, 1.0 ); }`,
});

/** Water still runs off the porch and the sign after the rain. */
const EDGES: DripEdge[] = [
  { from: [-5.2, 3.62, Z.canopyFront + 0.05], to: [5.2, 3.62, Z.canopyFront + 0.05], ground: 0.002, each: 2.4 },
  { from: [-3.2, SIGN_BOX.y - SIGN_BOX.h / 2 - 0.08, SIGN_BOX.z + 0.02], to: [3.2, SIGN_BOX.y - SIGN_BOX.h / 2 - 0.08, SIGN_BOX.z + 0.02], ground: 4.09, each: 1.2 },
];

/** Every lamp outside at night: two street lamps with their cones, the porch downlights, and the warm lobby spilling out. */
export const NightLights: React.FC<{ time: number; outside: boolean }> = ({ time, outside }) => {
  const { cone, geometry } = useMemo(() => ({ cone: coneMaterial(), geometry: new THREE.CylinderGeometry(0.16, 2.7, HEAD - 0.1, 48, 1, true) }), []);
  cone.uniforms.uTime.value = time;
  const targets = useMemo(() => STREET_LAMPS.map(({ x, z, arm }) => { const o = new THREE.Object3D(); o.position.set(x + arm * REACH, 0, z); o.updateMatrixWorld(); return o; }), []);
  return (
    <group name="NightLights">
      {/* Tungsten in the lobby against the cool corridor; it also lands on the wet ground through the open doors. */}
      <pointLight name="LobbyWarm" position={[1.1, 2.75, -4.7]} color="#ffc98c" intensity={16} distance={13} decay={2} />
      {outside && (
        <>
          <Clinic build={poles} indoor={false} />
          {STREET_LAMPS.map(({ x, z, arm }, i) => (
            <group key={i}>
              <primitive object={targets[i]} />
              <spotLight position={[x + arm * REACH, HEAD - 0.05, z]} target={targets[i]} color={SODIUM} intensity={62} angle={0.95} penumbra={0.85} distance={17} decay={2} />
              <mesh geometry={geometry} material={cone} position={[x + arm * REACH, HEAD / 2 - 0.05, z]} renderOrder={4} />
              <sprite position={[x + arm * REACH, HEAD - 0.06, z]} scale={[1.5, 1.5, 1]}><spriteMaterial map={glowTexture()} color={SODIUM} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
            </group>
          ))}
          <pointLight name="PorchWarm" position={[0, 2.95, 1.9]} color="#ffe0b8" intensity={10} distance={12} decay={2} />
          <mesh name="LobbySpill" position={[0, FLOOR + 0.006, 0.7]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={[7.4, 4.6]} /><meshBasicMaterial map={glowTexture()} color="#ffbf7a" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
          <Drips time={time} edges={EDGES} />
        </>
      )}
    </group>
  );
};
