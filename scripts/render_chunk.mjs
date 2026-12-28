import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

/**
 * Photographed surfaces are not in Git. Every worker of a cloud render needs the same ones: a worker that fell back
 * to generated textures would show as a jump in the finished film, so there a failed download stops the render.
 */
function prepareTextures() {
  const run = (...extra) => spawnSync('python3', ['-I', 'scripts/textures/fetch_cc0.py', ...extra], { stdio: 'inherit' }).status === 0;
  const cloud = Boolean(process.env.GITHUB_ACTIONS);
  if (!cloud) { if (!run('--check')) console.warn('Photographed surfaces are missing or incomplete. Run: python3 -I scripts/textures/fetch_cc0.py'); return; }
  for (let i = 0; i < 3; i++) if (run()) return;
  throw new Error('Could not download the photographed surfaces, so this part would not match the others.');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const worker = Number(args.worker ?? 0);
  const totalWorkers = Math.max(1, Number(args['total-workers'] ?? 1));
  const compositionId = args.composition || 'WrapperScene3D-Portrait';
  const locale = args.locale === 'hi' ? 'hi' : 'en';
  const configPath = path.resolve(args.config || 'config/studio.config.json');
  const outDir = path.resolve(args['out-dir'] || 'cloud_chunks');
  const glBackend = args.gl || 'swangle';

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const orientation = compositionId.toLowerCase().includes('landscape') ? 'landscape' : 'portrait';
  const durationOverrideSec = args['duration-sec'] ? Number(args['duration-sec']) : null;

  fs.mkdirSync(outDir, { recursive: true });
  prepareTextures();

  const entryPoint = path.resolve('src/index.ts');
  console.log(`[Worker ${worker}/${totalWorkers}] Bundling ${entryPoint}...`);
  const serveUrl = await bundle({
    entryPoint,
    onProgress: (p) => {
      if (p === 100) console.log(`[Worker ${worker}] Bundle ready.`);
    },
  });

  const inputProps = { orientation, locale, config };
  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps,
  });

  const totalFrames = durationOverrideSec
    ? Math.round(durationOverrideSec * composition.fps)
    : composition.durationInFrames;

  const chunkSize = Math.ceil(totalFrames / totalWorkers);
  const startFrame = worker * chunkSize;
  const endFrame = Math.min(totalFrames - 1, startFrame + chunkSize - 1);

  if (startFrame >= totalFrames) {
    console.log(`[Worker ${worker}] No frames assigned (start=${startFrame} >= total=${totalFrames}). Skipping.`);
    return;
  }

  const padded = String(worker).padStart(2, '0');
  const outputLocation = path.join(outDir, `chunk_${padded}.mp4`);

  console.log(
    `[Worker ${worker}] Rendering ${compositionId} (${locale}) frames ${startFrame}-${endFrame} of ${totalFrames} -> ${outputLocation}`
  );

  await renderMedia({
    composition: {
      ...composition,
      durationInFrames: totalFrames,
    },
    serveUrl,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    crf: 18,
    outputLocation,
    inputProps,
    frameRange: [startFrame, endFrame],
    chromiumOptions: {
      gl: glBackend,
    },
    concurrency: 2,
    // The first frame builds people, textures and cloth; free runners need longer than the 30 s default.
    timeoutInMilliseconds: 180000,
    onProgress: ({ progress }) => {
      const pct = Math.round(progress * 100);
      if (pct % 25 === 0) {
        console.log(`[Worker ${worker}] ${pct}%`);
      }
    },
  });

  console.log(`[Worker ${worker}] Done -> ${outputLocation}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
