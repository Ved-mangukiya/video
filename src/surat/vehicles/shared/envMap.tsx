import React, { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { EnvPreset } from '../types';

interface Strip { color: string; power: number; at: [number, number, number]; size: [number, number] }
interface EnvLook { zenith: string; horizon: string; ground: string; power: [number, number, number]; strips: Strip[]; disc?: { color: string; power: number; at: [number, number, number]; degrees: number } }

const LOOKS: Record<EnvPreset, EnvLook> = {
  'studio-qa': {
    zenith: '#6e7278', horizon: '#6e7278', ground: '#2a2c30', power: [0.55, 0.55, 0.35],
    strips: [{ color: '#fff8ec', power: 6.5, at: [16, 15, 15], size: [15, 6] }, { color: '#d8e6f5', power: 3.8, at: [-20, 9, 5], size: [5, 13] }, { color: '#ffffff', power: 5.2, at: [-7, 17, -18], size: [17, 3.4] }],
  },
  'surat-daylight': {
    zenith: '#5a82ad', horizon: '#e8d5ba', ground: '#423e38', power: [1.2, 1.8, 0.6],
    strips: [{ color: '#b98a5e', power: 0.9, at: [24, 1.5, 0], size: [30, 5] }, { color: '#b98a5e', power: 0.7, at: [-24, 1.5, 0], size: [30, 5] }],
    disc: { color: '#fff2d8', power: 18, at: [-12, 10, 9], degrees: 3.5 },
  },
  'surat-overcast': { zenith: '#a2a8ae', horizon: '#c0c2bf', ground: '#2e3033', power: [1.35, 1.35, 0.7], strips: [] },
  'hospital-bay': {
    zenith: '#a9b4bb', horizon: '#cfd2cc', ground: '#4a4b48', power: [1, 1.1, 0.6],
    strips: [{ color: '#f6f4ee', power: 4.2, at: [0, 14, -4], size: [20, 4] }, { color: '#9aa696', power: 0.8, at: [0, 4, -22], size: [32, 12] }],
  },
  'hospital-bay-wet': {
    zenith: '#2f3d46', horizon: '#6c7c82', ground: '#1d2326', power: [0.9, 1, 0.6],
    strips: [{ color: '#f6d8ae', power: 5, at: [-3, 12, -12], size: [18, 2.6] }, { color: '#d6ecea', power: 3.4, at: [-8, 4, -20], size: [6, 7] }],
  },
  'dusk-amber': {
    zenith: '#27364f', horizon: '#e08c4b', ground: '#2a2622', power: [0.8, 3.2, 0.4],
    strips: [{ color: '#ffd29a', power: 6, at: [6, 16, 3], size: [2.4, 2.4] }, { color: '#ffd29a', power: 6, at: [-8, 16, -7], size: [2.4, 2.4] }],
  },
};

/** The preset as a small light-only scene: gradient dome, soft light panels and an optional sun. */
export const envScene = (preset: EnvPreset): THREE.Scene => {
  const L = LOOKS[preset], s = new THREE.Scene();
  const lit = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { a: { value: lit(L.zenith, L.power[0]) }, b: { value: lit(L.horizon, L.power[1]) }, c: { value: lit(L.ground, L.power[2]) } },
    vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform vec3 a, b, c; varying vec3 v; void main() { float h = normalize( v ).y; gl_FragColor = vec4( h > 0.0 ? mix( b, a, pow( h, 0.55 ) ) : mix( b * 0.55, c, smoothstep( 0.0, -0.12, h ) ), 1.0 ); }',
  })));
  for (const { color, power, at, size } of L.strips) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: lit(color, power), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(...at); m.lookAt(0, 0, 0); s.add(m);
  }
  if (L.disc) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(35 * Math.tan(THREE.MathUtils.degToRad(L.disc.degrees)), 24), new THREE.MeshBasicMaterial({ color: lit(L.disc.color, L.disc.power), toneMapped: false }));
    m.position.set(...L.disc.at).setLength(35); m.lookAt(0, 0, 0); s.add(m);
  }
  return s;
};

/** Sets the reflections before the first frame is drawn. */
export const VehiclesEnvProvider: React.FC<{ preset: EnvPreset; intensity?: number; children?: React.ReactNode }> = ({ preset, intensity = 1, children }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  const target = useMemo(() => {
    const src = envScene(preset), gen = new THREE.PMREMGenerator(gl), rt = gen.fromScene(src, 0.03, 0.1, 60);
    gen.dispose();
    src.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    return rt;
  }, [gl, preset]);
  scene.environment = target.texture; scene.environmentIntensity = intensity;
  useLayoutEffect(() => () => { if (scene.environment === target.texture) scene.environment = null; target.dispose(); }, [scene, target]);
  return <>{children}</>;
};
