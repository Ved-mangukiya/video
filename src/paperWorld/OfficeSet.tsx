import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Role } from '../characters/archetypes';
import { Human } from '../humans/Human';
import { CeilingFan } from '../lifeInMotion/physicsSystems';
import { box, rnd, rod, sheet } from '../surat/streetKit';
import { Block, Chair, Grounding, plain, timber, wallPaint } from '../world/Interior';
import { MirrorSurface } from '../world/MirrorSurface';
import { surface } from '../world/surfaces';
import { WARDROBE } from '../humans/wardrobe';
import { fileKey, formForStage, words, type PaperForm, type PaperFormsFile, type PaperLocale } from './forms';
import { usePaperForms } from './formsContext';
import { BankerLamp, brassBell, Built, bulldogClip, bundle, chaiGlass, DocketFolder, docketPile, DutySticker, FountainPen, inkPad, paperclip, penCap, RubberStamp, stampCarousel, stapler, StrikingStamp, TableFan, TornEnvelope } from './props';
import { DustPuff, OfficeLight, PaperSheet, setBackLight, StampMark, handled } from './PaperSheet';
import { CIVIC, formSheet, SERIF, texture } from './paperStock';
import { docketClose, ribbonUntie, tubeFlicker, type StampPose, type V3 } from './motion';

export const DESK = { top: 0.786, w: 1.56, d: 0.82 } as const;
const LAMP: V3 = [-0.52, DESK.top, -0.2];

const desks = new Map<string, THREE.MeshStandardMaterial>();
/** Teak under a thick glass sheet, with the slips people have pushed underneath over the years. */
const deskMaterial = (locale: PaperLocale, file: PaperFormsFile) => {
  const key = `${fileKey(file)}${locale}`; let m = desks.get(key); if (m) return m;
  const W = 3072, H = Math.round((W * DESK.d) / DESK.w), c = document.createElement('canvas'), x = c.getContext('2d')!, wood = surface('teak', [1, 1], 0.5, 512).map.image as CanvasImageSource & { width: number; height: number }, mm = W / (DESK.w * 1000);
  c.width = W; c.height = H;
  // Three boards, each cut from another part of the plank, grain running along the desk.
  for (let i = 0; i < 3; i++) { x.save(); x.beginPath(); x.rect(0, (i * H) / 3, W, H / 3); x.clip(); x.translate(-300 * i, (i * H) / 3 - 160 * i); x.rotate(-Math.PI / 2); const s = 1150; for (let a = -2; a < 2; a++) for (let b = 0; b < 4; b++) x.drawImage(wood, a * s, b * s, s, s); x.restore(); x.fillStyle = 'rgba(20,8,2,0.55)'; x.fillRect(0, (i * H) / 3 - 1, W, 2.5); }
  x.fillStyle = 'rgba(74,36,12,0.3)'; x.fillRect(0, 0, W, H);
  const slip = (cx: number, cy: number, w: number, h: number, a: number, draw: (w: number, h: number) => void, tone = '#d9ceb0') => { x.save(); x.translate((cx + DESK.w * 500) * mm, (cy + DESK.d * 500) * mm); x.rotate(a); x.scale(mm, mm); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 9; x.fillStyle = tone; x.fillRect(-w / 2, -h / 2, w, h); x.shadowColor = 'transparent'; draw(w, h); x.restore(); };
  const lines = (w: number, h: number, n: number) => { x.fillStyle = 'rgba(40,44,70,0.62)'; for (let i = 0; i < n; i++) x.fillRect(-w / 2 + 7, -h / 2 + 22 + i * ((h - 30) / n), (w - 14) * (0.55 + 0.4 * rnd(i, n)), 1.1); };
  const head = (w: number, h: number, nth: number) => { x.fillStyle = '#4a2f26'; x.textAlign = 'center'; x.font = `600 8px ${SERIF}`; x.fillText(words(formForStage(nth, undefined, file).title, locale)[0], 0, -h / 2 + 12, w - 10); };
  slip(620, 210, 150, 210, 0.08, (w, h) => { head(w, h, 6); lines(w, h, 9); }); slip(-640, 260, 180, 130, -0.12, (w, h) => { head(w, h, 4); lines(w, h, 5); }, '#c7cfc4');
  slip(330, -300, 120, 90, 0.05, (w, h) => { lines(w, h, 4); }, '#d8b98a'); slip(-180, -320, 240, 90, -0.03, (w, h) => { // Table of days and months, no year.
    x.fillStyle = '#7c2b24'; x.fillRect(-w / 2, -h / 2, w, 12); x.fillStyle = '#3a342a'; x.font = `500 7px ${CIVIC}`; x.textAlign = 'center'; for (let i = 0; i < 31; i++) x.fillText(String(i + 1), -w / 2 + 16 + (i % 11) * 21, -h / 2 + 32 + Math.floor(i / 11) * 19); });
  for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(255,244,220,${0.05 + 0.08 * rnd(i, 4)})`; x.lineWidth = 1; const px = rnd(i, 1) * W, py = rnd(i, 2) * H, a = rnd(i, 3) * 6.28; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 160, py + Math.sin(a) * 160); x.stroke(); }
  m = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.34 }); desks.set(key, m); return m;
};

/** Desk top alone, for flat lays. `mirror` adds a true reflection of the room in the glass. */
export const DeskTop: React.FC<{ locale: PaperLocale; time: number; mirror?: boolean }> = ({ locale, time, mirror = true }) => {
  const g = useMemo(() => new THREE.PlaneGeometry(DESK.w - 0.05, DESK.d - 0.05), []), material = deskMaterial(locale, usePaperForms()), y = DESK.top;
  return (
    <group name="DeskTop">
      {mirror ? <MirrorSurface geometry={g} material={material} height={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} time={time} look={{ f0: 0.055, strength: 0.95, blur: 0.8 }} resolution={900} />
        : <mesh geometry={g} material={material} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />}
      {/* Ground glass edge, standing a little proud of the timber lip. */}
      {[-1, 1].map((s) => <group key={s}><mesh position={[0, y - 0.004, s * (DESK.d / 2 - 0.025)]}><boxGeometry args={[DESK.w - 0.05, 0.0085, 0.0035]} /><meshPhysicalMaterial color="#5f8f7c" roughness={0.12} clearcoat={1} emissive="#2f6a55" emissiveIntensity={0.14} /></mesh><mesh position={[s * (DESK.w / 2 - 0.025), y - 0.004, 0]}><boxGeometry args={[0.0035, 0.0085, DESK.d - 0.05]} /><meshPhysicalMaterial color="#5f8f7c" roughness={0.12} clearcoat={1} emissive="#2f6a55" emissiveIntensity={0.14} /></mesh></group>)}
      <Block at={[0, y - 0.0275, 0]} size={[DESK.w, 0.038, DESK.d]} m={timber('teak', true)} round={0.007} />
    </group>
  );
};

/** Warm pool from the banker's lamp plus cool light from tube and window. */
export const DeskLights: React.FC<{ time: number; lamp?: number; day?: number; at?: V3; wide?: number }> = ({ time, lamp = 1, day = 1, at = [0, 0, 0], wide = 1.9 }) => {
  const spot = useMemo(() => { const l = new THREE.SpotLight('#ffb767', 1, 4, 1.22, 0.75, 1.7); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 0.03; l.shadow.camera.far = 3; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.0012; l.shadow.radius = 3; return l; }, []);
  const sun = useMemo(() => { const l = new THREE.DirectionalLight('#f0e6d2', 1), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(2048, 2048); c.left = -wide; c.right = wide; c.top = wide; c.bottom = -wide; c.near = 0.5; c.far = 9; l.shadow.bias = -0.0004; l.shadow.normalBias = wide > 1 ? 0.012 : 0.0012; l.shadow.radius = 5; return l; }, [wide]);
  spot.position.set(LAMP[0] + 0.02, LAMP[1] + 0.31, LAMP[2] + 0.01); spot.target.position.set(LAMP[0] + 0.3, LAMP[1], LAMP[2] + 0.2); spot.intensity = 1.75 * lamp;
  sun.position.set(at[0] + 3.4, at[1] + 1.95, at[2] + 1.55); sun.target.position.set(...at); sun.intensity = 2.3 * day;
  setBackLight([spot.position.x, spot.position.y, spot.position.z], '#ffb767', 0.35 * lamp);
  return <group><primitive object={spot} /><primitive object={spot.target} /><primitive object={sun} /><primitive object={sun.target} /><pointLight position={[LAMP[0], LAMP[1] + 0.5, LAMP[2] - 0.1]} color="#ffb767" intensity={0.5 * lamp} distance={2.6} decay={1.8} /><directionalLight position={[0.3, 2.5, -2]} color="#e4f0e4" intensity={0.5 * day * tubeFlicker(time)} /></group>;
};

/** Reads at a glance as a clock with a running second hand; one draw call for the face, one for the hands. */
const OfficeClock: React.FC<{ time: number; hour: number; r?: number }> = ({ time, hour, r = 0.16 }) => {
  const sec = hour * 3600 + time, hand = (turn: number, len: number, w: number, z: number) => <mesh rotation={[0, 0, -turn * Math.PI * 2]} position={[0, 0, z]} material={plain('#1c1b1a', 0.4)}><shapeGeometry args={[useMemo(() => { const s = new THREE.Shape(); s.moveTo(-w / 2, -len * 0.18); s.lineTo(-w / 2, len * 0.8); s.lineTo(0, len); s.lineTo(w / 2, len * 0.8); s.lineTo(w / 2, -len * 0.18); return s; }, [len, w])]} /></mesh>;
  return (
    <group>
      <Built build={(h) => { h.add('gloss', '#2b2723', new THREE.TorusGeometry(r, 0.014, 12, 48).translate(0, 0, 0.018)).add('matte', '#e9e2cd', new THREE.CircleGeometry(r, 48).translate(0, 0, 0.01)); for (let i = 0; i < 60; i++) h.add('matte', '#23211e', box(i % 5 ? 0.0016 : 0.005, i % 5 ? 0.008 : 0.02, 0.001, [0, r * 0.86, 0.0112]).rotateZ(-i * 0.10472)); }} />
      {hand((sec / 43200) % 1, r * 0.52, 0.009, 0.014)}{hand((sec / 3600) % 1, r * 0.78, 0.006, 0.017)}{hand((Math.floor(sec) / 60) % 1, r * 0.8, 0.002, 0.02)}
    </group>
  );
};

/** Inner drawer of the almirah: which shelf it hangs on, and how far it runs. */
const LOCKER = { row: 3, x: 0.215, w: 0.41, h: 0.15, run: 0.27 } as const;
const ALMIRAH_D = 0.46;
/** Steel almirah with one door open on leaning bundles, and an inner drawer that slides out (`drawer` 0..1). Faces +Z. */
const SteelAlmirah: React.FC<{ drawer?: number }> = ({ drawer = 0 }) => <group><Built build={(h) => {
  const W = 0.92, H = 1.86, D = ALMIRAH_D, c = '#7c8a78', dark = '#59655a';
  h.add('leaf', c, box(0.012, H, D, [-W / 2, H / 2, 0]), box(0.012, H, D, [W / 2, H / 2, 0]), box(W, 0.014, D, [0, H, 0]), box(W, 0.08, D, [0, 0.04, 0])).add('leaf', dark, box(W, H, 0.01, [0, H / 2, -D / 2]));
  for (let r = 0; r < 5; r++) {
    const y = 0.1 + r * 0.35; h.add('leaf', dark, box(W - 0.02, 0.014, D - 0.05, [0, y, -0.01])); let x = -W / 2 + 0.03, k = 0;
    while (x < (r === LOCKER.row ? -0.09 : W / 2 - 0.09)) { const w = 0.045 + 0.05 * rnd(k, r + 3), t = 0.235 + 0.06 * rnd(k, r + 9), lean = rnd(k, r + 5) > 0.62 ? 0.16 : 0.02; h.place([x + w / 2 + (lean > 0.1 ? 0.03 : 0), y + 0.008, 0.03 + 0.03 * rnd(k, r)], 0, () => { bundle(h, w, t, 0.3, k + r * 7); }); x += w + 0.006 + (lean > 0.1 ? 0.02 : 0); k++; }
  }
  { // Housing of the drawer, with ledgers lying flat on it.
    const y = 0.1 + LOCKER.row * 0.35, t = 0.012; h.add('leaf', dark, box(LOCKER.w + 0.03, t, D - 0.05, [LOCKER.x, y + LOCKER.h + 0.022, -0.01]), ...[-1, 1].map((s) => box(t, LOCKER.h + 0.02, D - 0.05, [LOCKER.x + s * (LOCKER.w / 2 + 0.009), y + LOCKER.h / 2 + 0.012, -0.01])));
    for (let i = 0; i < 3; i++) h.add('cloth', ['#6b2a24', '#2e4438', '#8a6a3c'][i], box(0.3 - 0.02 * i, 0.034, 0.24, [LOCKER.x + 0.02 * (rnd(i, 6) - 0.5), y + LOCKER.h + 0.047 + i * 0.036, 0.02], [0, 0.1 * (rnd(i, 7) - 0.5), 0])).add('matte', '#d9cba6', box(0.285 - 0.02 * i, 0.026, 0.243, [LOCKER.x + 0.02 * (rnd(i, 6) - 0.5), y + LOCKER.h + 0.047 + i * 0.036, 0.022], [0, 0.1 * (rnd(i, 7) - 0.5), 0]));
  }
  h.place([W / 2, 0, D / 2], 0, () => { // Right door swung back, left door shut over a third of the shelves.
    h.add('leaf', c, box(0.45, H - 0.1, 0.018, [0.225, H / 2 + 0.03, 0]).rotateY(-1.15), box(0.36, 0.012, 0.02, [0.225, H * 0.72, 0.006]).rotateY(-1.15), box(0.36, 0.012, 0.02, [0.225, H * 0.3, 0.006]).rotateY(-1.15)).add('metal', '#a8a79d', rod([0.4, H * 0.46, 0.03], [0.4, H * 0.54, 0.03], 0.006, 8).rotateY(-1.15));
  });
  h.place([-W / 2, 0, D / 2], 0, () => { h.add('leaf', c, box(0.45, H - 0.1, 0.018, [0.225, H / 2 + 0.03, 0]).rotateY(-2.2 + 3.1416 - 1.2)).add('matte', '#d9cfb2', box(0.12, 0.07, 0.003, [0.225, H * 0.8, 0.012]).rotateY(-2.2 + 3.1416 - 1.2)); });
  for (let i = 0; i < 4; i++) h.place([-0.28 + i * 0.2, H + 0.008, 0], 0.2 * (rnd(i, 5) - 0.5), () => bundle(h, 0.14, 0.2 + 0.05 * rnd(i, 8), 0.3, i + 40));
}} />
  <group name="AlmirahDrawer" position={[LOCKER.x, 0.1 + LOCKER.row * 0.35 + 0.012, ALMIRAH_D / 2 - 0.045 + LOCKER.run * drawer]}><Built build={(h) => {
    const { w, h: H } = LOCKER, L = 0.36, c = '#7c8a78', in_ = '#4f5a50';
    h.add('leaf', c, box(w, H, 0.014, [0, H / 2, 0])).add('leaf', in_, box(w - 0.03, 0.006, L, [0, 0.008, -L / 2]), box(0.006, H - 0.04, L, [-w / 2 + 0.018, H / 2 - 0.01, -L / 2]), box(0.006, H - 0.04, L, [w / 2 - 0.018, H / 2 - 0.01, -L / 2]), box(w - 0.03, H - 0.04, 0.006, [0, H / 2 - 0.01, -L]));
    // Cup handle, label holder with its card, and index cards standing inside.
    h.add('metal', '#a8a79d', box(0.1, 0.014, 0.018, [0, H * 0.36, 0.015]), box(0.1, 0.004, 0.024, [0, H * 0.36 + 0.009, 0.018])).add('metal', '#8f8d80', box(0.09, 0.044, 0.003, [0, H * 0.7, 0.0085])).add('matte', '#e6dab8', box(0.078, 0.032, 0.002, [0, H * 0.7, 0.0105])).add('matte', '#4a3a2c', box(0.05, 0.003, 0.001, [0, H * 0.7 + 0.005, 0.012]), box(0.036, 0.003, 0.001, [-0.007, H * 0.7 - 0.005, 0.012]));
    for (let i = 0; i < 26; i++) h.add('matte', ['#e2d6b4', '#d3c49a', '#c9d0c2', '#dcb79a'][Math.floor(4 * rnd(i, 31))], box(w - 0.06 - 0.02 * rnd(i, 32), H - 0.045 - 0.014 * rnd(i, 33), 0.0024, [0.008 * (rnd(i, 34) - 0.5), H / 2 - 0.008, -0.03 - i * 0.0118], [-0.12 - 0.08 * rnd(i, 35), 0, 0]));
  }} /></group></group>;
/** Open timber rack stacked with tied records. */
const RecordRack: React.FC = () => <Built build={(h) => {
  const W = 1.05, H = 1.75; for (const s of [-1, 1]) for (const z of [-0.17, 0.17]) h.add('wood', '#5f3f26', box(0.04, H, 0.04, [(s * W) / 2, H / 2, z]));
  for (let r = 0; r < 5; r++) { const y = 0.14 + r * 0.38; h.add('wood', '#6b472b', box(W + 0.04, 0.022, 0.4, [0, y, 0])); let x = -W / 2 + 0.05, k = 0; while (x < W / 2 - 0.13) { const w = 0.06 + 0.07 * rnd(k, r + 21); h.place([x + w / 2, y + 0.011, 0.02 * rnd(k, r)], 0, () => bundle(h, w, 0.24 + 0.07 * rnd(k, r + 27), 0.31, k * 3 + r)); x += w + 0.008 + 0.05 * Number(rnd(k, r + 2) > 0.8); k++; } }
}} />;

const registers = new Map<string, THREE.MeshStandardMaterial>();
const registerCover = (locale: PaperLocale, file: PaperFormsFile) => {
  const key = `${fileKey(file)}${locale}`; let m = registers.get(key); if (m) return m; const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 700; c.height = 1000; x.fillStyle = '#4b1f1c'; x.fillRect(0, 0, 700, 1000); for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(${rnd(i, 4) > 0.5 ? '150,84,66' : '16,4,2'},0.2)`; x.fillRect(rnd(i, 1) * 700, rnd(i, 2) * 1000, 3, 3); }
  x.fillStyle = '#232a26'; x.fillRect(0, 0, 90, 1000); for (const y of [0, 890]) { x.beginPath(); x.moveTo(700, y ? 1000 : 0); x.lineTo(700, y ? 890 : 110); x.lineTo(590, y ? 1000 : 0); x.fill(); }
  const [a, b] = words(file.words.register, locale); x.fillStyle = '#dccfa8'; x.fillRect(170, 200, 450, 230); x.strokeStyle = '#4b1f1c'; x.lineWidth = 4; x.strokeRect(184, 214, 422, 202); x.fillStyle = '#2b211a'; x.textAlign = 'center'; x.font = `700 40px ${SERIF}`; x.fillText(a, 395, b ? 305 : 335, 400); x.font = `600 32px ${SERIF}`; x.fillText(b, 395, 365, 400);
  m = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.8 }); registers.set(key, m); return m;
};
/** Long inward and outward register, cloth spine and red page edges. */
export const RegisterBook: React.FC<{ locale: PaperLocale }> = ({ locale }) => (
  <group><Built build={(h) => h.add('matte', '#4b1f1c', box(0.225, 0.003, 0.33, [0, 0.0015, 0]), box(0.225, 0.003, 0.33, [0, 0.0345, 0])).add('matte', '#d9cba6', box(0.214, 0.03, 0.318, [0.003, 0.018, 0])).add('matte', '#9a4a38', box(0.0012, 0.0295, 0.3185, [0.1102, 0.018, 0])).add('cloth', '#232a26', box(0.006, 0.036, 0.331, [-0.112, 0.018, 0]))} />
    <mesh position={[0, 0.03625, 0]} rotation={[-Math.PI / 2, 0, 0]} material={registerCover(locale, usePaperForms())} receiveShadow><planeGeometry args={[0.224, 0.329]} /></mesh></group>
);

const REST: StampPose = { y: 0, x: 0, tilt: 0, squash: 0, inked: true, dry: 1, roughness: 0.85, since: 9, shake: 0 };
/** Duty stickers go under the rubber stamp, which cancels them. */
const Stickers: React.FC<{ form: PaperForm; locale: PaperLocale; z: number }> = ({ form, locale, z }) => {
  if (!form.sticker) return null; const [w, h] = form.size, x = (form.stamp.at[0] - 0.5) * w, y = (form.stamp.at[1] - 0.5) * h;
  return <><DutySticker locale={locale} position={[x + 0.004, y + 0.014, z]} rotationZ={0.03} /><DutySticker locale={locale} position={[x - 0.0215, y + 0.0132, z + 0.0002]} rotationZ={-0.05} /></>;
};
/** The records clerk: the film's elderly man in office clothes, with reading glasses. */
const CLERK: Role = { who: 'man_elder', stoop: 0.12, outfit: { ...WARDROBE.walkerWest, tone: '#976e52', hair: { style: 'receding', seed: 3, moustache: true }, hairColor: '#8d8984', stubble: 0.2, spectacles: true, watch: true, satchel: undefined, feet: 'sandals', top: { ...WARDROBE.walkerWest.top, look: { ...WARDROBE.walkerWest.top.look, color: '#c9c4b2' } } } };
/**
 * Where the clerk sits. Measured on the posed body: at this height the elbows come to 4.5 cm over the desk, and with the
 * desk edge 11.5 cm in front of the hips both sleeves lie on the wood. `sink` takes up the gap the hands leave under them.
 */
const CLERK_SEAT = { z: -0.525, y: 0.456, sink: 0.005 } as const;
/** Clerk writing at the desk, on a form that lies turned towards the writer. */
export const Clerk: React.FC<{ time: number; form: PaperForm; locale: PaperLocale }> = ({ time, form, locale }) => {
  const [w, h] = form.size, file = usePaperForms();
  return <group name="Clerk"><Human who={CLERK.who} outfit={CLERK.outfit} stoop={CLERK.stoop} position={[0, 0, CLERK_SEAT.z]} action="study" seat={CLERK_SEAT.y} desk={DESK.top + 0.002 - CLERK_SEAT.sink} time={time} />
    <group position={[-0.005, DESK.top + 0.0012, -0.4 + h / 2]} rotation={[-Math.PI / 2, 0, Math.PI - 0.03]}><PaperSheet maps={formSheet(form, locale, { px: 1536, file })} shape={{ w, h, deform: handled(w, h, 6, 0.12), seed: 6 }} /></group></group>;
};
/** What lies on the desk around the open paper. */
export const DeskProps: React.FC<{ form: PaperForm; locale: PaperLocale; stamp?: StampPose; /** Clears the clerk's side of the desk. */ clerk?: boolean }> = ({ form, locale, stamp, clerk = false }) => {
  const file = usePaperForms(), y = DESK.top, maps = formSheet(form, locale, { px: 1536, file }), carbon = formSheet(form, locale, { carbon: true, px: 768, file }), [w, h] = form.size, seed = form.id.length;
  const pose = stamp ?? REST, mark: V3 = [(form.stamp.at[0] - 0.5) * w, (form.stamp.at[1] - 0.5) * h, 0.0036];
  return (
    <group name="DeskProps" position={[0, y, 0]}>
      <group position={[LAMP[0], 0, LAMP[2]]} rotation={[0, 0.25, 0]}><BankerLamp /></group>
      {/* The working paper with its blue duplicate, on an open docket. */}
      <group position={[-0.02, 0.0012, 0.1]} rotation={[0, 0.07, 0]}>
        <Built build={(q) => q.add('matte', '#94693a', box(0.255, 0.002, 0.362, [0, 0.0005, 0]), box(0.25, 0.002, 0.36, [-0.258, 0.0005, 0.002])).add('matte', '#c9b384', box(0.244, 0.0006, 0.352, [-0.258, 0.0018, 0.002]))} />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <PaperSheet maps={carbon} shape={{ w, h, deform: handled(w, h, seed + 2, 0.7), seed: 4 }} position={[0.006, -0.007, 0.0022]} rotation={[0, 0, -0.035]} />
          <PaperSheet maps={maps} shape={{ w, h, deform: handled(w, h, seed, 0.8), seed: 2 }} position={[0, 0, 0.0034]} />
          <Stickers form={form} locale={locale} z={0.0046} />
          <StampMark form={form} locale={locale} pose={pose} position={[mark[0], mark[1], 0.0052]} rotationZ={form.stamp.turn} />
        </group>
        {stamp && <group position={[mark[0], 0.0046, -mark[1]]}><StrikingStamp pose={stamp} yaw={0.5} /><DustPuff since={stamp.since} /></group>}
        <group position={[0.018, 0.0045, -h / 2 + 0.0035]} rotation={[0, Math.PI, 0]}><Built build={(q) => bulldogClip(q)} /></group>
      </group>
      <group position={[0.105, 0.0075, 0.17]} rotation={[0, 0.5, 0]}><group rotation={[Math.PI / 2 - 0.03, 0, 0]}><FountainPen /></group></group>
      {!stamp && <group position={[0.245, 0.0, 0.05]}><group position={[0, 0.0135, 0]} rotation={[0, 0.4, 0]}><RubberStamp /></group></group>}
      <group position={[0.42, 0, -0.17]}><Built build={stampCarousel} /></group>
      <group position={[-0.6, 0, 0.2]} rotation={[0, 0.13, 0]}><RegisterBook locale={locale} /></group>
      <group position={[0.6, 0, 0.14]} rotation={[0, -0.12, 0]}><Built build={(q) => docketPile(q, 5, 3)} /></group>
      <group position={[-0.29, 0.003, -0.02]} rotation={[0, 0.35, 0]}><TornEnvelope locale={locale} /></group>
      <Built key={`tools${clerk}`} build={(q) => {
        q.place([0.245, 0, 0.05], 0.12, () => inkPad(q)); q.place([0.3, 0, -0.17], 0, () => chaiGlass(q)); q.place(clerk ? [-0.46, 0, -0.05] : [-0.2, 0, -0.24], 0, () => brassBell(q)); q.place([0.34, 0, 0.27], 1.1, () => stapler(q));
        for (let i = 0; i < 7; i++) q.place([0.19 + 0.05 * rnd(i, 3), 0.0005 + 0.0008 * i, 0.24 + 0.05 * rnd(i, 4)], i * 1.7, () => paperclip(q, i % 3 ? '#a7a9a6' : '#b08a4a'));
        // Tray with pens and a pin cushion at the back.
        if (!clerk) q.place([0.04, 0, -0.29], 0, () => { q.add('wood', '#6a4227', box(0.24, 0.012, 0.07, [0, 0.006, 0]), box(0.24, 0.012, 0.006, [0, 0.018, 0.032]), box(0.24, 0.012, 0.006, [0, 0.018, -0.032])); q.add('gloss', '#1d2b52', rod([-0.09, 0.018, 0.008], [0.04, 0.018, 0.004], 0.0042, 12)).add('gloss', '#7a1d1c', rod([-0.06, 0.018, -0.012], [0.08, 0.018, -0.008], 0.004, 12)).add('matte', '#bfa060', rod([-0.02, 0.017, 0.02], [0.1, 0.017, 0.018], 0.0036, 6)); });
      }} />
      <group position={[0.65, 0.0, -0.2]}><DeskNamePlate locale={locale} /></group>
    </group>
  );
};
const plates = new Map<string, THREE.MeshStandardMaterial>();
/** Small wooden prism that tells visitors which table this is. */
const DeskNamePlate: React.FC<{ locale: PaperLocale }> = ({ locale }) => {
  let m = plates.get(locale); if (!m) { const c = document.createElement('canvas'), x = c.getContext('2d')!, [a, b] = words({ en: 'Records Officer', hi: 'अभिलेख अधिकारी', gu: 'રેકર્ડ અધિકારી' }, locale); c.width = 1000; c.height = 260; x.fillStyle = '#2a1c14'; x.fillRect(0, 0, 1000, 260); x.fillStyle = '#d9bd7c'; x.textAlign = 'center'; x.font = `700 92px ${SERIF}`; x.fillText(a, 500, b ? 124 : 160, 900); x.font = `600 60px ${SERIF}`; x.fillText(b, 500, 212, 900); m = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.4 }); plates.set(locale, m); }
  return <group rotation={[0, -0.18, 0]}><Block at={[0, 0.03, -0.012]} size={[0.23, 0.062, 0.02]} m={timber('darkwood', true)} rot={[-0.3, 0, 0]} /><mesh position={[0, 0.0335, -0.0011]} rotation={[-0.3, 0, 0]} material={m}><planeGeometry args={[0.215, 0.054]} /></mesh></group>;
};

/** Records office: worn cream over sage walls, timber dado, tube light, fans, almirah, rack and the desk. */
export const OfficeSet: React.FC<{ time: number; locale?: PaperLocale; form?: PaperForm; stamp?: StampPose; mirror?: boolean; lamp?: number; day?: number; props?: boolean; /** Almirah drawer, 0 shut .. 1 out: `drawerSlide(seconds since its sound)`. */ drawer?: number; /** Clerk writing at the desk. Turn it off when the camera is close to the desk top. */ clerk?: boolean }> = ({ time, drawer = 0, clerk = true, locale = 'hi', form: given, stamp, mirror = true, lamp = 1, day = 1, props = true }) => {
  // Whatever forms the film uses: the third lies open on the desk, and the clerk fills in another one.
  const file = usePaperForms(), form = given ?? formForStage(2, undefined, file), own = [6, 0, 1].map((i) => formForStage(i, undefined, file)).find((f) => f.id !== form.id) ?? form;
  const W = 2.35, H = 3.05, back = -1.75, front = 2.9, sage = wallPaint('#8fa08a', 0.3), cream = wallPaint('#d9cfb2', 0.34), dado = 1.18, mid = (back + front) / 2, L = front - back, flick = tubeFlicker(time);
  return (
    <group name="OfficeSet">
      <color attach="background" args={['#3a3a32']} />
      <OfficeLight intensity={0.5} warm={lamp} />
      <DeskLights time={time} lamp={lamp} day={day} at={[0, 0.8, -0.3]} />
      <Block at={[0, dado / 2, back - 0.06]} size={[W * 2, dado, 0.12]} m={sage} /><Block at={[0, (H + dado) / 2, back - 0.06]} size={[W * 2, H - dado, 0.12]} m={cream} />
      <Block at={[-W - 0.06, dado / 2, mid]} size={[0.12, dado, L]} m={sage} /><Block at={[-W - 0.06, (H + dado) / 2, mid]} size={[0.12, H - dado, L]} m={cream} />
      {/* Window wall at the right: out of the picture, but its bars draw the daylight on the room. */}
      <Built build={(h) => { const x = W + 0.05, z0 = -0.35, z1 = 1.35, y0 = 0.95, y1 = 2.35; h.add('matte', '#d9cfb2', box(0.1, y0, L, [x, y0 / 2, mid]), box(0.1, H - y1, L, [x, (H + y1) / 2, mid]), box(0.1, H, z0 - back, [x, H / 2, (z0 + back) / 2]), box(0.1, H, front - z1, [x, H / 2, (z1 + front) / 2])); h.add('wood', '#5d3d25', ...[z0, 0.5, z1].map((z) => box(0.06, y1 - y0, 0.06, [x, (y0 + y1) / 2, z])), box(0.06, 0.05, z1 - z0, [x, 1.95, 0.5])); for (let i = 1; i < 14; i++) h.add('metal', '#4c4a46', rod([x, y0, z0 + (i * (z1 - z0)) / 14], [x, y1, z0 + (i * (z1 - z0)) / 14], 0.007, 6)); }} />
      <Built shadow={false} build={(h) => { // Chipped dado rail, skirting, conduit and switch board.
        h.add('wood', '#5d3d25', box(W * 2, 0.07, 0.028, [0, dado, back + 0.012]), box(W * 2, 0.016, 0.042, [0, dado + 0.04, back + 0.018]), box(0.028, 0.07, L, [-W + 0.012, dado, mid]), box(W * 2, 0.11, 0.02, [0, 0.055, back + 0.01])); for (let i = 0; i < 22; i++) h.add('matte', '#8a6a45', box(0.006 + 0.03 * rnd(i, 1) ** 2, 0.004 + 0.01 * rnd(i, 2), 0.002, [((i + rnd(i * 5, 3)) / 22 - 0.5) * W * 2, dado + (i % 2 ? 0.026 : -0.028), back + 0.0265]));
        h.add('matte', '#cfc6a8', rod([0.98, dado + 0.06, back + 0.012], [0.98, H, back + 0.012], 0.009, 8), rod([-0.4, 2.62, back + 0.012], [0.98, 2.62, back + 0.012], 0.009, 8)).add('gloss', '#d8d0b4', box(0.17, 0.12, 0.03, [0.98, 1.42, back + 0.015])).add('matte', '#26241f', ...[0, 1, 2, 3].map((i) => box(0.018, 0.034, 0.01, [0.925 + i * 0.036, 1.425, back + 0.034])));
        h.add('gloss', '#dcd8c6', box(1.26, 0.045, 0.06, [0.25, 2.52, back + 0.04]), box(0.03, 0.05, 0.04, [-0.36, 2.485, back + 0.05]), box(0.03, 0.05, 0.04, [0.86, 2.485, back + 0.05]));
      }} />
      <mesh position={[0.25, 2.478, back + 0.055]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.013, 0.013, 1.2, 14]} /><meshBasicMaterial color={new THREE.Color('#f1fbec').multiplyScalar(0.45 + 1.0 * flick)} /></mesh>
      <pointLight position={[0.25, 2.4, back + 0.3]} color="#e2f2df" intensity={1.5 * flick * day} distance={5} decay={1.6} />
      <mesh position={[0, 0, mid]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[W * 2, L]} /><meshStandardMaterial {...surface('terrazzo', [4, 4], 0.3, 512)} color="#9c9484" roughness={0.9} /></mesh>
      <mesh position={[0, H, mid]} rotation={[Math.PI / 2, 0, 0]} material={plain('#cbc3aa', 0.95)}><planeGeometry args={[W * 2, L]} /></mesh>
      <CeilingFan position={[0.1, H - 0.42, 0.15]} time={time} speed={3.1} color="#b9ae90" />
      <group position={[-0.42, 2.14, back]}><OfficeClock time={time} hour={11.62} /></group>
      <group position={[-1.62, 0, back + 0.27]} rotation={[0, 0.06, 0]}><SteelAlmirah drawer={drawer} /></group>
      <group position={[1.32, 0, back + 0.24]}><RecordRack /></group>
      <Grounding at={[-1.62, back + 0.3]} size={[1.4, 1]} strength={0.7} /><Grounding at={[1.32, back + 0.3]} size={[1.5, 0.9]} strength={0.7} /><Grounding at={[0, 0]} size={[2.1, 1.4]} strength={0.8} />
      <group position={[0, 0, -0.585]}><Chair at={[0, 0, 0]} seat={0.42} k={1.15} wood="darkwood" cushion="#5a2f2a" /><group position={[0, -0.04, 0]}><Towel /></group></group>
      {clerk && <Clerk time={time} form={own} locale={locale} />}
      {/* Desk: teak top on steel pedestals with drawers. */}
      <Built build={(h) => { for (const s of [-1, 1]) { h.add('leaf', '#6d7b6d', box(0.42, 0.66, 0.7, [s * 0.54, 0.405, 0])).add('leaf', '#59665a', box(0.44, 0.075, 0.72, [s * 0.54, 0.0375, 0])); for (let i = 0; i < 3; i++) h.add('leaf', '#74836f', box(0.39, 0.2, 0.012, [s * 0.54, 0.19 + i * 0.215, -0.354])).add('metal', '#a8a79d', rod([s * 0.54 - 0.05, 0.2 + i * 0.215, -0.375], [s * 0.54 + 0.05, 0.2 + i * 0.215, -0.375], 0.005, 8)); } h.add('leaf', '#6d7b6d', box(0.72, 0.5, 0.012, [0, 0.48, 0.22])); }} />
      <DeskTop locale={locale} time={time} mirror={mirror} />
      {props && <DeskProps form={form} locale={locale} stamp={stamp} clerk={clerk} />}
      <group position={[1.02, 0, -0.62]}><Built build={(h) => { h.add('leaf', '#6d7b6d', box(0.42, 0.72, 0.42, [0, 0.4, 0]), box(0.45, 0.02, 0.45, [0, 0.77, 0])).add('leaf', '#55614f', box(0.38, 0.3, 0.01, [0, 0.58, 0.212]), box(0.38, 0.3, 0.01, [0, 0.24, 0.212])).add('metal', '#a8a79d', box(0.09, 0.012, 0.014, [0, 0.66, 0.222]), box(0.09, 0.012, 0.014, [0, 0.32, 0.222])); }} /><group position={[0, 0.78, 0]} rotation={[0, -0.35, 0]} scale={1.08}><TableFan time={time} /></group></group>
    </group>
  );
};
/** White cotton towel over the chair back, as every old office has. */
const Towel: React.FC = () => <Built build={(h) => { h.add('cloth', '#ddd8c8', sheet(22, 26, (u, v) => { const s = (v - 0.42) * 0.78, over = Math.min(1, Math.abs(s) / 0.03), y = 0.995 - Math.abs(s) * over - 0.004 * Math.sin(u * 5), z = -0.335 + (s > 0 ? 1 : -1) * (0.036 + 0.012 * Math.sin(u * 19 + (s > 0 ? 1 : 3)) * Math.min(1, Math.abs(s) * 5)) * over - (y - 0.99) * (s > 0 ? 0.172 : 0.12); return [(u - 0.5) * 0.4, y + 0.018 * (1 - over), z]; })); for (const k of [0.33, 0.36]) h.add('cloth', '#a63a34', box(0.4, 0.008, 0.002, [0, 0.995 - k, -0.283 + k * 0.172])); }} />;

/** Flat lay: one form on its docket, small tools around it, one warm light from the side. */
export const FlatLay: React.FC<{ form: PaperForm; locale: PaperLocale; time: number; stamp?: StampPose; sheet?: React.ReactNode; tools?: boolean; children?: React.ReactNode }> = ({ form, locale, time, stamp, sheet: own, tools = true, children }) => {
  const [w, h] = form.size, seed = form.id.length, y = DESK.top, maps = formSheet(form, locale, { file: usePaperForms() }), pose = stamp ?? REST;
  const key = useMemo(() => { const l = new THREE.SpotLight('#ffdcb4', 5, 5, 0.5, 0.9, 1.6); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 0.15; l.shadow.camera.far = 3; l.shadow.bias = -0.0003; l.shadow.normalBias = 0.0008; l.shadow.radius = 4; l.position.set(-0.92, y + 0.74, -0.6); l.target.position.set(0.02, y, 0); return l; }, [y]);
  setBackLight([-0.92, y + 0.74, -0.6], '#ffd3a0', 0.5);
  return (
    <group name="FlatLay">
      <color attach="background" args={['#2a2018']} />
      <OfficeLight intensity={0.42} />
      <primitive object={key} /><primitive object={key.target} /><directionalLight position={[2, 2.6, 1.4]} color="#bcd2e4" intensity={0.8} />
      <DeskTop locale={locale} time={time} mirror={false} />
      <group position={[0, y, 0]}>
        <Built build={(q) => q.add('matte', '#94693a', box(0.26, 0.0022, 0.362, [0.004, 0.0011, 0.003], [0, -0.025, 0])).add('matte', '#cdb98c', box(0.232, 0.001, 0.336, [-0.004, 0.0028, -0.002], [0, 0.03, 0]))} />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          {own ?? <PaperSheet maps={maps} shape={{ w, h, deform: handled(w, h, seed, 1), seed: 2 }} position={[0, 0, 0.0036]} />}
          {!own && <Stickers form={form} locale={locale} z={0.0046} />}
          {!own && <StampMark form={form} locale={locale} pose={pose} position={[(form.stamp.at[0] - 0.5) * w, (form.stamp.at[1] - 0.5) * h, 0.0056]} rotationZ={form.stamp.turn} />}
        </group>
        {stamp && <group position={[(form.stamp.at[0] - 0.5) * w, 0.0052, -(form.stamp.at[1] - 0.5) * h]}><StrikingStamp pose={stamp} yaw={0.5} /><DustPuff since={stamp.since} /></group>}
        {tools && <group>
          <group position={[0.165, 0.0068, -0.105]} rotation={[0, 0.12, 0]}><group rotation={[Math.PI / 2 - 0.02, 0, 0]}><FountainPen /></group></group>
          <group position={[0.245, 0, 0.075]} rotation={[0, 0.35, 0]}><Built build={(q) => inkPad(q)} /></group>
          <group position={[0.19, 0.0195, 0.185]} rotation={[Math.PI / 2, 0, -0.5]}><RubberStamp /></group>
          <group position={[-0.245, 0.002, -0.06]} rotation={[0, 1.2, 0]}><TornEnvelope locale={locale} /></group>
          <Built build={(q) => {
            q.place([0.012, 0.0032, -h / 2 + 0.0035], Math.PI, () => bulldogClip(q)); q.place([-0.185, 0, 0.13], 0.5, () => stapler(q));
            q.place([-0.29, 0, 0.085], 0, () => brassBell(q)); q.place([0.255, 0, -0.13], 0, () => chaiGlass(q));
            for (let i = 0; i < 6; i++) q.place([-0.16 - 0.05 * rnd(i, 3), 0.0003 + 0.0006 * i, 0.03 + 0.05 * rnd(i, 4)], i * 1.7, () => paperclip(q, i % 3 ? '#a7a9a6' : '#b08a4a'));
          }} />
          <group position={[0.2, 0.0072, -0.06]} rotation={[Math.PI / 2, 0, -0.35]}><Built build={penCap} /></group>
        </group>}
        {children}
      </group>
    </group>
  );
};
/** Closed docket on the glass, for the opening move. */
export const DocketShot: React.FC<{ form: PaperForm; locale: PaperLocale; time: number; open: number; untie: number; /** Puts the docket away instead: 0 lying open .. 1 shut and tied. */ close?: number }> = ({ form, locale, time, open: openAt, untie, close }) => {
  const [w, h] = form.size, file = usePaperForms(), { open, ribbon } = close === undefined ? { open: openAt, ribbon: ribbonUntie(untie) } : docketClose(close);
  return <FlatLay form={form} locale={locale} time={time} tools={false} sheet={<group />}><group position={[0, 0.0035, 0]}><DocketFolder form={form} locale={locale} open={open} ribbon={ribbon}><PaperSheet maps={formSheet(form, locale, { file })} shape={{ w, h, deform: handled(w, h, 4, 0.1) }} /></DocketFolder></group></FlatLay>;
};
