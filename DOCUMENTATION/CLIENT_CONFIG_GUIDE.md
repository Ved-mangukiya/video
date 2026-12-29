# Making the Film from One Config File

Everything the client may want to change is in one JSON file: logo, name, colours, words, stages, signs, sound and voice. No code has to be changed. The code that reads it is `src/compositions/MasterComposition.tsx`; the checks are in `src/config/validateConfig.ts`.

Still open: the client has not given the logo, contact details, script or number of stages. The two files in this repository, `config/studio.config.json` and `config/example.client.json`, hold invented placeholders.

## Start

1. Copy `config/example.client.json` to `config/client/client.json`. Git ignores `config/client/` and `public/client/`, so client data never reaches the public repository.
2. Put pictures and sound files into `public/client/`. In the config, write their paths from `public/`, for example `client/logo.png`.
3. Check it. This renders nothing and lists every mistake at once:

```bash
node scripts/render_chunk.mjs --check-only --composition Master-Portrait --config config/client/client.json --locale hi
node scripts/render_chunk.mjs --check-only --composition Master-Portrait --config config/client/client.json --locale gu
node scripts/check_camera_clips.mjs --config config/client/client.json
```

The check stops at a missing file, a wrong value, a misspelled name, Gujarati letters in a Hindi text (and the other way round), and a setting that would change nothing. A name that starts with `_` is a note and is ignored, except inside `colors`, `signboards` and `stageTitles`. The tests of the check: `node src/config/validateConfig.test.mjs`.

## Texts

- A text is one string for both films, or `{ "hi": "...", "gu": "..." }`. `""` hides the element.
- Without a Gujarati text the Hindi one is shown. Nothing falls back to English.
- A Gujarati film never plays the Hindi voice; the check reports it instead.
- No year in the film.

## All settings

### `branding`

| Setting | What it does |
| --- | --- |
| `logoImagePath`, `logoFallbackText` | The logo, or a short text (one for both films) when there is no picture |
| `logoAspectHint`, `logoPillBg` | Shape of the logo: `auto`, `square`, `wide`, `tall`. A colour behind a logo that is too dark |
| `title`, `subtitle`, `badgeText`, `header.enabled` | The brand line at the top. It appears after the opening question |
| `bannerImagePath`, `bannerFit` | Picture for the end card and for `banner-interstitial`: `cover` or `contain` |
| `colors` | `bgPrimary` and `bgSecondary`: end card and shade behind text. `accentPrimary`: logo text, badge, pen line, small titles. `accentSecondary`: small line above the name on the end card. `textPrimary`, `textMuted`, `captionBg`, `captionActiveWord`. `surfaceGlass`: only the card of `diagnostic-2d` |
| `fonts` | Fonts of the text over the picture (`body`, `serifForm`). Signs and paper forms keep their own: [fonts](../public/fonts/README.md) |
| `hook` | The opening question. Fully readable at `subjectLandSec`, 1.5 seconds at most; gone at `durationSec` |
| `endCard` | Lies over the last `durationSec` seconds; the film does not get longer. `showLogo`, `showBanner`, `eyebrow`, `brandName`, `tagline`, `contactFields`, `ctaText`, `disclaimer`. In `contactFields`, `kind` is only a note |
| `cta` | `label` stands on the end card when `ctaText` is empty, `sublabel` under it |
| `stageTitles` | Titles of the chapters: `tag`, `title`, `metric`, `detail` |
| `signboards` | Words and colours of the boards in the street and on the hospital, see below |

### The other parts

| Setting | What it does |
| --- | --- |
| `masterTimeline.stages` | The chapters in order, any number. The film is as long as all of them together |
| `timing.fps` | 24 to 60. The film is planned for 30 |
| `timing.productionTargetSec` | Length of the film only when `stages` is empty; the eight life stages then share it |
| `timing.endCardSec`, top-level `endCard` | Have to agree with `branding.endCard`. Best left out |
| `timing.localeBufferSec` | A planning note: the Hindi and Gujarati versions may differ by 20 seconds. No code uses it |
| `safeArea` | Space kept free for the buttons of Reels and Shorts, in pixels, for each format |
| `locales.hi.captions`, `locales.gu.captions` | Subtitles: `startSec`, `endSec`, `raw`. Voice directions in `[brackets]` are not shown |
| `paperForms` | The client's own forms for the paper moves. Without it the invented ones are used: [PAPER_WORLD_GUIDE.md](PAPER_WORLD_GUIDE.md) |
| `project.theme`, `scenes`, `timing.demoDurationSec` | Only for the old test compositions. Their cards are in English |

### `audioTracks`

- `mode`: `sfx-only` now, `sfx-plus-vo` once the voices are approved, or `mute`.
- Each scene plays its own mix. `sfxBedPath` replaces all of them with one file; `tensionStemPath` and `musicBedPath` add one.
- `voPath` is the voice for each language. Everything else gets quieter by `voSidechainDuckDb` while it speaks.
- `sfxGainDb`, `tensionGainDb`, `musicGainDb`, `voGainDb`: loudness, from -96 to 12. `sampleRateHz` has to be 48000.
- `surroundLayout` changes nothing: the film's own sound is stereo. The 7.1 files come from `scripts/audio/render_mixes.py`.

## One stage

```json
{
  "id": "school-desk",
  "sceneType": "life-stage-04",
  "durationSec": 30,
  "cameraPreset": "stage-default",
  "transition": { "type": "paper", "paper": "folder-open", "durationSec": 2.4 },
  "overlay": { "showStageBadge": true, "stageTitleKey": "school" }
}
```

- **`sceneType`:** `life-stage-01` (night hospital) to `life-stage-08` (old age), `surat-street`, `surat-wet-rain`, `banner-interstitial`, `blender-plate` (a finished Blender clip, `platePath`) and `end-card`. An `end-card` stage replaces the card at the end and lasts as long as the stage.
- **Old test scenes, not for a finished film:** `wrapper-3d` and `diagnostic-2d` show the chapter titles on cards. `wrapper-3d` writes them with the computer's own fonts, so Hindi and Gujarati may be missing on a cloud worker. `props-showcase` has English labels on its plinths.
- **`transition`:** the way into this stage: `cut`, `crossfade`, `luminance-wipe`, `whip-blur`, `dip-to-black`, or `paper` with `page-curl`, `folder-open`, `stamp-through` or `split-reveal`. `"overlap": true` starts a crossfade or a wipe early and shortens the film.
- **`cameraPreset`:** `stage-default`, or one of the eight moves in `CAMERA_PRESETS` (`src/lifeInMotion/cameraRigs.ts`). `focalLengthMm` sets the lens, 18 to 135.
- **`overlay`:** `showHeader`, `showCaptions`; `showHook` counts on the first stage only. A chapter title needs both `showStageBadge` and `stageTitleKey`.
- **`lightingMood`:** only for the two street scenes: `day`, `dawn`, `golden`, `dusk`, `rain-overcast`. `dawn`, `golden` and `dusk` give the same light. There is no night street.
- **`sfxCues`:** extra sounds from `public/audio/sfx/`: `offsetSec`, `sfxId`, `gainDb`, `bus` (`sfx`, `ambience`, `tension`).
- **`enabled`:** `false` skips the stage. `order` changes its place, `trimStartSec` starts later in the scene.

## Signs

`slotId` says which board. The line under the Hindi one is the Gujarati text.

```json
"signboards": {
  "hospital-name": {
    "slotId": "hospital_main_fascia",
    "text": { "hi": "नर्मदा सेवा अस्पताल", "gu": "નર્મદા સેવા હોસ્પિટલ" },
    "subtext": { "hi": "आपातकालीन विभाग", "gu": "ઇમરજન્સી વિભાગ" },
    "bgColorHex": "#0F3F38", "fgColorHex": "#F2F2EA"
  }
}
```

- `subtext` is seen on the lit hospital name (its Hindi text) and as the second line of the road sign. Other boards have room for it only when `text` has no Gujarati.
- `category`, `scriptPreferenceEn` and `scriptPreferenceHi` are notes. No code uses them.
- **Hospital:** `hospital_main_fascia`, `hospital_wing_door_plate`, `hospital_exit_blade`, `hospital_reception_blade`, `hospital_ambulance_floor`, `hospital_ward_dir`, `hospital_waiting`, `hospital_silence`. The lit name board always keeps its own colours.
- **Street:** `heritage_house`, `shop_chai_arcade`, `shop_loom_textiles`, `shop_hardware_paints`, `shop_medical_chemist`, `shop_tailor_gali`, `shop_kirana`, `shop_sweets`, `shop_books`, `shop_footwear`, and `road_dir_primary` for the first two lines of the road sign.
- One stage can use another board: `"signboardOverrides": { "shop_kirana": "shop-tea" }`.
- `python3 scripts/generate_signage_textures.py --config <file> --out <folder>` writes the same boards as pictures for Blender.
- Never use the red cross, the State Emblem of India or the name of a real hospital.

## Render

```bash
# A quick look: 3 seconds at 40 % size
node scripts/render_chunk.mjs --worker 0 --total-workers 1 --composition Master-Portrait --locale hi \
  --config config/client/client.json --frame-range 0-89 --scale 0.4 --gl swangle --out-dir renders/quick

# The four films. Finished files go to Google Drive, never to GitHub.
#   Master-Portrait  --locale hi      Master-Portrait  --locale gu
#   Master-Landscape --locale hi      Master-Landscape --locale gu
```

On a Mac older than macOS 15, Remotion's own ffmpeg does not start. Add `--binaries-directory` with a folder that holds a working one.
