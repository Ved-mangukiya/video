/**
 * Runs the real compositions in Node, without a GPU or a browser, and reports where the camera and every
 * prop are at each moment. Sound cues are derived from this, so they follow the scene code when it changes.
 *
 * React, Remotion and the fiber hooks are replaced by a tiny element walker; texture painting is stubbed.
 * Geometry, positions, the camera spline, the walk cycle and the cloth wind are the project's own code.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Painting only: replaced by a stub that answers any import. */
const PAINT = /(suratTextures|surfaces|scans|proceduralPBR|AgedMaterial|humans\/materials|SceneAudio)(\.tsx?)?$/;
/** Recorded with their world position, not descended into. */
const LEAF = /^(Human|Newborn|Tree|Curtain|CeilingFan|WallClock|AmbientBird|MirrorSurface|.*(Ambulance|Rickshaw|Scooter|Sedan|Bike|Motorcycle|Bus|Truck).*)$/;
/** Not worth recording: plain shapes and light rigs. */
// HumanFigure only looks a role up; the Human inside it is what gets recorded.
const NOISE = /^(HumanFigure|Block|Board|Plate|Crease|Bills|Neighbours|HeapView|Rod|Turned|Grounding|Paper|AgedMaterial|RoomCreases|Outdoors|Indoors|RoomInside|SkyDome|Sun|Outlook|Backdrop|SubtleStageCaption|SceneAudio|CinemaCanvas|AbsoluteFill|ThreeCanvas|StageRunner|CinemaSplineCamera|CameraRig)$/;

/** Placed by a plain group around it, or by numbers of its own: recorded and descended into. */
const MARK = /^(ShopRow|ChaiStall|Rainfall|RoofDrips)$/;

/** Light and sky need a renderer: only their children are visited. */
const PASS = /^(Outdoors|Indoors|RoomInside|SkyDome|Sun|Backdrop|MirrorSurface|RoomCreases|Grounding)$/;

const REACT = `
  const G = globalThis.__probe;
  const hook = (make, deps) => {
    const key = G.path + '#' + G.hook++, old = G.memo.get(key);
    if (old && deps && old.deps && deps.length === old.deps.length && deps.every((d, i) => Object.is(d, old.deps[i]))) return old.value;
    const value = make(); G.memo.set(key, { deps, value }); return value;
  };
  const el = (type, props, key) => ({ $el: true, type, props: props || {}, key });
  const Fragment = 'fragment';
  const React = {
    Fragment, StrictMode: Fragment, Suspense: Fragment,
    createElement: (t, p, ...c) => el(t, { ...p, ...(c.length ? { children: c.length === 1 ? c[0] : c } : {}) }, p && p.key),
    useMemo: hook, useCallback: (f) => f, useRef: (v = null) => hook(() => ({ current: v }), []),
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useReducer: (r, v) => [v, () => {}],
    useEffect: () => {}, useLayoutEffect: () => {}, useInsertionEffect: () => {}, useId: () => 'id',
    memo: (c) => c, forwardRef: (c) => c, lazy: () => Fragment, createContext: (v) => ({ v, Provider: Fragment }), useContext: (c) => c.v,
    Children: { map: (c, f) => [c].flat().map(f), toArray: (c) => [c].flat() }, isValidElement: (e) => !!(e && e.$el), cloneElement: (e, p) => el(e.type, { ...e.props, ...p }, e.key),
  };
  module.exports = Object.assign({}, React, { default: React, __esModule: true, jsx: el, jsxs: el, jsxDEV: el });`;
const REMOTION = `
  const G = globalThis.__probe, real = require('remotion/no-react');
  module.exports = { __esModule: true, AbsoluteFill: 'fragment', Sequence: 'sequence', Composition: 'composition', Still: 'composition', Folder: 'fragment',
    useCurrentFrame: () => G.frame, useVideoConfig: () => G.config,
    interpolate: real.NoReactInternals.interpolate || real.interpolate, Easing: real.Easing || require('./node_modules/remotion/dist/cjs/easing.js').Easing, spring: real.spring, random: real.random,
    staticFile: (f) => f, getStaticFiles: () => [], continueRender: () => {}, delayRender: () => 0, Audio: 'nothing', Html5Audio: 'nothing', Img: 'nothing', registerRoot: () => {} };`;
// esbuild copies own keys but keeps the prototype, so the catch-all answers from there.
const ANY = `
  const thing = new Proxy(() => {}, { get: (t, k) => (k === 'userData' ? {} : k === 'then' || typeof k === 'symbol' ? undefined : thing), set: () => true, apply: () => thing });
  module.exports = Object.create(new Proxy({}, { get: (t, k) => (k === '__esModule' ? true : typeof k === 'symbol' ? undefined : () => thing) }));`;
const FIBER = `
  const G = globalThis.__probe;
  module.exports = Object.assign(Object.create(new Proxy({}, { get: (t, k) => (typeof k === 'symbol' ? undefined : 'nothing') })),
    { useThree: (f) => (f ? f(G.three) : G.three), useFrame: () => {}, ThreeCanvas: 'fragment', Canvas: 'fragment', extend: () => {}, __esModule: true });`;

const stubs = (keep) => ({
  name: 'probe-stubs',
  setup(b) {
    const as = (filter, name) => b.onResolve({ filter }, () => ({ path: name, namespace: 'probe' }));
    as(/^react(\/jsx(-dev)?-runtime)?$/, 'react'); as(/^remotion$/, 'remotion');
    as(/^(@react-three\/|@remotion\/|gsap|postprocessing)/, 'fiber');
    b.onResolve({ filter: /^\./ }, (a) => (PAINT.test(a.path) && !keep?.test(a.path) ? { path: 'any', namespace: 'probe' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'probe' }, (a) => ({ contents: { react: REACT, remotion: REMOTION, any: ANY, fiber: FIBER }[a.path], loader: 'js', resolveDir: ROOT }));
  },
});

const canvasStub = () => {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 1 : any), set: () => true, apply: () => any });
  const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (_x, _y, w = _x || 1, h = _y || 1) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }) : () => any), set: () => true });
  return { width: 1, height: 1, style: {}, getContext: () => ctx, toDataURL: () => '', addEventListener: () => {} };
};

let loaded;
/** Bundles the given exports for Node. Without an argument: the whole film, for the sound cues. `keep`: painting files that are needed after all. */
export const load = async (entry, keep) => {
  if (loaded) return loaded;
  const out = await esbuild.build({
    stdin: {
      contents: entry ?? `export { RemotionRoot } from './src/Root'; export { getPerson } from './src/humans/humanMesh';
        export { solvePose, stridePeriod, legLength, hash } from './src/humans/pose'; export { footShape } from './src/characters/gait'; export * as THREE from 'three';
        export * as layout from './src/surat/world/worldLayout'; export * as traffic from './src/surat/world/traffic'; export { LOOSE_PROPS } from './src/surat/StreetLife';
        export { heartPhase } from './src/lifeInMotion/stages/hospital/equipment';`,
      resolveDir: ROOT, loader: 'ts',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', keepNames: true, jsx: 'automatic', logLevel: 'silent', plugins: [stubs(keep)],
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-probe-'));
  const file = path.join(dir, 'scene.cjs');
  // `remotion/no-react` is bundled from the project's own copy, so nothing is resolved from the temp folder.
  fs.writeFileSync(file, out.outputFiles[0].text);
  globalThis.document ??= { createElement: canvasStub, createElementNS: canvasStub };
  globalThis.__probe = { frame: 0, config: { fps: 30, width: 1920, height: 1080, durationInFrames: 1 }, memo: new Map(), path: '', hook: 0, three: null };
  try { loaded = await import(pathToFileURL(file).href); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  loaded = loaded.default ?? loaded;
  const { THREE } = loaded, warn = console.warn;
  console.warn = (...a) => { if (!String(a[0]).startsWith('THREE.')) warn(...a); };
  globalThis.__probe.three = { camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene(), gl: {}, size: { width: 1920, height: 1080 }, invalidate: () => {} };
  return loaded;
};

const plainProps = (props) => Object.fromEntries(Object.entries(props).filter(([k, v]) => k !== 'children' && k !== 'time' && (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || (Array.isArray(v) && v.every((x) => typeof x === 'number')))));
const shopsOf = (props) => (Array.isArray(props.shops) ? { shops: props.shops.map(({ kind, awning, shutter = 0 }) => ({ kind, awning: !!awning, shutter })) } : {});
const feetOf = (props) => (props.outfit && typeof props.outfit === 'object' ? { feet: props.outfit.feet ?? 'bare', cane: !!props.outfit.cane, satchel: !!props.outfit.satchel, look: `${props.outfit.top?.look?.color}/${props.outfit.hair?.style}/${props.hairColor ?? ''}` } : {});

/** Walks one frame. Returns recorded objects plus the sequence they were found in. */
const walk = (THREE, element, frame, config) => {
  const G = globalThis.__probe, found = [], count = new Map();
  const matrixOf = (p, parent) => {
    const m = new THREE.Matrix4(), at = p.position ?? p.at ?? [0, 0, 0], r = p.rotation ?? [0, p.rotationY ?? p.ry ?? 0, 0];
    const v = Array.isArray(at) ? new THREE.Vector3(...at) : at, s = p.scale ?? 1;
    m.compose(v, new THREE.Quaternion().setFromEuler(Array.isArray(r) ? new THREE.Euler(...r) : r), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    return parent.clone().multiply(m);
  };
  const record = (component, name, props, m, seq) => {
    const base = `${seq?.id ?? ''}|${name}`, n = count.get(base) ?? 0;
    count.set(base, n + 1);
    const e = m.elements;
    found.push({ id: n ? `${name}#${n + 1}` : name, component, seq: seq?.id ?? null, at: [e[12], e[13], e[14]], ry: Math.atan2(e[8], e[10]), props: { ...plainProps(props), ...feetOf(props), ...shopsOf(props) } });
  };
  const visit = (node, parent, seq, trail) => {
    if (node === null || node === undefined || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((c, i) => visit(c, parent, seq, `${trail}/${c?.key ?? i}`)); return; }
    if (!node.$el) return;
    const { type, props } = node;
    if (type === 'nothing' || type === 'composition') return;
    if (type === 'sequence') {
      const from = props.from ?? 0, len = props.durationInFrames ?? Infinity, was = G.frame, cfg = G.config;
      G.sequences.set(String(node.key ?? from), { from, len });
      if (G.frame < from || G.frame >= from + len) return;
      G.frame -= from; G.config = { ...cfg, durationInFrames: Math.min(len, cfg.durationInFrames) };
      visit(props.children, parent, { id: String(node.key ?? from), from, len }, `${trail}/s${from}`);
      G.frame = was; G.config = cfg;
      return;
    }
    if (typeof type === 'function') {
      const name = type.name || 'Anonymous', placed = props.position || props.at;
      if (LEAF.test(name) || MARK.test(name) || (placed && !NOISE.test(name))) record(name, props.name ?? name, props, matrixOf(props, parent), seq);
      if (LEAF.test(name)) return;
      // Air-conditioners are instances inside a whole block of houses, not components of their own.
      if (name === 'FacadeView') for (const p of props.set.parts) if (p.part === 'ac') { const m = parent.clone().multiply(p.matrix); record('AirConditioner', 'AirConditioner', { block: props.name }, m, seq); }
      if (PASS.test(name)) { visit(props.children, parent, seq, `${trail}/${name}`); return; }
      const here = `${trail}/${name}`;
      G.path = here; G.hook = 0;
      const drawn = type(props);
      // Drips: where each drop lets go, the ground under it, and the two numbers that time it.
      if (name === 'Drips') {
        if (!trail.includes('RoofDrips')) record(name, name, props, parent, seq); // the hospital porch hangs its own drips; the street's belong to RoofDrips
        const g = [drawn.props.children].flat()[0].props.geometry; Object.assign(found.at(-1).props, { from: [...g.getAttribute('aFrom').array], seed: [...g.getAttribute('aSeed').array] });
      }
      visit(drawn, parent, seq, here);
      return;
    }
    if (typeof type !== 'string') return;
    const m = type === 'group' || type === 'mesh' ? matrixOf(props, parent) : parent;
    if (type === 'group' && props.name) record('group', props.name, props, m, seq);
    visit(props.children, m, seq, `${trail}/${type}`);
  };
  G.frame = frame; G.config = config;
  visit(element, new THREE.Matrix4(), null, '');
  const cam = G.three.camera, dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  return { found, camera: [cam.position.x, cam.position.y, cam.position.z, Math.atan2(dir.x, -dir.z)] };
};

const listCompositions = (root) => {
  const all = [];
  const visit = (n) => { if (Array.isArray(n)) n.forEach(visit); else if (n?.$el) { if (n.type === 'composition') all.push(n.props); else visit(n.props.children); } };
  globalThis.__probe.path = 'root'; globalThis.__probe.hook = 0;
  visit(root());
  return all;
};

/**
 * Samples a composition. Returns one entry per <Sequence> (or one for the whole composition), each with
 * local-time camera track [t, x, y, z, yaw] and objects { id: { component, props, ry, track: [[t, x, y, z]] } }.
 */
export const probeComposition = async (id, stepFrames = 3) => {
  const { RemotionRoot, THREE } = await load();
  const comp = listCompositions(RemotionRoot).find((c) => c.id === id);
  if (!comp) throw new Error(`Composition ${id} is not registered in src/Root.tsx`);
  const { fps, durationInFrames, width, height } = comp;
  globalThis.__probe.memo.clear();
  const scenes = new Map(), sequences = (globalThis.__probe.sequences = new Map());
  const sample = (f) => {
    const { found, camera } = walk(THREE, { $el: true, type: comp.component, props: comp.defaultProps ?? {} }, f, { fps, durationInFrames, width, height, id });
    const seqId = found.find((o) => o.seq)?.seq ?? id;
    if (!scenes.has(seqId)) scenes.set(seqId, { id: seqId, composition: id, fps, fromSec: f / fps, endSec: 0, camera: [], objects: {} });
    const s = scenes.get(seqId), t = f / fps - s.fromSec;
    s.endSec = (f + 1) / fps;
    s.camera.push([t, ...camera]);
    for (const o of found) {
      const e = (s.objects[o.id] ??= { component: o.component, props: o.props, ry: o.ry, track: [] });
      const last = e.track.at(-1);
      if (last && last.slice(1).every((v, i) => Math.abs(v - o.at[i]) < 1e-6)) e.still = t; else { if (e.still !== undefined) e.track.push([e.still, ...last.slice(1)]); delete e.still; e.track.push([t, ...o.at]); }
    }
  };
  sample(0);
  // Every sequence is sampled on its first and last frame too, so tracks cover its whole length.
  const edges = new Set([durationInFrames - 1, ...[...sequences.values()].flatMap((q) => [q.from, q.from + q.len - 1])]);
  for (let f = 1; f < durationInFrames; f++) if (f % stepFrames === 0 || edges.has(f)) sample(f);
  return [...scenes.values()].map((s) => ({ ...s, durationSec: Math.round((s.endSec - s.fromSec) * fps) / fps }));
};

/** Walk-cycle facts for one recorded person, from src/humans/pose.ts. */
export const poseKit = async () => {
  const { getPerson, solvePose, stridePeriod, footShape, hash, THREE, layout, traffic, heartPhase, LOOSE_PROPS } = await load();
  const BONES = getPerson && JSON.parse(fs.readFileSync(path.join(ROOT, 'src/humans/humanData.json'), 'utf8')).bones;
  return { getPerson, solvePose, stridePeriod, footShape, hash, THREE, layout, traffic, heartPhase, LOOSE_PROPS, bone: (b) => BONES.indexOf(b) };
};

/** The four name lists above, so the checks can tell when one no longer matches anything. */
export const LISTS = { PAINT, LEAF, NOISE, MARK, PASS };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id = 'Stage01-Hospital-Landscape'] = process.argv.slice(2);
  for (const s of await probeComposition(id, 15)) {
    console.log(`\n== ${s.id}  from ${s.fromSec.toFixed(2)} s, ${s.durationSec} s`);
    console.log('camera', s.camera.filter((_, i) => i % 4 === 0).map((c) => c.map((v) => +v.toFixed(2)).join(',')).join(' | '));
    for (const [k, o] of Object.entries(s.objects)) console.log(' ', k, `<${o.component}>`, o.track.slice(0, 1).concat(o.track.length > 1 ? [o.track.at(-1)] : []).map((p) => `(${p.slice(1).map((v) => v.toFixed(2)).join(', ')})`).join(' -> '), JSON.stringify(o.props).slice(0, 170));
  }
}
