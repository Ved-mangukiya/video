// Measures the gates of acceptance tests 5 to 7 that do not need an eye.
//   node scripts/check_acceptance.mjs [--pictures <folder>]
// Without pictures: counts, trees that float, trunks and pillars the camera passes through. With a folder of stills
// named <composition>-<frame>.png: burnt-out pixels, and how much of the temple is lost in black.
// The number of draw calls comes from rendering a still with --props='{"cost":true}', which writes it on the picture.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { load } from './audio/scene_probe.mjs';

const { rigs, plan } = await load("export * as rigs from './src/lifeInMotion/cameraRigs'; export * as plan from './src/compositions/acceptance/layouts'; export * as THREE from 'three';");
const rows = [], row = (test, gate, value, limit, ok) => rows.push({ test, gate, value, limit, ok: !!ok }), SEC = 6, FPS = 30;
/** Every place the camera is during the shot. */
const walk = (preset, orientation, lens) => Array.from({ length: SEC * FPS }, (_, f) => rigs.cameraPresetPose(preset, { time: f / FPS, durationSec: SEC, orientation, focalLengthMm: lens }).eye);
const nearest = (eyes, things) => eyes.reduce((least, [x, , z]) => things.reduce((m, t) => Math.min(m, Math.hypot(x - t.x, z - t.z) - t.radius), least), Infinity);
const above = (eyes, ground) => Math.min(...eyes.map(([x, y, z]) => y - ground(x, z)));

const orbit = ['landscape', 'portrait'].flatMap((o) => walk('gentle-orbit', o, 35)), trees = plan.forestTrees, lift = 0.5;
row(5, 'trees', trees.length + 1, 'at least 450', trees.length + 1 >= 450);
row(5, 'ferns and grass', plan.forestFerns.length + plan.forestGrass.length, 'at least 1500', plan.forestFerns.length + plan.forestGrass.length >= 1500);
// The trunk begins `lift` metres below its spot; on the low side of a slope the ground must not fall under that.
row(5, 'floating trunks', trees.filter((t) => { const r = t.radius * 2.4; return [0, 1, 2, 3, 4, 5, 6, 7].some((k) => plan.forestGround(t.x + r * Math.cos(k * 0.785), t.z + r * Math.sin(k * 0.785)) < t.y - lift * t.size + 0.03); }).length, 0, trees.every((t) => { const r = t.radius * 2.4; return [0, 1, 2, 3, 4, 5, 6, 7].every((k) => plan.forestGround(t.x + r * Math.cos(k * 0.785), t.z + r * Math.sin(k * 0.785)) >= t.y - lift * t.size + 0.03); }));
row(5, 'camera to the nearest bark (m)', +nearest(orbit, [...trees, plan.HERO_TREE]).toFixed(2), 'more than 0.3', nearest(orbit, [...trees, plan.HERO_TREE]) > 0.3);
row(5, 'trunks that share a spot', trees.filter((a, i) => trees.some((b, j) => j > i && Math.hypot(a.x - b.x, a.z - b.z) < a.radius + b.radius + 0.1)).length, 0, !trees.some((a, i) => trees.some((b, j) => j > i && Math.hypot(a.x - b.x, a.z - b.z) < a.radius + b.radius + 0.1)));
row(5, 'camera above the ground (m)', +above(orbit, plan.forestGround).toFixed(2), 'more than 0.3', above(orbit, plan.forestGround) > 0.3);

const pull = ['landscape', 'portrait'].flatMap((o) => walk('oppenheimer-atmospheric-pullback', o, 40)), stones = [...plan.alpineStones, plan.HERO_STONE];
row(6, 'camera above ground and water (m)', +Math.min(above(pull, plan.alpineGround), above(pull, () => plan.WATER_Y)).toFixed(2), 'more than 0.3', Math.min(above(pull, plan.alpineGround), above(pull, () => plan.WATER_Y)) > 0.3);
const low = Math.min(...pull.flatMap(([x, y, z]) => stones.filter((s) => Math.hypot(x - s.x, z - s.z) < s.radius + 0.2).map((s) => y - (s.y + s.size * 0.75))), 9);
row(6, 'camera above the stones it passes (m)', low === 9 ? 'passes none' : +low.toFixed(2), 'more than 0.3', low > 0.3);
row(6, 'camera to the nearest spruce (m)', +nearest(pull, plan.alpinePines.map((p) => ({ ...p, radius: 1.75 * p.size }))).toFixed(2), 'more than 0.3', nearest(pull, plan.alpinePines.map((p) => ({ ...p, radius: 1.75 * p.size }))) > 0.3);

const tilt = ['landscape', 'portrait'].flatMap((o) => walk('whip-tilt-to-reveal', o, 35));
row(7, 'pillars', plan.templePillars.length, 'at least 8', plan.templePillars.length >= 8);
row(7, 'camera to the nearest pillar (m)', +nearest(tilt, plan.templePillars.map((p) => ({ ...p, radius: 0.51 }))).toFixed(2), 'more than 0.3', nearest(tilt, plan.templePillars.map((p) => ({ ...p, radius: 0.51 }))) > 0.3);
row(7, 'camera inside the hall', tilt.every(([x, y, z]) => Math.abs(x) < plan.HALL.halfWidth - 0.3 && z < plan.HALL.front - 0.3 && z > plan.HALL.back + 0.3 && y < plan.HALL.height - 0.3), true, tilt.every(([x, y, z]) => Math.abs(x) < plan.HALL.halfWidth - 0.3 && z < plan.HALL.front - 0.3 && z > plan.HALL.back + 0.3 && y < plan.HALL.height - 0.3));

const at = process.argv.indexOf('--pictures'), folder = at < 0 ? null : process.argv[at + 1] ?? '', pictures = folder && existsSync(folder) ? readdirSync(folder).filter((n) => /^Test0[567]-.*\.png$/.test(n)).sort() : [];
// A wrong folder must not look like good pictures.
if (folder !== null) row('5 to 7', `pictures in ${folder || 'no folder'}`, pictures.length, 'at least 1', pictures.length > 0);
for (const f of pictures) {
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(folder, f), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout, n = raw.length / 3, test = Number(f[5]);
  let burnt = 0, seen = 0;
  for (let i = 0; i < raw.length; i += 3) { if (raw[i] === 255 && raw[i + 1] === 255 && raw[i + 2] === 255) burnt++; if (0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2] > 10) seen++; }
  row(test, `${f}: burnt out (%)`, +((100 * burnt) / n).toFixed(2), 'less than 2', n > 0 && burnt / n < 0.02);
  if (test === 7) row(test, `${f}: brighter than 10 of 255 (%)`, +((100 * seen) / n).toFixed(1), 'at least 92', seen / n >= 0.92);
}
for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'FAIL'} test ${r.test}  ${r.gate}: ${r.value} (${r.limit})`);
process.exitCode = rows.every((r) => r.ok) ? 0 : 1;
