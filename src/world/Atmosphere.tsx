import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { streetHaze, wetness } from './haze';

/** One sky drives the backdrop, haze, sun, shadows and image-based reflections, so they always agree. */
export interface SkyLook {
  zenith: string; mid: string; horizon: string; ground: string;
  sun: string; sunDir: [number, number, number]; sunIntensity: number;
  /** 0 clear .. 1 fully overcast. */
  cloud: number; cloudLit: string; cloudShade: string;
  haze: string; hazeNear: number; hazeFar: number;
  /** Per metre; when set, ground-hugging haze replaces the linear fog. */
  density?: number;
  ambient: number; fill: number;
}

export const SKY: Record<'lateAfternoon' | 'morning' | 'monsoon', SkyLook> = {
  lateAfternoon: {
    zenith: '#3f6ea3', mid: '#86a7c4', horizon: '#dfcfb4', ground: '#75695a', sun: '#ffdfb0', sunDir: [13, 17, 15], sunIntensity: 5.2,
    cloud: 0.42, cloudLit: '#fff3dd', cloudShade: '#a9aeb8', haze: '#cdbfa8', hazeNear: 26, hazeFar: 230, ambient: 1.25, fill: 0.4,
  },
  morning: {
    zenith: '#4a7db3', mid: '#97b7d0', horizon: '#ecdcc2', ground: '#7a7060', sun: '#ffe9c6', sunDir: [18, 16, 14], sunIntensity: 4.2,
    cloud: 0.35, cloudLit: '#fffaf0', cloudShade: '#b9c2cc', haze: '#d6d0c2', hazeNear: 24, hazeFar: 220, ambient: 0.9, fill: 0.3,
  },
  monsoon: {
    zenith: '#59636d', mid: '#7d868d', horizon: '#a9adac', ground: '#4c4b47', sun: '#dfe5ea', sunDir: [9, 24, 8], sunIntensity: 0.75,
    cloud: 1, cloudLit: '#aeb4b7', cloudShade: '#59616a', haze: '#949a9b', hazeNear: 8, hazeFar: 120, ambient: 1.6, fill: 0.2,
  },
};

const skyShader = `
  uniform vec3 uZenith, uMid, uHorizon, uGround, uSun, uSunDir, uLit, uShade;
  uniform float uCloud, uTime, uDisc;
  varying vec3 vDir;
  float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i++ ) { s += a * n2( p ); p = mat2( 1.62, 1.18, -1.18, 1.62 ) * p + 3.1; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize( vDir );
    float h = max( d.y, 0.0 );
    vec3 col = mix( uHorizon, uMid, smoothstep( 0.0, 0.22, h ) );
    col = mix( col, uZenith, smoothstep( 0.16, 0.8, h ) );
    float sd = max( dot( d, uSunDir ), 0.0 );
    col += uSun * ( pow( sd, 6.0 ) * 0.16 + pow( sd, 48.0 ) * 0.28 ) * ( 1.0 - 0.85 * uCloud * uCloud );
    if ( d.y > 0.012 ) {
      vec2 p = d.xz / ( d.y + 0.16 ) * 1.15 + vec2( uTime * 0.004, uTime * 0.0016 );
      float m = fbm( p * 1.25 );
      float lit = fbm( p * 1.25 + uSunDir.xz * 0.16 );
      float cover = smoothstep( 0.62 - 0.42 * uCloud, 0.9 - 0.38 * uCloud, m );
      vec3 c = mix( uLit, uShade, clamp( ( lit - m ) * 3.2 + 0.42 + ( m - 0.5 ) * 0.7 * uCloud, 0.0, 1.0 ) );
      c += uSun * pow( sd, 14.0 ) * 0.3 * ( 1.0 - uCloud );
      col = mix( col, c, cover * smoothstep( 0.02, 0.2, d.y ) * 0.92 );
    }
    col += uDisc * uSun * 14.0 * smoothstep( 0.99945, 0.9997, sd ) * ( 1.0 - uCloud );
    col = mix( col, uGround, smoothstep( 0.0, -0.05, d.y ) );
    gl_FragColor = vec4( col, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const skyMaterial = (look: SkyLook, disc: number, toneMapped: boolean) => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, toneMapped,
  uniforms: {
    uZenith: { value: new THREE.Color(look.zenith) }, uMid: { value: new THREE.Color(look.mid) }, uHorizon: { value: new THREE.Color(look.horizon) },
    uGround: { value: new THREE.Color(look.ground) }, uSun: { value: new THREE.Color(look.sun) }, uSunDir: { value: new THREE.Vector3(...look.sunDir).normalize() },
    uLit: { value: new THREE.Color(look.cloudLit) }, uShade: { value: new THREE.Color(look.cloudShade) }, uCloud: { value: look.cloud }, uTime: { value: 0 }, uDisc: { value: disc },
  },
  vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
  fragmentShader: skyShader,
});

const usePmrem = (build: () => THREE.Scene, key: unknown, intensity: number) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  const target = useMemo(() => {
    const gen = new THREE.PMREMGenerator(gl);
    const rt = gen.fromScene(build(), 0, 0.1, 60);
    gen.dispose();
    return rt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, key]);
  scene.environment = target.texture;
  scene.environmentIntensity = intensity;
  // The next look may already be in place when this one is cleaned up.
  useLayoutEffect(() => () => { if (scene.environment === target.texture) scene.environment = null; target.dispose(); }, [scene, target]);
};

/** Backdrop and haze belong to the scene itself; attaching them inside a <group> does nothing. */
export const Backdrop: React.FC<{ color: string; near?: number; far?: number; density?: number; glow?: number }> = ({ color, near, far, density, glow = 0.28 }) => {
  const scene = useThree((s) => s.scene);
  useMemo(() => {
    scene.background = new THREE.Color(color);
    scene.fog = density ? streetHaze(color, density, glow) : near !== undefined && far !== undefined ? new THREE.Fog(color, near, far) : null;
  }, [scene, color, near, far, density, glow]);
  return null;
};

/** Sun whose shadow area follows the view and snaps to whole texels, so shadow edges never swim. */
export const Sun: React.FC<{ dir: [number, number, number]; color: string; intensity: number; range?: number; ahead?: number; softness?: number }> = ({ dir, color, intensity, range = 17, ahead = 12, softness = 2.2 }) => {
  const light = useRef<THREE.DirectionalLight>(null);
  const camera = useThree((s) => s.camera), scene = useThree((s) => s.scene);
  const size = 3072;
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    camera.updateMatrixWorld();
    const f = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const focus = camera.position.clone().setY(0).addScaledVector(f, ahead);
    const d = new THREE.Vector3(...dir).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(d).normalize(), up = d.clone().cross(right);
    const texel = (range * 2) / size;
    const snap = (a: THREE.Vector3) => { const x = focus.dot(a); return Math.round(x / texel) * texel - x; };
    focus.addScaledVector(right, snap(right)).addScaledVector(up, snap(up));
    if (l.target.parent !== scene) scene.add(l.target);
    l.position.copy(focus).addScaledVector(d, 60);
    l.target.position.copy(focus);
    l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }, -2);
  return (
    <directionalLight
      ref={light} color={color} intensity={intensity} castShadow
      shadow-mapSize-width={size} shadow-mapSize-height={size} shadow-radius={softness}
      shadow-camera-near={4} shadow-camera-far={120}
      shadow-camera-left={-range} shadow-camera-right={range} shadow-camera-top={range} shadow-camera-bottom={-range}
      shadow-bias={-0.00012} shadow-normalBias={0.018}
    />
  );
};

/** Just the visible sky, for rooms whose light comes from `Indoors`. */
export const SkyDome: React.FC<{ look: SkyLook; time: number }> = ({ look, time }) => {
  const dome = useMemo(() => {
    // Eyes adjusted to a room see the sky brighter than the walls.
    const m = skyMaterial(look, 0, true);
    for (const k of ['uZenith', 'uMid', 'uHorizon', 'uLit', 'uShade']) (m.uniforms[k].value as THREE.Color).multiplyScalar(1.55);
    return m;
  }, [look]);
  dome.uniforms.uTime.value = time;
  return <mesh material={dome} renderOrder={-100} frustumCulled={false}><sphereGeometry args={[10, 48, 32]} /></mesh>;
};

export const Outdoors: React.FC<{ look: SkyLook; time: number; range?: number; ahead?: number; /** 0 dry .. 1 soaked. */ wet?: number }> = ({ look, time, range, ahead, wet = 0 }) => {
  wetness.value = wet;
  const dome = useMemo(() => skyMaterial(look, 1, true), [look]);
  dome.uniforms.uTime.value = time;
  usePmrem(() => {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), skyMaterial(look, 0, false)));
    return s;
  }, look, look.ambient);
  return (
    <group name="Outdoors">
      <Backdrop color={look.haze} near={look.hazeNear} far={look.hazeFar} density={look.density} glow={0.28 * (1 - look.cloud * look.cloud)} />
      <mesh material={dome} renderOrder={-100} frustumCulled={false}><sphereGeometry args={[10, 48, 32]} /></mesh>
      <Sun dir={look.sunDir} color={look.sun} intensity={look.sunIntensity} range={range} ahead={ahead} />
      <directionalLight position={[-look.sunDir[0], 8, -look.sunDir[2]]} intensity={look.fill} color={look.mid} />
    </group>
  );
};

export interface RoomLook { wall: string; ceiling: string; floor: string; window: string; windowPower: number; lamp?: number; windowSide?: [number, number, number]; ambient: number }

const roomScene = (look: RoomLook) => {
  const s = new THREE.Scene();
  const mat = (c: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false });
  s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), [mat(look.wall, 0.6), mat(look.wall, 0.6), mat(look.ceiling, 0.75), mat(look.floor, 0.42), mat(look.wall, 0.55), mat(look.wall, 0.5)]));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), mat(look.window, look.windowPower));
  win.position.copy(new THREE.Vector3(...(look.windowSide ?? [1, 0.1, 0.2])).normalize().multiplyScalar(4.6)); win.lookAt(0, 0, 0);
  s.add(win);
  if (look.lamp) for (const x of [-1.6, 1.6]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), mat('#fff6e6', look.lamp)); l.position.set(x, 2.4, 0); l.rotation.x = Math.PI / 2; s.add(l); }
  return s;
};

/** A roofed space inside an outdoor scene: everything within gets room bounce light instead of open sky. */
export const RoomInside: React.FC<{ look: RoomLook; children: React.ReactNode }> = ({ look, children }) => {
  const gl = useThree((s) => s.gl);
  const group = useRef<THREE.Group>(null);
  const key = JSON.stringify(look);
  const target = useMemo(() => { const gen = new THREE.PMREMGenerator(gl); const rt = gen.fromScene(roomScene(look), 0, 0.1, 60); gen.dispose(); return rt; }, [gl, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const touched = useMemo(() => new Set<THREE.MeshStandardMaterial>(), []);
  // Materials are shared between scenes, so hand them back clean when this room goes away.
  useLayoutEffect(() => () => { for (const m of touched) { m.envMap = null; m.needsUpdate = true; } touched.clear(); target.dispose(); }, [target, touched]);
  useFrame(() => group.current?.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x instanceof THREE.MeshStandardMaterial && x.envMap !== target.texture) { x.envMap = target.texture; x.envMapIntensity = look.ambient; x.needsUpdate = true; touched.add(x); }
  }), -3);
  return <group ref={group}>{children}</group>;
};

/** Soft bounce light for interiors: coloured walls, a bright window and optional ceiling lamps. */
export const Indoors: React.FC<{ look: RoomLook; backdrop?: string }> = ({ look, backdrop = '#cfd8de' }) => {
  wetness.value = 0;
  usePmrem(() => roomScene(look), JSON.stringify(look), look.ambient);
  return <Backdrop color={backdrop} />;
};
