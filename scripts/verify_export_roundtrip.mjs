// Writes a calibration scene in all eleven export formats, reads each one back and measures what came through.
//   node scripts/verify_export_roundtrip.mjs [--blender <path>] [--reuse]
// Blender is looked for in --blender, then $BLENDER, then PATH. --reuse takes the Blender numbers of the last run.
// The answer is renders/export_roundtrip_report.json: PASS, PARTIAL (works, but the format cannot hold everything),
// FAIL or UNVERIFIED (the tool is not on this machine). Exit code 1 when a row is FAIL, 2 when one is UNVERIFIED.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

const OUT = 'renders/roundtrip', REPORT = 'renders/export_roundtrip_report.json', matrix = JSON.parse(readFileSync('config/export.matrix.json', 'utf8'));
const flag = (n) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 }), has = (cmd, arg) => !run(cmd, [arg]).error;
mkdirSync(OUT, { recursive: true });

// ---- The ten formats Blender reads and writes ----
const blender = flag('--blender') ?? process.env.BLENDER ?? 'blender', kept = `${OUT}/blender_results.json`, reuse = process.argv.includes('--reuse') && existsSync(kept);
let studio = null, why = 'UNVERIFIED — tool not installed (Blender)';
if (!reuse && has(blender, '--version')) {
  rmSync(kept, { force: true });
  const r = run(blender, ['-b', '--factory-startup', '-noaudio', '-P', 'scripts/verify_roundtrip.py', '--', '--out', OUT]);
  if (!existsSync(kept)) { why = 'Blender stopped before it finished'; console.error((r.stdout + r.stderr).split('\n').slice(-25).join('\n')); }
}
if (existsSync(kept)) studio = JSON.parse(readFileSync(kept, 'utf8'));

// ---- The film ----
const film = () => {
  if (!has('ffmpeg', '-version') || !has('ffprobe', '-version')) return { result: 'UNVERIFIED', reason: 'UNVERIFIED — tool not installed (ffmpeg and ffprobe)' };
  const checks = [], row = (check, value, limit, ok) => checks.push({ check, value, limit, ok: !!ok });
  for (const [w, h] of matrix.formats.find((f) => f.id === 'mp4').settings.sizes) {
    const file = `${OUT}/film_${w}x${h}.mp4`, frames = 60, source = ['-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:r=30:d=2,format=yuv420p`];
    const made = run('ffmpeg', ['-y', '-v', 'error', ...source, '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=2', '-frames:v', String(frames), '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p',
      // Since ffmpeg 7 the tags of the picture win over the options, so both are set.
      '-vf', 'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '320k', '-ac', '2', '-ar', '48000', '-movflags', '+faststart', file]);
    if (made.status !== 0) return { result: 'FAIL', reason: made.stderr.trim().split('\n').pop(), checks };
    const p = JSON.parse(run('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file]).stdout), v = p.streams.find((s) => s.codec_type === 'video'), a = p.streams.find((s) => s.codec_type === 'audio');
    const at = (n, x) => `${w}x${h} ${n}`;
    row(at('codec and pixels'), `${v.codec_name} ${v.pix_fmt}`, 'h264 yuv420p', v.codec_name === 'h264' && v.pix_fmt === 'yuv420p');
    row(at('size and pixel shape'), `${v.width}x${v.height} ${v.sample_aspect_ratio ?? '1:1'}`, `${w}x${h} 1:1`, v.width === w && v.height === h && ['1:1', undefined].includes(v.sample_aspect_ratio));
    row(at('colour tags'), [v.color_primaries, v.color_transfer, v.color_space, v.color_range].join(' '), 'bt709 bt709 bt709 tv', [v.color_primaries, v.color_transfer, v.color_space].every((c) => c === 'bt709') && v.color_range === 'tv');
    row(at('frame rate, constant'), `${v.r_frame_rate}, average ${v.avg_frame_rate}`, '30/1', v.r_frame_rate === '30/1' && v.avg_frame_rate === '30/1');
    row(at('frames'), Number(v.nb_read_frames), frames, Number(v.nb_read_frames) === frames);
    row(at('sound'), a ? `${a.codec_name} ${a.sample_rate} Hz` : 'none', 'aac 48000 Hz', a?.codec_name === 'aac' && a.sample_rate === '48000');
    row(at('sound against picture (s)'), a ? Number(Math.abs(a.duration - v.duration).toFixed(4)) : null, 0.034, a && Math.abs(a.duration - v.duration) <= 0.034);
    const head = readFileSync(file).subarray(0, 65536).toString('latin1');
    row(at('starts while loading (moov first)'), head.indexOf('moov') > 0 && (head.indexOf('mdat') < 0 || head.indexOf('moov') < head.indexOf('mdat')), true, head.indexOf('moov') > 0 && (head.indexOf('mdat') < 0 || head.indexOf('moov') < head.indexOf('mdat')));
    // The prompt sets no number for this one. A film that is one frame late scores 0.94 here, so 0.95 on the worst frame
    // tells "same pictures, same order" from "something moved" without asking the encoder to be lossless.
    const each = [...run('ffmpeg', ['-v', 'error', '-i', file, ...source, '-lavfi', 'ssim=stats_file=-', '-frames:v', String(frames), '-f', 'null', '-']).stdout.matchAll(/All:([\d.]+)/g)].map((m) => Number(m[1]));
    row(at('worst frame against the source (SSIM, our own limit)'), Math.min(...each), 0.95, each.length === frames && Math.min(...each) >= 0.95);
  }
  return { result: checks.every((c) => c.ok) ? 'PASS' : 'FAIL', checks };
};

// ---- One row per format of config/export.matrix.json ----
const RANK = ['PASS', 'PARTIAL', 'UNVERIFIED', 'FAIL'], rows = [];
for (const f of matrix.formats) {
  if (f.id === 'mp4') { rows.push({ number: f.number, format: f.id, ...film() }); continue; }
  const parts = f.id === 'usd' ? ['usdc', 'usda'] : [f.id], got = parts.map((p) => studio?.formats[p]);
  if (got.some((g) => !g)) { rows.push({ number: f.number, format: f.id, result: studio || !why.startsWith('UNVERIFIED') ? 'FAIL' : 'UNVERIFIED', reason: studio ? 'missing from the Blender run' : why }); continue; }
  const result = got.map((g) => g.result).sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0];
  rows.push({ number: f.number, format: f.id, result, ...(parts.length > 1 ? { files: Object.fromEntries(parts.map((p, i) => [p, got[i]])) } : got[0]) });
}
const tally = Object.fromEntries(RANK.map((r) => [r, rows.filter((x) => x.result === r).length]));
writeFileSync(REPORT, `${JSON.stringify({ about: 'Written by scripts/verify_export_roundtrip.mjs. PARTIAL: every check passed, `notCarried` lists what the format cannot hold.', blender: studio?.blender ?? null, ffmpeg: has('ffmpeg', '-version') ? run('ffmpeg', ['-version']).stdout.split(' ')[2] : null, blenderRun: studio ? statSync(kept).mtime.toISOString() : null, reusedBlenderRun: reuse, tolerances: matrix.tolerances, fixture: studio?.fixture ?? null, tally, rows }, null, 1)}\n`);

for (const r of rows) {
  const all = r.files ? Object.values(r.files) : [r], failed = all.flatMap((x) => x.checks ?? []).filter((c) => !c.ok), lost = [...new Set(all.flatMap((x) => x.notCarried ?? []))];
  console.log(`${String(r.number).padStart(2)} ${r.format.padEnd(15)} ${r.result.padEnd(10)} ${r.reason ?? r.error ?? failed.map((c) => `${c.check}: ${JSON.stringify(c.value)} (wanted ${JSON.stringify(c.limit)})`).join('; ')}${lost.length ? ` not carried: ${lost.join(', ')}` : ''}`);
}
console.log(`${REPORT}  ${JSON.stringify(tally)}`);
process.exitCode = tally.FAIL ? 1 : tally.UNVERIFIED ? 2 : 0;
