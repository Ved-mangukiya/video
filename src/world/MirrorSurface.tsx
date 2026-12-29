import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export interface MirrorLook {
  /** Reflectance looking straight down (water 0.02, polished stone 0.05). */
  f0: number;
  strength: number;
  /** Mip blur of the general surface and of standing water. */
  blur: number;
  /** 0 disables puddles; 1 is a soaked monsoon street. */
  puddles?: number;
  rain?: number;
  /** Rain collects where the ground is low (gutters, potholes) instead of anywhere. */
  pools?: boolean;
  /** Matt parts of the material (tile joints, scuffs) stop mirroring. */
  joints?: boolean;
}

/**
 * Flat surface with a true planar reflection of the whole scene (people, vehicles, sky),
 * blurred by roughness and strengthened at grazing angles. Puddles, wet film and rain
 * ripples are generated in world metres from `time`, so every worker agrees.
 */
export const MirrorSurface: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  height: number;
  look: MirrorLook;
  time: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  resolution?: number;
}> = ({ geometry, material, height, look, time, position = [0, 0, 0], rotation = [0, 0, 0], resolution = 1024 }) => {
  const mesh = useRef<THREE.Mesh>(null);
  const { gl, scene, camera, size } = useThree();
  const target = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    const t = new THREE.WebGLRenderTarget(Math.round(resolution * Math.min(1.8, Math.max(0.6, aspect))), resolution, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
    return t;
  }, [resolution, size.width, size.height]);
  const eye = useMemo(() => new THREE.PerspectiveCamera(), []);
  const uniforms = useMemo(() => ({
    uMirror: { value: target.texture }, uMirrorMat: { value: new THREE.Matrix4() }, uTimeM: { value: 0 },
    uMirrorA: { value: new THREE.Vector4() }, uMirrorB: { value: new THREE.Vector4() },
  }), [target]);
  uniforms.uTimeM.value = time;
  uniforms.uMirrorA.value.set(look.f0, look.strength, look.blur, look.puddles ?? 0);
  uniforms.uMirrorB.value.set(look.rain ?? 0, height, look.pools ? 1 : 0, look.joints ? 1 : 0);

  const patched = useMemo(() => {
    const m = material.clone();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n uniform mat4 uMirrorMat; varying vec4 vMirror; varying vec3 vWorldM;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vWorldM = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vMirror = uMirrorMat * vec4( vWorldM, 1.0 );');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uMirror; uniform vec4 uMirrorA; uniform vec4 uMirrorB; uniform float uTimeM; varying vec4 vMirror; varying vec3 vWorldM;
          float mh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
          float mn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
            return mix( mix( mh( i ), mh( i + vec2( 1, 0 ) ), f.x ), mix( mh( i + vec2( 0, 1 ) ), mh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
          vec2 ripple( vec2 p, float scale, float seed ) {
            vec2 sum = vec2( 0.0 ); vec2 q = p * scale; vec2 c = floor( q );
            for ( int i = -1; i <= 1; i++ ) for ( int j = -1; j <= 1; j++ ) {
              vec2 cell = c + vec2( float( i ), float( j ) );
              float t = uTimeM * 1.15 + mh( cell + seed ) * 7.0; float k = floor( t ); float f = t - k;
              vec2 at = cell + 0.15 + 0.7 * vec2( mh( cell + k * 1.7 + seed ), mh( cell - k * 2.3 + seed * 3.0 ) );
              vec2 d = q - at; float r = length( d ) + 1e-4; float w = r - f * 1.05;
              sum += d / r * sin( w * 34.0 ) * exp( - w * w * 70.0 ) * ( 1.0 - f ) * ( 1.0 - f ); }
            return sum; }
          float gWater = 0.0; float gFilm = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if ( uMirrorA.w > 0.0 ) {
            float gutter = smoothstep( 1.8, 4.5, abs( vWorldM.x ) ) * 0.16;
            float n = mn( vWorldM.xz * vec2( 0.55, 0.3 ) ) * 0.62 + mn( vWorldM.xz * vec2( 1.6, 0.9 ) + 7.0 ) * 0.28 + mn( vWorldM.xz * 6.0 ) * 0.1;
            gWater = smoothstep( 0.6, 0.665, n + gutter + 0.1 * ( uMirrorA.w - 0.5 ) );
            if ( uMirrorB.z > 0.5 ) { // Depth of standing water over the real ground, feathered at its edge.
              float level = 0.003 + 0.05 * smoothstep( 0.2, 0.85, mn( vWorldM.xz * vec2( 0.62, 0.3 ) + 3.0 ) ) + 0.007 * mn( vWorldM.xz * 3.1 );
              gWater = smoothstep( 0.0, 0.0055, level * ( 0.55 + 0.6 * uMirrorA.w ) - vWorldM.y );
            }
            gFilm = uMirrorA.w * ( 0.55 + 0.45 * smoothstep( 0.35, 0.62, n + gutter ) );
            diffuseColor.rgb *= mix( 1.0, 0.42, gFilm ); diffuseColor.rgb *= mix( 1.0, 0.55, gWater );
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          if ( uMirrorA.w > 0.0 ) { // Dry tarmac 0.85-0.94, damp rim 0.18-0.34, middle of a puddle 0.04-0.12.
            float grain = mn( vWorldM.xz * 9.0 ), dry = clamp( roughnessFactor, 0.85, 0.94 );
            roughnessFactor = mix( dry, 0.18 + 0.16 * grain, smoothstep( 0.05, 0.75, gFilm ) ); roughnessFactor = mix( roughnessFactor, 0.04 + 0.08 * mn( vWorldM.xz * 1.3 + 5.0 ), gWater );
          }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize( mix( normal, normalize( vNormal ), gWater * 0.97 ) );`)
        .replace('#include <opaque_fragment>', `
          { vec3 V = normalize( cameraPosition - vWorldM );
            vec2 wob = vec2( 0.0 );
            if ( uMirrorB.x > 0.0 ) wob += smoothstep( 26.0, 7.0, distance( cameraPosition, vWorldM ) ) * ( ripple( vWorldM.xz, 3.1, 1.0 ) + 0.7 * ripple( vWorldM.xz, 4.7, 9.0 ) ) * uMirrorB.x * mix( 0.12, 1.0, gWater );
            if ( gWater > 0.0 ) { // A breath of wind: three sizes of ripple that die away before they are smaller than a pixel.
              float calm = smoothstep( 24.0, 5.0, distance( cameraPosition, vWorldM ) ); vec2 p = vWorldM.xz;
              wob += gWater * calm * 0.16 * ( vec2( sin( p.x * 5.1 + p.y * 2.3 + uTimeM * 1.3 ), cos( p.y * 4.7 - p.x * 1.9 + uTimeM * 1.1 ) )
                + 0.6 * vec2( mn( p * 11.0 + uTimeM * vec2( 0.7, 0.4 ) ) - 0.5, mn( p * 11.0 + 31.0 - uTimeM * vec2( 0.5, 0.6 ) ) - 0.5 )
                + 0.5 * calm * vec2( mn( p * 27.0 + uTimeM * vec2( 1.3, 0.8 ) ) - 0.5, mn( p * 27.0 + 17.0 + uTimeM * vec2( -0.9, 1.2 ) ) - 0.5 ) );
            }
            vec3 worldN = inverseTransformDirection( normal, viewMatrix );
            vec2 bumpy = worldN.xz * ( 1.0 - gWater );
            float ndv = clamp( V.y, 0.0, 1.0 );
            float fres = uMirrorA.x + ( 1.0 - uMirrorA.x ) * pow( 1.0 - ndv, 5.0 );
            float power = uMirrorA.w > 0.0 ? mix( 0.72 * gFilm, 1.0, gWater ) : 1.0 - uMirrorB.w * smoothstep( 0.26, 0.6, roughnessFactor );
            float blur = mix( uMirrorA.z + uMirrorB.w * 5.0 * max( 0.0, roughnessFactor - 0.18 ), 0.6, gWater );
            vec2 uv = vMirror.xy / vMirror.w + wob * 0.011 + bumpy * 0.05;
            vec3 refl = textureLod( uMirror, uv, blur ).rgb * 0.4
              + ( textureLod( uMirror, uv + vec2( 0.0, 0.004 ) * blur, blur ).rgb + textureLod( uMirror, uv - vec2( 0.0, 0.004 ) * blur, blur ).rgb ) * 0.3;
            outgoingLight = mix( outgoingLight, refl, clamp( fres * uMirrorA.y * power, 0.0, 0.97 ) );
            outgoingLight += vec3( 0.5 ) * smoothstep( 0.55, 1.1, length( wob ) ) * gWater * 0.12; }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'mirror-surface';
    return m;
  }, [material, uniforms]);

  useLayoutEffect(() => () => { target.dispose(); patched.dispose(); }, [target, patched]);

  useFrame(() => {
    const m = mesh.current;
    const cam = camera as THREE.PerspectiveCamera;
    if (!m || !cam.isPerspectiveCamera) return;
    cam.updateMatrixWorld();
    const at = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (at.y <= height) return;
    const flip = (v: THREE.Vector3) => v.setY(2 * height - v.y);
    const look3 = cam.getWorldDirection(new THREE.Vector3()).add(at);
    eye.position.copy(flip(at.clone()));
    eye.up.set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).setY(-1 * new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).y);
    eye.lookAt(flip(look3));
    eye.far = cam.far; eye.near = cam.near;
    eye.updateMatrixWorld();
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.projectionMatrix.copy(cam.projectionMatrix);
    uniforms.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Oblique near plane: nothing below the surface may leak into the reflection.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(height + 0.004)).applyMatrix4(eye.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = eye.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    m.visible = false;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, eye);
    gl.setRenderTarget(before);
    m.visible = true;
  }, -1);

  return <mesh ref={mesh} geometry={geometry} material={patched} position={position} rotation={rotation} receiveShadow />;
};
