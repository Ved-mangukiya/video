/**
 * Camera check without a renderer: node scripts/check_camera_clips.mjs [--config <file>] [--json] [--write-presets]
 *
 * Runs the project's own camera code in Node for every frame of every film and of the eight presets, in both
 * formats, and fails when a camera enters something solid, sinks to the floor, comes within reach of a person,
 * jerks, loses sight of its subject or lands its hook late. Hospital and street are checked against
 * src/lifeInMotion/sceneBounds.ts; every other scene against the boxes of its real meshes.
 *
 *   --config <file>    also checks the stages of a client config that name a cameraPreset
 *   --all              every preset in every scene, as a 24 s stage: which ones a client can combine
 *   --json             prints the full report instead of the table (it is always saved to renders/)
 *   --write-presets    rewrites blender_pipeline/camera_presets.json from cameraRigs.ts; without it the two are compared
 */
import fs from 'node:fs';
import path from 'node:path';
import { LISTS, load, ROOT } from './audio/scene_probe.mjs';

const args = process.argv.slice(2), flag = (n) => args.includes(n), value = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
/** Paper that signs can be lettered on: nothing is drawn, but fonts and text widths answer like the real thing. */
const canvas = () => {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), set: () => true, apply: () => any }), kept = { font: '10px sans-serif' };
  const pixels = (_x, _y, w = _x || 1, h = _y || 1) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h });
  const width = (text) => { const w = String(text).length * 0.55 * (parseFloat(/([\d.]+)px/.exec(kept.font)?.[1]) || 10); return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 }; };
  const ctx = new Proxy(kept, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' || k === 'createImageData' ? pixels : k === 'measureText' ? width : () => any), set: (t, k, v) => { t[k] = v; return true; } });
  return { width: 1, height: 1, style: {}, getContext: () => ctx, toDataURL: () => '', addEventListener: () => {} };
};
globalThis.document ??= { createElement: canvas, createElementNS: canvas };
const kit = await load(`export { RemotionRoot } from './src/Root'; export * as rigs from './src/lifeInMotion/cameraRigs'; export * as bounds from './src/lifeInMotion/sceneBounds'; export * as THREE from 'three';
  export * as stages from './src/lifeInMotion/stages/LifeStages02To08'; export { SuratEnvironment } from './src/surat/SuratEnvironment'; export { MasterComposition } from './src/compositions/MasterComposition'; export { resolveStudioConfig } from './src/config/resolveConfig';`);
const { THREE, rigs, bounds } = kit, G = globalThis.__probe, FPS = 30, ORIENTATIONS = ['landscape', 'portrait'];
const NEAR = 0.1, LENS_RADIUS = NEAR + 0.08, FLOOR_GAP = NEAR + 0.12, BUBBLE = 0.45, MAX_JERK = 0.08, LAND_FRAME = 45;
/** Part of the picture the subject has to stay in: clear of the app's buttons in 9:16, title-safe in 16:9. */
const SAFE = { portrait: { x0: 40 / 1080, x1: 920 / 1080, y0: 250 / 1920, y1: 1520 / 1920 }, landscape: { x0: 0.08, x1: 0.92, y0: 0.08, y1: 0.86 } };
const round = (v, n = 3) => +v.toFixed(n), r3 = (p) => p.map((v) => round(v));

// ---- Walking a scene ------------------------------------------------------------------------------
/** Light, sky, cloth and flat shading: nothing a camera can bump into. */
const SOFT = /^(SkyDome|Sun|Outlook|Curtain|Grounding|RoomCreases|ContactShadows|SceneAudio|SubtleStageCaption|DustMotes|Rainfall|RoofDrips|ModularHeader|FourthWallHook|SignatureEndCard|SubtitleOverlay|VolumetricLightShafts)$/;
const PEOPLE = /^(Human|Newborn)$/;
const matrixOf = (p, parent) => {
  const at = p.position ?? p.at ?? [0, 0, 0], r = p.rotation ?? [0, p.rotationY ?? p.ry ?? 0, 0], s = p.scale ?? 1;
  const m = new THREE.Matrix4().compose(Array.isArray(at) ? new THREE.Vector3(...at) : at, new THREE.Quaternion().setFromEuler(Array.isArray(r) ? new THREE.Euler(...r) : r), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
  return parent.clone().multiply(m);
};
const geometryOf = (props) => {
  if (props.geometry?.isBufferGeometry) return props.geometry;
  for (const c of [props.children].flat(3)) {
    if (!c?.$el || typeof c.type !== 'string') continue;
    if (c.type === 'primitive' && c.props.object?.isBufferGeometry) return c.props.object;
    if (/Geometry$/.test(c.type)) { const T = THREE[c.type[0].toUpperCase() + c.type.slice(1)]; if (T && c.type !== 'bufferGeometry') return new T(...(c.props.args ?? [])); }
  }
  return null;
};

/** Every place keeps its own memory of worked-out geometry, or two scenes would mix up their hooks. */
const memories = new Map(), memoryOf = (id) => { if (!memories.has(id)) memories.set(id, new Map()); return memories.get(id); };
/** One frame of a composition: where the camera is, who stands where and, when asked, a box round every mesh. */
const walk = (comp, frame, measure) => {
  const people = [], boxes = []; let seq = null;
  const visit = (node, parent, trail, name) => {
    if (node === null || node === undefined || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((c, i) => visit(c, parent, `${trail}/${c?.key ?? i}`, name)); return; }
    if (!node.$el) return;
    const { type, props } = node;
    if (type === 'composition') return;
    if (type === 'sequence') {
      const from = props.from ?? 0, len = props.durationInFrames ?? Infinity, was = G.frame, cfg = G.config;
      if (G.frame < from || G.frame >= from + len) return;
      G.frame -= from; G.config = { ...cfg, durationInFrames: Math.min(len, cfg.durationInFrames) }; seq ??= { id: String(node.key ?? from), from };
      visit(props.children, parent, `${trail}/s${from}`, name);
      G.frame = was; G.config = cfg;
      return;
    }
    if (typeof type === 'function') {
      const n = type.name || 'Anonymous';
      if (PEOPLE.test(n)) { const e = matrixOf(props, parent).elements; people.push({ id: props.name ?? n, x: e[12], z: e[14], y0: e[13], y1: e[13] + (n === 'Newborn' ? 0.3 : 1.7) }); return; }
      if (SOFT.test(n) || LISTS.LEAF.test(n)) return;
      if (LISTS.PASS.test(n)) { visit(props.children, parent, `${trail}/${n}`, name); return; }
      const here = `${trail}/${n}`;
      G.path = here; G.hook = 0;
      visit(type(props), parent, here, props.name ?? n);
      return;
    }
    if (typeof type !== 'string') return;
    const m = type === 'group' || type === 'mesh' ? matrixOf(props, parent) : parent;
    // Ready-made shapes of the drei library arrive as empty stand-ins; three numbers mean a box.
    const ready = type === 'nothing' && Array.isArray(props.args) && props.args.length === 3 && props.args.every((v) => typeof v === 'number');
    if (measure && (type === 'mesh' || ready)) {
      const g = ready ? new THREE.BoxGeometry(...props.args) : geometryOf(props);
      if (g?.getAttribute('position')) { g.computeBoundingBox(); const at = ready ? matrixOf(props, parent) : m; if (g.boundingBox.getSize(new THREE.Vector3()).length() < 40) boxes.push(meshSolid(name, g.boundingBox.clone(), at)); }
    }
    visit(props.children, m, `${trail}/${type}`, props.name ?? name);
  };
  G.memo = memoryOf(comp.id); G.frame = frame; G.config = { fps: comp.fps, durationInFrames: comp.durationInFrames, width: comp.width, height: comp.height, id: comp.id };
  visit({ $el: true, type: comp.component, props: comp.defaultProps ?? {} }, new THREE.Matrix4(), '', comp.id);
  const c = G.three.camera, d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
  return { eye: c.position.toArray(), dir: d.toArray(), people, boxes, seq: seq?.id ?? comp.id };
};
const compositions = (() => { const all = []; const visit = (n) => { if (Array.isArray(n)) n.forEach(visit); else if (n?.$el) { if (n.type === 'composition') all.push(n.props); else visit(n.props.children); } }; G.path = 'root'; G.hook = 0; visit(kit.RemotionRoot()); return new Map(all.map((c) => [c.id, c])); })();

// ---- Solids ---------------------------------------------------------------------------------------
/** The box of a mesh, kept in the mesh's own space so a turned table stays a turned table. */
const meshSolid = (id, box, matrix) => {
  const inv = matrix.clone().invert(), scale = matrix.getMaxScaleOnAxis(), a = new THREE.Vector3(), b = new THREE.Vector3(), ray = new THREE.Ray(), hit = new THREE.Vector3();
  const ball = box.getBoundingSphere(new THREE.Sphere()).applyMatrix4(matrix);
  return { id, c: ball.center.toArray(), r: ball.radius, distance: (p) => { a.set(...p).applyMatrix4(inv); return box.containsPoint(a) ? -Math.min(a.x - box.min.x, box.max.x - a.x, a.y - box.min.y, box.max.y - a.y, a.z - box.min.z, box.max.z - a.z) * scale : box.distanceToPoint(a) * scale; },
    hit: (p, q) => { a.set(...p).applyMatrix4(inv); b.set(...q).applyMatrix4(inv); const len = a.distanceTo(b); ray.set(a, b.clone().sub(a).normalize()); if (box.containsPoint(a)) return 0; const h = ray.intersectBox(box, hit); return h && h.distanceTo(a) <= len ? h.distanceTo(a) / len : null; } };
};
const listed = (s) => ({ id: s.id, clear: s.clear, c: [s.x, (s.y0 + s.y1) / 2, s.z], r: Math.hypot(s.w, s.y1 - s.y0, s.d) / 2, distance: (p) => bounds.solidDistance(p, s), hit: (p, q) => bounds.solidHit(p, q, s) });

/** A place to film in: what is solid, where the floor is and who is about at a given second of its own clock. */
const once = (make) => { const kept = new Map(); return (t) => { const f = Math.round(t * FPS); if (!kept.has(f)) kept.set(f, make(f / FPS)); return kept.get(f); }; };
/** A scene component on its own, at any second, however long a client makes the stage. */
const scenePeople = (name, component) => once((time) => walk({ id: name, component, defaultProps: { time }, fps: FPS, durationInFrames: 1, width: 1920, height: 1080 }, 0, false).people);
const listedWorld = (scene, crowd = () => []) => { const still = bounds.SCENE_SOLIDS[scene].map(listed); return { name: scene, solids: (t) => [...still, ...bounds.movingSolids(scene, t).map(listed)], floor: (x, z) => bounds.sceneFloor(scene, x, z), people: (t) => [...bounds.scenePeople(scene, t), ...crowd(t)] }; };
/** Children of a film are looked up by their sequence, so each stage gets its own room. */
const worlds = new Map();
const measuredWorld = (compId, seq = compId) => {
  const key = `${compId}/${seq}`;
  if (worlds.has(key)) return worlds.get(key);
  const comp = compositions.get(compId), start = seq === compId ? 0 : film(compId).starts.get(seq), first = walk(comp, start, true), frames = film(compId).frames;
  const w = { name: seq, solids: () => first.boxes, floor: () => 0, people: (t) => frames[Math.min(frames.length - 1, start + Math.round(t * comp.fps))]?.people ?? [] };
  worlds.set(key, w);
  return w;
};
const films = new Map();
/** Every frame of a film, once. */
const film = (id) => {
  if (films.has(id)) return films.get(id);
  const comp = compositions.get(id), frames = [], starts = new Map();
  if (!comp) throw new Error(`Composition ${id} is not registered in src/Root.tsx`);
  for (let f = 0; f < comp.durationInFrames; f++) { const w = walk(comp, f, false); if (!starts.has(w.seq)) starts.set(w.seq, f); frames.push(w); }
  const out = { comp, frames, starts };
  films.set(id, out);
  return out;
};
const street = scenePeople('street', kit.SuratEnvironment);
const HOSPITAL = listedWorld('hospital'), STREET = listedWorld('street', (t) => street(t).filter((p) => !/^Rider/.test(p.id)));
/** Stages 2 to 8, straight from their components. */
const stageWorld = (name) => {
  if (worlds.has(name)) return worlds.get(name);
  const component = Object.entries(kit.stages).find(([k]) => k.startsWith(`Stage${name.slice(-2)}`))[1], boxes = walk({ id: `${name}-boxes`, component, defaultProps: { time: 0 }, fps: FPS, durationInFrames: 1, width: 1920, height: 1080 }, 0, true).boxes;
  const w = { name, solids: () => boxes, floor: () => 0, people: scenePeople(name, component) };
  worlds.set(name, w);
  return w;
};

/** Metres to the ball round a solid: cheap, and never more than the real distance. */
const roughly = (p, s) => Math.hypot(p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]) - s.r;

// ---- The checks -----------------------------------------------------------------------------------
const violations = [], warnings = [], rows = [];
/** The first abstract demo flies through its glass cards on purpose. Listed in the report, but no reason to fail. */
const FLOWN_THROUGH = { film: /^WrapperScene3D-/, solid: /^MilestoneCard3D$/ };
const add = (v) => { const meant = FLOWN_THROUGH.film.test(v.compositionId ?? '') && FLOWN_THROUGH.solid.test(v.obstacleId); (meant ? warnings : violations).push({ severity: meant ? 'known' : 'error', ...v, cameraPos: r3(v.cameraPos) }); };
/** Solids, floor, people and jerks: true of any camera. Returns the tightest numbers met. */
const checkBody = (who, eyes, world, clock, launchEnd = 0) => {
  const tight = { solidM: Infinity, solid: '', floorM: Infinity, personM: Infinity, jerk: 0 }, seen = new Map();
  /** One entry per obstacle, at its worst frame. */
  const once = (type, id, v) => { const k = `${type}/${id}`, was = seen.get(k); if (!was || v.penetrationM > was.penetrationM) seen.set(k, { checkType: type, obstacleId: id, ...v, frames: (was?.frames ?? 0) + 1 }); else was.frames++; };
  eyes.forEach((eye, f) => {
    const t = clock(f), base = { frame: f, timeSec: round(f / FPS), cameraPos: eye };
    for (const s of world.solids(t)) { if (roughly(eye, s) > Math.max(LENS_RADIUS, tight.solidM)) continue; const d = s.distance(eye); if (d < tight.solidM) { tight.solidM = d; tight.solid = s.id; } if (d < LENS_RADIUS) once('solid', s.id, { ...base, penetrationM: round(LENS_RADIUS - d) }); }
    const up = eye[1] - world.floor(eye[0], eye[2]);
    tight.floorM = Math.min(tight.floorM, up);
    if (up < FLOOR_GAP) once('floor', 'floor', { ...base, penetrationM: round(FLOOR_GAP - up) });
    for (const p of world.people(t)) { if (eye[1] < p.y0 || eye[1] > p.y1 + 0.2) continue; const d = Math.hypot(eye[0] - p.x, eye[2] - p.z); tight.personM = Math.min(tight.personM, d); if (d < BUBBLE) once('person', p.id, { ...base, penetrationM: round(BUBBLE - d) }); }
    if (f > 0 && f < eyes.length - 1) { const j = Math.hypot(...eye.map((v, i) => eyes[f + 1][i] - 2 * v + eyes[f - 1][i])); if (f >= launchEnd) { tight.jerk = Math.max(tight.jerk, j); if (j > MAX_JERK) once('jerk', 'camera', { ...base, penetrationM: round(j - MAX_JERK) }); } }
  });
  for (const v of seen.values()) add({ ...who, ...v });
  return tight;
};

const camera = new THREE.PerspectiveCamera();
const aim = (pose, aspect) => { camera.aspect = aspect; camera.fov = pose.vFovDeg; camera.near = NEAR; camera.far = 320; camera.position.set(...pose.eye); camera.lookAt(...pose.at); if (pose.roll) camera.rotateZ(pose.roll); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
const onScreen = (p) => { const v = new THREE.Vector3(...p).project(camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, behind: v.z > 1 }; };

/** A preset in a place, every frame. */
const checkPreset = (place, orientation, world, label = {}, clock = (f) => f / FPS) => {
  const { preset, durationSec, subject = [], anchor: start, clearM = 0.4 } = place, spec = rigs.CAMERA_PRESETS[preset], frames = Math.max(2, Math.round(durationSec * FPS));
  const who = { sceneId: world.name, presetId: preset, orientation, ...label }, aspect = orientation === 'portrait' ? 9 / 16 : 16 / 9;
  const poseAt = (f) => rigs.cameraPresetPose(preset, { ...place, time: f / FPS, durationSec, orientation });
  const poses = Array.from({ length: frames }, (_, f) => poseAt(f)), whip = spec.hookLandsWithinSec ? Math.round(spec.hookLandsWithinSec * FPS * 0.35) : 0;
  const tight = checkBody(who, poses.map((p) => p.eye), world, clock, whip);
  const blocked = new Map(), base = (f) => ({ frame: f, timeSec: round(f / FPS), cameraPos: poses[f].eye });
  poses.forEach((pose, f) => {
    aim(pose, aspect);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), solids = world.solids(clock(f)).filter((s) => !s.clear && !subject.includes(s.id) && roughly(pose.eye, s) < pose.focusM);
    let lost = 0, by = '';
    for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const target = pose.at.map((v, i) => v + 0.3 * (a * right.getComponent(i) + b * up.getComponent(i))).map((v, i) => (i === 1 ? Math.max(v, start[1] + 0.06) : v)), stop = 1 - clearM / pose.focusM;
      const hit = solids.find((s) => { const h = s.hit(pose.eye, target); return h !== null && h < stop; });
      if (hit) { lost++; by = hit.id; }
    }
    // One corner may graze something; losing the middle or half the subject is a lost shot.
    if (lost >= 2) { const b = blocked.get(by) ?? { from: f, count: 0 }; b.count++; b.last = f; blocked.set(by, b); }
    if (Math.abs(pose.roll) > (8.01 * Math.PI) / 180) add({ ...who, checkType: 'roll', obstacleId: 'camera', ...base(f), penetrationM: 0 });
  });
  // A rickshaw crossing the picture is life in the street; a subject hidden for a tenth of the shot, or at its end, is a mistake.
  for (const [id, b] of blocked) { const v = { ...who, checkType: 'view-blocked', obstacleId: id, ...base(b.from), penetrationM: 0, frames: b.count }; if (b.count > frames / 10 || b.last === frames - 1) add(v); else warnings.push({ severity: 'brief', ...v, cameraPos: r3(v.cameraPos) }); }
  let landing;
  if (spec.hookLandsWithinSec) {
    const f = Math.min(LAND_FRAME, frames - 1), heroOn = (i) => rigs.heroAt({ ...place, time: i / FPS }), anchor = heroOn(f), dist = (i) => { const [x, , z] = heroOn(i); return Math.hypot(poses[i].eye[0] - x, poses[i].eye[2] - z); }, end = dist(poses.length - 1), off = Math.abs(dist(f) - end) / end;
    aim(poses[f], aspect);
    const box = SAFE[orientation], marks = [0.45, 0.02].map((dy) => [anchor[0], poses[f].at[1] + dy - 0.15, anchor[2]]).map(onScreen), inside = marks.every((m) => !m.behind && m.x > box.x0 && m.x < box.x1 && m.y > box.y0 && m.y < box.y1);
    // Frame on which the camera first stays within 10 % of where it ends.
    let landed = poses.length - 1; while (landed > 0 && Math.abs(dist(landed - 1) - end) / end <= 0.1) landed--;
    landing = { landedSec: round(landed / FPS), offPercentAt45: round(off * 100, 1), heroInSafeBox: inside, rollDegAt45: round((poses[f].roll * 180) / Math.PI, 2) };
    if (off > 0.1 || !inside || landed > LAND_FRAME) add({ ...who, checkType: 'hook-landing', obstacleId: 'hero', ...base(f), penetrationM: round(off * end) });
  }
  rows.push({ kind: 'preset', scene: world.name, name: label.stageId ? `${label.stageId}: ${preset}` : preset, orientation, frames, ...tightRow(tight), ...(landing ? { landing } : {}) });
};
const tightRow = (t) => ({ nearestSolid: t.solid, solidM: Number.isFinite(t.solidM) ? round(t.solidM) : null, floorM: round(t.floorM), personM: Number.isFinite(t.personM) ? round(t.personM) : null, jerkMPerFrame2: round(t.jerk, 4) });

// ---- 1. The films as they are ---------------------------------------------------------------------
const orientationOf = (c) => (c.height > c.width ? 'portrait' : 'landscape');
/** A film is cut into its sequences: each stage is a shot of its own, in a room of its own. */
const checkFilm = (id, worldOf) => {
  const { comp, frames, starts } = film(id);
  for (const [seq] of starts) {
    const part = frames.filter((f) => f.seq === seq), world = worldOf(seq);
    rows.push({ kind: 'film', scene: world.name, name: seq === id ? id : `${id} / ${seq}`, orientation: orientationOf(comp), frames: part.length, ...tightRow(checkBody({ sceneId: world.name, presetId: null, compositionId: id, orientation: orientationOf(comp) }, part.map((f) => f.eye), world, (f) => f / comp.fps)) });
  }
};
/** Stills of the look-development sets: each frame is a camera of its own, so there is no movement to judge. */
const checkStills = (id, world, shots) => shots.forEach((s) => checkBody({ sceneId: world.name, presetId: null, compositionId: `${id} ${s.file}`, orientation: s.portrait ? 'portrait' : 'landscape' }, [s.eye], world, () => s.frame / FPS));

for (const id of ['SuratStreet3D-Landscape', 'SuratStreet3D-Portrait', 'SuratStreet3D-WetRain-Landscape']) checkFilm(id, () => STREET);
for (const id of ['Stage01-Hospital-Landscape', 'Stage01-Hospital-Portrait']) checkFilm(id, () => HOSPITAL);
checkFilm('ALifeInMotion-Landscape', (seq) => (seq === '01-birth-hospital' ? HOSPITAL : measuredWorld('ALifeInMotion-Landscape', seq)));
for (const id of ['Stage08-OldAge-Landscape', 'CharacterLineup-Landscape', 'WrapperScene3D-Landscape', 'WrapperScene3D-Portrait', 'PropsShowcase3D-Landscape', 'PropsShowcase3D-Portrait']) checkFilm(id, () => measuredWorld(id));

// ---- 2. The presets where they are meant to be used -----------------------------------------------
const worldFor = (scene) => (scene === 'hospital' ? HOSPITAL : scene === 'street' ? STREET : stageWorld(scene));
for (const [preset, home] of Object.entries(bounds.PRESET_HOMES)) for (const o of ORIENTATIONS) { const place = bounds.placePreset(preset, home.sceneType); checkPreset({ ...place, durationSec: home.durationSec }, o, worldFor(place.scene)); }

// ---- 3. A client's own choice of presets ----------------------------------------------------------
const notes = [];
if (value('--config')) {
  const config = JSON.parse(fs.readFileSync(path.resolve(value('--config')), 'utf8')), stages = config.masterTimeline?.stages ?? config.stages ?? [];
  if (!stages.length) notes.push('The config has no masterTimeline.stages; nothing to check in it.');
  for (const s of stages) {
    if (s.enabled === false) continue;
    const spots = bounds.SCENE_SPOTS[s.sceneType], trim = s.trimStartSec ?? 0;
    if (!spots) { notes.push(`${s.id}: ${s.sceneType} is not a place with measured surroundings; its camera is not checked here.`); continue; }
    const clock = (f) => trim + f / FPS, world = worldFor(spots.scene);
    if (s.cameraPreset && s.cameraPreset !== 'stage-default' && !rigs.isCameraPresetId(s.cameraPreset)) { add({ sceneId: s.sceneType, presetId: s.cameraPreset, stageId: s.id, orientation: 'both', frame: 0, timeSec: 0, checkType: 'unknown-preset', obstacleId: 'config', cameraPos: [0, 0, 0], penetrationM: 0 }); continue; }
    for (const o of ORIENTATIONS) {
      if (rigs.isCameraPresetId(s.cameraPreset)) { checkPreset({ ...bounds.placePreset(s.cameraPreset, s.sceneType), focalLengthMm: s.focalLengthMm, durationSec: s.durationSec }, o, world, { stageId: s.id }, clock); continue; }
      // The stage's own camera: the real film with only this stage in it.
      const frames = Math.round(s.durationSec * FPS), alone = kit.resolveStudioConfig({ ...config, masterTimeline: { ...config.masterTimeline, stages: [{ ...s, transitionIn: undefined, transition: undefined }] } });
      const film = { id: `master/${s.id}/${o}`, component: kit.MasterComposition, defaultProps: { orientation: o, locale: 'hi', config: alone, showSafeAreaGuides: false }, fps: FPS, durationInFrames: frames, width: o === 'portrait' ? 1080 : 1920, height: o === 'portrait' ? 1920 : 1080 };
      const eyes = Array.from({ length: frames }, (_, f) => walk(film, f, false).eye);
      rows.push({ kind: 'config', scene: world.name, name: `${s.id}: own camera`, orientation: o, frames, ...tightRow(checkBody({ sceneId: world.name, presetId: null, stageId: s.id, orientation: o }, eyes, world, clock)) });
    }
  }
}

if (flag('--all')) for (const sceneType of Object.keys(bounds.SCENE_SPOTS)) for (const preset of rigs.CAMERA_PRESET_IDS) for (const o of ORIENTATIONS) { const place = bounds.placePreset(preset, sceneType); checkPreset({ ...place, durationSec: 24 }, o, worldFor(place.scene), { stageId: sceneType }); }

// ---- 4. The same numbers in Blender ---------------------------------------------------------------
const mirrorFile = path.join(ROOT, 'blender_pipeline/camera_presets.json');
const mirror = {
  note: 'Written by `node scripts/check_camera_clips.mjs --write-presets` from src/lifeInMotion/cameraRigs.ts. Do not edit by hand: the clip check compares the two.',
  axes: 'Metres, +Y up, hero at the origin facing +Z. In Blender (x, y, z) becomes (x, -z, y).',
  lens: { sensorWidthMm: 36, landscape: 'sensor_fit HORIZONTAL, sensor_width 36, lens = focalLengthMm', portrait: 'sensor_fit VERTICAL, sensor_height 36, lens = focalLengthMm' },
  motionBlur: { motion_blur_shutter: 0.5, motion_blur_position: 'CENTER' },
  samples: 'Finished poses at 30 fps, breathing and roll included, for a shot of sampleShotSec. Between them use the keyframes with the easing of cameraRigs.ts.',
  sampleShotSec: 6,
  presets: Object.fromEntries(Object.values(rigs.CAMERA_PRESETS).map((p) => [p.id, { ...p, samples: Object.fromEntries(ORIENTATIONS.map((o) => [o, [0, 8, 15, 30, 45, 90, 135, 179].map((frame) => { const q = rigs.cameraPresetPose(p.id, { time: frame / FPS, durationSec: 6, orientation: o }); return { frame, eye: q.eye.map((v) => round(v, 5)), at: q.at.map((v) => round(v, 5)), rollRad: round(q.roll, 6), vFovDeg: round(q.vFovDeg, 4), focusM: round(q.focusM, 4) }; })])) }])),
};
/** One line per innermost list, so a changed number shows up as one changed line. */
const pretty = (o) => `${JSON.stringify(o, null, 2).replace(/\[\s+(-?[\d.e-]+(?:,\s+-?[\d.e-]+)*)\s+\]/g, (_, n) => `[${n.replace(/\s+/g, ' ')}]`)}\n`;
if (flag('--write-presets')) fs.writeFileSync(mirrorFile, pretty(mirror));
const drift = !fs.existsSync(mirrorFile) || JSON.stringify(JSON.parse(fs.readFileSync(mirrorFile, 'utf8'))) !== JSON.stringify(JSON.parse(JSON.stringify(mirror)));
if (drift) add({ sceneId: 'blender', presetId: null, orientation: 'both', frame: 0, timeSec: 0, checkType: 'preset-drift', obstacleId: 'blender_pipeline/camera_presets.json', cameraPos: [0, 0, 0], penetrationM: 0 });

// ---- 5. Lenses against the printed table ----------------------------------------------------------
for (const [mm, v, h] of [[35, 32.3, 54.4], [40, 28.4, 48.5], [50, 22.9, 39.6], [65, 17.7, 30.9]]) for (const o of ORIENTATIONS) {
  const got = rigs.focalLengthToFovDeg(mm, o), want = o === 'portrait' ? [h, v] : [v, h];
  if (Math.abs(got.vFovDeg - want[0]) > 0.06 || Math.abs(got.hFovDeg - want[1]) > 0.06) add({ sceneId: 'lens-table', presetId: null, orientation: o, frame: 0, timeSec: 0, checkType: 'lens', obstacleId: `${mm} mm`, cameraPos: [0, 0, 0], penetrationM: 0 });
}

const report = { ok: violations.length === 0, framesChecked: rows.reduce((n, r) => n + r.frames, 0), limits: { lensRadiusM: LENS_RADIUS, floorGapM: FLOOR_GAP, personM: BUBBLE, jerkMPerFrame2: MAX_JERK, hookSec: LAND_FRAME / FPS }, notes, violations, warnings, shots: rows };
fs.mkdirSync(path.join(ROOT, 'renders'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'renders/camera_clip_report.json'), JSON.stringify(report, null, 2));
if (flag('--json')) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`${'shot'.padEnd(58)} ${'format'.padEnd(9)} frames  nearest solid (m)            floor  person  jerk`);
  for (const r of rows) console.log(`${r.name.slice(0, 58).padEnd(58)} ${r.orientation.padEnd(9)} ${String(r.frames).padStart(5)}  ${`${r.solidM ?? '-'} ${r.nearestSolid}`.slice(0, 28).padEnd(28)} ${String(r.floorM).padStart(5)} ${String(r.personM ?? '-').padStart(6)} ${String(r.jerkMPerFrame2).padStart(6)}${r.landing ? `  lands ${r.landing.landedSec} s` : ''}`);
  for (const w of warnings) console.log(w.severity === 'known' ? `known ${w.compositionId}: passes through ${w.obstacleId} at ${w.timeSec} s` : `brief ${w.stageId ?? w.sceneId} ${w.presetId} ${w.orientation}: ${w.obstacleId} crosses the view for ${w.frames} frames from ${w.timeSec} s`);
  for (const n of notes) console.log(`note  ${n}`);
  console.log(`{ "ok": ${report.ok}, "framesChecked": ${report.framesChecked}, "violations": [${violations.map((v) => `\n  ${JSON.stringify(v)}`).join(',')}] }`);
}
process.exitCode = report.ok ? 0 : 1;
