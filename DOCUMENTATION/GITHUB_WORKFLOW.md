# GitHub, and the Way From Code to a Film File

- Repository: `https://github.com/Ved-mangukiya/video.git`, branch `main`. The owner and `ved-invica` push to it directly.
- **The repository is public.** Anyone can read the code, the inputs, logs and artifacts of a workflow run.
- Finished films and other heavy files go to **Google Drive**, never to GitHub: [rendered films](https://drive.google.com/drive/folders/1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N) (folder ID `1F5oCkuXaP-_UjmqlIC5yLEUuUQr91W3N`). Who does what where: [HOME_OFFICE_WORKFLOW.md](HOME_OFFICE_WORKFLOW.md).

## Never commit

Films, large EXR or PNG frames, texture packs, `.blend` and `.glb` files, passwords, tokens, API keys, `.env*`, `mcp_config.json`, phone numbers, personal emails, client contracts, unapproved client text, photos or scans of real people.

`.gitignore` stops the usual file types, `renders/`, and the private folders `config/client/` and `public/client/`. It does not stop a PNG in another folder, or a phone number inside a text file. So add files **by name** (never `git add -A`), read `git diff --cached`, and never force-push. Commit messages start with `feat:`, `fix:`, `docs:` or `chore:`.

## After `git clone`

Git holds the code and the fonts. The rest is fetched or built, and a film made without it has made-up surfaces or no sound:

| Missing after a clone | Command | Size |
| --- | --- | --- |
| `node_modules/` | `npm ci` | |
| `public/cc0/`: surfaces, vehicles, props, skin pictures | `python3 -I scripts/textures/fetch_cc0.py` | about 790 MB |
| `public/cc0/rocketbox/`: ready-made people | `python3 -I scripts/humans/fetch_rocketbox.py` (needs ffmpeg) | about 240 MB |
| `public/audio/`: mixes, beds, short sounds | `bash scripts/audio/build_all.sh` (needs Python 3 and ffmpeg) | 10 MB |

Check the result with `python3 -I scripts/textures/fetch_cc0.py --check`, `node scripts/audio/check_audio.mjs` and `npm run typecheck`.

## The four films

| Film | Composition | Language |
| --- | --- | --- |
| 1. Hindi, upright | `Master-Portrait` | `hi` |
| 2. Gujarati, upright | `Master-Portrait` | `gu` |
| 3. Hindi, wide | `Master-Landscape` | `hi` |
| 4. Gujarati, wide | `Master-Landscape` | `gu` |

Length, stages and texts come from a config file: [CLIENT_CONFIG_GUIDE.md](CLIENT_CONFIG_GUIDE.md). `config/studio.config.json` holds placeholder texts and gives 7,200 frames (4 minutes at 30 pictures a second).

### 1. On a computer

```bash
node scripts/render_chunk.mjs --check-only --locale gu --config config/studio.config.json      # config and length only
node scripts/render_chunk.mjs --composition Master-Portrait --locale gu --frame-range 0-59 --scale 0.4 --out-dir renders/test
node scripts/render_chunk.mjs --composition Master-Portrait --locale gu --out-dir renders/gu_portrait      # whole film with sound
```

The film is `chunk_00.mp4` in that folder. Without a graphics card one frame takes 25 to 60 seconds even at half size, so a whole film takes days.

Remotion's own ffmpeg needs macOS 15. On an older Mac, copy `node_modules/@remotion/compositor-darwin-x64` to another folder, make `ffprobe` a link to the installed one, replace `ffmpeg` with this script, and pass the folder with `--binaries-directory`:

```bash
#!/bin/bash
# The installed ffmpeg has other names for these options and no libfdk_aac or zscale.
a=(); for x in "$@"; do case "$x" in
  -filter_script:a) a+=(-/filter:a);; -filter_complex_script) a+=(-/filter_complex);; libfdk_aac) a+=(aac);;
  zscale=matrix=709*) a+=("scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p");;
  *) a+=("$x");; esac; done
exec /usr/local/bin/ffmpeg "${a[@]}"
```

For one scene with one ready mix there is also `bash scripts/render_local.sh Stage01-Hospital-Landscape 0-59 0.5 hi hospital`.

### 2. GitHub Actions, 20 to 50 parallel jobs: placeholder tests only

`.github/workflows/render_parallel.yml`, started by hand from the Actions tab. It ran for the first time on 1 January 2027: `ModelShelf-Landscape`, 720 frames in full HD, 11 minutes with 50 parts. The second time it took 9 minutes with 20 parts, with the models already kept from the first run. A scene with sound (2 seconds of the hospital, 20 parts) passed every check on the same day. A film with sound has its own line in [NEXT_STEPS.md](NEXT_STEPS.md). Pushing a change to it needs a GitHub login with the `workflow` permission.

1. `guard` refuses private folders, links, anything that looks like a secret, and files that are not committed. It then checks types and config.
2. `media` does the slow work once: it fetches the surfaces, models and people, builds the sound, and makes one Remotion bundle with all of it. It stops when something is missing. Fetched files are kept for the next run.
3. `render` splits the frames evenly between the workers. Each worker takes the finished bundle, so it does not fetch or bundle anything itself.
4. `stitch` joins `chunk_00.mp4`, `chunk_01.mp4` and so on in order without encoding the picture again (`scripts/join_parts.sh`: picture and sound separately, so that the parts do not drift apart), uploads the film for 7 days, then checks its number of frames, format and sound.

| Input | Meaning |
| --- | --- |
| `workers` | 20, 30, 40 or 50 parts. Never more parts than frames, when `frame_range` or `duration_sec` is given |
| `scale` | Picture size from 0.1 to 2. `0.5` is half size and quicker, `2` is 4K and much slower |
| `frame_range`, `duration_sec` | Render only a piece of the film. Start with this |

**How many jobs really run at the same time** depends on the GitHub plan of the repository owner: 20 on the free plan, 40 on Pro, 60 on Team. With 50 parts on the free plan, 20 start and the other 30 wait in line. The film is the same, but 50 parts are then not faster than 20. Small parts still help a little: when one part fails, less work is lost. GitHub does not charge minutes for these standard machines in a public repository.

`ModelShelf-Landscape` shows our people, vehicles and places. It and the other demos have no sound, so no sound is built for them.

From a terminal: `gh workflow run render_parallel.yml -f composition=ModelShelf-Landscape -f workers=20 -f scale=0.5`

Client films are never rendered here.

### 3. Google Colab and Drive

[`colab/README.md`](../colab/README.md) renders the Blender scenes and builds MP4 files with `scripts/assemble_drive_master.py`. It makes **single scenes** (hospital and records office, 360 frames each), not a whole 4-minute film. To use one in a film, name it in a stage of type `blender-plate`. **It has not been run on a GPU yet.**

`scripts/assemble_drive_master.py` stops when a frame is missing and refuses to write into this repository. `scripts/drive_naming.py --organize <Drive folder>` copies finished files into `exports_dated/<date>/` with a list of them.

## Check every film

```bash
node scripts/qa_verify.mjs <film.mp4> --frames 7200 --size 1080x1920 --expect-audio
```

It fails on a wrong length, size, format or frame rate, long black or white parts, and missing or silent sound. Wrong colour tags give a warning only. Then look at the contact sheet in `renders/qa_frames/` and listen to the film: the numbers do not show clipping, popping or wrong letters.
