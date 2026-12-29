// Writes assets/library/catalog.json from the lists the repository already keeps, so the catalogue cannot
// name anything that is not there. Checksums are copied from those lists or taken from the file itself.
//   node scripts/build_asset_catalog.mjs            write
//   node scripts/build_asset_catalog.mjs --check    exit 1 when the written file is out of date
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const FILE = 'assets/library/catalog.json', read = (f) => JSON.parse(readFileSync(f, 'utf8')), sha = (b) => createHash('sha256').update(b).digest('hex');
/** One checksum for an asset of several files: the hash of its sorted list "name sha256". */
const together = (files) => sha(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, s]) => `${n} ${s}\n`).join(''));
const before = existsSync(FILE) ? Object.fromEntries(read(FILE).assets.map((a) => [a.id, a])) : {};
const works = (three, blender, more = {}) => ({ threejs: three, blender, remotionSwangleSafe: three, ...more });
const assets = [];

// ---- Surfaces from ambientCG ----
const tex = read('config/cc0_textures.json'), cache = read('config/cc0_assets_manifest.json');
const SLOT = { color: ['Color', 'sRGB'], normal: ['NormalGL', 'linear'], rough: ['Roughness', 'linear'], ao: ['AO', 'linear'] };
for (const [name, t] of Object.entries(tex.textures)) assets.push({
  id: `pbr-${name}`, name: `${t.asset} (${name})`, category: 'material-pbr', source: t.page, license: tex.license, fileFormat: 'JPG',
  resolution: { textures: '1024x1024', channels: Object.keys(t.sha256).map((k) => SLOT[k][0]) }, dependencies: [], compatibility: works(true, true),
  intendedUsage: `Surface "${name}" of src/world/scans.ts`, qualityRating: 3.8, colorSpace: Object.fromEntries(Object.keys(t.sha256).map((k) => SLOT[k])),
  driveCachePath: `cc0_cache/ (${t.asset})`, localPath: `public/cc0/${name}/`, checksumSha256: together(t.sha256), gitTracked: false,
});
for (const a of cache.assets.filter((x) => x.slot.startsWith('hdri'))) assets.push({
  id: a.slot.replaceAll('_', '-'), name: `${a.assetId} sky`, category: 'hdri', source: `https://ambientcg.com/view?id=${a.assetId}`, license: a.license, fileFormat: 'EXR',
  resolution: { textures: a.targetResolution, channels: a.channels }, dependencies: [], compatibility: works(false, true), intendedUsage: `Blender world light "${a.targetMaterialId}"`, qualityRating: 4,
  colorSpace: Object.fromEntries(a.channels.map((c) => [c, 'linear'])), driveCachePath: `cc0_cache/ (${a.assetId})`, checksumSha256: null, checksumNote: 'Pinned by scripts/fetch_cc0_assets.py when it is first downloaded.', gitTracked: false,
});

// ---- Ready-made models ----
/** Triangles of a glTF or GLB on this disk. Without the download the number of the last build stays. */
const triangles = (file, id) => {
  if (!existsSync(file)) return before[id]?.resolution.lod0Tris ?? null;
  const raw = readFileSync(file), doc = JSON.parse(file.endsWith('.glb') ? raw.subarray(20, 20 + raw.readUInt32LE(12)).toString() : raw.toString());
  const each = doc.meshes.map((m) => m.primitives.reduce((n, p) => n + doc.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0));
  const used = (doc.nodes ?? []).filter((n) => n.mesh !== undefined).map((n) => each[n.mesh]);
  return Math.round(used.reduce((a, b) => a + b, 0));
};
const RIDES = ['hatchback', 'boxyHatch', 'compactHatch', 'sedan', 'ambassador', 'coach', 'cargoAuto', 'autoGreen', 'foodCart'], INDOORS = ['monobloc', 'wheelchair', 'floorSign', 'woodBench', 'pottedPlant'];
const models = read('config/imported_models.json');
for (const [name, m] of Object.entries(models.models)) {
  const main = Object.keys(m.files).find((f) => /\.(glb|gltf)$/.test(f)), id = `model-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
  assets.push({
    id, name, category: RIDES.includes(name) ? 'vehicle' : INDOORS.includes(name) ? 'prop-interior' : 'prop-exterior', source: m.page, author: m.author, license: m.license, fileFormat: main.endsWith('.glb') ? 'GLB' : 'glTF',
    resolution: { lod0Tris: triangles(`public/cc0/models/${name}/${main}`, id), lod1Tris: null, lod2Tris: null, ...(m.triangles ? { reducedToTris: m.triangles } : {}), ...(m.size ? { metres: m.size } : {}) }, dependencies: [], compatibility: works(true, true),
    intendedUsage: `${RIDES.includes(name) ? 'Traffic and kerb side of the Surat street' : INDOORS.includes(name) ? 'Hospital and rooms' : 'Street dressing'}, through src/world/importedModels.tsx`, qualityRating: RIDES.includes(name) ? 3.4 : 4.2,
    colorSpace: { Color: 'sRGB', Normal: 'linear', ORM: 'linear' }, driveCachePath: null, localPath: `public/cc0/models/${name}/`, checksumSha256: Object.keys(m.files).length === 1 ? m.files[main].sha256 : together(Object.fromEntries(Object.entries(m.files).map(([f, x]) => [f, x.sha256]))), gitTracked: false,
  });
}
for (const [file, s] of Object.entries(models.skins.files)) assets.push({
  id: `skin-${path.parse(file).name.replaceAll('_', '-')}`, name: `Skin ${path.parse(file).name.replaceAll('_', ' ')}`, category: 'character', source: models.skins.page, author: models.skins.author, license: models.skins.license, fileFormat: 'PNG',
  resolution: { textures: null, channels: ['Color'], note: 'Size in pixels is not recorded in config/imported_models.json.' }, dependencies: [], compatibility: works(true, true), intendedUsage: 'Skin of the people in src/humans', qualityRating: 4,
  colorSpace: { Color: 'sRGB' }, driveCachePath: null, localPath: `public/cc0/skins/${file}`, checksumSha256: s.sha256, gitTracked: false,
});

// ---- Letters ----
for (const file of readdirSync('public/fonts').filter((f) => f.endsWith('.ttf')).sort()) {
  const family = file.split('-')[0], own = `OFL_${family}.txt`, licence = existsSync(`public/fonts/${own}`) ? own : 'OFL.txt', body = readFileSync(`public/fonts/${file}`);
  assets.push({
    id: `font-${path.parse(file).name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}`, name: path.parse(file).name, category: 'font', source: 'public/fonts/README.md lists the official address of this file', license: 'OFL-1.1', licenseFile: `public/fonts/${licence}`, fileFormat: 'TTF',
    resolution: { outlines: 'vector' }, dependencies: [`public/fonts/${licence}`], compatibility: works(true, true), intendedUsage: /Shrikhand/.test(file) ? 'Painted shop banners' : /Hind/.test(file) ? 'Public signs, form fields' : /Anek/.test(file) ? 'New shop fronts' : /Serif/.test(file) ? 'Headlines and paper forms' : 'Captions, header, signs',
    qualityRating: 5, colorSpace: null, driveCachePath: null, localPath: `public/fonts/${file}`, checksumSha256: sha(body), gitTracked: true,
  });
}

// ---- Sound ----
for (const [file, s] of Object.entries(read('AUDIO/cc0_recordings.json').files)) {
  const cc0 = s.licenseTemplate === 'cc-zero';
  assets.push({
    id: `audio-${path.parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name: path.parse(file).name.replaceAll('_', ' '), category: 'audio-sfx', source: s.page, author: s.author, license: cc0 ? 'CC0-1.0' : 'LicenseRef-Public-Domain-By-Author',
    ...(cc0 ? {} : { licenseNote: `Given to the public domain by its author (Commons template ${s.licenseTemplate}). Free to use, but not one of the licence names on the allowlist, so it stays marked for a decision.` }), fileFormat: path.extname(file).slice(1).toUpperCase(),
    resolution: { bytes: s.bytes }, dependencies: [], compatibility: { threejs: false, blender: true, remotionSwangleSafe: true }, intendedUsage: 'Source recording for the 7.1 sound stems (scripts/audio)', qualityRating: 3.8, colorSpace: null, driveCachePath: null, localPath: `AUDIO/00_CC0_CACHE/${file}`, checksumSha256: s.sha256, gitTracked: false,
  });
}

// ---- Built by code in this repository ----
const code = (id, name, category, file, use, rating, dependencies = []) => ({
  id, name, category, source: 'in-repo procedural', sourceFile: file, license: 'Commercial-Owned-Local', fileFormat: 'TSX (built when the scene starts)', resolution: { lod0Tris: null, lod1Tris: null, lod2Tris: null, note: 'Built from code; not counted here.' }, dependencies,
  compatibility: works(true, false), intendedUsage: use, qualityRating: rating, colorSpace: null, driveCachePath: null, checksumSha256: null, checksumNote: 'Source code; git keeps its history.', gitTracked: true,
});
for (const [file, name] of [['Ambulance', 'Ambulance'], ['AutoRickshaw', 'Auto-rickshaw'], ['CommuterBike', 'Commuter motorcycle'], ['CommuterScooter', 'Commuter scooter'], ['CompactSedan', 'Compact sedan']])
  assets.push(code(`vehicle-${file.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}`, name, 'vehicle', `src/surat/vehicles/${file}.tsx`, 'Surat street and hospital forecourt', 4));
assets.push(code('foliage-tree', 'Neem and gulmohar trees', 'foliage', 'src/world/Tree.tsx', 'Streets, courtyards, forest test', 4, ['pbr-bark']));

for (const a of assets) for (const f of [a.sourceFile, a.licenseFile].filter(Boolean)) if (!existsSync(f)) throw new Error(`${a.id}: ${f} is not there`);
const text = `${JSON.stringify({ schemaVersion: 1, about: 'Built by scripts/build_asset_catalog.mjs. Do not edit by hand. qualityRating is our own judgement (1 to 5); below 3.5 should be replaced before the last master. An asset of several files has the checksum of its sorted list "name sha256".',
  licenseAllowlist: ['CC0-1.0', 'CC-BY-4.0', 'OFL-1.1', 'MIT', 'Apache-2.0', 'Commercial-Owned-Local'], assets }, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const same = existsSync(FILE) && readFileSync(FILE, 'utf8') === text;
  console.log(same ? `${FILE} is up to date (${assets.length} assets)` : `${FILE} is out of date: run node scripts/build_asset_catalog.mjs`);
  process.exitCode = same ? 0 : 1;
} else { writeFileSync(FILE, text); console.log(`${FILE}: ${assets.length} assets`); }
