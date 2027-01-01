import React, { useMemo, useState } from 'react';
import { PerspectiveCamera } from '@react-three/drei';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import type { HumanAction } from '../humans/pose';
import { Human, type Outfit } from '../humans/Human';
import type { CastName } from '../humans/humanMesh';
import { WARDROBE } from '../humans/wardrobe';
import { DripStand, EmergencyGurney } from '../lifeInMotion/stages/hospital/equipment';
import { HeapView } from '../surat/StreetLife';
import { Heap, sheet, turned, box, rod, type V3 } from '../surat/streetKit';
import { Ambulance, AutoRickshawGJ05, CommuterBike, CommuterScooter, ParkedSedan } from '../surat/SuratVehicles';
import { ChaiStall } from '../surat/world/chaiStall';
import { getFootpathElevation, TEA_STALL } from '../surat/world/worldLayout';
import { Chair, Table } from '../world/Interior';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { ImportedProp, type ModelName } from '../world/importedModels';
import { PhotoFinish, PhotoPlace, usePhotoPlace, type PlaceLook } from '../world/photoPlace';

/**
 * Our own people, vehicles, tea stall, mandap and hospital things in real, photographed places, one page per group,
 * with a slow camera move. Only the small things on the table are downloaded: they are scans of real objects.
 * Only for choosing models; nothing here is a film scene.
 */
type Spot = [number, number, number];
type Own = (time: number) => React.ReactNode;
type Item = { at: Spot; yaw?: number } & ({ model: ModelName } | { own: Own });
interface Page { items: Item[]; look: PlaceLook; from: Spot; to: Spot; aim: Spot; fov: number; exposure?: number; reach?: number }
const turn = (deg: number) => (deg * Math.PI) / 180;
const WIND = { enabled: true, speedMps: 1.6, directionDeg: 70, gustiness: 0.35 };

/** One of our own people. Somebody who walks moves on along their own front by exactly the distance walked. */
const person = (who: CastName, outfit: Outfit, action: HumanAction, o: { speed?: number; phase?: number; seat?: number; look?: V3; scale?: number; stoop?: number; still?: boolean } = {}): Own => {
  const { still, ...rest } = o, walks = Boolean(o.speed) && !still;
  const Figure = (time: number) => <Human who={who} outfit={outfit} action={action} detail={0} position={[0, 0, walks ? o.speed! * time : 0]} time={time} breeze={[0.15, 0, 0.2]} {...rest} />;
  return Figure;
};
const silk = (color: string, accent: string, blouse: string): Pick<Outfit, 'top' | 'wrap' | 'sashes'> => ({
  top: { sleeve: 0.62, hem: 'waist', collar: 'none', ease: 0.007, look: { color: blouse, weave: 'silk', folds: 0.5 } },
  wrap: { hem: 'ankle', flare: 0.07, look: { color, accent, pattern: 'border', weave: 'silk', pleats: true } },
  sashes: [{ style: 'pallu', width: 0.29, drop: 0.72, offset: 0.036, look: { color, accent, weave: 'silk' } }],
});
const BRIDE: Outfit = { ...WARDROBE.mother, ...silk('#9a1524', '#d8a93e', '#b98a34') };
const GROOM: Outfit = {
  ...WARDROBE.arjunFamily, spectacles: false, stubble: 0.3, top: { sleeve: 1.9, hem: 'knee', slit: 0.24, collar: 'band', ease: 0.014, flare: 0.05, look: { color: '#e9dcbd', accent: '#c29a45', pattern: 'border', weave: 'silk', placket: true } },
  sashes: [{ style: 'shoulder', side: 1, width: 0.16, drop: 0.7, offset: 0.03, look: { color: '#9a1524', accent: '#d8a93e', weave: 'silk' } }],
};
const AUNT: Outfit = { ...WARDROBE.autoPassenger, ...silk('#1f5a4c', '#d2a848', '#6d2433') };
const GRANDMOTHER: Outfit = { ...WARDROBE.autoPassenger, ...silk('#d9d2c2', '#7d2f3a', '#6b6f78'), hairColor: '#b9b5ae', tone: '#8d6a50', spectacles: true };
const SCHOOLGIRL: Outfit = { ...WARDROBE.arjunSchool, hair: { style: 'braid' }, tone: '#a17a5b', backpack: '#7a3b3f' };
const SCHOOLBOY: Outfit = { ...WARDROBE.arjunSchool, hair: { style: 'crop' }, tone: '#7f5c42', backpack: '#3f5a46' };

/** Four turned teak posts with brass rings, a silk roof, marigold strings and a small fire in the middle. */
const mandap = (h: Heap) => {
  const R = 1.35, H = 2.55, gold = '#c79a3c', orange = ['#d9821f', '#e3a02c', '#c9601c'];
  h.add('wood', '#6b3d22', box(3.3, 0.09, 3.3, [0, 0.045, 0])).add('cloth', '#8f1b26', box(3.06, 0.012, 3.06, [0, 0.096, 0])).add('metal', gold, ...[-1, 1].flatMap((s) => [box(3.06, 0.014, 0.05, [0, 0.1, s * 1.45]), box(0.05, 0.014, 3.06, [s * 1.45, 0.1, 0])]));
  const ball = (x: number, y: number, z: number, k: number) => h.add('matte', orange[k % 3], new THREE.IcosahedronGeometry(0.031 + 0.005 * Math.sin(k * 2.3), 1).scale(1, 0.82, 1).translate(x, y, z));
  for (const x of [-R, R]) for (const z of [-R, R]) {
    h.add('wood', '#7a4526', turned([[0, 0.09], [0.13, 0.09], [0.13, 0.2], [0.095, 0.24], [0.11, 0.3], [0.075, 0.36], [0.066, 0.9], [0.085, 1.0], [0.066, 1.1], [0.06, 1.95], [0.085, 2.05], [0.07, 2.12], [0.115, 2.26], [0.115, 2.34], [0, 2.34]], 28, [x, 0, z]));
    h.add('metal', gold, ...[0.24, 0.36, 1.0, 2.05, 2.26].map((y) => new THREE.TorusGeometry(y === 1.0 || y === 2.05 ? 0.084 : y === 0.36 ? 0.078 : 0.104, 0.011, 8, 28).rotateX(Math.PI / 2).translate(x, y, z)));
    // A string wound round each post.
    for (let i = 0; i < 78; i++) { const a = i * 0.42, y = 0.45 + i * 0.0195; ball(x + 0.093 * Math.cos(a), y, z + 0.093 * Math.sin(a), i); }
  }
  for (const s of [-1, 1]) h.add('wood', '#7a4526', box(2 * R + 0.34, 0.11, 0.1, [0, 2.38, s * R]), box(0.1, 0.11, 2 * R + 0.34, [s * R, 2.38, 0])).add('metal', gold, box(2 * R + 0.36, 0.018, 0.108, [0, 2.44, s * R]), box(0.108, 0.018, 2 * R + 0.36, [s * R, 2.44, 0]));
  // Silk roof that rises to the middle, with a fringe of pleats.
  const roof = (u: number, v: number): V3 => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2, r = Math.max(Math.abs(x), Math.abs(z)); return [x * (R + 0.16), H + 0.62 * (1 - r) ** 1.35 - 0.05 * Math.sin(Math.PI * Math.min(1, r)) + 0.012 * Math.sin(Math.atan2(z, x) * 24) * r, z * (R + 0.16)]; };
  h.add('cloth', '#a31c2b', sheet(56, 56, roof));
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) h.add('cloth', '#d39a34', sheet(120, 6, (u, v) => { const a = (u - 0.5) * 2 * (R + 0.16), o = R + 0.165 + 0.018 * Math.sin(u * 150) * v; const y = H - 0.02 - v * (0.2 + 0.05 * Math.abs(Math.sin(u * Math.PI * 6))); return dz ? [a, y, dz * o] : [dx * o, y, a]; }));
  // Marigold swags on all four sides, and hanging strings.
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let g = 0; g < 4; g++) for (let i = 0; i <= 22; i++) { const u = (g + i / 22) / 4, a = (u - 0.5) * 2 * R, y = 2.3 - 0.26 * Math.sin((i / 22) * Math.PI), o = R + 0.06; if (dz) ball(a, y, dz * o, g * 23 + i); else ball(dx * o, y, a, g * 23 + i); }
  for (let g = 1; g < 4; g++) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) ball((g / 4 - 0.5) * 2 * R, 2.27 - i * 0.055, s * (R + 0.06), i + g);
  h.add('metal', '#b27a35', turned([[0, 0], [0.13, 0], [0.16, 0.05], [0.25, 0.15], [0.262, 0.16], [0.24, 0.155], [0.14, 0.06], [0, 0.05]], 4, [0, 0.1, 0.1])).add('wood', '#4b2c19', ...[0, 1, 2, 3].map((i) => rod([0.13 * Math.cos(i * 1.6), 0.18, 0.1 + 0.13 * Math.sin(i * 1.6)], [-0.1 * Math.cos(i * 1.6), 0.25, 0.1 - 0.1 * Math.sin(i * 1.6)], 0.016, 8)));
};
const Mandap: React.FC = () => { const meshes = useMemo(() => { const h = new Heap(); mandap(h); return h.build(); }, []); return <HeapView meshes={meshes} />; };
/** The street's own tea stall, brought to the middle and turned to the camera. */
const Stall: React.FC<{ time: number }> = ({ time }) => <group rotation-y={-Math.PI / 2}><group position={[-TEA_STALL.x, -getFootpathElevation(TEA_STALL.x, TEA_STALL.z), -TEA_STALL.z]}><ChaiStall time={time} wind={WIND} /></group></group>;
export const SHELF: Record<string, Page> = {
  ward: { look: { place: 'hospitalWard', turn: turn(123), eye: 1.9, centre: [0, 2.6], radius: 14, area: 5, sun: 1.1 }, from: [-0.55, 1.55, 4.1], to: [0.3, 1.52, 3.6], aim: [0.05, 1.3, 0], fov: 27, items: [
    { at: [1.55, 0, -0.95], yaw: turn(-62), own: () => <EmergencyGurney position={[0, 0, 0]} rotationY={0} /> }, { at: [0.95, 0, -1.6], own: () => <DripStand position={[0, 0, 0]} /> }, 
    { at: [-0.1, 0, -2.5], yaw: turn(3), own: person('nurse', WARDROBE.nurse, 'clipboard-walk', { speed: 1.05 }) }, { at: [0.75, 0, 0.05], yaw: turn(-38), own: person('man_elder', WARDROBE.doctor, 'conversation', { phase: 0.6 }) }, { at: [-0.82, 0, 0.3], yaw: turn(52), own: person('father', WARDROBE.father, 'stand', { phase: 1.4, stoop: 0.05 }) }] },
  bazaar: { look: { place: 'bazaar', turn: turn(92), eye: 1.6, radius: 40, area: 7, sun: 3, shade: 0.6, fill: 1.2 }, from: [-1.6, 1.6, 7.2], to: [1.0, 1.45, 6.2], aim: [0, 1, 0], fov: 38, items: [
    { at: [2.3, 0, -1.3], yaw: turn(-18), own: (t) => <Stall time={t} /> }, { at: [-3.3, 0, -1.9], yaw: turn(38), own: (t) => <AutoRickshawGJ05 timeSeconds={t} /> }, { at: [1.2, 0, 0.15], yaw: turn(150), own: person('man_elder', WARDROBE.chaiElder, 'chai-sip', { phase: 0.3 }) }, { at: [0.55, 0, -0.5], yaw: turn(65), own: person('man_broad', WARDROBE.chaiFriend, 'conversation', { phase: 1.4 }) },
    { at: [2.3, 0, -2.05], yaw: turn(-12), own: person('man_broad', { ...WARDROBE.chaiFriend, top: { ...WARDROBE.chaiFriend.top, look: { color: '#c7c3b4', placket: true, folds: 1.1 } }, tone: '#6b4a35' }, 'stand', { phase: 2.2, stoop: 0.08 }) }, { at: [-1.35, 0, -2.6], yaw: turn(12), own: person('woman_mid', WARDROBE.autoPassenger, 'walk', { speed: 0.9, phase: 2.2 }) }, { at: [3.7, 0, 1.25], yaw: turn(-82), own: person('woman_young', WARDROBE.walkerEast, 'walk', { speed: 0.95, phase: 0.4 }) }] },
  vehicles: { look: { place: 'bazaar', turn: turn(92), eye: 1.6, radius: 40, area: 9, sun: 3, shade: 0.6, fill: 1.1 }, from: [2.4, 1.55, 9], to: [-0.9, 1.4, 8.2], aim: [0, 0.85, 0], fov: 40, items: [
    { at: [-3.3, 0, -1.2], yaw: turn(38), own: (t) => <Ambulance timeSeconds={t} sirenActive /> }, { at: [-0.35, 0, 0.6], yaw: turn(28), own: (t) => <AutoRickshawGJ05 timeSeconds={t} /> }, { at: [1.55, 0, 1.3], yaw: turn(-32), own: () => <CommuterScooter kickstandDeployed /> }, { at: [2.7, 0, 0.8], yaw: turn(-38), own: () => <CommuterBike kickstandDeployed /> }, { at: [3.6, 0, -2.3], yaw: turn(-34), own: () => <ParkedSedan /> }] },
  school: { look: { place: 'schoolCourt', turn: turn(28), eye: 1.35, radius: 26, area: 5, sun: 1.3 }, from: [0.6, 1.3, 5.3], to: [-0.5, 1.25, 4.9], aim: [0, 0.85, 0], fov: 34, items: [
    { at: [-0.75, 0, -2.2], yaw: turn(6), own: person('arjun_school', WARDROBE.arjunSchool, 'walk', { speed: 0.95, phase: 0.2 }) }, { at: [0.05, 0, -2.6], own: person('daughter', SCHOOLGIRL, 'walk', { speed: 1, phase: 1.9 }) }, { at: [0.8, 0, -2.1], yaw: turn(-6), own: person('arjun_school', SCHOOLBOY, 'walk', { speed: 0.9, phase: 3.6, scale: 0.97 }) },
    { at: [-1.85, 0, -1.1], yaw: turn(40), own: person('woman_mid', AUNT, 'conversation', { phase: 1.1 }) }, { at: [1.9, 0, -0.9], yaw: turn(-35), own: person('arjun_teen', WARDROBE.arjunTeen, 'stand', { phase: 0.8 }) }] },
  wedding: { look: { place: 'garden', turn: turn(0), eye: 1.6, radius: 45, area: 9, sun: 3.2, shade: 0.62, fill: 0.35 }, from: [-1.6, 1.6, 6.7], to: [0.8, 1.5, 5.7], aim: [0, 1.28, 0], fov: 38, exposure: 0.98, items: [
    { at: [0, 0, -1.1], own: () => <Mandap /> }, { at: [-0.34, 0, 1.2], yaw: turn(12), own: person('mother', BRIDE, 'stand', { phase: 0.5 }) }, { at: [0.36, 0, 1.2], yaw: turn(-12), own: person('arjun_family', GROOM, 'stand', { phase: 1.7 }) },
    { at: [-2.3, 0, 0.6], yaw: turn(38), own: person('woman_young', WARDROBE.walkerEast, 'conversation', { phase: 0.9 }) }, { at: [-3.05, 0, 0.9], yaw: turn(52), own: person('woman_mid', AUNT, 'stand', { phase: 2.4 }) }, { at: [2.3, 0, 0.6], yaw: turn(-36), own: person('man_elder', WARDROBE.senior, 'stand', { phase: 3.1 }) }, { at: [3, 0, 1], yaw: turn(-50), own: person('man_slim', WARDROBE.walkerWest, 'conversation', { phase: 1.2 }) }] },
  home: { look: { place: 'home', turn: turn(112), eye: 1.6, radius: 11, area: 4.5, sun: 1.2, gain: 1.2, fill: 1.3 }, from: [-0.7, 1.4, 4.6], to: [0.5, 1.35, 4.1], aim: [0, 0.85, 0], fov: 32, items: [
    { at: [0.5, 0, -0.35], yaw: turn(-16), own: person('woman_mid', GRANDMOTHER, 'sit', { seat: 0.475, phase: 1.3 }) }, { at: [0, 0, 0], own: () => <Chair at={[0.5, 0, -0.35]} ry={turn(-16)} /> }, { at: [-0.75, 0, -1.6], yaw: turn(14), own: person('arjun_old', WARDROBE.arjunOld, 'cane-walk', { speed: 0.42 }) }, { at: [0, 0, 0], own: () => <Table at={[1.45, 0, -0.5]} size={[0.6, 0.55, 0.6]} /> }] },
  family: { look: { place: 'home', turn: turn(-52), eye: 1.6, radius: 11, area: 4.5, sun: 1.2 }, from: [0.8, 1.45, 4.3], to: [-0.7, 1.35, 3.8], aim: [0.05, 0.95, 0], fov: 34, exposure: 0.95, items: [
    { at: [-0.62, 0, 0], yaw: turn(14), own: person('father', WARDROBE.father, 'stand', { phase: 0.4 }) }, { at: [0.12, 0, -0.05], yaw: turn(-4), own: person('mother', WARDROBE.mother, 'stand', { phase: 1.6 }) }, { at: [0.78, 0, 0.3], yaw: turn(-14), own: person('daughter', WARDROBE.daughter, 'stand', { phase: 2.3 }) }, { at: [-0.22, 0, 0.5], yaw: turn(4), own: person('arjun_child', WARDROBE.arjunChild, 'stand', { phase: 3 }) },] },
  table: { look: { place: 'home', turn: turn(118), eye: 1.6, radius: 11, area: 1.8, sun: 1.3 }, from: [-0.6, 1.42, 1.65], to: [0.35, 1.32, 1.4], aim: [0, 0.93, 0], fov: 34, reach: 0.08, items: [
    { model: 'diningTable', at: [0, 0, 0] }, { model: 'teaSet', at: [0.1, 0.868, -0.28], yaw: turn(8) }, { model: 'brassPot', at: [-0.62, 0.868, -0.1] }, { model: 'diyaLantern', at: [-0.36, 0.868, 0.12] }, { model: 'clipboard', at: [-0.06, 0.868, 0.2], yaw: turn(-14) }, { model: 'spectacles', at: [0.24, 0.868, 0.22], yaw: turn(-20) }, { model: 'bookSet', at: [0.68, 0.868, -0.06], yaw: turn(-20) }, { model: 'woodenElephant', at: [0.5, 0.868, 0.2], yaw: turn(-50) }, { model: 'alarmClock', at: [-0.62, 0.868, 0.24], yaw: turn(18) }] },
};
export const SHELF_PAGE_FRAMES = 90;
const PAGES = Object.values(SHELF);

/** Each page builds only its own people and things, so one picture of one page is quick. `look` tries another view of the place. */
export const ModelShelf: React.FC<{ look?: Partial<PlaceLook> }> = ({ look }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), index = Math.min(PAGES.length - 1, Math.floor(frame / SHELF_PAGE_FRAMES));
  return <ShelfPage key={index} page={look ? { ...PAGES[index], look: { ...PAGES[index].look, ...look } } : PAGES[index]} part={(frame % SHELF_PAGE_FRAMES) / SHELF_PAGE_FRAMES} t={(frame % SHELF_PAGE_FRAMES) / fps} />;
};
const ShelfPage: React.FC<{ page: Page; t: number; part: number }> = ({ page, t, part }) => {
  const [models] = useState(() => page.items.flatMap((i) => ('model' in i ? [i.model] : []))), place = usePhotoPlace(page.look.place);
  if (!place) return null;
  const at = [0, 1, 2].map((c) => interpolate(part, [0, 1], [page.from[c], page.to[c]], { easing: Easing.inOut(Easing.sin) })) as Spot;
  return (
    <CinemaCanvas fov={page.fov} far={200} models={models} contrast={1.06} saturation={1.06} exposure={page.exposure ?? 1.15}>
      <PerspectiveCamera makeDefault position={at} fov={page.fov} near={0.05} far={200} onUpdate={(c: THREE.PerspectiveCamera) => c.lookAt(...page.aim)} />
      <PhotoPlace centre={[(page.from[0] + page.to[0]) / 2, (page.from[2] + page.to[2]) / 2]} {...page.look} />
      {page.items.map((item, i) => <group key={i} position={item.at} rotation-y={item.yaw ?? 0}>{'model' in item ? <ImportedProp model={item.model} /> : item.own(t)}</group>)}
      <PhotoFinish reach={page.reach} />
    </CinemaCanvas>
  );
};
export const MODEL_SHELF_FRAMES = PAGES.length * SHELF_PAGE_FRAMES;
