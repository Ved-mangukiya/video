import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { DEFAULT_FONTS } from '../config/defaults';
import { CinemaSplineCamera } from '../lifeInMotion/cameraRigs';
import { Stage08OldAge } from '../lifeInMotion/stages/LifeStages02To08';
import { LIFE_STAGES, lensMmToFovDeg } from '../lifeInMotion/worldConstants';
import { LensCamera, RenderStats } from '../surat/world/WorldQA';
import { useStudioFonts } from '../utils/loadFonts';
import { CinemaCanvas } from '../world/CinemaCanvas';
import { ChamferCut, HairlinePointers, LightConeShade, PaperGrain, screenPoint, type Pointer } from './editorial';
import { formById, formsFromConfig, PAPER, type PaperFormsInput, type PaperLocale } from './forms';
import { PaperForms } from './formsContext';
import { DESK, DocketShot, FlatLay, OfficeSet } from './OfficeSet';
import { drawerSlide, lerp, curlPose, pageCurl, smooth, stampStrike, STAMP, type StampPose, type V3 } from './motion';
import { handled, PaperSheet } from './PaperSheet';
import { formSheet } from './paperStock';
import { officeDrawerAt } from './paperCues';
import { PaperTransition, type PaperTransitionConfig } from './PaperTransition';
import { PAPER_TRANSITION_KINDS } from './phases';

type View = { eye: V3; at: V3; lens: number };
interface PaperShot { file: string; locale: PaperLocale; form?: string; view?: View; kind: 'form' | 'desk' | 'drawer' | 'tie' | 'stamp' | 'ink' | 'folder' | 'curl' | 'pointers' | 'cut' | 'transition'; k?: number; stamp?: StampPose; config?: PaperTransitionConfig }
const top = DESK.top, FLAT: Record<'land' | 'port', View> = { land: { eye: [0.012, top + 0.66, 0.2], at: [0.004, top, 0.008], lens: 40 }, port: { eye: [0.006, top + 0.66, 0.13], at: [0.002, top, 0.004], lens: 56 } };
/** Seconds after the blow; negative before it. */
const blow = (since: number, drySec = 5) => stampStrike((STAMP.impactSec + since) * 60, 60, { drySec });

export const paperShots = (portrait: boolean): PaperShot[] => {
  const flat = portrait ? FLAT.port : FLAT.land, wide: View = portrait ? { eye: [0.5, 1.5, 2.5], at: [-0.08, 1.2, -0.7], lens: 30 } : { eye: [0.78, 1.36, 2.35], at: [-0.1, 1.24, -0.8], lens: 25 }, macro: View = portrait ? { eye: [0.3, top + 0.34, 0.62], at: [-0.1, top + 0.05, -0.08], lens: 42 } : { eye: [0.27, top + 0.3, 0.6], at: [-0.13, top + 0.09, -0.08], lens: 36 };
  const deed = formById('birth_slip'), mark: V3 = [(deed.stamp.at[0] - 0.5) * deed.size[0], top + 0.006, -(deed.stamp.at[1] - 0.5) * deed.size[1]], near = (dx: number, dy: number, dz: number, lens: number, up = 0): View => ({ eye: [mark[0] + dx, mark[1] + dy, mark[2] + dz], at: [mark[0], mark[1] + up, mark[2]], lens });
  const side = near(0.06, 0.15, 0.27, portrait ? 44 : 41, 0.042), ink = near(0.02, 0.075, 0.085, portrait ? 60 : 48);
  return [
    ...PAPER.forms.flatMap((f) => (['hi', 'gu'] as const).map((locale): PaperShot => ({ file: `form_${f.id}_${locale}`, kind: 'form', form: f.id, locale, view: flat }))),
    { file: 'desk_wide', kind: 'desk', form: 'scholarship', locale: 'hi', view: wide }, { file: 'desk_macro', kind: 'desk', form: 'property_deed', locale: 'hi', view: macro },
    { file: 'stamp_before', kind: 'stamp', form: 'birth_slip', locale: 'hi', view: side, stamp: blow(-0.08) }, { file: 'stamp_impact', kind: 'stamp', form: 'birth_slip', locale: 'hi', view: side, stamp: blow(0.035) }, { file: 'stamp_after', kind: 'stamp', form: 'birth_slip', locale: 'hi', view: side, stamp: blow(0.42) },
    { file: 'ink_wet', kind: 'ink', form: 'birth_slip', locale: 'hi', view: ink, stamp: { ...blow(0.2), y: 1, since: 9 } }, { file: 'ink_dry', kind: 'ink', form: 'birth_slip', locale: 'hi', view: ink, stamp: { ...blow(8), y: 1, since: 9 } },
    ...([['closed', 0], ['half', 0.5], ['open', 1]] as const).map(([n, k]): PaperShot => ({ file: `folder_${n}`, kind: 'folder', form: 'degree_folder', locale: 'hi', k, view: { eye: [k * -0.06 + 0.01, top + 0.62, 0.42], at: [k * -0.1, top + 0.02, 0.02], lens: portrait ? 40 : 38 } })),
    ...[0.25, 0.5, 0.75].map((k): PaperShot => ({ file: `curl_${k * 100}`, kind: 'curl', form: 'school_admission', locale: 'hi', k, view: { eye: [0.09, top + 0.52, 0.36], at: [0, top + 0.01, 0.012], lens: portrait ? 50 : 40 } })),
    ...PAPER_TRANSITION_KINDS.flatMap((kind, i) => [0.25, 0.5, 0.75].map((k): PaperShot => ({ file: `tr_${kind}_${k * 100}`, kind: 'transition', locale: i % 2 ? 'gu' : 'hi', k, config: { kind, form: ['scholarship', 'school_admission', 'birth_slip', 'property_deed'][i], locale: i % 2 ? 'gu' : 'hi', durationSec: 2.6 } }))),
    { file: 'editorial_pointers', kind: 'pointers', form: 'scholarship', locale: 'hi', view: flat },
    { file: 'editorial_cut', kind: 'cut', form: 'closing_folio', locale: 'hi', view: flat, k: portrait ? 0.62 : 0.5 },
    { file: 'office_clerk', kind: 'desk', form: 'scholarship', locale: 'hi', view: portrait ? { eye: [0.42, 1.36, 0.95], at: [-0.04, 0.98, -0.5], lens: 34 } : { eye: [0.46, 1.34, 0.82], at: [-0.04, 1.0, -0.5], lens: 34 } },
    { file: 'clerk_hands', kind: 'desk', form: 'scholarship', locale: 'hi', view: { eye: [-0.42, 1.12, 0.22], at: [0.02, 0.81, -0.4], lens: portrait ? 40 : 45 } },
    ...[0, 0.5, 1].map((k): PaperShot => ({ file: `drawer_${k * 100}`, kind: 'drawer', form: 'scholarship', locale: 'hi', k, view: { eye: [-0.55, 1.5, 0.35], at: [-1.45, 1.2, -1.4], lens: portrait ? 34 : 32 } })),
    ...[0.62, 0.8, 1].map((k): PaperShot => ({ file: `tie_${k * 100}`, kind: 'tie', form: 'pension_file', locale: 'hi', k, view: { eye: [0.01, top + 0.5, 0.34], at: [0, top + 0.02, 0.01], lens: portrait ? 44 : 42 } })),
  ];
};

const POINTS: Array<Omit<Pointer, 'from' | 'to'> & { on: [number, number]; land: [number, number]; port: [number, number] }> = [
  { on: [0.33, 0.77], land: [0.2, 0.27], port: [0.1, 0.075], label: { en: 'Her own name', hi: 'उसका अपना नाम', gu: 'એનું પોતાનું નામ' } },
  { on: [0.86, 0.69], land: [0.8, 0.2], port: [0.6, 0.055], delay: 0.2, label: { en: 'One photograph', hi: 'एक तस्वीर', gu: 'એક તસવીર' } },
  { on: [0.72, 0.17], land: [0.78, 0.8], port: [0.5, 0.955], delay: 0.4, label: { en: 'One yes', hi: 'एक हाँ', gu: 'એક હા' } },
];

/** An existing home scene, seen through the paper. */
const HomeScene: React.FC<{ portrait: boolean; time: number }> = ({ portrait, time }) => {
  const meta = LIFE_STAGES[7];
  return <CinemaCanvas fov={lensMmToFovDeg(portrait ? 30 : meta.lensMm, portrait)}><CinemaSplineCamera progress={0.3} time={time} keyframes={[{ position: [2.4, 1.55, 2.8], lookAt: [-0.2, 1.15, -1.6] }, { position: [1.4, 1.48, 1.4], lookAt: [0.2, 1.18, -2] }]} /><Stage08OldAge time={time} /></CinemaCanvas>;
};
const DeskScene: React.FC<{ portrait: boolean; time: number; locale: PaperLocale; push?: number; drawer?: number }> = ({ portrait, time, locale, push = 0, drawer = 0 }) => {
  const fov = lensMmToFovDeg(portrait ? 34 : 32, portrait), k = smooth(push), eye: V3 = [lerp(0.55, 0.25, k), lerp(1.4, 1.3, k), lerp(1.6, 1.1, k)];
  return <CinemaCanvas fov={fov}><LensCamera position={eye} lookAt={[-0.05, lerp(0.98, 0.92, k), lerp(-0.4, -0.25, k)]} fov={fov} /><OfficeSet time={time} locale={locale} drawer={drawer} /></CinemaCanvas>;
};

/** One shot per frame, so a single browser can render the whole set. */
export const PaperWorldQA: React.FC<{ portrait?: boolean; only?: string }> = ({ portrait = false, only }) => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig(), shots = useMemo(() => paperShots(portrait).filter((s) => !only || only.split(',').some((o) => s.file.includes(o))), [portrait, only]), s = shots[Math.min(shots.length - 1, f)], fonts = useStudioFonts(DEFAULT_FONTS, ['body', 'serifForm', 'signageCivic']), time = 2.3;
  if (!fonts) return null;
  if (s.config) return <AbsoluteFill style={{ backgroundColor: '#201a14' }}><PaperTransition config={s.config} progress={s.k!} outgoing={<DeskScene portrait={portrait} time={time} locale={s.locale} />} incoming={<HomeScene portrait={portrait} time={time} />} /></AbsoluteFill>;
  const view = s.view!, form = formById(s.form!), fov = lensMmToFovDeg(view.lens, portrait), [w, h] = form.size, maps = s.kind === 'curl' ? formSheet(form, s.locale) : null, curl = curlPose(s.k ?? 0, w, h, 0.62, 0.02), bend = handled(w, h, 3, 0.8);
  return (
    <AbsoluteFill style={{ backgroundColor: '#201a14' }}>
      <CinemaCanvas key={s.file} fov={fov} near={0.01} far={14} saturation={1.1}>
        <LensCamera position={view.eye} lookAt={view.at} fov={fov} />
        {(s.kind === 'desk' || s.kind === 'drawer') && <OfficeSet time={time} locale={s.locale} form={form} drawer={s.k} clerk={s.file !== 'desk_macro'} />}
        {(s.kind === 'form' || s.kind === 'pointers' || s.kind === 'cut') && <FlatLay form={form} locale={s.locale} time={time} tools={s.kind !== 'pointers'} />}
        {(s.kind === 'stamp' || s.kind === 'ink') && <FlatLay form={form} locale={s.locale} time={time} stamp={s.stamp} tools={s.kind === 'stamp'} />}
        {s.kind === 'folder' && <DocketShot form={form} locale={s.locale} time={time} untie={s.k ? 1 : 0} open={(s.k ?? 0) * 2.95} />}
        {s.kind === 'tie' && <DocketShot form={form} locale={s.locale} time={time} untie={0} open={0} close={s.k} />}
        {maps && <FlatLay form={form} locale={s.locale} time={time} sheet={<><PaperSheet maps={formSheet(formById('scholarship'), s.locale)} shape={{ w: 0.215, h: 0.33 }} position={[0, 0, 0.0036]} /><PaperSheet maps={maps} pose={s.k} shape={{ w, h, nu: 70, nv: 100, deform: (x, y) => { const c = pageCurl(x, y, curl), b = bend(x, y); return [c[0], c[1], c[2] + b[2]]; } }} position={[0, 0, 0.0052]} /></>} />}
        <RenderStats label={s.file} />
      </CinemaCanvas>
      {s.kind !== 'desk' && s.kind !== 'drawer' && <LightConeShade strength={0.3} />}
      {s.kind === 'cut' && <ChamferCut open={s.k!}><HomeScene portrait={portrait} time={time} /></ChamferCut>}
      {s.kind === 'pointers' && <HairlinePointers locale={s.locale} time={9} items={POINTS.map((p) => ({ label: p.label, delay: p.delay, from: screenPoint([(p.on[0] - 0.5) * w, top + 0.004, -(p.on[1] - 0.5) * h], view.eye, view.at, fov, width / height), to: portrait ? p.port : p.land }))} />}
      <PaperGrain strength={0.06} />
    </AbsoluteFill>
  );
};
export const paperShotCount = (portrait: boolean) => paperShots(portrait).length;

/** Six seconds: the records office, a paper move, then a living home. */
export const PaperTransitionDemo: React.FC<{ config?: PaperTransitionConfig; /** Own forms, as in `paperForms` of a film config. */ paperForms?: PaperFormsInput; /** Only the paper, over a plain ground. */ bare?: boolean; stats?: boolean }> = ({ bare, stats, paperForms, config = { kind: 'folder-open', form: 'pension_file', locale: 'hi', durationSec: 2.8 } }) => {
  const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), t = f / fps, from = 1.6, portrait = height > width, p = (t - from) / config.durationSec, time = t + 1, seen = from + 0.26 * config.durationSec, label = stats ? `${config.kind} ${p.toFixed(3)}` : undefined;
  if (bare) return <PaperForms.Provider value={formsFromConfig(paperForms)}><AbsoluteFill style={{ backgroundColor: p < 0.5 ? '#5d6a5c' : '#b98d62' }}><PaperTransition config={config} progress={p} stats={label} /></AbsoluteFill></PaperForms.Provider>;
  return <AbsoluteFill style={{ backgroundColor: '#201a14' }}><PaperTransition config={config} progress={p} stats={label} outgoing={<DeskScene portrait={portrait} time={time} locale={config.locale ?? 'hi'} push={t / (from + 0.8)} drawer={drawerSlide(t - officeDrawerAt(seen))} />} incoming={<HomeScene portrait={portrait} time={time} />} /></AbsoluteFill>;
};
