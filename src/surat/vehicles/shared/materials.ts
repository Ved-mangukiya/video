import * as THREE from 'three';
import { scanMaps, type ScanName } from '../../../world/scans';
import { dial, rotorFace, treadHeight } from './textures';

export type MatKey =
  | 'shell' | 'shellGlass' | 'shellLens' | 'shellTail' | 'paint' | 'accent' | 'canvas' | 'vinyl' | 'vinylLight' | 'rubber' | 'tyre' | 'chrome' | 'alu' | 'cast' | 'steel' | 'rim' | 'alloy' | 'chassis' | 'abs' | 'absGrey' | 'grip' | 'mat'
  | 'hard' | 'coat' | 'lamps' | 'mirror' | 'reflector' | 'lens' | 'red' | 'amberL' | 'amberR' | 'reverse' | 'bulb' | 'glass' | 'privacy' | 'pvc' | 'soot' | 'heat' | 'rotor' | 'liner' | 'dial' | 'dark' | 'chain' | 'tread' | 'hazard' | 'headliner' | 'worn'
  | 'piano' | 'white' | 'screen' | 'sage' | 'silver' | 'yellow' | 'signal' | 'slate' | 'cobalt' | 'beaconR' | 'beaconB' | 'beaconA' | 'shellTrim';

export interface PaletteOptions {
  body: string; accent: string;
  /** Extra finish on the body colour. */
  flake?: number;
  coat?: number; coatRough?: number;
  dust: number; wet: number;
  /** GLSL that shapes the body: may set openings in metres, negative inside
   *  (g window, h front lamp, t tail lamp) and trimK, accentK, seamK (0..1). */
  zones?: string;
  /** Cabin lining is dark below this height. */
  belt?: number;
  dial?: 'rickshaw' | 'scooter' | 'bike' | 'sedan' | 'ambulance';
  /** Wheel-arch centres [z, y, radius] that throw mud backwards. */
  spray?: Array<[number, number, number]>;
  levels: { head: number; tail: number; left: number; right: number; reverse: number; red?: number; blue?: number; amber?: number };
}

const HEAD = `
  varying vec3 vPart; varying vec3 vPartN; varying vec2 vMark; varying vec2 vRing; varying float vGroundY; varying vec4 vSurf;
  float g = 9.0, h = 9.0, t = 9.0, trimK = 0.0, accentK = 0.0, seamK = 0.0, frostK = 0.0;
  float vh( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  float vn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( vh( i ), vh( i + vec3( 1, 0, 0 ) ), f.x ), mix( vh( i + vec3( 0, 1, 0 ) ), vh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( vh( i + vec3( 0, 0, 1 ) ), vh( i + vec3( 1, 0, 1 ) ), f.x ), mix( vh( i + vec3( 0, 1, 1 ) ), vh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
  float fill( float d ) { return clamp( 0.5 - d / max( fwidth( d ), 1e-5 ), 0.0, 1.0 ); }
  float line( float d, float w ) { float a = max( fwidth( d ), 1e-5 ); return clamp( ( w - abs( d ) ) / a + 0.5, 0.0, 1.0 ) * min( 1.0, w * 2.0 / a + 0.35 ); }
  float rmax( float a, float b, float r ) { return min( max( a, b ), -r ) + length( max( vec2( a, b ) + r, 0.0 ) ); }
  float slab( vec2 p, vec2 c, vec2 h, float r ) { vec2 q = abs( p - c ) - h + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }`;
const VERT = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\n attribute vec2 mark; attribute vec4 surf; varying vec4 vSurf; varying vec3 vPart; varying vec3 vPartN; varying vec2 vMark; varying vec2 vRing; varying float vGroundY;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurf = surf; vPart = position; vPartN = normal; vMark = mark; vRing = uv; vGroundY = ( modelMatrix * vec4( position, 1.0 ) ).y;');
};
const zonesBlock = (z = '') => `{ vec3 p = vPart; vec3 n = normalize( vPartN ); float ax = abs( p.x ), side = abs( n.x ), ring = vRing.x; ${z} }`;

interface SkinOptions { dust: number; wet: number; zones?: string; spray?: Array<[number, number, number]>; accent?: string; cut?: 'body' | 'g' | 'h' | 't'; dirt?: number; packed?: 'hard' | 'coat' | 'lamps'; glow?: number[] }
/** Road dust rising from the ground, rain film, mud thrown behind the wheels, and the body's own shut lines, trim and windows. */
export const skin = <M extends THREE.MeshStandardMaterial>(m: M, o: SkinOptions): M => {
  const { dust, wet, zones = '', spray = [], accent = '#ffffff', cut, dirt = 1, packed, glow } = o;
  if (cut === 'body') m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAccent = { value: new THREE.Color(accent) };
    s.uniforms.uSilt = { value: new THREE.Color('#8d7960') };
    if (glow) s.uniforms.uGlow = { value: glow };
    s.uniforms.uSky = { value: new THREE.Vector2(dust * dirt, wet) };
    VERT(s);
    const mud = spray.map(([z, y, r]) => `{ vec2 q = vPart.zy - vec2( ${z.toFixed(3)}, ${y.toFixed(3)} ); float d = length( q ); mud = max( mud, smoothstep( 0.05, -0.12, q.x ) * smoothstep( ${(r + 0.34).toFixed(3)}, ${(r + 0.01).toFixed(3)}, d ) * ( 0.25 + 0.75 * smoothstep( 0.42, 0.7, vn( vPart * vec3( 70.0, 90.0, 55.0 ) ) * 0.6 + vn( vPart * 230.0 ) * 0.4 ) ) ); }`).join('\n');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n uniform vec3 uAccent, uSilt; uniform vec2 uSky; ${glow ? 'uniform float uGlow[ 8 ];' : ''} float grime = 0.0;\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${zonesBlock(packed === 'coat' ? 'accentK = vSurf.x;' : zones)}
        diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, accentK );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.014, 0.0145, 0.0155 ), trimK );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.006 ), seamK );
        ${cut === 'body' ? 'seamK = max( seamK, fill( min( h, t ) - 0.004 ) );' : ''}
        ${cut === 'body' || cut === 'g' ? `if ( g < 0.02 ) { diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), fill( g - 0.016 ) ); trimK = max( trimK, fill( g - 0.016 ) ); }` : ''}
        { float nz = vn( vPart * 9.0 ) * 0.6 + vn( vPart * 31.0 ) * 0.4, mud = 0.0;
          ${mud}
          float low = smoothstep( 0.72, 0.03, vGroundY );
          float up = smoothstep( 0.55, 1.0, inverseTransformDirection( normalize( vNormal ), viewMatrix ).y );
          grime = clamp( ( low * low * ( 0.35 + 1.1 * nz ) + mud * 0.9 + up * ( 0.1 + 0.2 * nz ) ) * uSky.x * ${packed === 'hard' ? 'vSurf.z *' : ''} ( 1.0 - 0.6 * uSky.y ), 0.0, 0.92 );
          diffuseColor.rgb = mix( diffuseColor.rgb, uSilt * ( 0.75 + 0.4 * nz ), grime );
          diffuseColor.rgb *= 1.0 - uSky.y * 0.22 * ( low + 0.25 ); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${packed === 'hard' ? 'roughnessFactor = vSurf.x;' : ''}
        roughnessFactor = mix( mix( roughnessFactor, 0.62, max( trimK, seamK ) ), 0.92, grime );
        roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.12 + 0.3 * vn( vPart * 160.0 ) ), uSky.y * 0.75 );`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n ${packed === 'hard' ? 'metalnessFactor = vSurf.y;' : ''} metalnessFactor *= ( 1.0 - max( trimK, seamK ) ) * ( 1.0 - grime );`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= ( 1.0 - max( trimK, seamK ) ) * ( 1.0 - grime );
        #endif`);
    if (cut === 'body') s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a = 1.0 - fill( min( g, min( h, t ) ) );\n if ( diffuseColor.a < 0.02 ) discard;\n#include <alphatest_fragment>');
    if (cut && cut !== 'body') s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `${cut === 'g' ? `diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.34, 0.4, 0.41 ), frostK ); diffuseColor.a = mix( diffuseColor.a, 0.8, frostK );
      { float frit = fill( - g - 0.016 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.006 ), frit ); diffuseColor.a = mix( diffuseColor.a, 0.98, frit ); }` : ''}
      if ( ${cut} > ${cut === 'g' ? '0.006' : '0.001'} ) discard;\n#include <alphatest_fragment>`);
    // Crevices and dull rubber see less of the sky than bright trim does.
    if (packed === 'hard') s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= min( vSurf.w, 1.0 ); reflectedLight.indirectSpecular *= vSurf.w;');
    if (packed === 'lamps') s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { int c = int( vSurf.x + 0.5 ); vec3 e = c == 0 ? vec3( 1.0, 0.022, 0.012 ) : c == 3 ? vec3( 0.86, 0.87, 0.89 ) : c == 4 ? vec3( 1.0, 0.76, 0.39 ) : c == 5 ? vec3( 1.0, 0.018, 0.014 ) : c == 6 ? vec3( 0.02, 0.2, 1.0 ) : vec3( 1.0, 0.26, 0.008 );
        float k = c == 0 ? uGlow[ 0 ] : c == 1 ? uGlow[ 1 ] : c == 2 ? uGlow[ 2 ] : c == 3 ? uGlow[ 3 ] : c == 4 ? uGlow[ 4 ] : c == 5 ? uGlow[ 5 ] : c == 6 ? uGlow[ 6 ] : uGlow[ 7 ];
        // Moulded prism ribs inside the cover.
        diffuseColor.rgb *= 0.72 + 0.4 * abs( sin( vPart.y * 520.0 ) * sin( ( vPart.x + vPart.z ) * 520.0 ) );
        totalEmissiveRadiance += e * k; }`);
    if (m.transparent) glint(s);
  };
  m.customProgramCacheKey = () => `veh-${packed ?? ''}-${cut ?? ''}-${m.transparent}-${zones}-${JSON.stringify(spray)}`;
  return m;
};
/** Transparent glass still shows full-strength reflections. */
const glint = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    { vec3 sp = totalSpecular;
      #ifdef USE_CLEARCOAT
        sp += clearcoatSpecularDirect + clearcoatSpecularIndirect;
      #endif
      float a = clamp( diffuseColor.a + dot( sp, vec3( 0.3, 0.5, 0.2 ) ), 0.0, 1.0 );
      outgoingLight = ( totalDiffuse * diffuseColor.a + totalEmissiveRadiance + sp ) / max( a, 0.02 ); diffuseColor.a = a; }
    #include <opaque_fragment>`);
};
/** Shadow pass with the same window openings, so sunlight reaches the seats. */
export const cutDepth = (zones: string): THREE.MeshDepthMaterial => {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 mark; varying vec4 vSurf; varying vec3 vPart; varying vec3 vPartN; varying vec2 vMark; varying vec2 vRing; varying float vGroundY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurf = vec4( 0.0 ); vPart = position; vPartN = normal; vMark = mark; vRing = uv; vGroundY = 0.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <map_fragment>', `${zonesBlock(zones)}\n if ( min( g, min( h, t ) ) < 0.0 ) discard;\n#include <map_fragment>`);
  };
  m.customProgramCacheKey = () => `veh-depth-${zones}`;
  return m;
};

/** Woven or grained surface projected from three sides, so merged parts need no texture layout. */
const wrapScan = <M extends THREE.MeshStandardMaterial>(m: M, scan: ScanName, metres: number, bump: number, colour: string): M => {
  const c = new THREE.Color(colour).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const maps = scanMaps(scan, [1, 1], [c.r, c.g, c.b], { hue: 0.15, contrast: 0.9 });
  if (!maps) return m;
  m.color.set('#ffffff');
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    Object.assign(s.uniforms, { uScan: { value: maps.map }, uScanN: { value: maps.normalMap } });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n uniform sampler2D uScan, uScanN; vec3 scanBump;')
      .replace('#include <color_fragment>', `
        { vec3 q = vPart * ${(1 / metres).toFixed(3)}, w = pow( abs( normalize( vPartN ) ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
          diffuseColor.rgb *= texture2D( uScan, q.zy ).rgb * w.x + texture2D( uScan, q.xz ).rgb * w.y + texture2D( uScan, q.xy ).rgb * w.z;
          vec2 a = texture2D( uScanN, q.zy ).xy * 2.0 - 1.0, b = texture2D( uScanN, q.xz ).xy * 2.0 - 1.0, d = texture2D( uScanN, q.xy ).xy * 2.0 - 1.0;
          scanBump = vec3( 0.0, a.y, a.x ) * w.x + vec3( b.x, 0.0, b.y ) * w.y + vec3( d.x, d.y, 0.0 ) * w.z; }
        #include <color_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal = normalize( normal + mat3( viewMatrix ) * scanBump * ${bump.toFixed(2)} );`);
  };
  m.customProgramCacheKey = () => `${key}-${scan}-${metres}-${bump}`;
  return m;
};

/** Plain hard parts share one draw call: colour, roughness, metalness, dirt and sky access per vertex. */
export const HARD: Partial<Record<MatKey, [string, number, number, number, number]>> = {
  rubber: ['#1f2021', 0.86, 0, 1, 0.5], grip: ['#1b1c1e', 0.8, 0, 0.3, 0.5], mat: ['#26272a', 0.9, 0, 1.4, 0.5], chrome: ['#e2e4e6', 0.1, 1, 0.7, 1.25], alu: ['#bfc5ca', 0.3, 0.94, 1, 1],
  cast: ['#989c9f', 0.52, 0.86, 1.3, 0.85], steel: ['#8c9195', 0.34, 0.9, 1, 1], rim: ['#969ca2', 0.44, 0.62, 1.4, 1], alloy: ['#c3c7ca', 0.22, 0.95, 1.1, 1.1], chassis: ['#25272a', 0.64, 0.35, 1.4, 0.7],
  abs: ['#212326', 0.7, 0, 0.8, 0.8], absGrey: ['#5c5f61', 0.72, 0, 0.8, 0.8], dark: ['#0c0d0e', 0.95, 0, 0, 0.2], mirror: ['#dce2e6', 0.03, 1, 0.1, 1.45], reflector: ['#eceff2', 0.1, 1, 0, 1.2],
  heat: ['#7a6554', 0.5, 0.78, 1, 0.9], soot: ['#181716', 0.95, 0, 0, 0.4], chain: ['#2c2926', 0.45, 0.82, 0.6, 0.8], tread: ['#aeb4b8', 0.36, 0.92, 1, 1], liner: ['#181a1c', 0.9, 0, 1.2, 0.35],
  piano: ['#141516', 0.14, 0, 0.5, 1.2], white: ['#dcdad2', 0.45, 0, 0.6, 1], screen: ['#0b1013', 0.08, 0, 0, 1.1], sage: ['#9fab9c', 0.8, 0, 0, 0.8], silver: ['#cfd3d6', 0.18, 0.96, 0.4, 1.15], yellow: ['#d6a51f', 0.45, 0, 0.8, 1], signal: ['#b23428', 0.45, 0, 0.8, 1], cobalt: ['#1f5aa6', 0.35, 0, 0.8, 1.1], slate: ['#2f5980', 0.36, 0.05, 0.8, 1.1], worn: ['#5e6266', 0.4, 0.7, 0.5, 1],
};
export const LAMPS: Partial<Record<MatKey, [string, number]>> = { red: ['#9a1618', 0], amberL: ['#c86e10', 1], amberR: ['#c86e10', 2], reverse: ['#dfe2e2', 3], bulb: ['#fff6e2', 4], beaconR: ['#a83232', 5], beaconB: ['#21579a', 6], beaconA: ['#c86e10', 7] };

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const phy = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);

/** Values follow physicallybased.info and the optical table in prompts/02_vehicles.txt section 8.1. */
export const makeMaterial = (key: MatKey, o: PaletteOptions): THREE.Material => {
  const dirt = { dust: o.dust, wet: o.wet };
  switch (key) {
    case 'shell': {
      const m = phy({ color: o.body, roughness: o.flake ? 0.3 : 0.34, metalness: o.flake ?? 0.06, ior: 1.5, clearcoat: o.coat ?? 1, clearcoatRoughness: o.coatRough ?? 0.08, envMapIntensity: 1.12 });
      return skin(m, { ...dirt, zones: o.zones, accent: o.accent, spray: o.spray, cut: 'body' });
    }
    case 'shellLens': return skin(phy({ color: '#eceef0', roughness: 0.05, ior: 1.59, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 1.1, emissive: '#ffe2a8', emissiveIntensity: o.levels.head * 0.06 }), { ...dirt, dirt: 0.3, zones: o.zones, cut: 'h' });
    case 'shellTail': return skin(phy({ color: '#8f1416', roughness: 0.1, ior: 1.49, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.72, emissive: '#ff2820', emissiveIntensity: o.levels.tail * 0.7 }), { ...dirt, dirt: 0.4, zones: o.zones, cut: 't' });
    case 'shellTrim': {
      const m = skin(std({ color: '#a7a49c', roughness: 0.93, envMapIntensity: 0.6 }), { dust: 0, wet: 0, zones: `${o.zones} accentK = 0.0; seamK = 0.0; trimK = 0.0; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03, 0.031, 0.033 ), step( p.y, ${(o.belt ?? 0.95).toFixed(2)} ) );`, cut: 'body' });
      return m;
    }
    case 'shellGlass':
    case 'glass': return skin(phy({ color: '#1c2a2b', roughness: 0.04, ior: 1.52, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.3 }), { ...dirt, dirt: 0.5, zones: key === 'glass' ? '' : o.zones, cut: key === 'glass' ? undefined : 'g' });
    case 'privacy': return skin(phy({ color: '#8fa0a3', roughness: 0.07, ior: 1.52, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.74, depthWrite: false }), { ...dirt, dirt: 0.5 });
    case 'pvc': return skin(phy({ color: '#b8c0c2', roughness: 0.28, clearcoat: 0.65, clearcoatRoughness: 0.22, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), dirt);
    case 'hard': return skin(std({ color: '#ffffff', vertexColors: true }), { ...dirt, packed: 'hard' });
    case 'coat': return skin(phy({ color: o.body, roughness: o.flake ? 0.3 : 0.34, metalness: o.flake ?? 0.06, clearcoat: o.coat ?? 1, clearcoatRoughness: o.coatRough ?? 0.08, envMapIntensity: 1.12 }), { ...dirt, accent: o.accent, packed: 'coat' });
    case 'lamps': return skin(phy({ color: '#ffffff', vertexColors: true, roughness: 0.13, ior: 1.49, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.88 }), { ...dirt, dirt: 0.5, packed: 'lamps', glow: [o.levels.tail, o.levels.left, o.levels.right, o.levels.reverse, o.levels.head, o.levels.red ?? 0, o.levels.blue ?? 0, o.levels.amber ?? 0] });
    case 'canvas': return wrapScan(skin(phy({ color: '#252629', roughness: 0.93, sheen: 0.48, sheenColor: new THREE.Color('#44464a'), sheenRoughness: 0.6, envMapIntensity: 0.35, side: THREE.DoubleSide }), dirt), 'canvas', 0.34, 0.5, '#2b2c2f');
    case 'vinyl': return wrapScan(skin(phy({ color: '#2b2321', roughness: 0.58, ior: 1.48, clearcoat: 0.18, clearcoatRoughness: 0.42, envMapIntensity: 0.5 }), { ...dirt, dirt: 0.4 }), 'leather', 0.4, 0.45, '#35292a');
    case 'vinylLight': return wrapScan(skin(phy({ color: '#7d7568', roughness: 0.66, clearcoat: 0.1, clearcoatRoughness: 0.5, envMapIntensity: 0.5 }), { ...dirt, dirt: 0.3 }), 'leather', 0.4, 0.4, '#8b8274');
    case 'tyre': return skin(std({ color: '#222324', roughness: 0.87, bumpMap: treadHeight(), bumpScale: 1.6, envMapIntensity: 0.45 }), { ...dirt, dirt: 0.32 });
    case 'headliner': return std({ color: '#a7a49c', roughness: 0.95, side: THREE.DoubleSide });
    case 'lens': return skin(phy({ color: '#eceef0', roughness: 0.05, ior: 1.59, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.2, emissive: '#ffe2a8', emissiveIntensity: o.levels.head * 0.12 }), { ...dirt, dirt: 0.3 });
    case 'rotor': return std({ map: rotorFace(), metalness: 0.85, roughness: 0.34 });
    case 'dial': return phy({ map: dial(o.dial ?? 'sedan'), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.04 });
    case 'hazard': return hazard();
    default: throw new Error(`no material for ${key}`);
  }
};
const hazard = () => {
  const m = std({ color: '#d6a51f', roughness: 0.45 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPart = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vPart;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), step( 0.5, fract( ( vPart.x + vPart.y + vPart.z ) * 9.0 ) ) );');
  };
  m.customProgramCacheKey = () => 'veh-hazard';
  return m;
};
