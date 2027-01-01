import * as THREE from 'three';

/**
 * Makes the material of a ready-made model behave like the real thing up close. The pictures on these models are soft,
 * so the fine grain that a lens would see (pores, threads, tiny scratches) is added in the shader, in true millimetres.
 * It fades out where it would be smaller than a pixel, so it never flickers.
 */
export type Surface = 'skin' | 'person' | 'thing' | 'hair';
const GRAIN = /* glsl */ `
varying vec3 vGrain;
float grainHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float grainAt( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( grainHash( i ), grainHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 0 ) ), grainHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( grainHash( i + vec3( 0, 0, 1 ) ), grainHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 1 ) ), grainHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
// How much of a grain of this size (metres) can still be seen from here.
float grainSeen( float size ) { return 1.0 - smoothstep( 0.25, 0.9, length( fwidth( vGrain ) ) / size ); }
vec3 grainBend( vec3 n, float size, float depth ) {
  float seen = grainSeen( size ); if ( seen <= 0.0 ) return n;
  vec3 q = vGrain / size; float h = grainAt( q ); vec3 s = vec3( dFdx( h ), dFdy( h ), 0.0 ), px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
  vec3 r1 = cross( py, n ), r2 = cross( n, px ); float det = dot( px, r1 );
  return normalize( abs( det ) * n - sign( det ) * ( s.x * r1 + s.y * r2 ) * depth * seen );
}
// Brown to pink, whatever its brightness: bare skin on a model that has one picture for everything.
float skinLike( vec3 c ) { float hi = max( c.r, max( c.g, c.b ) ), lo = min( c.r, min( c.g, c.b ) ), sat = ( hi - lo ) / max( hi, 1e-4 ), hue = ( c.g - c.b ) / max( hi - lo, 1e-4 );
  return step( c.g, c.r ) * step( c.b, c.g ) * smoothstep( 0.22, 0.34, sat ) * ( 1.0 - smoothstep( 0.74, 0.86, sat ) ) * smoothstep( 0.18, 0.3, hue ) * ( 1.0 - smoothstep( 0.62, 0.78, hue ) ) * smoothstep( 0.03, 0.1, hi ); }
float skinPart = 0.0;
`;
/** `unit` is the length of one unit of the model in metres. `gloss` is a picture that is bright where the surface shines. */
export const realMaterial = (from: THREE.MeshStandardMaterial, surface: Surface, { unit = 1, gloss }: { unit?: number; gloss?: THREE.Texture } = {}): THREE.MeshPhysicalMaterial => {
  const m = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(m, from); m.defines = { STANDARD: '', PHYSICAL: '' };
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, gloss]) if (t) { t.anisotropy = surface === 'thing' ? 4 : 16; t.needsUpdate = true; }
  if (gloss) m.roughnessMap = gloss;
  const human = surface === 'skin' || surface === 'person';
  if (human || surface === 'hair') { m.metalness = 0; m.metalnessMap = null; }
  if (surface === 'hair') { m.alphaToCoverage = true; m.alphaTest = 0.22; m.roughness = 0.5; m.side = THREE.DoubleSide; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uUnit = { value: unit };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain; uniform float uUnit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGrain = position * uUnit;');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${GRAIN}`)
      // People: a little sharper than the card would choose. Things keep the usual choice, or fine checks on cloth make rings.
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', human ? 'texture2D( map, vMapUv, -0.5 )' : 'texture2D( map, vMapUv )') + (surface === 'skin' ? '\n skinPart = 1.0;' : surface === 'person' ? '\n skinPart = skinLike( diffuseColor.rgb );' : ''));
    if (gloss) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.82, 0.34, smoothstep( 0.02, 0.6, texture2D( roughnessMap, vRoughnessMapUv ).g ) );');
    f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${human ? `normal = grainBend( normal, 0.0011, 0.00022 * skinPart ); normal = grainBend( normal, 0.0006, 0.00016 * ( 1.0 - skinPart ) ); normal = grainBend( normal, 0.004, 0.00035 * ( 1.0 - skinPart ) );
      roughnessFactor = mix( clamp( roughnessFactor, 0.62, 1.0 ), ${gloss ? 'roughnessFactor' : '0.52'}, skinPart ) + ( grainAt( vGrain / 0.0016 ) - 0.5 ) * 0.14 * grainSeen( 0.0016 );`
    : surface === 'thing' ? `normal = grainBend( normal, 0.0009, 0.00009 ); roughnessFactor = clamp( roughnessFactor + ( grainAt( vGrain / 0.018 ) - 0.5 ) * 0.06 + ( grainAt( vGrain / 0.0025 ) - 0.5 ) * 0.1 * grainSeen( 0.0025 ), 0.06, 1.0 );` : ''}`);
    // Light goes a little way into skin and comes out red, so its shadow edge is soft and warm. Cloth has a fine bright edge.
    if (human) f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 into = vec3( 0.34, 0.13, 0.07 ) * skinPart;
      vec3 irradiance = saturate( ( dot( geometryNormal, directLight.direction ) + into ) / ( 1.0 + into ) ) * directLight.color;`))
      .replace('#include <opaque_fragment>', `{ float edge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 ); outgoingLight += reflectedLight.indirectDiffuse * edge * mix( 0.35, 0.12, skinPart ); }\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `real-${surface}-${gloss ? 1 : 0}`;
  return m;
};

/** Clear glass: the files carry it as a plain dark picture without any see-through part. */
export const clearGlass = () => new THREE.MeshPhysicalMaterial({ name: 'Glass', color: '#ffffff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 2.2 });
/** A flame gives light and throws no shadow. */
export const flame = (from: THREE.MeshStandardMaterial) => new THREE.MeshBasicMaterial({ name: 'Flame', map: from.map, color: new THREE.Color(3, 2.2, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
