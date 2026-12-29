import * as THREE from 'three';

/**
 * Windows, open shops and roller shutters drawn as flat instances with a real room traced behind the glass, so they
 * have depth and parallax for the price of two triangles each.
 */
export const OPENING = { window: 0, shop: 1, shutter: 2, louvre: 3 } as const;
export interface OpeningRecord { matrix: THREE.Matrix4; kind: (typeof OPENING)[keyof typeof OPENING]; seed: number; /** 0 dark .. 1 lamp on. */ lit: number; colour: string }

/** Lamps are on in a few rooms on a sunny afternoon and in most of them under monsoon cloud. */
const mood = { value: 0 }, dark = { value: 0 };
/** `night` takes the daylight out of the rooms, so only their own lamps show. */
export const setRoomMood = (overcast: number, night = 0) => { mood.value = overcast; dark.value = night; };
/** Rain running down the glass: how much, and the time that moves the beads. */
const rain = { value: new THREE.Vector2() };
export const setGlassRain = (amount: number, time: number) => { rain.value.set(amount, time); };

export const openingMaterial = (() => {
  let made: THREE.MeshStandardMaterial | null = null;
  return () => {
    if (made) return made;
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0, envMapIntensity: 1.1 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uRoomMood = mood; s.uniforms.uNight = dark; s.uniforms.uGlassRain = rain;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aLook; varying vec4 vLook; varying vec2 vAt; varying vec2 vSize; varying vec3 vSee;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ax = instanceMatrix[ 0 ].xyz, ay = instanceMatrix[ 1 ].xyz; vSize = vec2( length( ax ), length( ay ) ); vAt = position.xy * vSize; vLook = aLook;
          vec3 toEye = cameraPosition - ( modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).xyz;
          vSee = vec3( dot( toEye, ax / vSize.x ), dot( toEye, ay / vSize.y ), dot( toEye, normalize( instanceMatrix[ 2 ].xyz ) ) ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vLook; varying vec2 vAt; varying vec2 vSize; varying vec3 vSee; uniform float uRoomMood; uniform float uNight; uniform vec2 uGlassRain;
        float oh( float n ) { return fract( sin( n * 91.345 + 3.1 ) * 47453.5453 ); }
        float oh2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        vec3 gRoom = vec3( 0.0 ); float gSolid = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 tone = diffuseColor.rgb; float kind = vLook.x, seed = floor( vLook.y + 0.5 ), lamp = step( vLook.z, 0.28 + 0.28 * uRoomMood ), cool = max( step( vLook.z, 0.1 + 0.08 * uRoomMood ) * ( 1.0 - uNight ), uNight * step( 0.62, oh( seed + 8.0 ) ) );
          float px = fwidth( vAt.y );
          if ( kind > 1.5 ) { // Roller shutter slats, or painted louvres.
            float pitch = kind > 2.5 ? 0.055 : 0.075, w = abs( fract( vAt.y / pitch ) - 0.5 ) * 2.0, soft = 1.0 - smoothstep( 0.3, 1.2, px / pitch );
            diffuseColor.rgb = tone * mix( 0.8, 0.52 + 0.55 * w, soft ) * ( 0.86 + 0.2 * oh2( vec2( floor( vAt.y / pitch ), seed ) ) );
            if ( kind > 2.5 ) diffuseColor.rgb *= smoothstep( 0.0, 0.012, abs( vAt.x ) );
            gSolid = 1.0;
          } else {
            vec3 d = - normalize( vSee ), p = vec3( vAt, 0.0 ); bool shop = kind > 0.5;
            vec3 lo = shop ? vec3( - vSize.x * 0.5, - vSize.y * 0.5, - 3.2 ) : vec3( - 1.7 + oh( seed ) * 0.5, - vSize.y * 0.5 - 0.9, - 3.4 );
            vec3 hi = shop ? vec3( vSize.x * 0.5, vSize.y * 0.5 + 0.25, 0.0 ) : vec3( 1.7 - oh( seed + 1.0 ) * 0.5, vSize.y * 0.5 + 0.55, 0.0 );
            vec3 far3 = mix( lo, hi, step( vec3( 0.0 ), d ) ), t3 = ( far3 - p ) / ( d + sign( d ) * 1e-5 + 1e-7 ); float t = min( min( t3.x, t3.y ), t3.z ); vec3 q = p + d * t;
            vec3 wall = mix( vec3( 0.52, 0.5, 0.42 ), mix( vec3( 0.34, 0.45, 0.43 ), vec3( 0.55, 0.4, 0.33 ), oh( seed + 2.0 ) ), oh( seed + 3.0 ) ), c = wall;
            bool side = t3.x <= t3.y && t3.x <= t3.z, flat3 = t3.y < t3.x && t3.y < t3.z;
            if ( flat3 ) c = d.y > 0.0 ? vec3( 0.6 ) : vec3( 0.22, 0.17, 0.13 );
            else if ( shop ) { // Shelves of goods along the walls.
              float along = side ? q.z : q.x; vec2 cell = vec2( along / 0.17, q.y / 0.36 ), id = floor( cell ), f = fract( cell );
              vec3 goods = 0.24 + 0.5 * vec3( oh2( id + seed ), oh2( id + seed + 5.0 ), oh2( id + seed + 9.0 ) ); goods = mix( goods, tone, 0.4 );
              float gap = step( 0.1, f.x ) * step( f.y, 0.62 + 0.3 * oh2( id + 2.0 ) ); c = mix( vec3( 0.09, 0.07, 0.055 ), goods, gap ) * mix( 0.55, 1.0, step( 0.08, f.y ) );
              c = mix( c, ( wall + goods ) * 0.42, smoothstep( 0.35, 1.0, fwidth( cell.y ) ) );
            } else if ( ! side ) { vec2 b = abs( vec2( q.x - 0.3 * oh( seed + 4.0 ), q.y - 0.1 ) ); if ( b.x < 0.42 && b.y < 0.3 ) c = mix( c, vec3( 0.3, 0.17, 0.1 ), 0.75 ); }
            float deep = exp( q.z * ( shop ? 0.42 : 0.62 ) );
            vec3 day = vec3( 0.3, 0.32, 0.34 ) * mix( 0.12, 0.75, deep ) * mix( 1.0, 0.62, uRoomMood ) * mix( 1.0, 0.05, uNight );
            float lampOn = shop ? 1.0 : lamp; vec3 bulb = mix( vec3( 1.0, 0.8, 0.54 ), vec3( 0.72, 0.86, 0.95 ), cool ) * mix( 1.0, 0.35 + 0.75 * oh( seed + 9.0 ), uNight ) * lampOn * ( shop ? 0.55 : 0.5 ) * ( 0.55 + 0.45 * smoothstep( lo.y, hi.y, q.y ) );
            c *= day + bulb;
            if ( shop && flat3 && d.y > 0.0 && abs( q.z + 1.3 ) < 0.05 && abs( q.x ) < 0.6 ) c = vec3( 1.5, 1.42, 1.25 );
            if ( ! shop ) { // Curtains just behind the glass, drawn to a different width in every flat.
              float t0 = - 0.12 / min( d.z, - 1e-3 ); vec3 k = p + d * t0; float open = oh( seed + 6.0 ), wide = vSize.x * 0.5;
              float left = - wide + vSize.x * mix( 0.12, 0.55, open ), right = wide - vSize.x * mix( 0.1, 0.4, oh( seed + 7.0 ) );
              if ( k.x < left || k.x > right ) c = tone * ( 0.55 + 0.45 * sin( k.x * 58.0 + 2.0 * sin( k.y * 2.0 + seed ) ) * ( 1.0 - smoothstep( 0.02, 0.09, fwidth( k.x ) ) ) ) * ( vec3( 0.2 ) * mix( 1.0, 0.06, uNight ) + bulb * 0.5 );
            }
            if ( uGlassRain.x > 0.0 && ! shop ) { // Beads and crooked runs; far away they average out.
              float lane = 0.03, wob = 0.007 * sin( vAt.y * 23.0 + seed ) + 0.004 * sin( vAt.y * 61.0 ), k = ( vAt.x + wob ) / lane, id = floor( k ), on = step( 0.55, oh( id * 1.7 + seed ) ), detail = 1.0 - smoothstep( 0.15, 0.5, fwidth( k ) );
              float run = ( 1.0 - smoothstep( 0.08, 0.2, abs( fract( k ) - 0.5 ) ) ) * on, bead = smoothstep( 0.9, 1.0, fract( vAt.y * 0.8 + uGlassRain.y * ( 0.25 + 0.3 * oh( id ) ) + oh( id + 4.0 ) ) );
              c *= 1.0 + detail * uGlassRain.x * ( run * ( 0.5 + 1.6 * bead ) - 0.12 );
              c += vec3( 0.05, 0.054, 0.057 ) * detail * uGlassRain.x * run * ( 0.6 + 1.5 * bead );
            }
            gRoom = c; diffuseColor.rgb = vec3( 0.012 );
          }
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( vLook.x > 0.5 ? 0.6 : roughnessFactor, 0.62, gSolid );')
        .replace('#include <opaque_fragment>', `{ float facing = clamp( normalize( vSee ).z, 0.0, 1.0 ), glassy = vLook.x > 0.5 ? 0.0 : 0.04 + 0.96 * pow( 1.0 - facing, 5.0 ); outgoingLight += gRoom * ( 1.0 - gSolid ) * ( 1.0 - glassy ); }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'street-openings';
    made = m;
    return m;
  };
})();

/** Instances for one part of town, ready to draw. */
export const buildOpenings = (list: OpeningRecord[]) => {
  const g = new THREE.PlaneGeometry(1, 1), look = new Float32Array(list.length * 4), mesh = new THREE.InstancedMesh(g, openingMaterial(), list.length);
  list.forEach((o, i) => { look.set([o.kind, o.seed, o.lit, 0], i * 4); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, new THREE.Color(o.colour)); });
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
};
