/**
 * Checks scene descriptions: node scripts/validate_scene_ir.mjs [file.json ...] [--write] [--self-test]
 *
 * Without files it checks every document in config/scene_ir/examples. A value the schema does not know is an error.
 * A physically impossible number is corrected, with a warning; --write saves the corrected document. Notes say what
 * the Three.js preview cannot do and shows in a simpler way. --self-test breaks a good document in many ways and
 * makes sure each one is refused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const SCHEMA = read('config/scene_ir/scene_ir.schema.json'), PRESETS = read('blender_pipeline/camera_presets.json').presets;

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
/** The part of JSON Schema that the document uses. An unknown keyword stops the script instead of being skipped. */
const KNOWN = new Set(['$schema', '$id', '$defs', 'title', 'description', 'type', 'enum', 'const', 'anyOf', '$ref', 'required', 'properties', 'additionalProperties', 'propertyNames', 'items', 'minItems', 'maxItems', 'minimum', 'maximum', 'minLength', 'pattern']);
export const checkSchema = (v, s, at = '', root = SCHEMA) => {
  for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error(`The schema uses "${k}", which this checker does not know`);
  if (s.$ref) return checkSchema(v, s.$ref.split('/').slice(1).reduce((o, k) => o[k], root), at, root);
  const name = at || 'document', bad = [], t = typeOf(v);
  if (s.anyOf) { const tries = s.anyOf.map((x) => checkSchema(v, x, at, root)); return tries.some((x) => !x.length) ? [] : tries.reduce((a, b) => (b.length < a.length ? b : a)); }
  if ('const' in s && v !== s.const) bad.push(`${name}: has to be ${JSON.stringify(s.const)}, is ${JSON.stringify(v)}`);
  if (s.enum && !s.enum.includes(v)) bad.push(`${name}: ${JSON.stringify(v)} is not known. Allowed: ${s.enum.join(', ')}`);
  if (s.type && !(s.type === t || (s.type === 'integer' && Number.isInteger(v)))) return [...bad, `${name}: has to be ${s.type}, is ${t}`];
  if (t === 'number') { if (!Number.isFinite(v)) bad.push(`${name}: not a number`); if (v < s.minimum) bad.push(`${name}: ${v} is below ${s.minimum}`); if (v > s.maximum) bad.push(`${name}: ${v} is above ${s.maximum}`); }
  if (t === 'string') { if (v.length < (s.minLength ?? 0)) bad.push(`${name}: is empty`); if (s.pattern && !new RegExp(s.pattern).test(v)) bad.push(`${name}: "${v}" does not match ${s.pattern}`); }
  if (t === 'array') { if (v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity)) bad.push(`${name}: has ${v.length} entries`); if (s.items) v.forEach((x, i) => bad.push(...checkSchema(x, s.items, `${at}[${i}]`, root))); }
  if (t === 'object') {
    for (const k of s.required ?? []) if (!(k in v)) bad.push(`${name}: "${k}" is missing`);
    for (const [k, x] of Object.entries(v)) {
      const here = at ? `${at}.${k}` : k, own = s.properties?.[k];
      if (s.propertyNames) bad.push(...checkSchema(k, s.propertyNames, `${here} (name)`, root));
      if (own) bad.push(...checkSchema(x, own, here, root));
      else if (s.additionalProperties === false) bad.push(`${here}: there is no such field`);
      else if (typeof s.additionalProperties === 'object') bad.push(...checkSchema(x, s.additionalProperties, here, root));
    }
  }
  return bad;
};

const PER_CHARACTER = ['identity', 'anatomy', 'appearance', 'clothing'];
/** Rough limits per kind of material: [lowest roughness, highest roughness, metallic]. */
const KIND = { dielectric: [0.04, 1, 0], metal: [0.04, 1, 1], 'bare-plaster': [0.65, 1, 0], concrete: [0.65, 1, 0], stone: [0.04, 1, 0], 'car-paint': [0.04, 0.6, null], 'wet-asphalt': [0.06, 0.15, 0], glass: [0.04, 0.6, 0], skin: [0.3, 0.65, 0], fabric: [0.55, 1, 0] };
const TEXTURE_LINEAR = ['normalTex', 'roughnessTex', 'metallicTex', 'aoTex'];

/** Returns { ok, errors, warnings, notes, document }; the document has impossible values corrected. */
export const validateSceneIR = (input) => {
  const doc = structuredClone(input), warnings = [], notes = [];
  // Correct first: a roughness of zero is a slip, not a reason to refuse a scene.
  if (doc && typeof doc.materials === 'object' && doc.materials) for (const [id, m] of Object.entries(doc.materials)) {
    if (!m || typeof m !== 'object') continue;
    const [lo, hi, metallic] = KIND[m.kind] ?? [0.04, 1, undefined], set = (k, v, why) => { warnings.push(`materials.${id}.${k}: ${m[k]} -> ${v} (${why})`); m[k] = v; };
    for (const k of ['roughness', 'clearcoatRoughness']) if (typeof m[k] === 'number') { const [a, b] = k === 'roughness' ? [lo, hi] : [0.04, 1]; if (m[k] < a) set(k, a, `${m.kind ?? 'any surface'} is never smoother`); else if (m[k] > b) set(k, b, `${m.kind ?? 'any surface'} is never rougher`); }
    if (typeof m.metallic === 'number' && typeof metallic === 'number' && m.metallic !== metallic) set('metallic', metallic, `${m.kind} is ${metallic ? 'a metal' : 'not a metal'}`);
    if (m.kind === 'car-paint' && typeof m.ior === 'number' && Math.abs(m.ior - 1.5) > 0.1) set('ior', 1.5, 'clear coat');
    if (TEXTURE_LINEAR.some((k) => m[k]) && !notes.some((x) => x.startsWith('Data maps'))) notes.push('Data maps (normal, roughness, metallic, ao) are read as linear data whatever colorSpace says; colorSpace is that of the colour map.');
  }
  const errors = checkSchema(doc, SCHEMA);
  if (errors.length) return { ok: false, errors, warnings, notes, document: doc };

  const ids = doc.character.map((c) => c.id), twice = (list) => list.filter((x, i) => list.indexOf(x) !== i);
  for (const d of twice(ids)) errors.push(`character: "${d}" is there twice`);
  for (const d of twice(doc.objects.map((x) => x.id))) errors.push(`objects: "${d}" is there twice`);
  for (const part of PER_CHARACTER) {
    for (const id of ids) if (!doc[part].some((x) => x.characterId === id)) errors.push(`${part}: nothing for the character "${id}"`);
    for (const x of doc[part]) if (!ids.includes(x.characterId)) errors.push(`${part}: "${x.characterId}" is not a character of this scene`);
  }
  const { min, max } = doc.environment.worldBoundsM, floor = doc.environment.floorPlaneY;
  if (min.some((v, i) => v >= max[i])) errors.push('environment.worldBoundsM: min is not below max');
  const tops = [floor, ...doc.objects.filter((x) => x.collisionAABB).map((x) => x.collisionAABB.max[1])];
  for (const x of doc.objects) {
    const a = x.collisionAABB;
    if (!a) { if (!['terrain', 'water', 'light-fixture', 'foliage'].includes(x.category)) warnings.push(`objects.${x.id}: no collisionAABB, so the camera check cannot see it`); continue; }
    if (a.min.some((v, i) => v >= a.max[i])) errors.push(`objects.${x.id}.collisionAABB: min is not below max`);
    if (x.category !== 'light-fixture' && !tops.some((y) => Math.abs(y - a.min[1]) <= 0.005)) errors.push(`objects.${x.id}: its lowest point is ${a.min[1]} m, which is neither the floor (${floor}) nor the top of another object`);
    if (a.max.some((v, i) => v < min[i]) || a.min.some((v, i) => v > max[i])) errors.push(`objects.${x.id}: outside environment.worldBoundsM`);
    if (x.instancing.count >= 6 && !x.instancing.enabled) warnings.push(`objects.${x.id}: ${x.instancing.count} copies without instancing`);
  }
  const { camera: c, animation: an, rendering: r } = doc, preset = PRESETS[c.presetId];
  if (c.nearClipM >= c.farClipM) errors.push('camera: nearClipM is not below farClipM');
  if (c.focalLengthMm !== preset.focalLengthMm) warnings.push(`camera: ${c.focalLengthMm} mm instead of the ${preset.focalLengthMm} mm that ${c.presetId} was framed for`);
  if (preset.hookLandsWithinSec && an.durationSec < preset.hookLandsWithinSec + 0.5) errors.push(`animation.durationSec: ${an.durationSec} s leaves no time to hold after ${c.presetId} lands`);
  if (c.sensorFit.startsWith('portrait') && !r.output.compositionIds.some((x) => /Portrait/.test(x))) errors.push(`camera.sensorFit: ${c.sensorFit}, but no portrait film is made`);
  for (const t of an.tracks) { if (t.endSec <= t.startSec || t.endSec > an.durationSec) errors.push(`animation.tracks ${t.targetId}/${t.action}: ${t.startSec}..${t.endSec} s does not fit in ${an.durationSec} s`); if (!ids.includes(t.targetId) && !doc.objects.some((x) => x.id === t.targetId)) errors.push(`animation.tracks: "${t.targetId}" is not in this scene`); }
  if (doc.physics.mode === 'baked-cache' && doc.physics.cacheFormat === 'none') errors.push('physics: a baked cache needs a cacheFormat');

  if (doc.metadata.targetEngine !== 'blender-cycles') {
    const simpler = (when, text) => { if (when) notes.push(`Three.js preview: ${text}`); };
    simpler(doc.physics.fluidDomain || doc.physics.cacheFormat === 'openvdb', 'the simulated fluid or volume becomes scrolling shader waves and mist cards.');
    simpler(doc.physics.mode === 'blender-sim' || doc.physics.mode === 'baked-cache', 'simulated motion is replaced by formulas of time; the cache plays in Blender only.');
    simpler(doc.appearance.some((x) => x.subsurfaceWeight > 0), 'light inside the skin is a tinted wrap, not random-walk scattering.');
    simpler(doc.lighting.volumetrics.enabled, 'volume light becomes haze by distance and soft cones.');
    simpler(r.passes.some((x) => x !== 'beauty'), `only the beauty pass is made; ${r.passes.filter((x) => x !== 'beauty').join(', ')} come from Blender.`);
    simpler(c.apertureFStop < 4, `depth of field at f/${c.apertureFStop} is made in Blender only.`);
  }
  return { ok: !errors.length, errors, warnings, notes, document: doc };
};

/** Every one of these has to be refused, or corrected with a warning. */
const selfTest = (good) => {
  const edit = (f) => { const d = structuredClone(good); f(d); return d; };
  const refuse = {
    'a domain left out': (d) => { delete d.physics; }, 'an unknown preset': (d) => { d.camera.presetId = 'dutch-tilt'; }, 'an unknown biome': (d) => { d.environment.biome = 'moon'; }, 'a field nobody knows': (d) => { d.camera.zoom = 2; },
    'a bad colour': (d) => { d.environment.horizonMist.colorHex = '#GGGGGG'; }, 'a near plane of 1 cm': (d) => { d.camera.nearClipM = 0.01; }, 'a far plane of 2 km': (d) => { d.camera.farClipM = 2000; }, '25 fps': (d) => { d.animation.fps = 25; },
    'a voice track': (d) => { d.animation.lipSyncTrackRef = 'vo.wav'; }, 'a negative length': (d) => { d.animation.durationSec = -5; }, 'an object floating in the air': (d) => { d.objects[0].collisionAABB.min[1] = 0.4; }, 'a box inside out': (d) => { d.objects[0].collisionAABB.min[0] = 99; },
    'clothes for nobody': (d) => { d.clothing.push({ ...d.clothing[0], characterId: 'ghost' }); }, 'a character without a body': (d) => { d.anatomy = []; }, 'a seed that is not whole': (d) => { d.metadata.deterministicSeed = 1.5; }, 'a promise of chance': (d) => { d.physics.determinismGuarantee = false; },
    'guides in the film': (d) => { d.rendering.output.safeAreaGuides = true; }, 'a text for a number': (d) => { d.camera.apertureFStop = '2.8'; },
  };
  const correct = { 'roughness 0': (d) => { d.materials.x = { roughness: 0, metallic: 0, colorSpace: 'sRGB' }; }, 'half a metal': (d) => { d.materials.x = { kind: 'metal', roughness: 0.3, metallic: 0.5, colorSpace: 'sRGB' }; }, 'glossy concrete': (d) => { d.materials.x = { kind: 'concrete', roughness: 0.2, metallic: 0, colorSpace: 'sRGB' }; } };
  const wrong = [];
  for (const [name, f] of Object.entries(refuse)) if (validateSceneIR(edit(f)).ok) wrong.push(`accepted ${name}`);
  for (const [name, f] of Object.entries(correct)) { const r = validateSceneIR(edit(f)); if (!r.ok || !r.warnings.some((w) => w.includes('->'))) wrong.push(`did not correct ${name}`); }
  return { tests: Object.keys(refuse).length + Object.keys(correct).length, wrong };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), dir = path.join(ROOT, 'config/scene_ir/examples'), files = args.filter((a) => !a.startsWith('--')), list = files.length ? files : fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f));
  let failed = 0;
  for (const f of list) {
    const r = validateSceneIR(JSON.parse(fs.readFileSync(f, 'utf8')));
    if (!r.ok) failed++;
    console.log(`${r.ok ? 'OK    ' : 'FAILED'} ${path.relative(ROOT, path.resolve(f))}`);
    for (const [k, v] of [['error', r.errors], ['warning', r.warnings], ['note', r.notes]]) for (const x of v) console.log(`  ${k}: ${x}`);
    if (args.includes('--write') && r.ok) fs.writeFileSync(f, `{\n${Object.entries(r.document).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  }
  if (args.includes('--self-test')) { const t = selfTest(read('config/scene_ir/examples/hospital-tense-open-01.json')); console.log(`self-test: ${t.tests} broken documents, ${t.wrong.length} not caught${t.wrong.length ? `: ${t.wrong.join('; ')}` : ''}`); failed += t.wrong.length; }
  process.exitCode = failed ? 1 : 0;
}
