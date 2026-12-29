import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getContactShadowTexture } from '../../surat/suratTextures';
import { hashFloat01 as h, hashRange as between } from '../../surat/world/deterministicRng';
import type { Spot } from './layouts';

/** Effects of libraries/fx/effectsCatalog.json that no film needs yet. All of them are functions of `time` alone. */
type V3 = [number, number, number];
export const NOISE = `
  float h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  float fbm( vec2 p ) { return n2( p ) * 0.55 + n2( p * 2.1 + 7.0 ) * 0.28 + n2( p * 4.3 + 19.0 ) * 0.17; }`;
/** Three only expands an include that begins its line. */
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Many small quads in one draw. `place` gives each its position and four numbers of its own. */
const quads = (count: number, place: (i: number) => { at: V3; own: [number, number, number, number] }) => {
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(count * 3), own = new Float32Array(count * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < count; i++) { const p = place(i); at.set(p.at, i * 3); own.set(p.own, i * 4); }
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = count;
  return g;
};
const Quads: React.FC<{ geometry: THREE.BufferGeometry; material: THREE.ShaderMaterial; time: number; order?: number; name: string }> = ({ geometry, material, time, order = 6, name }) => {
  material.uniforms.uT.value = time;
  return <mesh name={name} geometry={geometry} material={material} frustumCulled={false} renderOrder={order} />;
};
const VERT = 'attribute vec3 aAt; attribute vec4 aOwn; uniform float uT; varying vec2 vP; varying float vA; varying vec4 vO;';

// ---- 01 Light shafts -------------------------------------------------------------------------------
/** Soft strips along the light that always turn their face to the camera; dust drifts through them. */
export const LightShafts: React.FC<{ at: V3[]; dir: V3; length: number; width: number; color: string; strength: number; time: number }> = ({ at, dir, length, width, color, strength, time }) => {
  const key = JSON.stringify([at, dir, length, width, color, strength]);
  const [g, m] = useMemo(() => [
    quads(at.length, (i) => ({ at: at[i], own: [between(i, 201, 0.5, 1.5), h(i, 202), between(i, 203, 0.55, 1), 0] })),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uT: { value: 0 }, uDir: { value: new THREE.Vector3(...dir).normalize() }, uSize: { value: new THREE.Vector2(width, length) }, uColor: { value: new THREE.Color(color).multiplyScalar(strength) } },
      vertexShader: `${VERT} uniform vec3 uDir; uniform vec2 uSize;
        void main() { vec3 mid = aAt + uDir * position.y * uSize.y, side = normalize( cross( uDir, cameraPosition - mid ) );
          vec4 v = viewMatrix * vec4( mid + side * position.x * uSize.x * aOwn.x, 1.0 );
          // Seen along its own axis a strip would show its flat side; it fades instead.
          vA = aOwn.z * smoothstep( 0.1, 0.5, length( cross( uDir, normalize( cameraPosition - mid ) ) ) ) * smoothstep( 0.6, 2.6, - v.z ); vP = position.xy * 2.0; vO = aOwn; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uT; uniform vec3 uColor; varying vec2 vP; varying float vA; varying vec4 vO; ${NOISE}
        void main() { float side = 1.0 - vP.x * vP.x, ends = smoothstep( -1.0, -0.35, vP.y ) * smoothstep( 1.0, 0.45, vP.y );
          float dust = 0.6 + 0.8 * fbm( vec2( vP.x * 1.4 + vO.y * 30.0, vP.y * 2.6 - uT * 0.05 ) );
          gl_FragColor = vec4( uColor * side * side * ends * dust * vA * ( 0.92 + 0.08 * sin( uT * 0.5 + vO.y * 6.28 ) ), 1.0 ); }`,
    }),
  ], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="LightShafts" geometry={g} material={m} time={time} order={5} />;
};

// ---- 19 Snow in the air ----------------------------------------------------------------------------
/** Flakes in a box around `center`. Each falls, leaves at the bottom and comes back in at the top at a place of its own. */
export const Snowfall: React.FC<{ count: number; center: V3; size: V3; time: number; wind?: number }> = ({ count, center, size, time, wind = 0.35 }) => {
  const key = JSON.stringify([count, center, size, wind]);
  const [g, m] = useMemo(() => [
    quads(count, (i) => ({ at: [center[0] + (h(i, 211) - 0.5) * size[0], h(i, 212) * size[1], center[2] + (h(i, 213) - 0.5) * size[2]], own: [between(i, 214, 0.55, 1.15), h(i, 215), h(i, 216), h(i, 217)] })),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uHigh: { value: size[1] }, uBase: { value: center[1] - size[1] / 2 }, uWind: { value: wind } },
      vertexShader: `${VERT} uniform float uHigh, uBase, uWind;
        void main() { float gone = uT * aOwn.x, y = mod( aAt.y - gone, uHigh ); vec4 s = aOwn * 6.283;
          vec3 p = vec3( aAt.x + uWind * ( uHigh - y ) * 0.5 + 0.16 * sin( uT * 1.1 + s.y ), uBase + y, aAt.z + 0.14 * cos( uT * 0.9 + s.z ) );
          vec4 v = viewMatrix * vec4( p, 1.0 ); float r = mix( 0.011, 0.026, aOwn.w * aOwn.w ); v.xy += position.xy * r * 2.0;
          vA = smoothstep( 0.7, 1.8, - v.z ) * smoothstep( 0.0, 0.5, y ) * smoothstep( uHigh, uHigh - 0.6, y ); vP = position.xy * 2.0; vO = aOwn; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vP; varying float vA; varying vec4 vO; void main() { float a = smoothstep( 1.0, 0.25, length( vP ) ) * vA * 0.8; if ( a < 0.01 ) discard; gl_FragColor = vec4( vec3( 0.84, 0.89, 0.96 ), a ); ${OUT} }`,
    }),
  ], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="Snowfall" geometry={g} material={m} time={time} />;
};

// ---- 21 and 28 Dust and warm motes -----------------------------------------------------------------
/** Specks drifting in place. `rise` lifts them like sparks over a flame: small, slow, and gone before the ceiling. */
export const Motes: React.FC<{ spots: V3[]; count: number; spread: V3; color: string; strength: number; size?: number; rise?: number; time: number }> = ({ spots, count, spread, color, strength, size = 0.006, rise = 0, time }) => {
  const key = JSON.stringify([spots, count, spread, color, strength, size, rise]);
  const [g, m] = useMemo(() => [
    quads(count, (i) => { const s = spots[i % spots.length]; return { at: [s[0] + (h(i, 221) - 0.5) * spread[0], s[1] + (h(i, 222) - 0.5) * spread[1], s[2] + (h(i, 223) - 0.5) * spread[2]], own: [h(i, 224), h(i, 225), h(i, 226), h(i, 227)] }; }),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(strength) }, uSize: { value: size }, uRise: { value: rise } },
      vertexShader: `${VERT} uniform float uSize, uRise;
        void main() { vec4 s = aOwn * 6.283; float t = uT * ( 0.22 + 0.2 * aOwn.x ), life = fract( uT * ( 0.1 + 0.09 * aOwn.y ) + aOwn.z );
          vec3 p = aAt + 0.15 * vec3( sin( t + s.x ), 0.6 * sin( t * 0.8 + s.y ), cos( t * 0.9 + s.z ) ); if ( uRise > 0.0 ) p.y += life * uRise;
          vec4 v = viewMatrix * vec4( p, 1.0 ); v.xy += position.xy * uSize * ( 0.6 + aOwn.w );
          vA = ( uRise > 0.0 ? sin( 3.1416 * life ) : 0.65 + 0.35 * sin( t * 2.6 + s.w ) ) * smoothstep( 0.3, 1.0, - v.z ); vP = position.xy * 2.0; vO = aOwn; gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform vec3 uColor; varying vec2 vP; varying float vA; varying vec4 vO; void main() { gl_FragColor = vec4( uColor * smoothstep( 1.0, 0.0, length( vP ) ) * vA, 1.0 ); }',
    }),
  ], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="Motes" geometry={g} material={m} time={time} order={7} />;
};

// ---- 20 and 26 Smoke, mist, spray ------------------------------------------------------------------
/** Puffs that leave `from`, rise, widen and thin out. One puff's whole life follows from its number and the time. */
export const Smoke: React.FC<{ from: V3[]; puffs: number; high: number; start: number; end: number; lifeSec: number; color: string; strength: number; drift?: V3; time: number }> = ({ from, puffs, high, start, end, lifeSec, color, strength, drift = [0, 0, 0], time }) => {
  const key = JSON.stringify([from, puffs, high, start, end, lifeSec, color, strength, drift]);
  const [g, m] = useMemo(() => [
    quads(puffs * from.length, (i) => ({ at: from[Math.floor(i / puffs)], own: [((i % puffs) + 0.6 * h(i, 231)) / puffs, h(i, 232), h(i, 233), h(i, 234)] })),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color(color) }, uShape: { value: new THREE.Vector4(high, start, end, lifeSec) }, uDrift: { value: new THREE.Vector3(...drift) }, uMost: { value: strength } },
      vertexShader: `${VERT} uniform vec4 uShape; uniform vec3 uDrift; varying float vLife;
        void main() { float life = fract( uT / uShape.w + aOwn.x ), age = life * uShape.w; vec4 s = aOwn * 6.283;
          float curl = life * life * uShape.x * 0.16;
          vec3 p = aAt + vec3( curl * sin( life * 7.0 + s.y - uT * 0.3 ), uShape.x * ( 1.0 - pow( 1.0 - life, 1.4 ) ), curl * cos( life * 6.0 + s.z ) ) + uDrift * age;
          float size = mix( uShape.y, uShape.z, sqrt( life ) ), a = s.w + life * 1.2, c = cos( a ), n = sin( a );
          vec4 v = viewMatrix * vec4( p, 1.0 ); v.xy += mat2( c, n, -n, c ) * position.xy * size;
          vLife = life; vA = smoothstep( 0.0, 0.12, life ) * pow( 1.0 - life, 1.6 ) * smoothstep( 0.4, 1.4, - v.z ); vP = position.xy * 2.0; vO = aOwn; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uMost, uT; varying float vLife; varying vec2 vP; varying float vA; varying vec4 vO; ${NOISE}
        void main() { float r = length( vP ), body = fbm( vP * 1.6 + vO.yz * 40.0 + vLife * 0.8 ); float a = smoothstep( 1.0, 0.15, r ) * smoothstep( 0.2, 0.75, body ) * vA * uMost; if ( a < 0.004 ) discard; gl_FragColor = vec4( uColor, a ); ${OUT} }`,
    }),
  ], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="Smoke" geometry={g} material={m} time={time} order={8} />;
};

// ---- 27 Oil lamp flames ----------------------------------------------------------------------------
/** Brightness of flame `i`: slow breathing and a few quick dips, never a random jump. */
export const flameLevel = (time: number, i: number) => { const p = h(i, 241) * 6.283; return 0.86 + 0.08 * Math.sin(time * 5.3 + p) + 0.05 * Math.sin(time * 11.7 + p * 2.3) + 0.04 * Math.sin(time * 1.9 + p * 3.1); };
export const DiyaFlame: React.FC<{ at: V3[]; height?: number; time: number }> = ({ at, height = 0.06, time }) => {
  const key = JSON.stringify([at, height]);
  const [g, m] = useMemo(() => [
    quads(at.length, (i) => ({ at: at[i], own: [h(i, 241), h(i, 242), h(i, 243), between(i, 244, 0.85, 1.15)] })),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uT: { value: 0 }, uHigh: { value: height } },
      vertexShader: `${VERT} uniform float uHigh;
        void main() { float p = aOwn.x * 6.283, up = position.y + 0.5; vA = 0.86 + 0.08 * sin( uT * 5.3 + p ) + 0.05 * sin( uT * 11.7 + p * 2.3 ) + 0.04 * sin( uT * 1.9 + p * 3.1 );
          vec4 v = viewMatrix * vec4( aAt, 1.0 ); float tall = uHigh * 3.0 * aOwn.w * ( 0.75 + 0.3 * vA );
          v.x += position.x * uHigh * 3.0 + up * up * uHigh * 0.35 * sin( uT * 3.1 + p ); v.y += ( up - 0.33 ) * tall; vP = vec2( position.x * 2.0, up ); vO = aOwn; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vP; varying float vA; varying vec4 vO;
        void main() { float y = ( vP.y - 0.33 ) / 0.42, wide = 0.3 * sqrt( clamp( y * 2.6, 0.0, 1.0 ) ) * pow( clamp( 1.0 - y, 0.0, 1.0 ), 0.75 );
          float body = y > 0.0 && y < 1.0 ? smoothstep( wide, wide * 0.35, abs( vP.x ) ) : 0.0, glow = pow( max( 0.0, 1.0 - length( vec2( vP.x, ( vP.y - 0.5 ) * 2.0 ) ) ), 2.6 );
          vec3 hot = mix( vec3( 1.0, 0.42, 0.09 ), vec3( 1.0, 0.82, 0.45 ), smoothstep( 0.75, 0.15, y ) );
          gl_FragColor = vec4( ( hot * body * 1.1 + vec3( 1.0, 0.5, 0.16 ) * glow * 0.34 ) * vA, 1.0 ); }`,
    }),
  ], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="DiyaFlame" geometry={g} material={m} time={time} order={9} />;
};

// ---- 29 Falling leaves and petals ------------------------------------------------------------------
/** Leaves that tumble down inside a box and lie still for the last part of their round. */
export const FallingLeaves: React.FC<{ count: number; center: V3; size: V3; floor: number; colors: string[]; length?: number; time: number }> = ({ count, center, size, floor, colors, length = 0.06, time }) => {
  const key = JSON.stringify([count, center, size, floor, colors, length]);
  const [g, m] = useMemo(() => {
    const geo = quads(count, (i) => ({ at: [center[0] + (h(i, 251) - 0.5) * size[0], size[1] * between(i, 252, 0.75, 1), center[2] + (h(i, 253) - 0.5) * size[2]], own: [h(i, 254), h(i, 255), h(i, 256), between(i, 257, 0.7, 1.3)] }));
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) new THREE.Color(colors[Math.floor(h(i, 258) * colors.length)]).toArray(tint, i * 3);
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    return [geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uFloor: { value: floor }, uLen: { value: length } },
      vertexShader: `${VERT} attribute vec3 aTint; varying vec3 vTint; uniform float uFloor, uLen;
        void main() { vec4 s = aOwn * 6.283; float life = fract( uT * ( 0.075 + 0.05 * aOwn.x ) + aOwn.y ), down = min( life / 0.72, 1.0 ), air = 1.0 - smoothstep( 0.92, 1.0, down );
          float spin = ( uT * ( 1.4 + aOwn.z ) + s.z ), tilt = air * ( 0.9 * sin( spin * 1.7 ) + 0.5 ); 
          vec3 p = vec3( position.x * uLen * 0.62, 0.0, position.y * uLen ) * aOwn.w; p.y += position.x * position.x * uLen * 0.5;
          float a = air * spin + s.w, c = cos( a ), n = sin( a ), ct = cos( tilt ), st = sin( tilt );
          p = vec3( p.x, p.y * ct - p.z * st, p.y * st + p.z * ct ); p.xz = mat2( c, n, -n, c ) * p.xz;
          vec3 at = vec3( aAt.x + 0.35 * sin( down * 9.0 + s.x ), mix( aAt.y, uFloor + 0.008, down ), aAt.z + 0.35 * cos( down * 8.0 + s.y ) );
          vTint = aTint * ( 0.55 + 0.45 * abs( ct * 0.8 + 0.2 ) ); vA = smoothstep( 1.0, 0.94, life ) * smoothstep( 0.0, 0.04, life ); vP = position.xy * 2.0; vO = aOwn; gl_Position = projectionMatrix * viewMatrix * vec4( at + p * vA, 1.0 ); }`,
      fragmentShader: `varying vec3 vTint; varying vec2 vP; varying float vA; varying vec4 vO; void main() { float w = 0.95 * pow( max( 0.0, 1.0 - vP.y * vP.y ), 0.6 ); if ( abs( vP.x ) > w ) discard; gl_FragColor = vec4( vTint * ( 0.85 + 0.15 * smoothstep( 0.0, 0.12, abs( vP.x ) ) ), 1.0 ); ${OUT} }`,
    })] as const;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Quads name="FallingLeaves" geometry={g} material={m} time={time} order={0} />;
};

// ---- 07, 24 and 34 Running water -------------------------------------------------------------------
/** Three crossing Gerstner waves, in metres. The same lines move the points and give the slope. */
const WAVES = `
  vec3 gerstner( vec2 p, float t, out vec2 slope ) { vec3 o = vec3( 0.0 ); slope = vec2( 0.0 );
    vec4 w[ 3 ]; w[ 0 ] = vec4( 0.12, 0.99, 1.7, 0.016 ); w[ 1 ] = vec4( -0.52, 0.85, 0.9, 0.01 ); w[ 2 ] = vec4( 0.68, 0.73, 0.55, 0.007 );
    for ( int i = 0; i < 3; i++ ) { float k = 6.283 / w[ i ].z, f = k * dot( w[ i ].xy, p ) - sqrt( 9.8 * k ) * t * 0.55, a = w[ i ].w;
      o += vec3( w[ i ].x * a * 0.8 * cos( f ), a * sin( f ), w[ i ].y * a * 0.8 * cos( f ) ); slope += w[ i ].xy * k * a * cos( f ); }
    return o; }`;
/** Stream surface with its bed seen through it: bent view, moving light nets, soft foam where it meets land. `aDeep` is the depth of water at each point. */
export const Stream: React.FC<{ geometry: THREE.BufferGeometry; time: number; sky: string; horizon: string; sun: string; sunDir: V3; haze: string }> = ({ geometry, time, sky, horizon, sun, sunDir, haze }) => {
  const m = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, uniforms: { uT: { value: 0 }, uSky: { value: new THREE.Color(sky) }, uHorizon: { value: new THREE.Color(horizon) }, uSun: { value: new THREE.Color(sun) }, uSunDir: { value: new THREE.Vector3(...sunDir).normalize() }, uHaze: { value: new THREE.Color(haze) } },
    vertexShader: `attribute float aDeep; uniform float uT; varying float vDeep; varying vec3 vAt; varying vec2 vSlope; ${WAVES}
      void main() { vec3 p = position; vec2 s; vec3 o = gerstner( p.xz, uT, s ); float k = smoothstep( 0.0, 0.3, aDeep ); vDeep = aDeep; vSlope = s * k; p += o * k; vAt = p; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
    fragmentShader: `uniform float uT; uniform vec3 uSky, uHorizon, uSun, uSunDir, uHaze; varying float vDeep; varying vec3 vAt; varying vec2 vSlope; ${NOISE}
      float net( vec2 p, float t ) { vec2 q = p + 0.35 * vec2( n2( p * 1.3 + t * 0.5 ), n2( p * 1.3 - t * 0.4 + 9.0 ) ); float a = abs( n2( q * 2.4 + t * 0.35 ) - 0.5 ), b = abs( n2( q * 2.9 - t * 0.3 + 31.0 ) - 0.5 ); return pow( 1.0 - min( 1.0, ( a + b ) * 2.3 ), 5.0 ); }
      void main() {
        float land = smoothstep( 0.0, 0.03, vDeep ); if ( land <= 0.0 ) discard;
        vec2 run = vAt.xz * vec2( 1.0, 0.55 ) - vec2( 0.0, uT * 0.42 ), e = vec2( 0.06, 0.0 );
        vec2 fine = vec2( fbm( run * 3.2 + e.xy ) - fbm( run * 3.2 - e.xy ), fbm( run * 3.2 + e.yx ) - fbm( run * 3.2 - e.yx ) ) * 1.1;
        vec3 V = normalize( cameraPosition - vAt ), N = normalize( vec3( - vSlope.x - fine.x, 1.0, - vSlope.y - fine.y ) );
        float away = distance( cameraPosition, vAt ), fres = 0.02 + 0.98 * pow( 1.0 - max( 0.0, dot( N, V ) ), 5.0 );
        // Follow the bent ray (index 1.33) down to the bed.
        vec3 inside = refract( - V, N, 1.0 / 1.33 ); vec2 bed = vAt.xz + inside.xz / max( 0.25, - inside.y ) * vDeep;
        float stones = smoothstep( 0.25, 0.8, n2( bed * 5.5 ) * 0.6 + n2( bed * 13.0 ) * 0.4 );
        vec3 floorC = mix( vec3( 0.045, 0.05, 0.045 ), vec3( 0.24, 0.23, 0.19 ), stones );
        float caustic = net( bed * 1.35, uT ) * exp( - vDeep * 1.4 ) * smoothstep( 0.02, 0.15, vDeep );
        floorC *= 1.0 + 2.6 * caustic * uSun;
        vec3 deep = vec3( 0.02, 0.085, 0.09 ), body = mix( deep, floorC, exp( - vDeep * vec3( 2.6, 1.15, 1.0 ) ) );
        vec3 R = reflect( - V, N ); vec3 above = mix( uHorizon, uSky, smoothstep( 0.05, 0.7, R.y ) ) * mix( 0.55, 1.0, smoothstep( 0.02, 0.3, R.y ) );
        vec3 col = mix( body, above, clamp( fres, 0.0, 1.0 ) ) + uSun * pow( max( 0.0, dot( R, uSunDir ) ), 260.0 ) * 1.6;
        // A quarter of a metre of broken foam along the edge, and streaks below the fall.
        float lace = fbm( vAt.xz * 7.0 + vec2( 0.0, - uT * 0.35 ) ), edge = ( 1.0 - smoothstep( 0.03, 0.2, vDeep ) ) * smoothstep( 0.38, 0.62, lace ), fall = smoothstep( -2.2, -4.9, vAt.z ) * smoothstep( 0.4, 0.68, fbm( vAt.xz * vec2( 4.0, 2.4 ) - vec2( 0.0, uT * 0.9 ) ) );
        col = mix( col, vec3( 0.6, 0.67, 0.72 ), clamp( edge * 0.7 + fall * 0.85, 0.0, 0.9 ) );
        col = mix( col, uHaze, 1.0 - exp( - 0.014 * max( 0.0, away - 10.0 ) ) );
        gl_FragColor = vec4( col, land ); ${OUT} }`,
  }), [sky, horizon, sun, sunDir, haze]);
  m.uniforms.uT.value = time;
  return <mesh name="Stream" geometry={geometry} material={m} renderOrder={2} />;
};

// ---- 25 Waterfall ----------------------------------------------------------------------------------
/** A sheet of falling water. The pattern is endless noise that moves with the water, so there is no tile to jump. */
export const Waterfall: React.FC<{ at: V3; width: number; height: number; time: number; light: string; shade: string }> = ({ at, width, height, time, light, shade }) => {
  const [g, m] = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width, height, 40, 30), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), down = 0.5 - p.getY(i) / height; p.setZ(i, 0.5 * Math.sqrt(Math.max(0, down)) + 0.1 * Math.sin(x * 4.1) + 0.05 * Math.sin(x * 9.7 + 1)); }
    geo.computeVertexNormals();
    return [geo, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uLight: { value: new THREE.Color(light) }, uShade: { value: new THREE.Color(shade) }, uHigh: { value: height } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main() { vUv = uv; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform float uT, uHigh; uniform vec3 uLight, uShade; varying vec2 vUv; varying vec3 vN; varying vec3 vP; ${NOISE}
        void main() { float down = ( 1.0 - vUv.y ) * uHigh, fallen = sqrt( 2.0 * down / 9.8 + 0.04 );
          // Each thread carries its own noise; where it was when it left the edge depends on how long it has been falling.
          float left = ( uT - fallen ) * 3.1, x = vP.x + 0.05 * sin( down * 2.0 + vP.x * 3.0 );
          float thread = n2( vec2( x * 9.0, left * 1.2 ) ) * 0.5 + n2( vec2( x * 23.0, left * 2.3 + 11.0 ) ) * 0.32 + n2( vec2( x * 51.0, left * 3.7 + 5.0 ) ) * 0.18;
          float side = smoothstep( 0.0, 0.1, vUv.x + 0.05 * ( thread - 0.5 ) ) * smoothstep( 1.0, 0.9, vUv.x - 0.05 * ( thread - 0.5 ) );
          float white = smoothstep( 0.32, 0.72, thread + 0.12 * ( 1.0 - vUv.y ) );
          vec3 col = mix( uShade, uLight, white * ( 0.65 + 0.35 * clamp( vN.z, 0.0, 1.0 ) ) );
          gl_FragColor = vec4( col, side * mix( 0.5, 0.96, white ) * smoothstep( 0.0, 0.03, vUv.y + 0.02 ) ); ${OUT} }`,
    })] as const;
  }, [width, height, light, shade]);
  m.uniforms.uT.value = time;
  return <mesh name="Waterfall" geometry={g} material={m} position={at} renderOrder={3} />;
};

// ---- 35 Dark patches under things that stand on the ground -----------------------------------------
export const ContactPatches: React.FC<{ spots: Spot[]; grow?: number; strength?: number; lift?: number }> = ({ spots, grow = 3.4, strength = 0.8, lift = 0.012 }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [strength]);
  const g = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    spots.forEach((s, i) => { o.position.set(s.x, s.y + lift, s.z); o.scale.setScalar(s.radius * grow); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere();
  }, [spots, grow, lift]);
  return <instancedMesh name="ContactPatches" ref={ref} args={[g, m, spots.length]} renderOrder={1} />;
};

// ---- 05, 19 and 33 One surface for ground, rock, bark and carved stone -----------------------------
export interface Coat {
  /** Moss from this colour on faces that look up and in hollows, 0..1. */
  moss?: number; mossColor?: string;
  /** Snow on faces that look up. */
  snow?: number;
  /** Leaf shadows that wander over the ground, as if thrown by a crown out of the picture. */
  dapple?: number;
  /** Fine relief from noise in world metres, for stone whose texture is stretched or missing. */
  relief?: number;
  /** Wind for thin plants: metres of sway at one metre of height. */
  sway?: number;
  rough?: [number, number];
}
const COAT_KEYS = ['moss', 'snow', 'dapple', 'relief', 'sway'] as const;
/** Adds weather to a standard material. Works for single and instanced meshes; everything is measured in world metres. */
export const coated = (m: THREE.MeshStandardMaterial, c: Coat, clock: { value: number }) => {
  const on = COAT_KEYS.filter((k) => c[k]).join('-');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClock: clock, uMossC: { value: new THREE.Color(c.mossColor ?? '#4a5a24') }, uDapple: { value: c.dapple ?? 0 }, uCoat: { value: new THREE.Vector4(c.moss ?? 0, c.snow ?? 0, c.relief ?? 0, c.sway ?? 0) }, uRough: { value: new THREE.Vector2(...(c.rough ?? [0.72, 0.94])) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uClock; uniform vec4 uCoat; varying vec3 vWorldC;')
      .replace('#include <project_vertex>', `vec4 placed = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        placed = modelMatrix * placed;
        ${c.sway ? 'float bend = uCoat.w * max( 0.0, transformed.y ) * max( 0.0, transformed.y ); placed.x += bend * ( 0.6 + sin( uClock * 1.6 + placed.x * 0.7 + placed.z * 0.4 ) ); placed.z += bend * 0.5 * sin( uClock * 2.3 + placed.z * 0.9 );' : ''}
        vWorldC = placed.xyz; vec4 mvPosition = viewMatrix * placed; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n uniform float uClock, uDapple; uniform vec4 uCoat; uniform vec3 uMossC; uniform vec2 uRough; varying vec3 vWorldC; ${NOISE} float gSnow = 0.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 up = inverseTransformDirection( normal, viewMatrix ); float patches = fbm( vWorldC.xz * 1.9 + vWorldC.y * 1.3 );
          ${c.relief ? `{ vec3 q = vWorldC; vec2 a = q.xy * 1.0 + q.zz * 0.73, d = vec2( 0.02, 0.0 );
            float b0 = fbm( a * 5.0 ) + 0.25 * n2( a * 17.0 ), b1 = fbm( ( a + d.xy ) * 5.0 ) + 0.25 * n2( ( a + d.xy ) * 17.0 ), b2 = fbm( ( a + d.yx ) * 5.0 ) + 0.25 * n2( ( a + d.yx ) * 17.0 );
            normal = normalize( normal + ( viewMatrix * vec4( b0 - b1, b0 - b2, 0.0, 0.0 ) ).xyz * uCoat.z * 1.6 ); diffuseColor.rgb *= 0.78 + 0.4 * b0; }` : ''}
          ${c.moss ? `float moss = uCoat.x * smoothstep( 0.34, 0.6, patches * 0.7 + up.y * 0.32 ); diffuseColor.rgb = mix( diffuseColor.rgb, uMossC * ( 0.55 + 0.9 * n2( vWorldC.xz * 21.0 + vWorldC.y * 17.0 ) ), moss );` : ''}
          ${c.snow ? 'gSnow = uCoat.y * smoothstep( 0.42, 0.66, up.y + 0.34 * ( patches - 0.5 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.7, 0.755, 0.83 ) * ( 0.94 + 0.08 * n2( vWorldC.xz * 9.0 ) ), gSnow ); normal = normalize( mix( normal, normalize( vNormal ), gSnow * 0.75 ) );' : ''}
          roughnessFactor = clamp( roughnessFactor, uRough.x, uRough.y ); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${c.dapple ? `{ vec2 q = vWorldC.xz - vWorldC.y * vec2( 0.6, 0.5 ) + 0.09 * vec2( sin( uClock * 0.9 + vWorldC.z ), cos( uClock * 0.7 + vWorldC.x ) );
          float light = smoothstep( 0.46, 0.62, fbm( q * 0.85 ) * 0.62 + n2( q * 3.3 + 5.0 ) * 0.38 ); reflectedLight.directDiffuse *= mix( 1.0, light, uDapple ); reflectedLight.directSpecular *= mix( 1.0, light, uDapple ); }` : ''}`);
  };
  m.customProgramCacheKey = () => `coat-${on}`;
  return m;
};

// ---- 08 Split toning -------------------------------------------------------------------------------
/** Cool shadows and warm lights as one curve per colour channel. Wrap the 3D picture only, never captions or logos. */
export const SplitTone: React.FC<{ amount?: number; children: React.ReactNode }> = ({ amount = 0.5, children }) => {
  const steps = 17, curve = (lift: number, gain: number) => Array.from({ length: steps }, (_, i) => { const x = i / (steps - 1), toned = x * (1 + (gain - 1) * x) + lift * (1 - x) ** 3; return (x + (toned - x) * amount * 2).toFixed(4); }).join(' ');
  return (
    <div style={{ position: 'absolute', inset: 0, filter: 'url(#split-tone)' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }}><filter id="split-tone" colorInterpolationFilters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues={curve(0, 1.04)} /><feFuncG type="table" tableValues={curve(0.004, 1.01)} /><feFuncB type="table" tableValues={curve(0.015, 0.96)} /></feComponentTransfer></filter></svg>
      {children}
    </div>
  );
};
