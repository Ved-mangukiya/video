# Making the Film from One Config File

Everything the client may want to change is in one JSON file: logo, name, colours, words, stages, signs, sound and voice. No code has to be changed.

## Start

1. Copy `config/example.client.json` to `config/client/client.json`. Git ignores `config/client/` and `public/client/`, so client data never reaches the public repository. All texts in the example are invented.
2. Put pictures and sound files into `public/client/`. In the config, write their paths from `public/`, for example `client/logo.png`.
3. Check it. This renders nothing and lists every mistake at once:

```bash
node scripts/render_chunk.mjs --check-only --composition Master-Portrait --config config/client/client.json --locale hi
node scripts/render_chunk.mjs --check-only --composition Master-Portrait --config config/client/client.json --locale gu
node scripts/check_camera_clips.mjs --config config/client/client.json
```

## What is in the file

| Part | What it does |
| --- | --- |
| `branding` | Logo, name, subtitle, badge, colours, fonts, opening question, end card. An empty text `""` hides that element. A file that is named but missing stops the render before the first frame |
| `masterTimeline.stages` | The film's chapters, in order. Any number. `"enabled": false` skips one |
| `branding.stageTitles` | Titles of the chapters; a stage picks one with `overlay.stageTitleKey` |
| `branding.signboards` | Words and colours of the boards in the street and on the hospital |
| `paperForms` | The client's own forms for the paper scenes. Without it the invented example forms are used. How to write them: [PAPER_WORLD_GUIDE.md](PAPER_WORLD_GUIDE.md) |
| `audioTracks` | Sound effects now; the voice later in `voPath`, with `"mode": "sfx-plus-vo"` |
| `safeArea` | Space kept free for the buttons of Reels and Shorts |

Texts have a Hindi (`hi`) and a Gujarati (`gu`) version. If the Gujarati text is missing, the Hindi one is shown. A Gujarati film never plays the Hindi voice; the check reports it instead.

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

- **`sceneType`:** `life-stage-01` (night hospital) to `life-stage-08` (old age), `surat-street`, `surat-wet-rain`, `wrapper-3d`, `props-showcase`, `diagnostic-2d`, `banner-interstitial`, `blender-plate` (a finished Blender clip) and `end-card`.
- **`transition`:** `cut`, `crossfade`, `luminance-wipe`, `whip-blur`, `dip-to-black`, or `paper` with `page-curl`, `folder-open`, `stamp-through` or `split-reveal`.
- **`cameraPreset`:** `stage-default`, or one of the eight moves in `CAMERA_PRESETS` (`src/lifeInMotion/cameraRigs.ts`).

## Signs

`slotId` says which board. The line under the Hindi one is the Gujarati text.

```json
"signboards": {
  "hospital-name": {
    "slotId": "hospital_main_fascia", "category": "hospital",
    "scriptPreferenceEn": "latin", "scriptPreferenceHi": "bilingual-hi-gu",
    "text": { "hi": "नर्मदा सेवा अस्पताल", "gu": "નર્મદા સેવા હોસ્પિટલ" },
    "subtext": { "hi": "आपातकालीन विभाग" },
    "bgColorHex": "#0F3F38", "fgColorHex": "#F2F2EA"
  }
}
```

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
