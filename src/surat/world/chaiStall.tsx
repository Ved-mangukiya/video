import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, cable, Heap, pot, rod, sheet, turned, type V3 } from '../streetKit';
import { HeapView } from '../StreetLife';
import { getFootpathElevation, sampleWind, TEA_STALL, type WindConfig } from './worldLayout';

const glass = (h: Heap, p: V3, full: boolean) => {
  // Tea shows through the wall of a full glass; an empty one is only a pale rim and a thick foot.
  if (full) h.add('gloss', '#94562d', turned([[0, 0], [0.024, 0], [0.0295, 0.056], [0, 0.0565]], 12, p)).add('gloss', '#c3cdc9', turned([[0.0295, 0.056], [0.032, 0.082], [0.03, 0.082], [0.0275, 0.056]], 12, p));
  else h.add('gloss', '#a9b6b1', turned([[0, 0], [0.024, 0], [0.032, 0.082], [0.03, 0.082], [0.022, 0.006], [0, 0.006]], 12, p));
};

/** Steam curling off the pan: drifts with the street's wind, thins out and vanishes as it rises. */
const Steam: React.FC<{ at: V3; time: number; wind: WindConfig; size?: [number, number] }> = ({ at, time, wind, size = [0.34, 0.72] }) => {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uLean: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(...size) } },
    vertexShader: `uniform float uT; uniform vec2 uLean; uniform vec2 uSize; varying vec2 vUv;
      void main() { vUv = uv; vec4 c = modelMatrix * vec4( 0.0, uv.y * uSize.y, 0.0, 1.0 ); c.xz += uLean * uv.y * uv.y * uSize.y;
        vec3 side = normalize( vec3( viewMatrix[ 0 ].x, 0.0, viewMatrix[ 2 ].x ) ); c.xyz += side * ( uv.x - 0.5 ) * uSize.x * ( 0.55 + 0.75 * uv.y ); gl_Position = projectionMatrix * viewMatrix * c; }`,
    fragmentShader: `uniform float uT; varying vec2 vUv;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { vec2 p = vUv; float curl = ( n( vec2( p.y * 3.0 - uT * 0.9, 1.0 ) ) - 0.5 ) * 0.55 * p.y; p.x += curl;
        float body = n( vec2( p.x * 5.0, p.y * 3.4 - uT * 1.15 ) ) * 0.6 + n( vec2( p.x * 11.0 + 4.0, p.y * 8.0 - uT * 1.9 ) ) * 0.4;
        float a = smoothstep( 0.3, 0.75, body ) * smoothstep( 0.5, 0.12, abs( p.x - 0.5 ) ) * smoothstep( 0.0, 0.1, vUv.y ) * smoothstep( 1.0, 0.25, vUv.y );
        gl_FragColor = vec4( vec3( 0.86, 0.85, 0.83 ), a * 0.3 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [size[0], size[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = sampleWind(at[0], 1.4, at[2], time, wind);
  material.uniforms.uT.value = time;
  material.uniforms.uLean.value.set(w.x, w.z).multiplyScalar(0.16);
  return <mesh position={at} material={material} frustumCulled={false} renderOrder={5}><planeGeometry args={[1, 1, 1, 10]} /></mesh>;
};

const SPOUT: [number, number] = [0.13, 0.42];

/** Tea seller's steel counter with stove, pan, kettle, cutting glasses, jars and a tarpaulin on poles. Fronts +X. */
export const ChaiStall: React.FC<{ time: number; wind: WindConfig }> = ({ time, wind }) => {
  const { x, z } = TEA_STALL, y = getFootpathElevation(x, z);
  const meshes = useMemo(() => {
    const h = new Heap(), L = 1.65, D = 0.68, top = 0.86, steel = '#b9bec0';
    h.place([x, y, z], Math.PI / 2, () => { // Local: customers on +Z, length along X.
      h.add('metal', steel, box(L, 0.03, D, [0, top, 0]), box(L, 0.05, 0.012, [0, top - 0.035, D / 2]), box(L, 0.035, 0.012, [0, top + 0.03, -D / 2 + 0.005]), box(L - 0.08, 0.02, D - 0.08, [0, 0.2, 0]));
      h.add('metal', '#8f9698', ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.045, top, 0.045, [a * (L / 2 - 0.04), top / 2, b * (D / 2 - 0.04)]))));
      // Painted sheet front, dented and scuffed, with a teak rail.
      h.add('gloss', '#7a2f27', box(L - 0.09, 0.6, 0.012, [0, 0.5, D / 2 - 0.02])).add('gloss', '#d9b45c', box(L - 0.2, 0.03, 0.004, [0, 0.72, D / 2 - 0.012]), box(L - 0.2, 0.03, 0.004, [0, 0.3, D / 2 - 0.012])).add('wood', '#6d4427', box(L + 0.06, 0.035, 0.1, [0, top + 0.01, D / 2 + 0.05]));
      h.add('matte', '#5e6b62', box(0.012, 0.58, D - 0.1, [-L / 2 + 0.03, 0.5, 0]), box(0.012, 0.58, D - 0.1, [L / 2 - 0.03, 0.5, 0]));
      // Two-ring stove, soot, wide pan of tea and the aluminium kettle.
      const T = top + 0.015;
      h.add('metal', '#4c4a47', box(0.68, 0.085, 0.36, [0.36, T + 0.045, -0.08]), ...[0.2, 0.53].flatMap((a) => [new THREE.TorusGeometry(0.085, 0.009, 6, 24).rotateX(Math.PI / 2).translate(a, T + 0.1, -0.08), ...[0, 1, 2, 3].map((k) => box(0.12, 0.012, 0.012, [0.09, 0, 0]).rotateY(k * 1.571).translate(a, T + 0.107, -0.08))]));
      h.add('metal', '#a08b52', ...[0.2, 0.53].map((a) => turned([[0, 0], [0.045, 0], [0.05, 0.018], [0, 0.022]], 16, [a, T + 0.085, -0.08]))).add('matte', '#25282a', ...[0.22, 0.5].map((a) => new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12).rotateX(Math.PI / 2).translate(a, T + 0.045, 0.115)));
      h.add('metal', '#c2c5c4', turned([[0, 0], [0.13, 0], [0.155, 0.02], [0.165, 0.13], [0.182, 0.136], [0.18, 0.141], [0.158, 0.135], [0.15, 0.02], [0, 0.006]], 32, [0.2, T + 0.115, -0.08])).add('gloss', '#8a5230', new THREE.CylinderGeometry(0.154, 0.154, 0.004, 32).translate(0.2, T + 0.225, -0.08)).add('metal', '#8d9092', ...[-1, 1].map((e) => cable([0.2 + e * 0.17, T + 0.21, -0.12], [0.2 + e * 0.17, T + 0.21, -0.04], -0.0, 0.007, 8).translate(e * 0.02, 0, 0)));
      h.add('metal', '#aeb2b3', turned([[0, 0], [0.09, 0], [0.108, 0.02], [0.112, 0.07], [0.1, 0.13], [0.07, 0.165], [0.045, 0.172], [0.045, 0.18], [0.03, 0.195], [0.008, 0.2], [0.014, 0.215], [0.012, 0.228], [0, 0.232]], 28, [0.53, T + 0.115, -0.08]), rod([0.62, T + 0.18, -0.08], [0.72, T + 0.285, -0.08], 0.022, 10, 0.011), cable([0.46, T + 0.26, -0.08], [0.6, T + 0.26, -0.08], -0.07, 0.007, 14));
      // Ladle across the pan, strainer, rack of upturned ones.
      h.add('metal', '#bfc3c3', rod([0.08, T + 0.27, -0.2], [0.33, T + 0.27, 0.1], 0.006, 6), turned([[0, 0], [0.03, 0.006], [0.036, 0.03], [0.034, 0.03]], 12, [0.07, T + 0.245, -0.215]));
      for (let i = 0; i < 12; i++) glass(h, [-0.06 - (i % 6) * 0.072 - 0.12, T, -0.13 - Math.floor(i / 6) * 0.08], false);
      // Biscuit and toffee jars with steel lids, sugar tin, folded cloth.
      [[-0.72, -0.2, '#c08a4a'], [-0.72, -0.02, '#b8643a'], [-0.72, 0.16, '#8f6a3c']].forEach(([a, b, c]) => h.add('gloss', c as string, new THREE.CylinderGeometry(0.066, 0.066, 0.12, 18).translate(a as number, T + 0.066, b as number)).add('gloss', '#c4ccc8', turned([[0, 0], [0.074, 0], [0.076, 0.15], [0.062, 0.175], [0.06, 0.18]], 18, [a as number, T, b as number])).add('metal', '#9da2a2', new THREE.CylinderGeometry(0.064, 0.064, 0.026, 18).translate(a as number, T + 0.193, b as number)));
      h.add('metal', '#a9abA7'.toLowerCase(), new THREE.CylinderGeometry(0.055, 0.055, 0.14, 18).translate(-0.56, T + 0.07, -0.22)).add('cloth', '#a9552f', box(0.15, 0.018, 0.11, [-0.115, T + 0.01, 0.23], [0, 0.2, 0])).add('cloth', '#d8cfba', sheet(6, 8, (u, v) => [0.7 + (u - 0.5) * 0.22, top + 0.02 - Math.max(0, v - 0.15) * 0.36, D / 2 + 0.105 + 0.012 * Math.sin(u * 14 + v * 3)]));
      // Glass rail between the stove and the customers, on three steel posts.
      h.add('metal', '#a9aeb0', ...[-0.02, 0.38, 0.78].map((a) => rod([a, T, 0.2], [a, T + 0.3, 0.2], 0.007, 6)), rod([-0.02, T + 0.3, 0.2], [0.78, T + 0.3, 0.2], 0.006, 6)).add('gloss', '#8fa6a2', box(0.8, 0.004, 0.012, [0.38, T + 0.282, 0.2]), box(0.8, 0.004, 0.012, [0.38, T + 0.06, 0.2]));
      // Gas flame under both vessels: blue ring, a few orange tips.
      h.add('lamp', '#2b55c8', ...[0.2, 0.53].map((a) => new THREE.TorusGeometry(0.05, 0.004, 5, 20).rotateX(Math.PI / 2).translate(a, T + 0.108, -0.08))).add('lamp', '#c46a22', ...[0.2, 0.53].flatMap((a) => [0, 1, 2, 3, 4].map((k) => new THREE.ConeGeometry(0.004, 0.012, 5).translate(a + 0.052 * Math.cos(k * 1.257), T + 0.113, -0.08 + 0.052 * Math.sin(k * 1.257)))));
      // Wire carrier with six holes, five of them filled, waiting to go round the shops.
      const cx = -0.35, cz = 0.13, wire = (...p: Array<[V3, V3]>) => h.add('metal', '#9ba0a1', ...p.map(([a, b]) => rod(a, b, 0.0028, 5)));
      for (const q of [-0.05, 0.05]) wire([[cx - 0.135, T + 0.05, cz + q * 1.7], [cx + 0.135, T + 0.05, cz + q * 1.7]]);
      for (const q of [-0.135, -0.045, 0.045, 0.135]) wire([[cx + q, T + 0.05, cz - 0.085], [cx + q, T + 0.05, cz + 0.085]], [[cx + q, T + 0.004, cz - 0.085], [cx + q, T + 0.004, cz + 0.085]], [[cx + q, T + 0.004, cz - 0.085], [cx + q, T + 0.05, cz - 0.085]], [[cx + q, T + 0.004, cz + 0.085], [cx + q, T + 0.05, cz + 0.085]]);
      wire([[cx - 0.135, T + 0.05, cz], [cx - 0.1, T + 0.24, cz]], [[cx + 0.135, T + 0.05, cz], [cx + 0.1, T + 0.24, cz]], [[cx - 0.1, T + 0.24, cz], [cx + 0.1, T + 0.24, cz]]);
      for (let k = 0; k < 5; k++) glass(h, [cx - 0.09 + (k % 3) * 0.09, T + 0.006, cz - 0.043 + Math.floor(k / 3) * 0.086], true);
      // Milk crate on the lower shelf.
      for (const [w, d, a, b] of [[0.36, 0.014, 0, 0.13], [0.36, 0.014, 0, -0.13], [0.014, 0.26, 0.18, 0], [0.014, 0.26, -0.18, 0]]) for (const q of [0.02, 0.09, 0.16]) h.add('gloss', '#2c4f7a', box(w, 0.045, d, [0.1 + a, 0.22 + q, -0.1 + b]));
      // Milk can, gas cylinder and bucket under the counter.
      h.add('metal', '#b2b6b5', turned([[0, 0], [0.13, 0], [0.135, 0.02], [0.135, 0.26], [0.09, 0.33], [0.085, 0.38], [0.1, 0.4], [0, 0.41]], 20, [-0.5, 0.21, -0.12])).add('gloss', '#a33a2a', turned([[0, 0.02], [0.13, 0.02], [0.155, 0.06], [0.155, 0.42], [0.11, 0.5], [0.06, 0.52], [0.06, 0.56], [0, 0.56]], 22, [1.02, 0, -0.24]), ...[0, 1, 2].map((k) => box(0.02, 0.1, 0.05, [0.1, 0.57, 0]).rotateY(k * 2.09).translate(1.02, 0, -0.24)), new THREE.TorusGeometry(0.1, 0.011, 6, 22).rotateX(Math.PI / 2).translate(1.02, 0.62, -0.24)).add('matte', '#c8702c', cable([1.02, 0.56, -0.24], [0.68, 0.9, -0.24], 0.12, 0.009, 14)).add('gloss', '#2f5b7c', turned([[0, 0], [0.11, 0], [0.145, 0.24], [0.15, 0.245], [0.138, 0.24], [0.104, 0.01]], 18, [-1.0, 0, -0.1]));
      // Tarpaulin on four bamboo poles, bulb on a wire.
      const px = L / 2 + 0.28, front = 2.02, back = 2.36;
      for (const e of [-1, 1]) h.add('wood', '#8c7040', rod([e * px, 0, D / 2 + 0.42], [e * px, front + 0.05, D / 2 + 0.42], 0.022, 8, 0.018), rod([e * px, 0, -D / 2 - 0.12], [e * px, back + 0.04, -D / 2 - 0.12], 0.022, 8, 0.018), rod([e * px, front, D / 2 + 0.42], [e * px, back, -D / 2 - 0.12], 0.015, 7));
      const fold = (u: number, v: number): V3 => [(u - 0.5) * (px * 2 + 0.3), back + 0.03 - (back - front) * v - 0.075 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.012 * Math.sin(u * 23) * Math.sin(v * 9), -D / 2 - 0.2 + v * (D + 0.72)];
      h.add('cloth', '#3d6079', sheet(22, 12, fold)).add('cloth', '#35566d', sheet(26, 3, (u, v) => { const p = fold(u, 1); return [p[0], p[1] - v * (0.13 + 0.02 * Math.sin(u * 19)), p[2] + 0.012 * Math.sin(u * 31)]; }));
      h.add('matte', '#232527', cable([-px, back, -D / 2 - 0.1], [0.1, 1.86, 0], 0.08, 0.005, 12)).add('lamp', '#ffe7bd', new THREE.SphereGeometry(0.032, 14, 10).translate(0.1, 1.8, 0)).add('metal', '#8d7a4a', new THREE.CylinderGeometry(0.016, 0.016, 0.045, 10).translate(0.1, 1.845, 0));
      // Marigold string and a small brass bell for the first cup of the day.
      for (let i = 0; i < 26; i++) { const u = i / 25; h.add('matte', i % 5 ? '#c98a2b' : '#b4582a', new THREE.IcosahedronGeometry(0.017, 0).translate((u - 0.5) * 1.5, front - 0.04 - 0.1 * Math.sin((u * 3 % 1) * Math.PI), D / 2 + 0.36)); }
    });
    // Bench and four stools for customers; tulsi by the step.
    const bench = z + 1.75, by = getFootpathElevation(-7.1, bench);
    h.place([-7.0, by, bench], 0.06, () => h.add('wood', '#77512f', box(0.32, 0.035, 1.15, [0, 0.43, 0]), ...[-0.45, 0.45].flatMap((b) => [box(0.28, 0.05, 0.05, [0, 0.39, b]), ...[-0.12, 0.12].map((a) => box(0.045, 0.4, 0.045, [a, 0.2, b]))])));
    for (const [a, b] of [[-6.05, z - 0.45], [-6.2, z + 0.7], [-6.7, z + 1.02], [-7.55, z - 1.15]]) h.place([a, getFootpathElevation(a, b), b], a * 3, () => h.add('gloss', a < -7 ? '#515e4d' : a < -6.6 ? '#4e6478' : a < -6.1 ? '#6e4140' : '#4e6478', turned([[0, 0.385], [0.13, 0.385], [0.15, 0.38], [0.16, 0.4], [0.15, 0.418], [0, 0.42]], 20)).add('metal', '#5b5f60', ...[0, 1, 2, 3].map((k) => rod([0.11, 0.39, 0], [0.16, 0, 0], 0.01, 6).rotateY(k * 1.571 + 0.4)), new THREE.TorusGeometry(0.142, 0.007, 5, 22).rotateX(Math.PI / 2).translate(0, 0.14, 0)));
    pot(h, [-8.15, getFootpathElevation(-8.15, z + 1.45), z + 1.45], 21, 1.15);
    return h.build();
  }, [x, y, z]);
  // The pan sits at local (0.2, -0.08), turned a quarter.
  return <group name="ChaiStall"><HeapView meshes={meshes} /><Steam at={[x - 0.08, y + 1.1, z - 0.2]} time={time} wind={wind} />{/* A thinner curl from the kettle's spout */}<Steam at={[x - 0.08, y + 1.165, z - 0.72]} time={time + 3.7} wind={wind} size={SPOUT} /></group>;
};
