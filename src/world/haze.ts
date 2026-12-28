import * as THREE from 'three';

/**
 * Air that is thicker near the ground: streets soften with distance while roofs stay clean.
 * It replaces linear fog wherever `streetHaze` is used, and the two never add up. The switch is a negative
 * `fog.near`: then `-near` is the density per metre and `far` the strength of the glow around the sun.
 */
const START = 16, FALLOFF = 0.055, MOST = 0.78;
const vertexPars = THREE.ShaderChunk.fog_pars_vertex, vertex = THREE.ShaderChunk.fog_vertex, fragmentPars = THREE.ShaderChunk.fog_pars_fragment;
if (!vertexPars.includes('vHazeAt')) {
  THREE.ShaderChunk.fog_pars_vertex = vertexPars.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vHazeAt;');
  // The view matrix only turns and moves, so its transpose undoes the turn.
  THREE.ShaderChunk.fog_vertex = vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vHazeAt = mvPosition.xyz * mat3( viewMatrix ) + cameraPosition;');
  THREE.ShaderChunk.fog_pars_fragment = fragmentPars.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vHazeAt;');
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #else
    if ( fogNear < 0.0 ) {
      vec3 ray = vHazeAt - cameraPosition; float away = length( ray );
      float depth = - fogNear * max( 0.0, away - ${START.toFixed(1)} ) * exp( - ${FALLOFF} * max( 0.0, 0.5 * ( cameraPosition.y + vHazeAt.y ) ) );
      float sunward = pow( max( 0.0, dot( ray / max( away, 1e-3 ), vec3( 0.497, 0.65, 0.574 ) ) ), 6.0 ) * fogFar;
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * mix( vec3( 1.0 ), vec3( 1.3, 1.14, 0.88 ), sunward ), clamp( 1.0 - exp( - depth ), 0.0, ${MOST} ) );
    } else gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
  #endif
#endif`;
}
export const streetHaze = (color: string, density: number, sunGlow: number) => new THREE.Fog(color, -density, sunGlow);

/** The same curve in plain numbers, for checks. */
export const hazeAmount = (eye: THREE.Vector3, at: THREE.Vector3, density: number) => Math.min(MOST, Math.max(0, 1 - Math.exp(-density * Math.max(0, eye.distanceTo(at) - START) * Math.exp(-FALLOFF * Math.max(0, 0.5 * (eye.y + at.y))))));

/** How wet every weathered surface is, 0..1. Set by whichever sky or room is on screen. */
export const wetness = { value: 0 };
