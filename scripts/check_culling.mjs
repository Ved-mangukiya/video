#!/usr/bin/env node
/**
 * Checks src/world/hiddenPixels.tsx without a renderer: node scripts/check_culling.mjs
 *
 *  1. Shadows are made once per frame, in the first pass of that frame, and again in the next frame.
 *  2. Nothing moves between the mirror pass and the main pass, and only the mirror draws the scene a second time.
 *  3. The switch turns it off.
 * Pictures with it on and off are compared separately: see DOCUMENTATION/RENDER_SPEED_GUIDE.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const G = (globalThis.__cull = { frame: [], layout: [], state: null, props: {} });
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /^(react|@react-three\/fiber|remotion)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ loader: 'js', contents: 'const G = globalThis.__cull; export const useLayoutEffect = (f) => G.layout.push(f); export const useFrame = (f, p) => G.frame.push([f, p]); export const useThree = (f) => (f ? f(G.state) : G.state); export const getInputProps = () => G.props;' }));
} };
const built = await esbuild.build({ entryPoints: [path.join(ROOT, 'src/world/hiddenPixels.tsx')], bundle: true, write: false, format: 'cjs', platform: 'node', external: ['three'], plugins: [stub], logLevel: 'error' });
const mod = { exports: {} }; new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, require);
const { HiddenPixels } = mod.exports;

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'pass' : 'FAIL'} ${text}`); if (!ok) failed++; };

/** Plays frames of two passes each (mirror, then main) and counts the passes that make shadows, by the rule of WebGLShadowMap.render. */
const run = ({ env, props = {} }) => {
  if (env) process.env.REMOTION_HIDDEN_PIXELS = env; else delete process.env.REMOTION_HIDDEN_PIXELS;
  const shadowMap = { autoUpdate: true, needsUpdate: false };
  G.frame.length = G.layout.length = 0; G.props = props; G.state = { gl: { shadowMap } }; HiddenPixels(); const undo = G.layout.map((f) => f());
  const made = [0, 1, 2].map(() => { G.frame.forEach(([f]) => f()); return ['mirror', 'main'].filter(() => { const draw = shadowMap.autoUpdate || shadowMap.needsUpdate; if (draw) shadowMap.needsUpdate = false; return draw; }).join('+'); });
  const first = G.frame.map(([, p]) => p); undo.forEach((f) => f && f());
  return { made: made.join(' '), first, back: shadowMap.autoUpdate };
};
const on = run({});
check(on.made === 'mirror mirror mirror', `each frame makes its shadows once, in its first pass (${on.made})`);
check(on.back, 'the renderer is handed back as it was');
check(run({ env: 'off' }).made === 'mirror+main mirror+main mirror+main', 'REMOTION_HIDDEN_PIXELS=off turns it off');
check(run({ props: { hiddenPixels: 'off' } }).made === 'mirror+main mirror+main mirror+main', 'the input prop {"hiddenPixels":"off"} turns it off');

// What this relies on elsewhere in the code.
const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => [f, fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')]);
const draws = files.filter(([, s]) => /\bgl\.render\(/.test(s)).map(([f]) => f), mirror = files.find(([f]) => f.endsWith('MirrorSurface.tsx'))[1];
check(draws.length === 1 && draws[0].endsWith('MirrorSurface.tsx'), `only the mirror draws the scene a second time (${draws.join(', ')})`);
const late = files.flatMap(([f, s]) => (/\buseFrame\(/.test(s) && !f.endsWith('hiddenPixels.tsx') ? [...s.matchAll(/\},? ?(?:\)?), (-?\d+)\);/g)].map((m) => +m[1]).filter((p) => p > -1 || p <= -1000).map((p) => `${f} ${p}`) : []));
check(late.length === 0 && on.first.every((p) => p === -1000), `nothing moves between the mirror pass and the main pass${late.length ? `: ${late.join(', ')}` : ''}`);
check(!/castShadow/.test(mirror), 'the mirror, which hides itself for its own pass, throws no shadow');
check(/<HiddenPixels \/>/.test(files.find(([f]) => f.endsWith('CinemaCanvas.tsx'))[1]), 'mounted in CinemaCanvas');
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log('All checks passed.');
