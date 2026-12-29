/** The config checks, for scripts that run in Node. Bundled from the same TypeScript the films use. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let tools;
export const loadConfigTools = () => (tools ??= (async () => {
  const contents = `export * from './validateConfig'; export * from './resolveConfig'; export * from './timeline'; export * from './defaults'; export * from './localize';
    import { buildTimeline, defaultPlaylist } from './timeline';
    export const masterFrames = (c) => buildTimeline(c.masterTimeline.stages.length ? c.masterTimeline.stages : defaultPlaylist(c.timing.productionTargetSec), c.timing.fps).totalFrames;`;
  const out = await esbuild.build({ stdin: { contents, resolveDir: HERE, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
})());

export const readJson = (file) => {
  if (!fs.existsSync(file)) throw new Error(`Config file ${file} does not exist.`);
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`Config file ${file} is not valid JSON: ${e.message}`); }
};
