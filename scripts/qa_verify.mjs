/**
 * Checks a finished film: node scripts/qa_verify.mjs <file.mp4> [options]
 *
 * Reads codec, pixel format, frame rate, size, every frame's time and brightness, and the sound; saves four stills and
 * a contact sheet with two pictures per second to renders/qa_frames. Ends with 0 when all is well, 1 when something
 * is wrong and 2 when ffmpeg is missing, because then nothing was checked.
 *
 *   --frames N          exact number of frames the film must have
 *   --size 1080x1920    exact size (without it: any 9:16 or 16:9 size, with a warning when it is not full size)
 *   --fps 30            frame rate
 *   --codec h264        video codec
 *   --expect-audio      fail when there is no sound track, or only silence in it
 *   --max-black-sec .7  longest run of black or white frames; a dip to black between scenes takes 0.55 s
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), VALUED = new Set(['--frames', '--size', '--fps', '--codec', '--max-black-sec']);
const option = (n, fallback) => (args.includes(n) ? args[args.indexOf(n) + 1] : fallback);
const target = args.find((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1]));
if (!target || !fs.existsSync(target)) {
  console.error('Usage: node scripts/qa_verify.mjs <path-to-mp4> [--frames N] [--size 1080x1920] [--fps 30] [--codec h264] [--expect-audio] [--max-black-sec 0.7]');
  process.exit(1);
}
if (['ffmpeg', 'ffprobe'].some((t) => spawnSync(t, ['-version'], { stdio: 'ignore' }).status !== 0)) {
  console.error('VIDEO QA: UNVERIFIED — ffmpeg/ffprobe not installed');
  process.exit(2);
}
const run = (cmd, a) => execFileSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const checks = [], check = (name, ok, found, wanted) => checks.push({ name, result: ok ? 'PASS' : 'FAIL', found, wanted }), warn = (name, found, wanted) => checks.push({ name, result: 'WARN', found, wanted });

const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,codec_name,pix_fmt,width,height,sample_aspect_ratio,r_frame_rate,avg_frame_rate,nb_frames,nb_read_packets,duration,color_range,color_space,color_transfer,color_primaries,sample_rate,channels:format=duration,size,bit_rate', '-of', 'json', target]));
console.log('=== QA MEDIA AUDIT ===');
console.log('File:', path.resolve(target));
console.log('Format:', probe.format);
console.log('Streams:', probe.streams);

const video = probe.streams?.find((s) => s.codec_type === 'video'), audio = probe.streams?.find((s) => s.codec_type === 'audio');
if (!video) { console.error('FAIL  there is no picture in this file'); process.exit(1); }
const fps = Number(option('--fps', 30)), codec = option('--codec', 'h264'), ratio = (r) => { const [a, b] = String(r).split('/').map(Number); return a / (b || 1); };

// ---- Format --------------------------------------------------------------------------------------
check('video codec', video.codec_name === codec, video.codec_name, codec);
check('pixel format', video.pix_fmt === 'yuv420p', video.pix_fmt, 'yuv420p');
check('frame rate', Math.abs(ratio(video.r_frame_rate) - fps) < 1e-6 && Math.abs(ratio(video.avg_frame_rate) - fps) < 0.01, `${video.r_frame_rate}, average ${video.avg_frame_rate}`, `${fps}/1`);
const size = `${video.width}x${video.height}`, wantedSize = option('--size'), shape = video.width / video.height;
if (wantedSize) check('size', size === wantedSize, size, wantedSize);
else {
  check('shape', [16 / 9, 9 / 16].some((r) => Math.abs(shape / r - 1) < 0.005), size, '9:16 or 16:9');
  if (!['1080x1920', '1920x1080'].includes(size)) warn('size', size, 'full size is 1080x1920 or 1920x1080');
}
if (video.sample_aspect_ratio && !['1:1', '0:1', 'N/A'].includes(video.sample_aspect_ratio)) check('square pixels', false, video.sample_aspect_ratio, '1:1');
const colour = [video.color_primaries, video.color_transfer, video.color_space].map((c) => c ?? 'untagged');
if (colour.some((c) => c !== 'bt709')) warn('colour tags', colour.join(', '), 'bt709 three times, for a final master');

// ---- Every frame: time and brightness ------------------------------------------------------------
/** Studio range keeps black at 16 and white at 235; measured on that scale a black film would look like a dark one. */
const full = video.color_range === 'pc' ? (y) => y : (y) => ((y - 16) * 255) / 219;
const stats = run('ffmpeg', ['-v', 'error', '-i', target, '-map', '0:v:0', '-fps_mode', 'passthrough', '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-']);
const times = [...stats.matchAll(/pts_time:([\d.-]+)/g)].map((m) => Number(m[1])), luma = [...stats.matchAll(/YAVG=([\d.]+)/g)].map((m) => full(Number(m[1])));
const decoded = luma.length, listed = Number(video.nb_frames ?? video.nb_read_packets), wantedFrames = option('--frames');
check('frames decode', decoded === listed, `${decoded} of ${listed}`, 'all');
if (wantedFrames !== undefined) check('frame count', decoded === Number(wantedFrames), decoded, Number(wantedFrames));
const uneven = times.findIndex((t, i) => i > 0 && Math.abs(t - times[i - 1] - 1 / fps) > 0.0012);
check('even timing', uneven < 0, uneven < 0 ? 'constant' : `frame ${uneven} comes ${((times[uneven] - times[uneven - 1]) * 1000).toFixed(1)} ms after the one before`, `${(1000 / fps).toFixed(2)} ms apart`);
const DARK = 8, BRIGHT = 248, longest = (bad) => { let n = 0, best = 0, at = 0; luma.forEach((y, i) => { n = bad(y) ? n + 1 : 0; if (n > best) { best = n; at = i - n + 1; } }); return { sec: best / fps, at }; };
const mean = luma.reduce((a, b) => a + b, 0) / Math.max(1, decoded), limit = Number(option('--max-black-sec', 0.7));
check('average brightness', mean >= DARK && mean <= BRIGHT, Number(mean.toFixed(1)), `${DARK} to ${BRIGHT} of 255`);
for (const [name, bad] of [['black frames', (y) => y < DARK], ['white frames', (y) => y > BRIGHT]]) { const l = longest(bad); check(name, l.sec <= limit, l.sec ? `longest run ${l.sec.toFixed(2)} s from frame ${l.at}` : 'none', `at most ${limit} s in a row`); }
// A cut jumps once; a flicker jumps and comes straight back.
const flicker = luma.flatMap((y, i) => (i > 0 && i < decoded - 1 && Math.abs(y - luma[i - 1]) > 6 && Math.abs(y - luma[i + 1]) > 6 && Math.abs(luma[i + 1] - luma[i - 1]) < 2 ? [i] : []));
if (flicker.length) warn('single-frame flashes', `frames ${flicker.slice(0, 12).join(', ')}${flicker.length > 12 ? ' ...' : ''}`, 'none, unless a light flickers on purpose');

// ---- Sound ---------------------------------------------------------------------------------------
if (audio) {
  check('audio codec', audio.codec_name === 'aac', audio.codec_name, 'aac');
  check('sample rate', audio.sample_rate === '48000', audio.sample_rate, '48000');
  const drift = Math.abs(Number(audio.duration ?? probe.format.duration) - decoded / fps);
  check('sound length', drift <= 0.05, `${drift.toFixed(3)} s off the picture`, 'at most 0.05 s');
  // A film rendered without its sound files still has a track, with nothing in it.
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', target, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)?.[1] ?? -Infinity);
  if (peak > -60) check('sound level', true, `loudest point ${peak} dB`, 'above -60 dB');
  else if (args.includes('--expect-audio')) check('sound level', false, `loudest point ${peak} dB, silence`, 'above -60 dB');
  else warn('sound level', `loudest point ${peak} dB, silence`, 'above -60 dB, unless the film is still silent');
} else if (args.includes('--expect-audio')) check('sound', false, 'none', 'a sound track');
else warn('sound', 'none', 'a sound track, unless the film is still silent');

/** With the index in front, a phone starts playing before the whole file is there. */
const indexFirst = () => {
  const f = fs.openSync(target, 'r'), h = Buffer.alloc(16);
  try { for (let at = 0; fs.readSync(f, h, 0, 16, at) >= 8;) { const kind = h.toString('latin1', 4, 8), n = h.readUInt32BE(0); if (kind === 'moov') return true; if (kind === 'mdat') return false; at += n === 1 ? Number(h.readBigUInt64BE(8)) : n || Infinity; } } finally { fs.closeSync(f); }
  return false;
};
if (/\.(mp4|m4v|mov)$/i.test(target) && !indexFirst()) warn('fast start', 'index at the end', '-movflags +faststart for a final master');

// ---- Pictures to look at --------------------------------------------------------------------------
const qaDir = path.resolve('renders/qa_frames');
fs.mkdirSync(qaDir, { recursive: true });
const base = path.basename(target, path.extname(target)), dur = Number(probe.format?.duration || 4), last = Math.max(0, (decoded - 1) / fps);
[0.2, dur * 0.25, dur * 0.55, Math.max(0.5, dur - 0.5)].map((t) => Math.min(t, last)).forEach((ts, idx) => {
  const outPng = path.join(qaDir, `${base}_f${idx}.png`);
  execFileSync('ffmpeg', ['-y', '-ss', ts.toFixed(2), '-i', target, '-frames:v', '1', outPng], { stdio: 'ignore' });
  console.log(`Extracted QA keyframe @ ${ts.toFixed(2)}s -> ${outPng}`);
});
const portrait = video.height > video.width, tiles = Math.max(1, Math.ceil((decoded / fps) * 2)), pages = Math.ceil(tiles / 20), [w, grid] = portrait ? [270, '5x4'] : [384, '4x5'];
for (const f of fs.readdirSync(qaDir)) if (f.startsWith(`${base}_contact_2fps`)) fs.rmSync(path.join(qaDir, f));
const sheet = path.join(qaDir, `${base}_contact_2fps${pages > 1 ? '_%02d' : ''}.png`), clock = "drawtext=text='%{pts\\:hms}':x=8:y=8:fontsize=16:fontcolor=yellow:box=1:boxcolor=black@0.65,";
const contact = (text) => spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', target, '-vf', `fps=2,scale=${w}:-2,${text}tile=${grid}:margin=6:padding=6:color=#0B1120`, ...(pages > 1 ? [] : ['-frames:v', '1']), sheet], { encoding: 'utf8' });
// Some builds of ffmpeg cannot write text; a sheet without times is better than none.
let made = contact(clock), dated = made.status === 0;
if (!dated) made = contact('');
check('contact sheet', made.status === 0, made.status === 0 ? `${path.relative(process.cwd(), sheet)}, ${tiles} pictures${dated ? '' : ', without times (this ffmpeg has no drawtext)'}` : made.stderr.trim().split('\n').at(-1), 'written');

console.log('\n=== CHECKS ===');
for (const c of checks) console.log(`${c.result}  ${c.name}: ${c.found}${c.result === 'PASS' ? '' : `  (wanted: ${c.wanted})`}`);
const failed = checks.filter((c) => c.result === 'FAIL').length;
fs.writeFileSync(path.join(qaDir, `${base}_qa.json`), JSON.stringify({ file: path.resolve(target), ok: !failed, frames: decoded, durationSec: decoded / fps, meanLuma: mean, checks }, null, 2));
console.log(failed ? `VIDEO QA: FAILED (${failed})` : 'VIDEO QA: PASSED. Numbers only: look at the contact sheet for clipping, popping and lettering.');
process.exitCode = failed ? 1 : 0;
