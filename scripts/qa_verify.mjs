import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv[2];
if (!target || !fs.existsSync(target)) {
  console.error('Usage: node scripts/qa_verify.mjs <path-to-mp4>');
  process.exit(1);
}

const probeRaw = execFileSync(
  'ffprobe',
  [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames:format=duration,size',
    '-of', 'json',
    target,
  ],
  { encoding: 'utf8' }
);

const probe = JSON.parse(probeRaw);
console.log('=== QA MEDIA AUDIT ===');
console.log('File:', path.resolve(target));
console.log('Format:', probe.format);
console.log('Streams:', probe.streams);

const qaDir = path.resolve('renders/qa_frames');
fs.mkdirSync(qaDir, { recursive: true });
const base = path.basename(target, path.extname(target));
const dur = Number(probe.format?.duration || 4);

const timestamps = [0.2, dur * 0.25, dur * 0.55, Math.max(0.5, dur - 0.5)];
timestamps.forEach((ts, idx) => {
  const outPng = path.join(qaDir, `${base}_f${idx}.png`);
  execFileSync('ffmpeg', ['-y', '-ss', ts.toFixed(2), '-i', target, '-frames:v', '1', outPng], {
    stdio: 'ignore',
  });
  console.log(`Extracted QA keyframe @ ${ts.toFixed(2)}s -> ${outPng}`);
});
