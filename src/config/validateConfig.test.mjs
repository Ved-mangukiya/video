/** Run with: node src/config/validateConfig.test.mjs   (--fixtures DIR writes the 3, 5 and 8 stage configs as props files.) */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { framesFor, parseArgs } from '../../scripts/render_chunk.mjs';
import { loadConfigTools, readJson } from './loadInNode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), PUBLIC = path.join(ROOT, 'public');
const T = await loadConfigTools(), example = readJson(path.join(ROOT, 'config/example.client.json')), studio = readJson(path.join(ROOT, 'config/studio.config.json'));
const onDisk = (p) => fs.existsSync(path.join(PUBLIC, p));
const check = (config, locale = 'hi', more = {}) => T.validateStudioConfig(config, { locale, strictAssets: true, publicDir: PUBLIC, fileExists: onDisk, ...more });
const copy = () => structuredClone(example);

const TYPES = ['life-stage-01', 'surat-street', 'surat-wet-rain', 'life-stage-02', 'life-stage-03', 'life-stage-04', 'life-stage-07', 'life-stage-08'];
/** The example with another number of stages. Lengths are thirds of a second, so rounding is put to the test. */
const withStages = (n, totalSec) => {
  const c = copy(), each = Math.floor((totalSec / n) * 3) / 3;
  c.masterTimeline.stages = Array.from({ length: n }, (_, i) => ({ id: `stage-${i + 1}`, sceneType: TYPES[i % TYPES.length], durationSec: i < n - 1 ? each : totalSec - each * (n - 1), ...(i ? { transition: { type: i % 2 ? 'crossfade' : 'paper', durationSec: 0.8 } } : {}) }));
  return c;
};
const FIXTURES = { 'stages-3': [withStages(3, 45), 1350], 'stages-5': [withStages(5, 150), 4500], 'stages-8': [withStages(8, 240), 7200] };

const at = process.argv.indexOf('--fixtures');
if (at > 0) for (const [name, [config]] of Object.entries(FIXTURES)) for (const o of ['portrait', 'landscape']) fs.writeFileSync(path.join(process.argv[at + 1], `${name}-${o}.json`), JSON.stringify({ orientation: o, locale: 'hi', configPath: `config/${name}.json`, showSafeAreaGuides: false, config }));

for (const locale of ['hi', 'gu', 'en']) test(`the committed configs are valid (${locale})`, () => { assert.equal(T.masterFrames(check(studio, locale)), 7200); assert.equal(T.masterFrames(check(example, locale)), 4500); });
for (const [name, [config, frames]] of Object.entries(FIXTURES)) test(`${name}: ${frames} frames, no gaps`, () => {
  const c = check(config), { stages, totalFrames } = T.buildTimeline(c.masterTimeline.stages, c.timing.fps);
  assert.equal(totalFrames, frames);
  assert.equal(stages[0].from, 0);
  stages.forEach((s, i) => { assert.ok(s.end > s.from); if (i) assert.equal(s.from, stages[i - 1].end); assert.ok(s.until <= totalFrames); });
});
test('many odd stage lengths never drift', () => { for (const fps of [24, 25, 30, 50, 60]) for (const n of [1, 7, 10, 41]) { const s = Array.from({ length: n }, (_, i) => ({ id: `s-${i}`, sceneType: 'surat-street', durationSec: 1 + ((i * 37) % 11) / 7 })); assert.equal(T.buildTimeline(s, fps).totalFrames, Math.round(s.reduce((a, x) => a + x.durationSec, 0) * fps + 1e-6)); } });
test('a disabled stage leaves no gap, and order wins over place', () => {
  const c = withStages(5, 150); c.masterTimeline.stages[2].enabled = false; c.masterTimeline.stages[4].order = -1; delete c.masterTimeline.stages[4].transition;
  const t = T.buildTimeline(check(c).masterTimeline.stages, 30);
  assert.equal(t.totalFrames, 3600); assert.equal(t.stages[0].stage.id, 'stage-5'); assert.deepEqual(t.stages.map((s) => s.from), [0, 900, 1800, 2700]);
});
test('an overlap shortens the film; without it the length stays', () => {
  const c = withStages(3, 45); c.masterTimeline.stages[1].transition.overlap = true;
  const t = T.buildTimeline(check(c).masterTimeline.stages, 30);
  assert.equal(t.totalFrames, 1350 - 24); assert.equal(t.stages[1].from, t.stages[0].end - 24); assert.equal(t.stages[0].until, t.stages[0].end);
});
test('only a blend keeps two scenes mounted, and only while it runs', () => {
  const { stages } = T.buildTimeline(check(withStages(8, 240)).masterTimeline.stages, 30);
  stages.forEach((s, i) => { const next = stages[i + 1]; assert.equal(s.until - s.end, next?.transition.type === 'crossfade' ? 24 : 0); });
});
test('no stages: the eight life stages share the target length', () => { const c = copy(); c.masterTimeline.stages = []; c.timing.productionTargetSec = 240; assert.equal(T.masterFrames(check(c)), 7200); });
test('checking twice changes nothing', () => { const once = check(example); assert.deepEqual(check(once), once); });
test('empty slots are fine', () => { const c = copy(); Object.assign(c.branding, { logoImagePath: '', logoFallbackText: '', bannerImagePath: '', title: '', subtitle: '', badgeText: '' }); c.branding.endCard.contactFields = []; check(c); });
test('a film with a voice is accepted once its file exists', () => { const c = copy(); c.audioTracks.mode = 'sfx-plus-vo'; c.audioTracks.voPath = { hi: 'client/audio/vo_hi.wav', en: '' }; check(c, 'hi', { fileExists: () => true }); });
test('Gujarati falls back to Hindi and never to English', () => {
  const c = copy(); c.branding.title = { en: 'English', hi: 'हिन्दी' }; c.locales = { en: { captions: [{ startSec: 0, endSec: 1, raw: 'English' }] }, hi: { captions: [{ startSec: 0, endSec: 1, raw: 'हिन्दी' }] } };
  const done = check(c, 'gu'); assert.equal(T.localize(done.branding.title, 'gu'), 'हिन्दी'); assert.equal(done.locales.gu.captions[0].raw, 'हिन्दी');
  assert.equal(T.localize({ hi: 'हिन्दी', gu: '' }, 'gu'), ''); assert.equal(T.localize({ en: 'English' }, 'gu'), '');
  c.branding.title = { en: 'English' }; assert.throws(() => check(c, 'gu'), /branding\.title\.gu/);
});
test('a Gujarati film never plays the Hindi voice', () => { const c = copy(); c.audioTracks.mode = 'sfx-plus-vo'; c.audioTracks.voPath = { hi: 'client/audio/vo_hi.wav' }; assert.throws(() => check(c, 'gu', { fileExists: () => true }), /voPath\.gu/); });
test('an unknown paper move is refused', () => { const c = copy(); c.masterTimeline.stages[1].transition = { type: 'paper', paper: 'page-flip', durationSec: 2.4 }; assert.throws(() => check(c), /transition\.paper/); });
test('a camera move is checked once the list of moves is known', () => { const c = copy(); c.masterTimeline.stages[0].cameraPreset = 'hospital-corridor-push'; check(c, 'hi', { cameraPresets: ['hospital-corridor-push'] }); assert.throws(() => check(c, 'hi', { cameraPresets: ['gentle-orbit'] }), /cameraPreset/); });

/** What is broken, how, and what the message has to name. */
const BAD = {
  'missing logo file': [(c) => { c.branding.logoImagePath = 'client/logo.png'; }, /branding\.logoImagePath = "client\/logo\.png": the file .*\/public\/client\/logo\.png does not exist\. Copy it there/],
  'missing banner file': [(c) => { c.branding.bannerImagePath = 'client/banner.png'; }, /branding\.bannerImagePath/],
  'missing font file': [(c) => { c.branding.fonts = { extra: [{ family: 'X', weights: [{ weight: 400, path: 'fonts/none.ttf', format: 'ttf' }], licenseFile: '', scripts: ['latin'] }], serifForm: ['X'] }; }, /fonts\.extra\[0\]\.weights\[0\]\.path/],
  'unknown font family': [(c) => { c.branding.fonts = { displayRetro: ['Nowhere'] }; }, /fonts\.displayRetro.*Nowhere/],
  'bad colour': [(c) => { c.branding.colors.accentPrimary = '#GGGGGG'; }, /branding\.colors\.accentPrimary = "#GGGGGG"/],
  'colour out of range': [(c) => { c.branding.colors.captionBg = 'rgba(300, 0, 0, 0.5)'; }, /captionBg/],
  'colour with too few digits': [(c) => { c.branding.colors.textMuted = '#12345'; }, /textMuted/],
  'negative length': [(c) => { c.masterTimeline.stages[1].durationSec = -5; }, /stages\[1\]\.durationSec = -5/],
  'length of zero': [(c) => { c.masterTimeline.stages[1].durationSec = 0; }, /stages\[1\]\.durationSec = 0/],
  'length that is no number': [(c) => { c.masterTimeline.stages[1].durationSec = NaN; }, /stages\[1\]\.durationSec = NaN/],
  'endless length': [(c) => { c.branding.endCard.durationSec = Infinity; }, /endCard\.durationSec = Infinity/],
  'headline lands too late': [(c) => { c.branding.hook.subjectLandSec = 2.8; }, /subjectLandSec = 2\.8.*1\.5/],
  'safe margins too wide': [(c) => { c.safeArea.portrait.leftPx = 600; c.safeArea.portrait.rightPx = 400; }, /safeArea\.portrait.*only 80 x 1270/],
  'negative safe margin': [(c) => { c.safeArea.landscape.topPx = -10; }, /safeArea\.landscape\.topPx = -10/],
  'missing voice file': [(c) => { c.audioTracks.voPath.hi = 'client/audio/vo_hi.wav'; }, /audioTracks\.voPath\.hi.*does not exist/],
  'missing voice file of the other film': [(c) => { c.audioTracks.voPath.en = 'client/audio/vo_en.wav'; }, /audioTracks\.voPath\.en.*does not exist/],
  'voice mode without a voice': [(c) => { c.audioTracks.mode = 'sfx-plus-vo'; }, /voPath\.hi.*sfx-only/],
  'missing sound bed': [(c) => { c.audioTracks.sfxBedPath = 'audio/none.wav'; }, /sfxBedPath/],
  'wrong sample rate': [(c) => { c.audioTracks.sampleRateHz = 44100; }, /sampleRateHz = 44100/],
  'path that leaves public/': [(c) => { c.branding.logoImagePath = '../../etc/passwd'; }, /leaves public\//],
  'path that leaves public/, encoded': [(c) => { c.branding.logoImagePath = 'a/%2e%2e/%2e%2e/etc/passwd'; }, /leaves public\//],
  'absolute path': [(c) => { c.branding.bannerImagePath = '/etc/passwd'; }, /relative to public/],
  'picture from the internet': [(c) => { c.branding.logoImagePath = 'https://example.com/a.png'; }, /relative to public/],
  'unknown scene': [(c) => { c.masterTimeline.stages[0].sceneType = 'moon'; }, /sceneType = "moon"/],
  'unknown transition': [(c) => { c.masterTimeline.stages[1].transition.type = 'star-wipe'; }, /transition\.type = "star-wipe"/],
  'overlap that cannot work': [(c) => { c.masterTimeline.stages[1].transition = { type: 'dip-to-black', durationSec: 1, overlap: true }; }, /transition\.overlap/],
  'transition longer than its stage allows': [(c) => { c.masterTimeline.stages[1].durationSec = 2; c.masterTimeline.stages[1].transition = { type: 'crossfade', durationSec: 1.5 }; }, /more than half/],
  'two stages with one name': [(c) => { c.masterTimeline.stages[1].id = 'hospital-open'; }, /used twice/],
  'every stage switched off': [(c) => { c.masterTimeline.stages.forEach((s) => { s.enabled = false; }); }, /switched off/],
  'frame rate too low': [(c) => { c.timing.fps = 12; }, /timing\.fps = 12/],
  'text of one language forgotten': [(c) => { delete c.branding.hook.headline.hi; }, /hook\.headline\.hi/],
  'chapter title that does not exist': [(c) => { c.masterTimeline.stages[0].overlay.stageTitleKey = 'none'; }, /stageTitleKey/],
  'plate without a file': [(c) => { c.masterTimeline.stages[0].sceneType = 'blender-plate'; }, /platePath/],
  'sound cue without a file': [(c) => { c.masterTimeline.stages[0].sfxCues = [{ offsetSec: 1, sfxId: 'door_01', gainDb: 0, bus: 'sfx' }]; }, /sfxId = "door_01".*door_01\.wav/],
  'logo shape that does not exist': [(c) => { c.branding.logoAspectHint = 'round'; }, /logoAspectHint = "round"/],
  'banner fit that does not exist': [(c) => { c.branding.bannerFit = 'stretch'; }, /bannerFit = "stretch"/],
  'logo text per language': [(c) => { c.branding.logoFallbackText = { hi: 'उ', gu: 'ઉ' }; }, /logoFallbackText/],
  'yes or no in quotation marks': [(c) => { c.branding.hook.enabled = 'false'; }, /branding\.hook\.enabled = "false"/],
  'stage switch in quotation marks': [(c) => { c.masterTimeline.stages[1].enabled = 'false'; }, /stages\[1\]\.enabled = "false"/],
  'night on the street': [(c) => { c.masterTimeline.stages[1].lightingMood = 'night'; }, /stages\[1\]\.lightingMood = "night": has to be one of: day/],
  'light of a room': [(c) => { c.masterTimeline.stages[4].lightingMood = 'golden'; }, /stages\[4\]\.lightingMood = "golden": would change nothing/],
  'misspelled brand setting': [(c) => { c.branding.logoPath = 'client/logo.png'; }, /branding\.logoPath: is not a setting/],
  'misspelled stage setting': [(c) => { c.masterTimeline.stages[1].duration = 5; }, /stages\[1\]\.duration: is not a setting/],
  'misspelled part of the file': [(c) => { c.saveArea = {}; }, /saveArea: is not a setting/],
  'chapter title that would stay hidden': [(c) => { delete c.masterTimeline.stages[1].overlay.showStageBadge; }, /stageTitleKey = "street": only shows/],
  'chapter title without a name': [(c) => { delete c.masterTimeline.stages[1].overlay.stageTitleKey; }, /showStageBadge = true: needs/],
  'cards without titles in the language of the film': [(c) => { c.branding.stageTitles = {}; c.masterTimeline.stages = [{ id: 'cards', sceneType: 'wrapper-3d', durationSec: 20 }]; }, /stages\[0\]\.sceneType = "wrapper-3d": shows the chapter titles/],
  'Gujarati words in the Hindi text': [(c) => { c.branding.title.hi = c.branding.title.gu; }, /branding\.title\.hi = .*Gujarati letters/],
  'Hindi words in the Gujarati text': [(c) => { c.branding.signboards['shop-tea'].text.gu = 'चाय घर'; }, /shop-tea\.text\.gu = .*Hindi letters/],
  'board without words': [(c) => { delete c.branding.signboards['shop-tea'].text; }, /shop-tea\.text = null: is missing/],
  'two lengths for the end card': [(c) => { c.timing.endCardSec = 8; }, /timing\.endCardSec = 8: differs/],
  'sound layout that does not exist': [(c) => { c.audioTracks.surroundLayout = '5.1'; }, /surroundLayout = "5\.1"/],
  'nothing in the file': [(c) => { delete c.branding; }, /needs at least/],
};
for (const [name, [breakIt, message]] of Object.entries(BAD)) test(`rejected: ${name}`, () => { const c = copy(); breakIt(c); assert.throws(() => check(c), (e) => { assert.equal(e.name, 'StudioConfigError'); assert.match(e.message, message); return true; }); });
test('a name that starts with "_" is a note', () => { const c = copy(); c._note = 'x'; c.branding._note = 'x'; c.masterTimeline.stages[0]._note = 'x'; check(c); });
test('all problems are reported at once', () => { const c = copy(); c.timing.fps = 1; c.branding.logoImagePath = 'x.png'; c.branding.hook.subjectLandSec = 9; assert.throws(() => check(c), /has 3 problems/); });

test('the sample rate is read from a WAV header', () => {
  const wav = (hz, junk = 0) => { const b = Buffer.alloc(44 + (junk ? 8 + junk : 0)); b.write('RIFF', 0); b.write('WAVE', 8); let o = 12; if (junk) { b.write('JUNK', o); b.writeUInt32LE(junk, o + 4); o += 8 + junk; } b.write('fmt ', o); b.writeUInt32LE(16, o + 4); b.writeUInt32LE(hz, o + 12); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  assert.equal(T.wavSampleRate(wav(48000)), 48000); assert.equal(T.wavSampleRate(wav(44100, 28)), 44100); assert.equal(T.wavSampleRate(new ArrayBuffer(64)), null);
  assert.throws(() => T.assertSampleRate('a.wav', wav(44100)), /44100 Hz/);
});
test('render_chunk shares a frame range between workers', () => {
  const f = (range, worker, totalWorkers, totalFrames = 4500) => framesFor({ totalFrames, range, worker, totalWorkers });
  assert.deepEqual([f('60-179', 0, 2), f('60-179', 1, 2), f('60-179', 0, 1), f(undefined, 19, 20), f('0-2', 3, 4)], [[60, 119], [120, 179], [60, 179], [4275, 4499], null]);
  assert.throws(() => f('179-60', 0, 1)); assert.throws(() => f('0-4500', 0, 1), /ends at frame 4499/);
  assert.deepEqual(parseArgs(['--muted', '--locale', 'hi', '--props={"a":"b=c"}', '--show-safe-area-guides', '--gl', 'swangle']), { muted: 'true', locale: 'hi', props: '{"a":"b=c"}', 'show-safe-area-guides': 'true', gl: 'swangle' });
});
