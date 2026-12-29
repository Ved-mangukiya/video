/**
 * Writes DOCUMENTATION/SOUND_OBJECT_MAP.md from AUDIO/scene_cues.json: which object makes which sound, when, and where it is
 * in the picture. Run it after build_cue_sheet.mjs.
 *
 *   node scripts/audio/build_sound_map.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sheet = JSON.parse(text('AUDIO/scene_cues.json'));
const HOSPITAL = 'src/lifeInMotion/stages/hospital/', WORLD = 'src/surat/world/', POSE = 'src/humans/pose.ts', LIFE = 'src/lifeInMotion/stages/LifeStages02To08.tsx';

/** Cue name, what the thing does, and the line of code that moves or places it. The line number is looked up, so it stays right; a text that is gone stops the script. */
const SOURCE = [
  [/\.(steps|cloth)$|^corridor_footsteps/, 'walks, or shifts its weight', POSE, 'turns = time / T'],
  [/\.seat$/, 'shifts on the seat when the head turns', POSE, 'const gaze ='], [/\.pen$|\.paper$/, 'writes', POSE, 'fract(time * 0.13)'], [/^cane$/, 'the stick is set down', 'src/characters/gait.ts', 'caneTipAt'],
  [/^sip$/, 'the glass is lowered', POSE, 'const sip ='], [/^clock$/, 'the second hand jumps', 'src/world/Interior.tsx', 'const sec = hour'], [/^fan\./, 'turns', 'src/lifeInMotion/physicsSystems.tsx', 'time * speed'],
  [/^(curtain|washing)/, 'moves in the wind', 'src/world/Curtain.tsx', 'const gust ='], [/^tree|^rain\.tree/, 'sways', 'src/world/Tree.tsx', 'uSway.value = time'], [/^newborn/, 'breathes', 'src/humans/Newborn.tsx', 'const breath ='],
  [/^pigeon\d?$|\.wings$/, 'nods, or flies', 'src/lifeInMotion/physicsSystems.tsx', 'const peck ='], [/^pigeons$/, 'turns round on the parapet', WORLD + 'pigeons.tsx', 'const beat ='], [/^laptop$/, 'stands open on the desk', LIFE, 'const Laptop'], [/^tumblers$/, 'stand on the table', LIFE, '<Tumbler'],
  [/^porchdrips$/, 'drops fall off the porch', HOSPITAL + 'nightLights.tsx', 'const EDGES'], [/^drip\d/, 'infusion stand', HOSPITAL + 'equipment.tsx', 'export const DripStand'], [/ecg_monitor/, 'the trace peaks', HOSPITAL + 'equipment.tsx', 'export const heartPhase'],
  [/fluorescent/, 'the tired tube flickers', 'src/lifeInMotion/stages/hospitalFlicker.ts', 'export function computeTubeFlicker'], [/sign_letter/, 'one letter fails', 'src/lifeInMotion/stages/hospitalFlicker.ts', 'export const getHospitalSignFlicker'],
  [/^wing_door/, 'stays shut; only the pressure is heard', HOSPITAL + 'wingDoors.tsx', 'export const WingDoors'], [/^ambulance/, 'stands with its beacon on', 'src/lifeInMotion/stages/Stage01Hospital.tsx', '<Ambulance '], [/^gurney/, 'is parked', HOSPITAL + 'layout.ts', 'export const GURNEY'],
  [/^ac\d|^rain\.ac/, 'hangs on the house front', WORLD + 'facadeKit.tsx', "part('ac'"], [/^auto\.idle|^rain\.(auto|sedan)/, 'is parked', WORLD + 'worldLayout.ts', 'export const PARKED'], [/^Moving/, 'drives', WORLD + 'traffic.ts', 'export const moverAt'],
  [/^(kettle|glasses|rain\.tarpaulin)$/, 'tea stall', WORLD + 'chaiStall.tsx', 'export const ChaiStall'], [/^(murmur|murmur\.far)$/, 'people talk', WORLD + 'SuratStreetScene.tsx', 'NPC_ChaiFriend'], [/^(scale|rain\.cart)$/, 'vegetable cart', 'src/surat/StreetLife.tsx', "id: 'VegetableCart'"],
  [/^awning$|^rain\.awning/, 'cloth moves in the breeze', 'src/surat/StreetLife.tsx', 'uBreeze.y *'], [/^transformer$/, 'stands in its yard', WORLD + 'worldLayout.ts', 'export const TRANSFORMER_YARD'], [/^rain\.road$/, 'falls', WORLD + 'rain.tsx', 'export const Rainfall'], [/^drips\./, 'drops fall off an edge', WORLD + 'rain.tsx', 'export const RoofDrips'], [/^gutter/, 'water runs into the grate', WORLD + 'road.tsx', 'for (const z of [9.5'],
];
const lineOf = (f, find) => { const n = text(f).split('\n').findIndex((l) => l.includes(find)); if (n < 0) throw new Error(`${f} no longer contains "${find}"; correct SOURCE in scripts/audio/build_sound_map.mjs`); return `${f}:${n + 1}`; };
const source = (name) => { const s = SOURCE.find(([re]) => re.test(name)); return s ? [s[1], `\`${lineOf(s[2], s[3])}\``] : ['not in the picture: implied', 'none']; };

const at = (track, t) => { const n = track.findIndex((k) => k[0] >= t); if (n <= 0) return (n ? track.at(-1) : track[0]).slice(1); const a = track[n - 1], b = track[n], u = (t - a[0]) / (b[0] - a[0] || 1); return a.slice(1).map((v, i) => v + (b[i + 1] - v) * u); };
/** Seen from the camera at that moment: degrees from the middle of the picture, and metres. */
const seen = (s, p, t) => { const [x, y, z, yaw] = at(s.listener, t); let a = ((Math.atan2(p[0] - x, z - p[2]) - yaw) * 180) / Math.PI; a = ((a + 540) % 360) - 180; const d = Math.round(Math.hypot(p[0] - x, p[1] - y, p[2] - z)); return `${Math.abs(a) < 5 ? 'middle' : `${Math.abs(Math.round(a))}° ${a < 0 ? 'left' : 'right'}${Math.abs(a) > 90 ? ', behind' : ''}`}, ${d} m`; };
const sec = (t) => t.toFixed(1), stem = (c) => { const n = [...new Set((c.hits ?? [c]).map((h) => h.stem.replace(/_[A-D]$/, '')))]; return n.slice(0, 2).join(', ') + (n.length > 2 ? ', …' : ''); };
const row = (s, c) => {
  const name = c.id.split('/')[1], from = c.hits ? c.hits[0].t + (c.leadSec ?? 0) : c.startSec ?? 0, to = c.hits ? c.hits.at(-1).t + (c.leadSec ?? 0) : c.endSec ?? s.durationSec, place = (h, t) => { const p = h?.at ?? (c.position && at(c.position, t)); return p ? seen(s, p, Math.min(t, s.durationSec)) : 'all around'; };
  const a = place(c.hits?.[0], from), b = place(c.hits?.at(-1), to), [does, line] = source(name);
  return `| ${c.prop.replaceAll('|', '/')} | ${does} | ${c.hits ? (c.hits.length > 1 ? `${c.hits.length} times, ${sec(from)} to ${sec(to)} s` : `${sec(from)} s`) : `${sec(from)} to ${sec(to)} s`} | ${stem(c)} | ${a === b ? a : `${a} → ${b}`} | ${line} |`;
};

// How long each stage's own sounds last in the client film (stageMix in src/compositions/MasterComposition.tsx), against the stage lengths of both configs.
const master = text('src/compositions/MasterComposition.tsx'), rooms = [...text('src/lifeInMotion/worldConstants.ts').matchAll(/stageNumber: (\d),.*durationSec: ([\d.]+)/g)].map((m) => +m[2]);
const mixSec = (type) => { const m = master.match(new RegExp(`type === '${type}'\\) return [^;]*whole\\([^;]*?, ([\\d.]+)\\)`)); return m ? +m[1] : type === 'life-stage-03' ? +master.match(/n === 2 \? ([\d.]+) :/)[1] : /^life-stage-0[2-7]$/.test(type) ? rooms[+type.slice(-1) - 1] - 0.5 : null; };
const STOPS = { 'life-stage-01': 'the nurse’s steps', 'life-stage-02': 'fan blades, clock, curtains, the baby’s breath', 'life-stage-03': 'washing, pigeons', 'life-stage-04': 'pens, seats, fan blades, clock', 'life-stage-05': 'pen, seat, fan blades, clock, curtains', 'life-stage-06': 'pen, seat, curtains', 'life-stage-07': 'fan blades, clock, curtains, clothing', 'life-stage-08': 'fan blades, clock, curtains', 'surat-street': 'all vehicles, steps, tea glasses, birds', 'surat-wet-rain': 'all vehicles, steps, single drops' };
const longer = ['config/studio.config.json', 'config/example.client.json'].flatMap((f) => { const c = JSON.parse(text(f)), list = Array.isArray(c.masterTimeline) ? c.masterTimeline : c.masterTimeline.stages; return list.map((s) => { const own = mixSec(s.sceneType), end = s.durationSec + (s.trimStartSec ?? 0); return own === null || end <= own ? null : `| \`${f}\` | ${s.id} (${s.sceneType}) | ${s.durationSec} s | ${sec(own - (s.trimStartSec ?? 0))} s | ${STOPS[s.sceneType]} |`; }).filter(Boolean); });

const title = { '01-birth-hospital': 'Hospital, in the long film', hospital: 'Hospital, on its own', 'old-age': 'Old age, on its own', street: 'Street, wide', 'street-portrait': 'Street, upright', 'street-rain': 'Street in the rain' };
const out = `# Sound and object map

Made by \`node scripts/audio/build_sound_map.mjs\` from \`AUDIO/scene_cues.json\`. Do not edit it by hand: change the cue sheet builder or the script, then run it again.

- Place is what the camera sees at the first and the last sound: degrees left or right of the middle of the picture, and metres. Directions come from the wide camera; the upright street has its own table. The upright hospital uses the wide mix: until second 6.5 its camera stands up to 0.7 m further left.
- The last column is the line of code that moves or places the object.
- \`scripts/audio/check_audio.mjs\` measures steps, stick, pens, clock, fans, curtains, drops, monitor and wheels against the picture. Birds, horns, voices, glasses and other small sounds are placed by hand. **Nobody has listened to the sound.**
- Sounds follow the scene's own clock in seconds. A shorter or longer stage does not shift them.

## Open gap: long stages

The client film plays each scene's own sounds once, then a calm background of the same place without single events (\`stageSound\` in \`src/compositions/MasterComposition.tsx\`). The picture goes on moving. In these stages the named things are silent after the given second:

| Config | Stage | Stage length | Own sounds end at | Moves on in silence |
|---|---|---|---|---|
${longer.join('\n')}

A hospital stage longer than 12 s has the same gap: the nurse walks until second 16.8, her steps are not heard after 12. The fix is the same for all: probe each scene at the length of the longest stage, render those mixes, and give \`stageMix\` the new lengths.

${Object.entries(sheet.scenes).map(([id, s]) => `## ${title[id] ?? id} (\`${id}\`, ${s.durationSec} s)\n\n| Object | What it does | When | Sound | Place in the picture | Code |\n|---|---|---|---|---|---|\n${s.cues.filter((c) => c.enabled !== false).map((c) => row(s, c)).join('\n')}`).join('\n\n')}

## Paper transitions

Times are parts of the transition, from 0 to 1, in \`BEATS\` of \`src/paperWorld/paperCues.ts\`. The client film plays them with \`transitionCues\`. The film player gives each sound its level but not its \`pan\`, so all paper sounds come from the middle.

## Silent on purpose

| Object | Why |
|---|---|
| Hospital monitor after 10.2 s, nurse from 10.2 to 11.6 s | Held silence. Open question for the client: see [NEXT_STEPS.md](NEXT_STEPS.md) |
| Hospital trolley | It is parked. Its three sounds are in the sheet, switched off |
| Hospital entrance doors | They stand open and never move |
| Drops from the name board | They fall 10 cm onto the porch roof |
${[...new Map(Object.values(sheet.scenes).flatMap((s) => s.cues).filter((c) => c.enabled === false && c.note && !/gurney/.test(c.id)).map((c) => [c.prop, c.note])).entries()].map(([p, n]) => `| ${p} | ${n.replaceAll('|', '/')} |`).join('\n')}
| Small fans in the shops, house plants, dust in the light | Too small or too far away to be heard over the street or the room |
| Pigeons on the parapets in the rain | They turn round now and then; the rain covers it |
| Titles, captions, end card, and the changes that are not paper | Graphics, not objects |
`;
fs.writeFileSync(path.join(ROOT, 'DOCUMENTATION', 'SOUND_OBJECT_MAP.md'), out);
console.log(`DOCUMENTATION/SOUND_OBJECT_MAP.md: ${Object.values(sheet.scenes).reduce((n, s) => n + s.cues.filter((c) => c.enabled !== false).length, 0)} sounds, ${longer.length} stages outlast their own sounds`);
