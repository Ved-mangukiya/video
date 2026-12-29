// Checks the machine-readable lists: effects, assets, quality tiers and export formats.
//   node scripts/check_catalogs.mjs          exit 1 on the first list that is wrong
import { existsSync, readFileSync } from 'node:fs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8')), wrong = [], notes = [], bad = (list, what) => wrong.push(`${list}: ${what}`);

const fx = read('libraries/fx/effectsCatalog.json'), TEN = ['name', 'what', 'where', 'system', 'inputs', 'settings', 'performance', 'limits', 'use', 'determinism'], count = {};
if (fx.effects.length !== 40 || new Set(fx.effects.map((e) => e.id)).size !== 40) bad('effects', 'there must be 40 different ones');
for (const [i, e] of fx.effects.entries()) {
  if (e.number !== i + 1) bad('effects', `${e.id} is out of order`);
  for (const k of TEN) if (typeof e[k] !== 'string' || !e[k].trim()) bad('effects', `${e.id} has no ${k}`);
  for (const side of ['remotion', 'blender']) {
    const s = e.status?.[side];
    if (!s || !(s.state in fx.states)) { bad('effects', `${e.id} has no ${side} status`); continue; }
    count[`${side} ${s.state}`] = (count[`${side} ${s.state}`] ?? 0) + 1;
    if ((s.state === 'documented-only') !== (s.where.length === 0)) bad('effects', `${e.id} says ${s.state} but names ${s.where.length} files`);
    for (const w of s.where) if (!existsSync(w.file)) bad('effects', `${e.id}: ${w.file} is not there`); else if (!readFileSync(w.file, 'utf8').includes(w.proof)) bad('effects', `${e.id}: "${w.proof}" is not in ${w.file}`);
  }
}

const lib = read('assets/library/catalog.json'), ids = new Set(lib.assets.map((a) => a.id)), KINDS = ['character', 'prop-interior', 'prop-exterior', 'vehicle', 'foliage', 'architecture', 'material-pbr', 'hdri', 'fx-texture', 'font', 'audio-sfx', 'audio-music'];
if (ids.size !== lib.assets.length) bad('assets', 'two assets share an id');
for (const a of lib.assets) {
  for (const k of ['name', 'category', 'source', 'license', 'fileFormat', 'resolution', 'dependencies', 'compatibility', 'intendedUsage', 'qualityRating']) if (a[k] === undefined || a[k] === '') bad('assets', `${a.id} has no ${k}`);
  if (!KINDS.includes(a.category)) bad('assets', `${a.id}: unknown category ${a.category}`);
  if (!lib.licenseAllowlist.includes(a.license)) (a.licenseNote ? notes : wrong).push(`assets: ${a.id} has licence ${a.license}, which is not on the allowlist`);
  if (!(a.qualityRating >= 1 && a.qualityRating <= 5)) bad('assets', `${a.id}: rating ${a.qualityRating}`); else if (a.qualityRating < 3.5) notes.push(`assets: ${a.id} is rated ${a.qualityRating}; replace it before the last master`);
  if (a.checksumSha256 === null ? !a.checksumNote : !/^[0-9a-f]{64}$/.test(a.checksumSha256)) bad('assets', `${a.id}: no checksum and no reason`);
  for (const d of a.dependencies) if (!ids.has(d) && !existsSync(d)) bad('assets', `${a.id} needs ${d}, which is not there`);
  if (a.gitTracked && a.localPath && !existsSync(a.localPath)) bad('assets', `${a.id}: ${a.localPath} is not there`);
}

const perf = read('config/performance.presets.json'), order = ['draft', 'preview', 'production', 'cinematic', 'ultra'], fields = Object.keys(perf.tiers.production);
if (Object.keys(perf.tiers).join() !== order.join() || !perf.tiers[perf.defaultTier]) bad('tiers', `must be ${order.join(', ')}`);
for (const [t, v] of Object.entries(perf.tiers)) for (const k of fields) if (!(k in v)) bad('tiers', `${t} has no ${k}`);
order.slice(1).forEach((t, i) => { const a = perf.tiers[order[i]], b = perf.tiers[t]; for (const [k, x, y] of [['samples', a.cycles.samples[1], b.cycles.samples[1]], ['bounces', a.cycles.bounces.total, b.cycles.bounces.total], ['texture cap', a.textureCapPx, b.textureCapPx], ['output scale', a.outputScale, b.outputScale]]) if (y < x) bad('tiers', `${t} has less ${k} than ${order[i]}`); });

const matrix = read('config/export.matrix.json');
if (matrix.formats.length !== 11 || matrix.formats.some((f, i) => f.number !== i + 1)) bad('formats', 'there must be 11, in order');
for (const f of matrix.formats) if (!existsSync(f.verifiedBy)) bad('formats', `${f.id}: ${f.verifiedBy} is not there`);

console.log(JSON.stringify({ ok: !wrong.length, effects: count, assets: lib.assets.length, tiers: order.length, formats: matrix.formats.length, notes, wrong }, null, 1));
process.exitCode = wrong.length ? 1 : 0;
