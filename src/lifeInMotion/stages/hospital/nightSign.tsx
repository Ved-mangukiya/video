import React, { useMemo } from 'react';
import * as THREE from 'three';
import { box, Heap, rod, turned } from '../../../surat/streetKit';
import { hashFloat01 } from '../../../surat/world/deterministicRng';
import type { LocaleCode, SignPlateConfig } from '../../../surat/world/localizedSignage';
import { useSign } from '../../../surat/world/signBoards';
import { getHospitalSignFlicker } from '../hospitalFlicker';
import { Clinic, glowTexture, soft } from './clinicKit';
import { SIGN_BOX, Z } from './layout';

/**
 * The hospital's lit name board: a riveted aluminium box with a drip lip, tube rails behind a green acrylic face,
 * a raised plus badge, and one letter whose lamp is dying. The badge is a white plus on a teal disc on purpose:
 * a red cross on white belongs to the Red Cross and must never be drawn here.
 */
const { w: W, h: H, y: Y, z: FRONT, depth: D } = SIGN_BOX;
const PX = 2560, PY = Math.round((PX * H) / W), M = PX / W;
/** The words and the badge stay in the middle three and a half metres, so an upright frame shows all of them. */
const BADGE = { x: -1.27, r: 0.44 }, WORDS = { from: -0.72, to: 1.75 };
const FACE = '"Noto Sans","Noto Sans Devanagari","Anek Gujarati","Noto Sans Gujarati",sans-serif';

interface SignPicture { mask: THREE.CanvasTexture; halo: THREE.CanvasTexture; /** Middle of the tired letter, metres from the middle of the board. */ letter: [number, number, number] }
/** Red: steady letters. Green: the tired letter. Blue: small amber lettering. */
const paintLetters = (locale: LocaleCode, sign: SignPlateConfig): SignPicture => {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, under = sign.secondary?.[locale] ?? '', gu = sign.primary.gu ?? '';
  c.width = PX; c.height = PY; x.fillStyle = '#000'; x.fillRect(0, 0, PX, PY); x.textBaseline = 'alphabetic'; x.globalCompositeOperation = 'lighter';
  const left = (W / 2 + WORDS.from) * M, room = (WORDS.to - WORDS.from) * M;
  let tall = 0;
  // Sign-makers' letters stand apart; Indian scripts hang from one unbroken line and stay as they are.
  const gap = locale === 'en' ? 0.025 : 0;
  const size = (text: string, weight: number, most: number) => { x.font = `${weight} 100px ${FACE}`; x.letterSpacing = `${100 * gap}px`; const s = Math.min(most, (100 * room) / x.measureText(text).width); x.font = `${weight} ${s}px ${FACE}`; x.letterSpacing = `${s * gap}px`; tall = s; };
  let letter: [number, number, number] = [0, 0, 0.2];
  /** One line from the left; letter `tired` (from its start to its end in the text) goes to the green channel. */
  const line = (text: string, base: number, colour: string, tired?: [number, number]) => {
    x.fillStyle = colour;
    if (!tired) { x.fillText(text, left, base); return; }
    const [a, b] = tired, wa = x.measureText(text.slice(0, a)).width, wb = x.measureText(text.slice(0, b)).width;
    x.fillText(text.slice(0, a), left, base); x.fillText(text.slice(b), left + wb, base); x.fillStyle = '#0f0'; x.fillText(text.slice(a, b), left + wa, base);
    letter = [(left + (wa + wb) / 2) / M - W / 2, H / 2 - (base - 0.35 * tall) / M, (wb - wa) / M];
  };
  if (locale === 'en') {
    const words = sign.primary.en.split(' '), last = words.pop()!, first = words.join(' '), at = last.lastIndexOf('A');
    size(first, 700, PY * 0.3); line(first, PY * 0.34, '#f00');
    size(last, 800, PY * 0.42); line(last, PY * 0.7, '#f00', at < 0 ? undefined : [at, at + 1]);
    size(under, 600, PY * 0.12); line(under, PY * 0.89, '#00f');
  } else {
    const hi = sign.primary.hi, small = under.split(' · ')[0];
    // Room above for the head-line and vowel signs, and below for the Gujarati ones.
    size(hi, 700, PY * 0.3); line(hi, PY * 0.375, '#f00', [hi.length - 1, hi.length]);
    size(gu, 700, PY * 0.28); line(gu, PY * 0.665, '#f00');
    size(small, 600, PY * 0.125); line(small, PY * 0.885, '#00f');
  }
  // Round-the-clock sign at the far end, and a thin rule under the words.
  x.fillStyle = '#00f'; x.letterSpacing = '0px'; x.font = `800 ${PY * 0.3}px ${FACE}`; x.textAlign = 'center'; x.fillText('24×7', (W / 2 + 2.52) * M, PY * 0.6);
  const mask = new THREE.CanvasTexture(c); mask.anisotropy = 16; mask.colorSpace = THREE.NoColorSpace;
  const g = document.createElement('canvas'), y = g.getContext('2d')!; g.width = PX / 4; g.height = PY / 4 + 120; y.fillStyle = '#000'; y.fillRect(0, 0, g.width, g.height);
  y.globalCompositeOperation = 'lighter'; for (const [r, k] of [[5, 0.55], [16, 0.7], [38, 0.8]]) { y.filter = `blur(${r}px)`; y.globalAlpha = k; y.drawImage(c, 0, 60, g.width, PY / 4); }
  const halo = new THREE.CanvasTexture(g); halo.colorSpace = THREE.NoColorSpace;
  return { mask, halo, letter };
};
const HALO_H = H * (PY / 4 + 120) / (PY / 4);

/** Acrylic face lit from behind by three tube rails; brighter over the tubes, dim at the edges, one tired tube. */
const faceMaterial = (mask: THREE.Texture) => {
  const live = { uMask: { value: mask }, uLevel: { value: 1 }, uAfter: { value: 0 }, uHum: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ color: '#0f3f38', roughness: 0.9, specularIntensity: 0.25, map: mask });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, live);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uMask; uniform float uLevel, uAfter, uHum;
      float sh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float sn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( sh( i ), sh( i + vec2( 1, 0 ) ), f.x ), mix( sh( i + vec2( 0, 1 ) ), sh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
      .replace('#include <map_fragment>', `vec3 cut = texture2D( uMask, vMapUv ).rgb; vec2 at = vec2( vMapUv.x * ${W.toFixed(2)}, vMapUv.y * ${H.toFixed(2)} );
      // Rain has washed dust and rust down from the lip.
      float run = sn( vec2( at.x * 9.0, 1.0 ) ) * sn( vec2( at.x * 41.0, at.y * 0.7 ) ), streak = smoothstep( 0.24, 0.62, run ) * smoothstep( 0.1, 1.3, at.y );
      float grime = clamp( 0.62 * streak + 0.35 * smoothstep( 0.12, 0.0, at.y ) + 0.2 * sn( at * 3.0 ), 0.0, 0.85 );
      diffuseColor.rgb = mix( mix( mix( diffuseColor.rgb, vec3( 0.62, 0.6, 0.54 ), cut.r ), vec3( 0.085, 0.075, 0.062 ), cut.g ), vec3( 0.16, 0.1, 0.06 ), grime * 0.55 );`)
      .replace('#include <emissivemap_fragment>', `
      float rail = 0.0; for ( int i = 0; i < 3; i++ ) { float e = ( at.y - 0.24 - 0.46 * float( i ) ) / 0.15; rail += exp( - e * e ); }
      vec2 tube = vec2( floor( at.x / 1.22 ), floor( at.y / 0.467 ) ); float one = 0.86 + 0.2 * sh( tube + 3.0 ), gap = smoothstep( 0.0, 0.09, abs( fract( at.x / 1.22 ) - 0.0 ) ) * smoothstep( 0.0, 0.09, 1.0 - fract( at.x / 1.22 ) );
      if ( tube.x == 0.0 && tube.y == 0.0 ) one *= 0.55;
      float edge = smoothstep( 0.0, 0.3, min( at.x, ${W.toFixed(2)} - at.x ) ) * smoothstep( 0.0, 0.16, min( at.y, ${H.toFixed(2)} - at.y ) );
      float led = ( 0.5 + 0.5 * rail * one ) * mix( 0.8, 1.0, gap ) * mix( 0.42, 1.0, edge ) * uHum * ( 1.0 - 0.75 * grime );
      vec3 warm = vec3( 1.0, 0.94, 0.82 ), glow = vec3( 0.012, 0.115, 0.092 ) * led;
      glow = mix( glow, warm * 2.5 * led, cut.r ); glow = mix( glow, vec3( 1.0, 0.62, 0.2 ) * 1.5 * led, cut.b );
      vec3 dying = warm * 2.5 * led * uLevel + vec3( 1.0, 0.3, 0.05 ) * 0.42 * uAfter * ( 0.4 + 0.6 * rail ) + vec3( 0.02, 0.018, 0.014 );
      totalEmissiveRadiance += mix( glow, dying, cut.g );`);
  };
  m.customProgramCacheKey = () => 'hospital-sign-face';
  return { m, live };
};
const haloMaterial = (map: THREE.Texture) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uMap: { value: map }, uLevel: { value: 1 }, uAfter: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `uniform sampler2D uMap; uniform float uLevel, uAfter; varying vec2 vUv;
    void main() { vec3 h = texture2D( uMap, vUv ).rgb; h *= h; vec2 e = min( vUv, 1.0 - vUv ); float fade = smoothstep( 0.0, 0.08, e.x ) * smoothstep( 0.0, 0.12, e.y );
      gl_FragColor = vec4( fade * ( vec3( 0.8, 0.72, 0.56 ) * ( h.r + h.g * uLevel ) * 0.17 + vec3( 1.0, 0.34, 0.08 ) * h.g * uAfter * 0.06 + vec3( 0.9, 0.5, 0.16 ) * h.b * 0.12 ), 1.0 ); }`,
});

/** Box, rivets, lip, brackets, conduit and junction box. */
const cabinet = (h: Heap) => {
  const zc = FRONT - D / 2, alu = '#9aa19f', dark = '#5f6665', rust = '#6d4a33';
  h.add('metal', alu, soft(W + 0.14, 0.075, D + 0.03, [0, Y + H / 2 + 0.035, zc + 0.015], 0.008), soft(W + 0.14, 0.075, D + 0.03, [0, Y - H / 2 - 0.035, zc + 0.015], 0.008), ...[-1, 1].map((s) => soft(0.075, H + 0.14, D + 0.03, [s * (W / 2 + 0.035), Y, zc + 0.015], 0.008)));
  h.add('metal', dark, box(W + 0.1, H + 0.1, 0.02, [0, Y, FRONT - D]), ...[-1.6, 0, 1.6].map((x) => box(0.05, H, 0.03, [x, Y, FRONT - D - 0.02])));
  // Folded lip that throws the rain clear of the face.
  h.add('metal', '#a7aeac', box(W + 0.24, 0.006, 0.2, [0, Y + H / 2 + 0.086, FRONT + 0.03], [0.24, 0, 0]), box(W + 0.24, 0.034, 0.005, [0, Y + H / 2 + 0.047, FRONT + 0.128]));
  const rivet = (x: number, y: number) => new THREE.SphereGeometry(0.011, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).translate(x, y, FRONT + 0.031);
  for (let x = -W / 2 - 0.02; x <= W / 2 + 0.03; x += 0.32) for (const s of [-1, 1]) h.add('metal', hashFloat01(Math.round(x * 50), 5 + s) > 0.75 ? rust : '#b9bfbd', rivet(x, Y + s * (H / 2 + 0.035)));
  for (let y = -H / 2 + 0.2; y < H / 2; y += 0.32) for (const s of [-1, 1]) h.add('metal', '#b9bfbd', rivet(s * (W / 2 + 0.035), Y + y));
  // Panel joints of the acrylic.
  for (const x of [-2.02, 2.02]) h.add('metal', '#6f7775', box(0.02, H, 0.008, [x, Y, FRONT + 0.004]));
  // Angle brackets down to the canopy slab, bolted.
  for (const x of [-2.9, -1, 1, 2.9]) h.add('metal', dark, box(0.06, 0.16, 0.008, [x, Y - H / 2 - 0.09, FRONT + 0.02]), box(0.06, 0.008, 0.14, [x, Y - H / 2 - 0.165, FRONT - 0.045])).add('metal', rust, new THREE.CylinderGeometry(0.013, 0.013, 0.014, 6).translate(x, Y - H / 2 - 0.156, FRONT - 0.08));
  // Grey conduit from the box through the canopy to a junction box on the porch ceiling, then back to the wall.
  const jx = 2.62, soffit = 3.72, jz = Z.canopyFront - 0.62;
  h.add('gloss', '#8b9192', rod([jx, Y - H / 2 + 0.05, FRONT - D - 0.03], [jx, 4.06, FRONT - D - 0.03], 0.016, 10), rod([jx, soffit - 0.02, jz], [jx, soffit - 0.02, Z.facade + 0.05], 0.014, 10), ...[0.9, 2.4, 3.9, 5.4].map((d) => box(0.055, 0.02, 0.022, [jx, soffit - 0.02, jz - d])));
  h.add('gloss', '#7d8485', soft(0.17, 0.075, 0.13, [jx, soffit - 0.035, jz], 0.012)).add('metal', '#c3c8c6', ...[-1, 1].flatMap((a) => [-1, 1].map((b) => turned([[0, -0.006], [0.007, -0.004], [0.008, 0]], 8, [jx + a * 0.068, soffit - 0.073, jz + b * 0.048]))));
};

const plusShape = (r: number, arm: number, round: number) => {
  const s = new THREE.Shape(), p: Array<[number, number]> = [[arm, r], [arm, arm], [r, arm], [r, -arm], [arm, -arm], [arm, -r], [-arm, -r], [-arm, -arm], [-r, -arm], [-r, arm], [-arm, arm], [-arm, r]];
  p.forEach(([x, y], i) => {
    const [px, py] = p[(i + 11) % 12], [nx, ny] = p[(i + 1) % 12], to = (qx: number, qy: number, d: number): [number, number] => { const l = Math.hypot(qx - x, qy - y); return [x + ((qx - x) / l) * d, y + ((qy - y) / l) * d]; };
    const a = to(px, py, round), b = to(nx, ny, round);
    if (i) s.lineTo(...a); else s.moveTo(...a);
    s.quadraticCurveTo(x, y, ...b);
  });
  s.closePath(); return s;
};
const extruded = (s: THREE.Shape, depth: number, bevel: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 40 });

/** White plus on a teal disc with a leaf-green ring, standing 9 cm off the face. */
const Badge: React.FC<{ hum: number }> = ({ hum }) => {
  const { disc, ring, plus, teal, green, white, rim } = useMemo(() => {
    const circle = (r: number, hole = 0) => { const s = new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false); if (hole) s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true)); return s; };
    const lit = (color: string, emissive: string, power: number) => new THREE.MeshPhysicalMaterial({ color, emissive, emissiveIntensity: power, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    return {
      disc: extruded(circle(BADGE.r - 0.05), 0.045, 0.01), ring: extruded(circle(BADGE.r, BADGE.r - 0.045), 0.06, 0.008), plus: extruded(plusShape(0.255, 0.088, 0.03), 0.035, 0.014),
      teal: lit('#0f5a52', '#0b8a78', 0.34), green: lit('#d9efe2', '#c9f2dc', 1.35), white: lit('#f2f5f0', '#fff6e6', 2.3), rim: new THREE.MeshStandardMaterial({ color: '#9aa19f', metalness: 0.85, roughness: 0.38 }),
    };
  }, []);
  teal.emissiveIntensity = 0.34 * hum; green.emissiveIntensity = 1.35 * hum; white.emissiveIntensity = 2.3 * hum;
  return (
    <group name="PlusBadge" position={[BADGE.x, Y, FRONT + 0.004]}>
      <mesh geometry={disc} material={[teal, rim]} /><mesh geometry={ring} material={[green, rim]} /><mesh geometry={plus} material={[white, rim]} position={[0, 0, 0.055]} />
      <sprite position={[0, 0, 0.3]} scale={[1.9, 1.9, 1]}><spriteMaterial map={glowTexture()} color="#6fc7ae" transparent opacity={0.2 * hum} blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>
    </group>
  );
};

export const HospitalSign: React.FC<{ frame: number; fps: number; locale: LocaleCode }> = ({ frame, fps, locale }) => {
  const f = getHospitalSignFlicker(frame, fps), hum = 0.992 + 0.008 * Math.sin(frame * 1.7);
  const sign = useSign('hospital_main_fascia'), { face, halo, letter } = useMemo(() => { const p = paintLetters(locale, sign); return { face: faceMaterial(p.mask), halo: haloMaterial(p.halo), letter: p.letter }; }, [locale, sign]);
  face.live.uLevel.value = f.level; face.live.uAfter.value = f.afterglow; face.live.uHum.value = hum;
  halo.uniforms.uLevel.value = f.level; halo.uniforms.uAfter.value = f.afterglow;
  const spark = (k: number) => hashFloat01(frame, 900 + k) - 0.5;
  return (
    <group name="HospitalSign">
      <Clinic build={cabinet} indoor={false} />
      <mesh name="SignFace" position={[0, Y, FRONT]} material={face.m}><planeGeometry args={[W, H]} /></mesh>
      <Badge hum={hum} />
      <mesh name="SignHalo" position={[0, Y, FRONT + 0.16]} material={halo} renderOrder={5}><planeGeometry args={[W, HALO_H]} /></mesh>
      {f.arc > 0.02 && <sprite position={[letter[0] + spark(1) * letter[2] * 0.6, Y + letter[1] + 0.16 * spark(2) - 0.05, FRONT + 0.05]} scale={[0.34 * f.arc + 0.05, 0.34 * f.arc + 0.05, 1]}><spriteMaterial map={glowTexture()} color="#cfe0ff" transparent opacity={f.arc} blending={THREE.AdditiveBlending} depthWrite={false} /></sprite>}
      {/* What the board gives to the porch and the puddles: most of it steady, a share from the tired letter. */}
      <pointLight name="SignSpill" position={[letter[0] * 0.8, Y - 0.5, FRONT + 1.5]} color="#ffeccd" intensity={5.2 * hum + 4.2 * f.level} distance={11} decay={2} />
    </group>
  );
};
