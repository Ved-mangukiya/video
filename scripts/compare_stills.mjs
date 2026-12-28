#!/usr/bin/env node
/**
 * Compares pairs of same-sized pictures: node scripts/compare_stills.mjs a.png b.png [c.png d.png …]
 * Prints normalised RMSE, largest channel difference and how many pixels differ by more than 2/255.
 * Exits 1 when a pair misses the limits (RMSE 0.002, max 2) unless --report is given.
 */
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const args = process.argv.slice(2), report = args.includes('--report'), files = args.filter((a) => !a.startsWith('--'));
if (files.length < 2 || files.length % 2) { console.error('Give pictures in pairs.'); process.exit(2); }
const pixels = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
let bad = 0;
for (let k = 0; k < files.length; k += 2) {
  const a = pixels(files[k]), b = pixels(files[k + 1]);
  if (a.length !== b.length) { console.log(`FAIL ${basename(files[k + 1])}: sizes differ`); bad++; continue; }
  let sum = 0, max = 0, over = 0;
  for (let i = 0; i < a.length; i += 3) {
    let px = 0;
    for (let c = 0; c < 3; c++) { const d = Math.abs(a[i + c] - b[i + c]); sum += d * d; if (d > px) px = d; }
    if (px > max) max = px;
    if (px > 2) over++;
  }
  const rmse = Math.sqrt(sum / a.length) / 255, ok = rmse <= 0.002 && max <= 2;
  if (!ok) bad++;
  console.log(`${ok ? 'pass' : 'DIFF'} ${basename(files[k + 1])}: rmse ${rmse.toFixed(6)}, max ${max}/255, ${over} px over 2`);
}
process.exit(bad && !report ? 1 : 0);
