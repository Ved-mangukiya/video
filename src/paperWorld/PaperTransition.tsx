import React, { useLayoutEffect, useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { DEFAULT_FONTS } from '../config/defaults';
import { useStudioFonts } from '../utils/loadFonts';
import { lensMmToFovDeg } from '../lifeInMotion/worldConstants';
import { LensCamera, RenderStats } from '../surat/world/WorldQA';
import { noise } from '../world/noise';
import { useScans } from '../world/scans';
import { formById, formForStage, PAPER, type PaperForm, type PaperFormsFile, type PaperLocale } from './forms';
import { PaperForms, usePaperForms } from './formsContext';
import { PaperGrain } from './editorial';
import { DustPuff, OfficeLight, PaperSheet, paperMaterial, setBackLight, StampMark, type Deform } from './PaperSheet';
import { DocketBoard, INK_LIFT, PenLine, Ribbon, signatureOn, StrikingStamp, type StrokePoint } from './props';
import { docketTexture, formSheet, type SheetMaps } from './paperStock';
import { PAPER_PHASES, PAPER_TRANSITION_KINDS, type PaperTransitionKind } from './phases';
import { arrival, clamp, curlPose, easeIn, easeOut, folderOpen, lerp, pageCurl, ribbonUntie, settle, smooth, span, stampStrike, type V3 } from './motion';

export interface PaperTransitionConfig {
  kind: PaperTransitionKind;
  /** Id of a form in the forms file. */
  form: string;
  /** Main language of the form: 'hi' (when left out) or 'gu', the other one stands under it. 'en' is there but the film does not use it. */
  locale?: PaperLocale;
  durationSec: number;
}
/** Settings for the change into stage number `index`: forms and moves are both read round and round. */
export const paperTransitionForStage = (index: number, locale: PaperLocale = 'hi', durationSec = 2.4, o: { stageId?: string; kind?: string; /** Forms of the film; the example when left out. */ file?: PaperFormsFile } = {}): PaperTransitionConfig => {
  const n = PAPER_TRANSITION_KINDS.length, kind = PAPER_TRANSITION_KINDS.find((k) => k === o.kind) ?? PAPER_TRANSITION_KINDS[((Math.floor(index) % n) + n) % n];
  return { kind, form: formForStage(index, o.stageId, o.file ?? PAPER).id, locale, durationSec };
};

export const isPaperCovering = (p: number) => p >= PAPER_PHASES.covered && p <= PAPER_PHASES.opens;

/** Transparent canvas for paper that lies over film scenes. Same film response as CinemaCanvas, but no background and no vignette. */
const PaperCanvas: React.FC<{ fov: number; children: React.ReactNode }> = ({ fov, children }) => {
  const { width, height } = useVideoConfig(), scans = useScans(), fonts = useStudioFonts(DEFAULT_FONTS, ['body', 'serifForm', 'signageCivic']);
  return <AbsoluteFill style={{ filter: 'contrast(1.12) saturate(1.1)' }}>{scans && fonts && <ThreeCanvas width={width} height={height} shadows="soft" camera={{ fov, near: 0.004, far: 6 }} gl={{ antialias: true, alpha: true, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1.12 }}>{children}</ThreeCanvas>}</AbsoluteFill>;
};

/** Raking warm key from the upper left with a soft-edged cone, cool sky from the right, and a catcher that throws the paper's shadow on whatever is behind. */
const CopyStand: React.FC<{ y: number; shade: number; reach: number }> = ({ y, shade, reach }) => {
  const key = useMemo(() => { const l = new THREE.SpotLight('#ffd6a6', 1, 4, 0.62, 0.95, 1.4); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 0.12; l.shadow.camera.far = 2.6; l.shadow.bias = -0.0011; l.shadow.normalBias = 0.0014; l.shadow.radius = 4; return l; }, []);
  useLayoutEffect(() => () => key.dispose(), [key]);
  key.position.set(-0.52, y + 0.4, 0.5); key.target.position.set(0.02, y, 0); key.intensity = 3.4; setBackLight([-0.52, y + 0.4, 0.5], '#ffd6a6', 0.34);
  return (
    <group>
      <OfficeLight intensity={0.5} /><primitive object={key} /><primitive object={key.target} /><directionalLight position={[1.2, -0.2, 1]} color="#c4d6e4" intensity={0.5} />
      {shade > 0.01 && <mesh position={[0, y, -reach]} receiveShadow><planeGeometry args={[3, 3]} /><shadowMaterial color="#120a05" opacity={0.3 * shade} transparent depthWrite={false} /></mesh>}
    </group>
  );
};

/** Flat sheet with a round hole. */
const holed = (w: number, h: number, r: number, at: [number, number]) => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
  if (r > 0) { const c = new THREE.Path(); for (let i = 0; i <= 120; i++) { const a = -(i / 120) * Math.PI * 2, q = r * (1 + 0.012 * (noise(i / 3, 4, 6) - 0.5)); c[i ? 'lineTo' : 'moveTo'](at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q); } s.holes.push(c); }
  const g = new THREE.ShapeGeometry(s), p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g;
};
const HoledSheet: React.FC<{ maps: SheetMaps; r: number; at: [number, number] }> = ({ maps, r, at }) => {
  const g = useMemo(() => holed(maps.width, maps.height, r, at), [maps, r, at[0], at[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const rim = useMemo(() => { const q = new THREE.CylinderGeometry(r, r, 0.0009, 96, 1, true).rotateX(Math.PI / 2); return q; }, [r]);
  useLayoutEffect(() => () => { g.dispose(); rim.dispose(); }, [g, rim]);
  return <group><mesh geometry={g} material={paperMaterial(maps)} castShadow receiveShadow />{r > 0 && <mesh geometry={rim} position={[at[0], at[1], -0.00045]}><meshStandardMaterial color="#f3e8cc" roughness={1} side={THREE.BackSide} /></mesh>}</group>;
};
/** The round piece that falls out of the sheet, still carrying its print and its stamp. */
const Punched: React.FC<{ maps: SheetMaps; r: number; at: [number, number]; fall: number; children?: React.ReactNode }> = ({ maps, r, at, fall, children }) => {
  const g = useMemo(() => { const q = new THREE.CircleGeometry(r, 72), uv = q.getAttribute('uv') as THREE.BufferAttribute, p = q.getAttribute('position'); for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + at[0]) / maps.width + 0.5, (p.getY(i) + at[1]) / maps.height + 0.5); return q; }, [maps, r, at[0], at[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => g.dispose(), [g]);
  return <group position={[at[0] + 0.03 * fall, at[1] - 0.34 * fall * fall, -0.42 * fall]} rotation={[-2.5 * fall, 1.1 * fall, 0.35 * fall]}><mesh geometry={g} material={paperMaterial(maps)} castShadow receiveShadow />{children}</group>;
};

/** The two boards of a docket that opens like a pair of doors. */
export const GATE: [number, number] = [0.4, 0.4];
const HERO_R = 0.025;

interface Layout { form: PaperForm; portrait: boolean; tan: number; aspect: number }
/** Camera distance at which the sheet still fills the picture, and the height it looks at first. */
const framing = (kind: PaperTransitionKind, { form, portrait, tan, aspect }: Layout) => {
  const [w, h] = kind === 'folder-open' ? [0.33, 0.37] : form.size, dist = Math.min((w * 0.86) / (2 * tan * aspect), (h * 0.86) / (2 * tan)), half = dist * tan;
  const y = portrait ? 0 : kind === 'folder-open' ? 0.078 : kind === 'page-curl' ? -h / 2 + half + 0.012 : kind === 'split-reveal' ? h / 2 - half - 0.012 : clamp((form.stamp.at[1] - 0.5) * h, -h / 2 + half + 0.008, h / 2 - half - 0.008);
  return { dist, half, y };
};
/** Open signature line at the foot of the form: the last one is always left empty for the pen. */
const signSpot = (form: PaperForm): V3 => { const signs = form.blocks.find((b) => b.type === 'signs'), n = signs?.type === 'signs' ? signs.items.length : 2, [w, h] = form.size, room = w - 0.03, cw = room / n; return [-w / 2 + 0.015 + (n - 1) * cw + Math.min(cw - 0.008, 0.062) / 2 + 0.002, -h / 2 + (form.border ? 0.038 : 0.034), 0]; };

const PaperLayer: React.FC<{ config: PaperTransitionConfig; p: number; portrait: boolean; fov: number }> = ({ config: { kind, form: id, locale = 'hi' }, p, portrait, fov }) => {
  const { width, height } = useVideoConfig(), file = usePaperForms(), form = formById(id, file), [w, h] = form.size, tan = Math.tan((fov * Math.PI) / 360), aspect = width / height, { dist, half, y } = framing(kind, { form, portrait, tan, aspect });
  const maps = formSheet(form, locale, { file }), arrive = arrival(span(p, 0, PAPER_PHASES.covered - 0.012)), out = 1 - arrive, q = span(p, PAPER_PHASES.opens, 1), hero = span(p, PAPER_PHASES.covered, PAPER_PHASES.opens);
  // Arrival: the sheet comes in over the edge it has least paper to spare beyond, so it crosses the picture for most of
  // the move instead of covering it in a blink. It starts just outside, still bent by the air, turns flat and settles.
  const H = kind === 'folder-open' ? GATE[1] : h, side = y > 0.001 ? -1 : 1, lean = 0.4, near = 0.03 + (H / 2) * Math.sin(lean) + 0.5 * (H / 2) ** 2;
  const away = y + side * ((dist * 1.03 - near) * tan + (H / 2) * Math.cos(lean) + 0.004), tilt: V3 = [-lean * side * out, 0.12 * out * (kind === 'split-reveal' ? -1 : 1), 0.16 * (1 - settle(span(p, 0, PAPER_PHASES.covered), 1.1)) * (kind === 'page-curl' ? -1 : 1)], place: V3 = [0.03 * out, away * out, 0.03 * out];
  // Camera: a slow push all the way, then through the opening.
  const mark: [number, number] = [(form.stamp.at[0] - 0.5) * w, (form.stamp.at[1] - 0.5) * h];
  let eyeX = 0, eyeY = y, d = dist * (1.03 - 0.05 * smooth(span(p, 0.1, PAPER_PHASES.opens)));
  if (kind === 'folder-open') { const push = smooth(span(q, 0.15, 1)); eyeY = lerp(y, 0.05, push); d *= 1 - 0.28 * push; }
  if (kind === 'stamp-through') { const push = Math.pow(span(q, 0.03, 0.96), 1.15); const pan = smooth(span(q, 0, 0.42)); eyeX = lerp(0, mark[0], pan); eyeY = lerp(y, mark[1], pan); d *= Math.pow((HERO_R * 0.62) / (tan * Math.hypot(1, aspect)) / dist, push); }
  if (kind === 'split-reveal') d *= 1 - 0.3 * smooth(q);
  if (kind === 'page-curl') { eyeX = -0.004 * smooth(q); d *= 1 - 0.08 * smooth(q); }
  const flex: Deform = (x, yy) => [x, yy, 0.5 * out * yy * yy + 0.0009 * noise(x * 20 + 4, yy * 16, 2) + 0.012 * out * Math.sin(yy * 16 + p * 22)];

  const strike = stampStrike(span(p, 0.2, 0.56) * 1.75 * 60, 60, { drySec: 2.6, height: 0.04 }), sign = useMemo(() => signatureOn(7, 0.05, 0.0135), []);
  // The pen only draws the part of the cut that is in the picture, so the eye can follow it.
  const foot = clamp((h / 2 - (y - half - 0.02)) / h);
  const cut = useMemo<StrokePoint[]>(() => Array.from({ length: 60 }, (_, i) => [0.0012 * (noise((i * foot) / 7, 3, 5) - 0.5), h * (0.5 - (foot * i) / 59), 0.8] as const), [h, foot]);
  const torn = (v: number) => 0.5 + (0.0012 * (noise((1 - v) * 59 / 7, 3, 5) - 0.5) + 0.0009 * (noise(v * 90, 7, 2) - 0.5)) / w;
  // The roll has to leave the part of the sheet that is in the picture, no more: spread over the whole second half.
  const turn = portrait ? 0.62 : 0.4, reach = (Math.cos(turn) * w + Math.sin(turn) * h) / 2, last = -Math.cos(turn) * half * aspect - Math.sin(turn) * (y + half) - 0.012, gone = clamp((reach * 1.02 - last) / (reach * 2.14));
  const rollAway = (t: number) => curlPose(gone * (0.25 * smooth(clamp(t / 0.88)) + 0.75 * Math.pow(clamp(t / 0.88), 1.35)), w, h, turn, 0.02);
  const spot = signSpot(form), gate = docketTexture(form, locale, GATE, true, file), shake = kind === 'stamp-through' ? strike.shake : 0, curled = kind === 'page-curl' ? rollAway(q) : null;
  const shade = kind === 'stamp-through' ? 1 - smooth(span(q, 0.25, 0.7)) : 1 - smooth(span(q, 0.25, 0.75));

  return (
    <group>
      <LensCamera position={[eyeX + shake, eyeY + shake * 0.6, Math.max(0.01, d)]} lookAt={[kind === 'page-curl' ? eyeX * 0.4 : eyeX, eyeY, -1]} fov={fov} />
      <CopyStand y={y} shade={shade} reach={kind === 'folder-open' ? 0.05 : 0.035} />
      <group position={place} rotation={tilt}>
        {kind === 'page-curl' && <>
          <PaperSheet maps={maps} pose={`${p}`} shape={{ w, h, nu: 64, nv: 90, deform: (x, yy) => { const f = flex(x, yy); if (!q) return f; const c = pageCurl(x, yy, curled!); return [c[0], c[1], c[2] + f[2]]; } }} />
          {hero > 0 && <group position={[spot[0], spot[1], curled && q ? 0 : INK_LIFT]}><PenLine points={sign} progress={span(hero, 0.12, 0.82)} pen={hero < 0.999} bend={curled && q ? (x, yy) => { const c = pageCurl(x + spot[0], yy + spot[1], curled); return [c[0] - spot[0], c[1] - spot[1], c[2]]; } : undefined} /></group>}
        </>}
        {kind === 'split-reveal' && <>
          {[-1, 1].map((s) => {
            const roll = curlPose(0, w, h, 0, 0.0115), go = 0.35 * smooth(q) + 0.65 * Math.pow(q, 1.7), front = lerp(0.001, -w * 0.62, go);
            return <group key={s}><PaperSheet maps={maps} pose={`${s}${p}`} shape={{ w, h, nu: 60, nv: 80, seed: s + 3, ...(s < 0 ? { right: torn } : { left: torn }), deform: (x, yy) => { const f = flex(x, yy); if (!q) return f; const c = pageCurl(x * -s, yy, { ...roll, radius: 0.0115 + 0.006 * go, front: front + 0.004 * noise(yy * 22, s * 3, 4) * go }); return [c[0] * -s, c[1], c[2] + f[2]]; } }} /></group>;
          })}
          {hero > 0 && q < 0.09 && <group position={[0, 0, INK_LIFT]}><PenLine points={cut} progress={span(hero, 0.05, 0.9)} width={0.0013} pen={hero < 0.98} color="#7a1b18" /></group>}
        </>}
        {kind === 'stamp-through' && <>
          {q <= 0 ? <PaperSheet maps={maps} pose={`${p}`} shape={{ w, h, deform: flex }} /> : <HoledSheet maps={maps} r={HERO_R * 1.005} at={mark} />}
          {q > 0 && q < 0.9 && <Punched maps={maps} r={HERO_R} at={mark} fall={easeIn(span(q, 0.02, 0.75), 1.5)}><StampMark form={form} locale={locale} pose={strike} r={HERO_R * 0.985} position={[0, 0, 0.0004]} rotationZ={form.stamp.turn} /></Punched>}
          {q <= 0 && <StampMark form={form} locale={locale} pose={strike} r={HERO_R * 0.985} position={[mark[0], mark[1], 0.0016]} rotationZ={form.stamp.turn} />}
          {p > PAPER_PHASES.covered * 0.9 && q <= 0 && <group position={[mark[0], mark[1], 0.0014]} rotation={[Math.PI / 2, 0, 0]}><group position={[0.32 * easeIn(1 - span(p, 0.2, 0.33), 2) + 0.42 * easeIn(span(p, 0.455, 0.545), 1.6), 0.16 * easeIn(span(p, 0.44, 0.54), 2), 0]} scale={HERO_R / 0.019}><StrikingStamp pose={strike} yaw={0.7} /></group><DustPuff since={strike.since} count={40} /></group>}
        </>}
        {kind === 'folder-open' && [-1, 1].map((s) => {
          const lead = s < 0 ? 0 : 0.012, a = folderOpen(span(q, lead, 0.95 + lead)), bw = GATE[0] / 2;
          // Each board swings on its outer edge, out towards the camera.
          return <group key={s} position={[s * bw, 0, 0]} rotation={[0, s * a, 0]}><DocketBoard map={gate} size={[bw - 0.0001, GATE[1]]} part={s < 0 ? [0, 0.5] : [0.5, 1]} mirror={s > 0} eyeletX={[]} thick={0.0022} /></group>;
        })}
        {/* Behind the seam until the boards move, so no light shows between them. */}
        {kind === 'folder-open' && q <= 0 && <mesh position={[0, 0, -0.002]}><planeGeometry args={[0.006, GATE[1]]} /><meshBasicMaterial color="#140c06" /></mesh>}
        {kind === 'folder-open' && q < 0.55 && <group position={[0, 0.035, 0.0015 + 0.1 * easeIn(span(q, 0.05, 0.5), 2)]}><Ribbon pose={ribbonUntie(span(p, 0.3, 0.6))} half={0.2} size={0.04} width={0.013} /></group>}
      </group>
    </group>
  );
};

/**
 * Goes from one film scene to the next through a sheet of paper. The scenes are passed as plain nodes and never
 * touched: `incoming` is drawn behind, the paper lies on top on its own transparent canvas, and the opening in the
 * paper is real transparency. Each scene is mounted only while it can be seen, so at most one is drawn with the paper.
 * Leave both scenes out to use it as a layer over a timeline that changes scene by itself at about progress 0.5.
 */
export const PaperTransition: React.FC<{ config: PaperTransitionConfig; /** 0..1 */ progress: number; outgoing?: React.ReactNode; incoming?: React.ReactNode; grain?: number; /** Prints the draw cost of the paper canvas under this name (tests only). */ stats?: string }> = ({ config, progress, outgoing, incoming, grain = 0.07, stats }) => {
  const { width, height } = useVideoConfig(), forms = usePaperForms(), p = clamp(progress), portrait = height > width, fov = lensMmToFovDeg(portrait ? 62 : 46, portrait);
  return (
    <AbsoluteFill>
      {outgoing !== undefined && p < PAPER_PHASES.covered + 0.02 && <AbsoluteFill>{outgoing}</AbsoluteFill>}
      {incoming !== undefined && p > PAPER_PHASES.opens - 0.03 && <AbsoluteFill>{incoming}</AbsoluteFill>}
      {p > 0 && p < PAPER_PHASES.clear && <PaperCanvas fov={fov}><PaperForms.Provider value={forms}><PaperLayer config={config} p={p} portrait={portrait} fov={fov} />{stats && <RenderStats label={stats} />}</PaperForms.Provider></PaperCanvas>}
      {isPaperCovering(p) && <PaperGrain strength={grain} />}
    </AbsoluteFill>
  );
};

/** What a film timeline hands to a paper move that lies over its cut. MasterComposition's TransitionOverlayProps fits it. */
export interface PaperMoveProps { progress: number; /** Hindi when left out. */ locale?: PaperLocale; index: number; paper?: string; to: { id: string } }
const PaperMove = ({ progress, locale = 'hi', index, paper, to }: PaperMoveProps) => <PaperTransition config={paperTransitionForStage(index, locale, 2.4, { stageId: to.id, kind: paper, file: usePaperForms() })} progress={progress} />;
/** One entry per move for the film's `transition.paper` names; `default` takes the next move in turn. */
export const PAPER_MOVES: Record<PaperTransitionKind | 'default', typeof PaperMove> = { default: PaperMove, 'page-curl': PaperMove, 'folder-open': PaperMove, 'stamp-through': PaperMove, 'split-reveal': PaperMove };
