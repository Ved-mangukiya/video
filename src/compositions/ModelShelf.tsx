import React, { useState } from 'react';
import { PerspectiveCamera } from '@react-three/drei';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { RocketboxPerson, useRocketbox, type MoveName, type PersonName } from '../humans/rocketbox';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { ImportedProp, type ModelName } from '../world/importedModels';
import { PhotoFinish, PhotoPlace, usePhotoPlace, type PlaceLook } from '../world/photoPlace';

/**
 * The ready-made people and things in real, photographed places, one page per group, with a slow camera move.
 * Only for choosing models; nothing here is a film scene.
 */
type Spot = [number, number, number];
type Item = { at: Spot; yaw?: number; } & ({ model: ModelName; height?: number } | { person: PersonName; move: MoveName; offset?: number });
interface Page { items: Item[]; look: PlaceLook; from: Spot; to: Spot; aim: Spot; fov: number; exposure?: number; reach?: number }
const turn = (deg: number) => (deg * Math.PI) / 180;
export const SHELF: Record<string, Page> = {
  ward: { look: { place: 'hospitalWard', turn: turn(123), eye: 1.9, centre: [0, 2.6], radius: 14, area: 5, sun: 1.1 }, from: [-0.6, 1.5, 5.2], to: [0.35, 1.48, 4.6], aim: [0, 1.06, 0], fov: 28, items: [
    { model: 'hospitalBed', at: [1.75, 0, -1], yaw: turn(-70) }, { model: 'ivPump', at: [0.75, 0, -1.3] }, { model: 'waitingChairs', at: [-2.2, 0, -1.9], yaw: turn(28) }, { model: 'cradle', at: [-1.75, 0, -0.2], yaw: turn(30) },
    { person: 'Medical_Female_01', move: 'f_walk_fast_01', at: [-0.2, 0, -2.4] }, { person: 'Medical_Female_02', move: 'f_idle_breathe_01', at: [0.55, 0, 0.1], yaw: turn(-35) }, { person: 'Business_Male_06', move: 'm_idle_nervous_01', at: [-0.75, 0, 0.35], yaw: turn(35) }] },
  face: { look: { place: 'studio', turn: turn(120), eye: 1.6, radius: 9, area: 1.6, sun: 1.5 }, from: [-0.22, 1.66, 1.75], to: [0.2, 1.64, 1.55], aim: [0, 1.6, 0], fov: 30, reach: 0.06, items: [
    { person: 'Male_Adult_10', move: 'm_idle_breathe_01', at: [-0.52, 0, 0] }, { person: 'Medical_Female_01', move: 'f_idle_breathe_01', at: [0, 0, 0.1] }, { model: 'personYoungMan', at: [0.54, 0, 0] }] },
  bazaar: { look: { place: 'bazaar', turn: turn(92), eye: 1.6, radius: 40, area: 7, sun: 3, shade: 0.6, fill: 1.2 }, from: [-1.6, 1.6, 7.2], to: [1.0, 1.45, 6.2], aim: [0, 1, 0], fov: 38, items: [
    { model: 'teaStall', at: [2.9, 0, -1.8], yaw: turn(-25) }, { model: 'teaSeller', at: [1.5, 0, -0.9], yaw: turn(-15) }, { model: 'personSaree', at: [-1.2, 0, 0.3], yaw: turn(30) }, { model: 'personKurta', at: [-0.45, 0, 0.1], yaw: turn(-35) }, { model: 'autoGreen', at: [-3.4, 0, -2.2], yaw: turn(40) },
    { person: 'Male_Adult_03', move: 'm_walk_neutral_01', at: [0.6, 0, -3.2] }, { person: 'Female_Adult_02', move: 'f_walk_neutral_01', at: [3.9, 0, 1.3], yaw: turn(-78) }] },
  school: { look: { place: 'schoolCourt', turn: turn(28), eye: 1.35, radius: 26, area: 5, sun: 1.3 }, from: [0.6, 1.35, 5.3], to: [-0.5, 1.33, 4.9], aim: [0, 0.75, 0], fov: 36, items: [
    { model: 'chalkboard', at: [-1.9, 0, -1.3], yaw: turn(22) }, { model: 'schoolDesk', at: [1.1, 0, -0.7], yaw: turn(-20) }, { model: 'schoolChair', at: [1.15, 0, -1.4], yaw: turn(-20) }, { model: 'personBoy', at: [-0.35, 0, 0.5], yaw: turn(12) }, { model: 'personGirl', at: [0.25, 0, 0.45], yaw: turn(-12) }, { model: 'schoolBackpack', at: [1.0, 0, 0.5], yaw: turn(-30) },
    { person: 'Male_Child_01', move: 'm_walk_slow_01', at: [2.1, 0, -0.4], yaw: turn(-35) }, { model: 'graduate', at: [-1.4, 0, 0.2], yaw: turn(20) }] },
  wedding: { look: { place: 'garden', turn: turn(0), eye: 1.6, radius: 45, area: 9, sun: 3.2, shade: 0.55 }, from: [-1.9, 1.65, 8.4], to: [0.9, 1.55, 7.4], aim: [0, 1.25, 0], fov: 40, items: [
    { model: 'mandap', at: [0, 0, -1.6] }, { model: 'weddingCouple', at: [0, 0, 1.3] }, { model: 'whiteHorse', at: [-3.3, 0, 0.4], yaw: turn(50) }, { model: 'personBride', at: [1.9, 0, 0.7], yaw: turn(-25) }, { model: 'personGroom', at: [-1.7, 0, 0.8], yaw: turn(25) },
    { person: 'Male_Adult_08', move: 'm_dancing_neutral', at: [2.9, 0, 1], yaw: turn(-30) }, { person: 'Male_Adult_15', move: 'm_claphands_01', at: [3.7, 0, 1.5], yaw: turn(-35) }] },
  home: { look: { place: 'home', turn: turn(112), eye: 1.6, radius: 11, area: 4.5, sun: 1.2, gain: 1.2, fill: 1.3 }, from: [-0.7, 1.4, 4.6], to: [0.5, 1.35, 4.1], aim: [0, 0.9, 0], fov: 32, items: [
    { model: 'personOldMan', at: [-0.45, 0, 0.1], yaw: turn(18) }, { model: 'personOldWoman', at: [0.3, 0, 0], yaw: turn(-14) }, { model: 'woodenSofa', at: [0.1, 0, -1.6], yaw: turn(4) }, { model: 'rockingChair', at: [-1.5, 0, -0.5], yaw: turn(40) }, { model: 'sideTable', at: [1.25, 0, -0.6] }, { model: 'floorPlant', at: [-1.7, 0, -1.9] }] },
  family: { look: { place: 'home', turn: turn(-52), eye: 1.6, radius: 11, area: 4.5, sun: 1.2 }, from: [0.9, 1.5, 4.9], to: [-0.8, 1.4, 4.4], aim: [0, 0.95, 0], fov: 36, items: [
    { person: 'Male_Adult_07', move: 'm_idle_breathe_01', at: [-1.15, 0, 0], yaw: turn(22) }, { person: 'Female_Adult_11', move: 'f_idle_breathe_01', at: [-0.4, 0, -0.1], yaw: turn(10) }, { person: 'Male_Adult_14', move: 'm_idle_breathe_01', at: [1.2, 0, -0.1], yaw: turn(-22) }, { person: 'Female_Child_02', move: 'f_idle_breathe_01', at: [0.3, 0, 0.35], yaw: turn(-5) }, { model: 'diningTable', at: [0.2, 0, -1.7] }, { model: 'diningChair', at: [1.5, 0, -1.3], yaw: turn(-60) }] },
  table: { look: { place: 'home', turn: turn(118), eye: 1.6, radius: 11, area: 1.8, sun: 1.3 }, from: [-0.6, 1.42, 1.65], to: [0.35, 1.32, 1.4], aim: [0, 0.93, 0], fov: 34, reach: 0.08, items: [
    { model: 'diningTable', at: [0, 0, 0] }, { model: 'teaSet', at: [0.1, 0.868, -0.28], yaw: turn(8) }, { model: 'brassPot', at: [-0.62, 0.868, -0.1] }, { model: 'diyaLantern', at: [-0.36, 0.868, 0.12] }, { model: 'clipboard', at: [-0.06, 0.868, 0.2], yaw: turn(-14) }, { model: 'spectacles', at: [0.24, 0.868, 0.22], yaw: turn(-20) }, { model: 'bookSet', at: [0.68, 0.868, -0.06], yaw: turn(-20) }, { model: 'woodenElephant', at: [0.5, 0.868, 0.2], yaw: turn(-50) }, { model: 'alarmClock', at: [-0.62, 0.868, 0.24], yaw: turn(18) }] },
};
export const SHELF_PAGE_FRAMES = 90;
const PAGES = Object.values(SHELF);

/** Each page reads only its own files, so one picture of one page is quick. `look` tries another view of the place. */
export const ModelShelf: React.FC<{ look?: Partial<PlaceLook> }> = ({ look }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), index = Math.min(PAGES.length - 1, Math.floor(frame / SHELF_PAGE_FRAMES));
  return <ShelfPage key={index} page={look ? { ...PAGES[index], look: { ...PAGES[index].look, ...look } } : PAGES[index]} part={(frame % SHELF_PAGE_FRAMES) / SHELF_PAGE_FRAMES} t={(frame % SHELF_PAGE_FRAMES) / fps} />;
};
const ShelfPage: React.FC<{ page: Page; t: number; part: number }> = ({ page, t, part }) => {
  const [{ models, who, how }] = useState(() => ({
    models: page.items.flatMap((i) => ('model' in i ? [i.model] : [])), who: page.items.flatMap((i) => ('person' in i ? [i.person] : [])), how: page.items.flatMap((i) => ('person' in i ? [i.move] : [])),
  }));
  const people = useRocketbox(who, how), place = usePhotoPlace(page.look.place);
  if (!people || !place) return null;
  const at = [0, 1, 2].map((c) => interpolate(part, [0, 1], [page.from[c], page.to[c]], { easing: Easing.inOut(Easing.sin) })) as Spot;
  return (
    <CinemaCanvas fov={page.fov} far={200} models={models} contrast={1.06} saturation={1.06} exposure={page.exposure ?? 1.15}>
      <PerspectiveCamera makeDefault position={at} fov={page.fov} near={0.05} far={200} onUpdate={(c: THREE.PerspectiveCamera) => c.lookAt(...page.aim)} />
      <PhotoPlace centre={[(page.from[0] + page.to[0]) / 2, (page.from[2] + page.to[2]) / 2]} {...page.look} />
      {page.items.map((item, i) => (
        <group key={i} position={item.at} rotation-y={item.yaw ?? 0}>
          {'model' in item ? <ImportedProp model={item.model} height={item.height} /> : <RocketboxPerson person={item.person} move={item.move} time={t + (item.offset ?? (/walk/.test(item.move) ? 0 : i * 0.37))} />}
        </group>
      ))}
      <PhotoFinish reach={page.reach} />
    </CinemaCanvas>
  );
};
export const MODEL_SHELF_FRAMES = PAGES.length * SHELF_PAGE_FRAMES;
