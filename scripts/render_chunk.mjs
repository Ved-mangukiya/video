import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { loadConfigTools, readJson } from '../src/config/loadInNode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Options that may stand alone, without a value. */
const FLAGS = new Set(['muted', 'show-safe-area-guides', 'check-only', 'help']);
const HELP = `Renders one part of a composition.
  --composition ID          e.g. Master-Portrait
  --locale hi|gu|en         default hi
  --config FILE (default config/studio.config.json)
  --worker N                --total-workers N
  --frame-range A-B         only these frames (counted from 0, both included), shared between the workers
  --duration-sec S          cut the composition to this length
  --props JSON|FILE         further props; --locale and --config win over the same names in it
  --show-safe-area-guides   for checking only
  --check-only              check config and files, report the length, render nothing
  --scale N                 smaller picture for a quick look, e.g. 0.4
  --binaries-directory DIR  another ffmpeg for Remotion, e.g. on a Mac older than macOS 15
  --serve-url DIR           use a finished bundle (npx remotion bundle src/index.ts --out-dir DIR) and the files in DIR/public;
                            nothing is fetched or bundled; with --check-only the sound files in it are checked too
  --gl NAME  --concurrency N  --timeout MS  --muted  --out-dir DIR`;

export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const [key, joined] = argv[i].slice(2).split(/=(.*)/s), next = argv[i + 1];
    if (joined !== undefined) args[key] = joined;
    else if (FLAGS.has(key) && next !== 'true' && next !== 'false') args[key] = 'true';
    else { args[key] = next; i++; }
  }
  return args;
}

/** Frames of one worker. The first and last frame are both included; null when there is nothing left to do. */
export function framesFor({ totalFrames, range, worker, totalWorkers }) {
  let first = 0, last = totalFrames - 1;
  if (range) {
    const m = /^(\d+)-(\d+)$/.exec(range);
    if (!m || Number(m[1]) > Number(m[2])) throw new Error(`--frame-range ${range}: write it as first-last, for example 60-179.`);
    [first, last] = [Number(m[1]), Number(m[2])];
    if (last >= totalFrames) throw new Error(`--frame-range ${range}: the composition ends at frame ${totalFrames - 1}.`);
  }
  // Shared out evenly: no part is more than one frame longer than another.
  const total = last - first + 1, each = Math.floor(total / totalWorkers), more = total % totalWorkers;
  const start = first + worker * each + Math.min(worker, more), count = each + (worker < more ? 1 : 0);
  return count ? [start, start + count - 1] : null;
}

/**
 * Photographed surfaces and ready-made people are not in Git. Every worker of a cloud render needs the same ones: a worker that fell back
 * to generated textures would show as a jump in the finished film, so there a failed download stops the render.
 */
function prepareTextures() {
  for (const script of ['scripts/textures/fetch_cc0.py', 'scripts/humans/fetch_rocketbox.py']) {
    const run = (...extra) => spawnSync('python3', ['-I', script, ...extra], { stdio: 'inherit' }).status === 0;
    if (!process.env.GITHUB_ACTIONS) { if (!run('--check')) console.warn(`Surfaces, models or people are missing or incomplete. Run: python3 -I ${script}`); continue; }
    if (![1, 2, 3].some(() => run())) throw new Error(`${script} could not download everything, so this part would not match the others.`);
  }
}

/**
 * The sound is not in Git either, and a film without it still renders. In the cloud that stops the render.
 * Everything scripts/audio/build_all.sh makes: one mix per composition, one bed per scene, the short sounds of the paper moves.
 * As in scripts/audio/render_beds.py, the first and last scene of the long mix have no bed: the films use "hospital" and "old-age".
 */
export function missingSounds(publicDir = path.join(ROOT, 'public')) {
  const sheet = readJson(path.join(ROOT, 'AUDIO/scene_cues.json')), cues = fs.readFileSync(path.join(ROOT, 'src/paperWorld/paperCues.ts'), 'utf8');
  const short = [...cues.matchAll(/ids: \[([^\]]+)\]/g)].flatMap((m) => m[1].match(/[A-Z]{3}_[A-Z]{2}_\d{3}/g) ?? []);
  return [...Object.keys(sheet.mixes), ...Object.keys(sheet.scenes).filter((s) => s !== '01-birth-hospital' && s !== '08-old-age').map((s) => `beds/${s}`), ...new Set(short.map((id) => `sfx/${id}`))].filter((f) => !fs.existsSync(path.join(publicDir, 'audio', `${f}.m4a`)));
}
function checkSound(publicDir) {
  const lost = missingSounds(publicDir);
  if (!lost.length) return;
  const text = `${lost.length} sound files are missing from ${path.relative(ROOT, path.join(publicDir, 'audio'))} (${lost.slice(0, 3).join(', ')}${lost.length > 3 ? ' ...' : ''}), so the film would be partly or fully silent. Run: bash scripts/audio/build_all.sh`;
  if (process.env.GITHUB_ACTIONS) throw new Error(text);
  console.warn(text);
}

const readProps = (value) => {
  if (!value) return {};
  try { return JSON.parse(value.trim().startsWith('{') ? value : fs.readFileSync(path.resolve(value), 'utf8')); } catch (e) { throw new Error(`--props: ${e.message}. Give JSON, or a file that holds JSON.`); }
};

/** Sounds other than WAV are asked about with ffprobe, where there is one. */
const sampleRateOf = (file) => { try { return Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()); } catch { return null; } };

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return console.log(HELP);
  const worker = Number(args.worker ?? 0);
  const totalWorkers = Math.max(1, Number(args['total-workers'] ?? 1));
  const compositionId = args.composition || 'WrapperScene3D-Portrait';
  const extra = readProps(args.props);
  const locale = args.locale ?? extra.locale ?? 'hi';
  if (!['hi', 'gu', 'en'].includes(locale)) throw new Error(`--locale ${locale}: use hi, gu or en.`);
  const configFile = path.resolve(args.config || extra.configPath || 'config/studio.config.json');
  const outDir = path.resolve(args['out-dir'] || 'cloud_chunks');
  const glBackend = args.gl || 'swangle';
  const orientation = compositionId.toLowerCase().includes('landscape') ? 'landscape' : 'portrait';
  const durationOverrideSec = args['duration-sec'] ? Number(args['duration-sec']) : null;
  const guides = args['show-safe-area-guides'] ? args['show-safe-area-guides'] === 'true' : Boolean(extra.showSafeAreaGuides);

  // A finished bundle holds its own copy of public/, so its files are the ones that are checked and shown.
  const ready = args['serve-url'] ? path.resolve(args['serve-url']) : null;
  if (ready && !fs.existsSync(path.join(ready, 'index.html'))) throw new Error(`--serve-url ${args['serve-url']}: no index.html there. Make it with: npx remotion bundle src/index.ts --out-dir ${args['serve-url']}`);

  // Everything a config can get wrong is found here, before a browser starts.
  const { validateStudioConfig, audioPaths, wavSampleRate, StudioConfigError } = await loadConfigTools();
  const raw = !args.config && extra.config ? extra.config : readJson(configFile), publicDir = path.join(ready ?? ROOT, 'public');
  const config = validateStudioConfig(raw, { locale, strictAssets: true, publicDir, fileExists: (p) => fs.statSync(path.join(publicDir, p), { throwIfNoEntry: false })?.isFile() ?? false });
  for (const p of audioPaths(config, locale)) {
    const file = path.join(publicDir, p), bytes = /\.wav$/i.test(p) ? fs.readFileSync(file) : null;
    const hz = bytes ? wavSampleRate(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) : sampleRateOf(file);
    if (hz !== 48000 && !(hz === null && !bytes)) throw new StudioConfigError([`Sound file ${p}: ${hz === null ? 'is not a readable WAV file' : `is ${hz} Hz`}. Export it again as 48000 Hz.`]);
  }
  const inputProps = { ...extra, orientation, locale, config };
  if (compositionId.startsWith('Master-')) { inputProps.configPath = path.relative(ROOT, configFile); inputProps.showSafeAreaGuides = guides; }
  if (guides) console.warn('\n*** SAFE AREA GUIDES ARE ON. This render is for checking only; do not deliver it. ***\n');
  if (args['check-only']) {
    if (ready && args.muted !== 'true') checkSound(publicDir);
    const { masterFrames } = await loadConfigTools();
    return console.log(`Config OK: ${path.relative(ROOT, configFile)}, ${config.masterTimeline.stages.length} stages, ${masterFrames(config)} frames at ${config.timing.fps} fps.`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  if (!ready) prepareTextures();
  if (args.muted !== 'true') checkSound(publicDir);

  const entryPoint = path.resolve('src/index.ts');
  console.log(`[Worker ${worker}/${totalWorkers}] ${ready ? `Using the bundle in ${ready}` : `Bundling ${entryPoint}...`}`);
  const serveUrl = ready ?? await bundle({
    entryPoint,
    onProgress: (p) => {
      if (p === 100) console.log(`[Worker ${worker}] Bundle ready.`);
    },
  });

  // The first frame builds people, textures and cloth; free runners need longer than the 30 s default.
  const timeoutInMilliseconds = Number(args.timeout ?? 180000);
  const chromiumOptions = { gl: glBackend };
  const binariesDirectory = args['binaries-directory'] ? path.resolve(args['binaries-directory']) : null;
  const composition = await selectComposition({ serveUrl, id: compositionId, inputProps, chromiumOptions, timeoutInMilliseconds, binariesDirectory });

  const totalFrames = durationOverrideSec
    ? Math.min(composition.durationInFrames, Math.round(durationOverrideSec * composition.fps))
    : composition.durationInFrames;
  const frameRange = framesFor({ totalFrames, range: args['frame-range'], worker, totalWorkers });
  if (process.env.GITHUB_OUTPUT) {
    // The join compares the finished film with this number, so a missing part cannot pass unseen.
    const [first, last] = framesFor({ totalFrames, range: args['frame-range'], worker: 0, totalWorkers: 1 });
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `frames=${last - first + 1}\n`);
  }
  if (!frameRange) {
    console.log(`[Worker ${worker}] No frames assigned (total=${totalFrames}, range=${args['frame-range'] ?? 'all'}). Skipping.`);
    return;
  }
  if (guides && !args['frame-range'] && frameRange[1] - frameRange[0] + 1 === totalFrames) console.warn('*** The whole film is being rendered WITH guides over it. ***');

  const padded = String(worker).padStart(Math.max(2, String(totalWorkers - 1).length), '0');
  const outputLocation = path.join(outDir, `chunk_${padded}.mp4`);

  console.log(
    `[Worker ${worker}] Rendering ${compositionId} (${locale}) frames ${frameRange[0]}-${frameRange[1]} of ${totalFrames} -> ${outputLocation}`
  );

  await renderMedia({
    composition: {
      ...composition,
      durationInFrames: totalFrames,
    },
    serveUrl,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709', // Without it the file is full range with no colour tags, and players show it with shifted contrast.
    crf: 18,
    scale: Number(args.scale ?? 1),
    muted: args.muted === 'true',
    enforceAudioTrack: args.muted !== 'true', // A silent part gets a silent track; parts with and without one cannot be joined.
    outputLocation,
    inputProps,
    frameRange,
    chromiumOptions,
    concurrency: Number(args.concurrency ?? 2),
    timeoutInMilliseconds,
    binariesDirectory,
    onProgress: ({ progress }) => {
      const pct = Math.round(progress * 100);
      if (pct % 25 === 0) {
        console.log(`[Worker ${worker}] ${pct}%`);
      }
    },
  });

  console.log(`[Worker ${worker}] Done -> ${outputLocation}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((err) => {
  console.error(err.name === 'StudioConfigError' ? err.message : err);
  process.exit(1);
});
