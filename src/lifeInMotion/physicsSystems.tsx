import React, { useMemo } from 'react';
import * as THREE from 'three';
import { cell } from '../world/noise';

/** Falling rain as soft motion-blurred streaks that turn to face the camera. Position depends only on `time`. */
export const RainAndDroplets: React.FC<{ time: number; count?: number; areaWidth?: number; areaDepth?: number; centerZ?: number }> = ({ time, count = 2600, areaWidth = 16, areaDepth = 34, centerZ = -10 }) => {
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seed.set([cell(i & 255, i >> 8, 1) - 0.5, cell(i & 255, i >> 8, 2), cell(i & 255, i >> 8, 3) - 0.5, cell(i & 255, i >> 8, 4)], i * 4);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    return g;
  }, [count]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uArea: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uArea; varying vec2 vP; varying float vA;
      void main() {
        float speed = 7.2 + 1.9 * aSeed.w, H = 11.0;
        vec3 wind = vec3( 0.075, -1.0, 0.03 );
        float y = H - mod( uTime * speed + aSeed.y * H, H );
        vec3 at = vec3( aSeed.x * uArea.x + wind.x * ( H - y ), y, uArea.z + aSeed.z * uArea.y );
        vec3 dir = normalize( - wind ), right = normalize( cross( dir, cameraPosition - at ) );
        vec3 p = at + right * position.x * ( 0.0045 + 0.0035 * aSeed.w + 0.00045 * distance( cameraPosition, at ) ) + dir * position.y * speed / 48.0;
        vP = vec2( position.x * 2.0, position.y ); vA = smoothstep( 0.5, 1.6, distance( cameraPosition, at ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: `varying vec2 vP; varying float vA;
      void main() { gl_FragColor = vec4( vec3( 0.84, 0.87, 0.89 ), ( 1.0 - vP.x * vP.x ) * smoothstep( 0.0, 0.25, vP.y ) * smoothstep( 1.0, 0.7, vP.y ) * 0.42 * vA ); }`,
  }), []);
  material.uniforms.uTime.value = time;
  material.uniforms.uArea.value.set(areaWidth, areaDepth, centerZ);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
};

const birdParts = (() => {
  const body = new THREE.LatheGeometry([[0, -0.17], [0.022, -0.16], [0.05, -0.1], [0.068, -0.02], [0.066, 0.05], [0.046, 0.1], [0.03, 0.125], [0.031, 0.15], [0.029, 0.172], [0.014, 0.188], [0, 0.192]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
  body.rotateX(Math.PI / 2);
  const p = body.getAttribute('position') as THREE.BufferAttribute;
  // Raise the neck and head above the back line.
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = Math.min(1, Math.max(0, (z - 0.03) / 0.13)); p.setY(i, p.getY(i) + 0.075 * t * t * (3 - 2 * t)); }
  body.computeVertexNormals();
  const feather = (pts: number[][]) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i += 3) s.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]); return new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 12 }).rotateX(Math.PI / 2); };
  return {
    body,
    inner: feather([[0, 0.06], [0.05, 0.085], [0.1, 0.085], [0.13, 0.065], [0.135, 0], [0.13, -0.05], [0.12, -0.08], [0.08, -0.095], [0.03, -0.085], [0, -0.07]]),
    outer: feather([[0, 0.065], [0.06, 0.075], [0.13, 0.045], [0.2, -0.045], [0.14, -0.05], [0.06, -0.075], [-0.01, -0.08]]),
    folded: feather([[0.05, 0.07], [0.075, 0.02], [0.06, -0.1], [0.012, -0.2], [0.0, -0.1], [0.01, 0.03], [0.05, 0.07]]),
    tail: feather([[-0.02, 0], [-0.03, -0.05], [-0.045, -0.1], [-0.05, -0.12], [-0.02, -0.13], [0.02, -0.13], [0.05, -0.12], [0.045, -0.1], [0.03, -0.05], [0.02, 0]]),
  };
})();

/** Rock pigeon, perched or flying with two-joint wings. */
export const AmbientBird: React.FC<{ position: [number, number, number]; rotationY?: number; mode?: 'perched' | 'flying'; time: number; phase?: number; scale?: number }> = ({ position, rotationY = 0, mode = 'perched', time, phase = 0, scale = 1 }) => {
  const flying = mode === 'flying';
  const beat = time * 26 + phase * 6;
  const flap = Math.sin(beat) * 0.75 + 0.12, fold = Math.sin(beat - 0.9) * 0.55;
  const peck = flying ? 0 : 0.05 * Math.sin(time * 1.9 + phase);
  const grey = <meshStandardMaterial color="#6d7479" roughness={0.8} />, dark = <meshStandardMaterial color="#3e444a" roughness={0.82} />;
  return (
    <group position={[position[0], position[1] + (flying ? 0.03 * Math.sin(beat) : 0), position[2]]} rotation={[flying ? 0 : -0.28 + peck, rotationY, 0]} scale={scale}>
      <mesh geometry={birdParts.body} castShadow receiveShadow>{grey}</mesh>
      <mesh geometry={birdParts.tail} position={[0, 0.0, -0.13]} castShadow>{dark}</mesh>
      <mesh position={[0, 0.068, 0.198]} rotation={[Math.PI / 2 + 0.2, 0, 0]}><coneGeometry args={[0.007, 0.028, 10]} /><meshStandardMaterial color="#39332e" roughness={0.5} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} scale={[s, 1, 1]}>
          <mesh position={[0.0235, 0.086, 0.166]}><sphereGeometry args={[0.0055, 12, 10]} /><meshStandardMaterial color="#b4471f" roughness={0.15} /></mesh>
          {flying ? (
            <group position={[0.045, 0.02, 0.02]} rotation={[0, 0, flap]}>
              <mesh geometry={birdParts.inner} castShadow>{grey}</mesh>
              <group position={[0.13, 0, 0]} rotation={[0, 0, fold]}><mesh geometry={birdParts.outer} castShadow>{dark}</mesh></group>
            </group>
          ) : (
            <>
              <mesh geometry={birdParts.folded} position={[0.052, 0.0, 0.02]} rotation={[0, 0, -1.25]} castShadow>{grey}</mesh>
              <mesh position={[0.022, -0.085, 0.0]}><cylinderGeometry args={[0.0035, 0.0035, 0.06, 8]} /><meshStandardMaterial color="#a4483a" roughness={0.6} /></mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
};

const blade = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.05); s.bezierCurveTo(0.2, -0.07, 0.42, -0.078, 0.5, -0.06); s.quadraticCurveTo(0.53, 0, 0.5, 0.06); s.bezierCurveTo(0.42, 0.07, 0.2, 0.06, 0, 0.045); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }).rotateX(-Math.PI / 2); })();

/** Ceiling fan: canopy, down-rod, motor housing, blade irons and three pitched blades. */
export const CeilingFan: React.FC<{ position: [number, number, number]; time: number; speed?: number; color?: string }> = ({ position, time, speed = 2.6, color = '#d8d0bf' }) => {
  const paint = useMemo(() => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 }), [color]);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b08d57', metalness: 0.9, roughness: 0.32 }), []);
  const motor = useMemo(() => new THREE.LatheGeometry([[0, -0.07], [0.05, -0.068], [0.085, -0.05], [0.135, -0.03], [0.145, 0], [0.135, 0.03], [0.07, 0.052], [0.03, 0.07], [0.013, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 40), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} material={paint}><cylinderGeometry args={[0.011, 0.011, 0.4, 14]} /></mesh>
      <mesh position={[0, 0.34, 0]} material={paint}><cylinderGeometry args={[0.062, 0.028, 0.08, 28]} /></mesh>
      <group rotation={[0, time * speed, 0]}>
        <mesh geometry={motor} material={paint} castShadow />
        <mesh position={[0, -0.001, 0]} rotation={[Math.PI / 2, 0, 0]} material={metal}><torusGeometry args={[0.1445, 0.003, 8, 48]} /></mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
            <mesh position={[0.17, -0.004, 0]} material={metal}><boxGeometry args={[0.13, 0.006, 0.04]} /></mesh>
            <mesh geometry={blade} material={paint} position={[0.19, 0, 0]} rotation={[0.2, 0, 0]} castShadow />
          </group>
        ))}
      </group>
    </group>
  );
};
