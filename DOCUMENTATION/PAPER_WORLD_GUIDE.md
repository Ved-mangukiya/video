# Paper World Guide

Old paper, rubber stamps and a records office, built in Three.js (a preview, not photoreal). It has two parts:

- **Paper moves.** A sheet of paper carries the picture from one stage to the next. The film uses them.
- **Records office.** A room with a clerk at a teak desk. No `sceneType` shows it yet, so it is only in the test compositions below and in the Blender version.

Code: `src/paperWorld/`. Form texts: `config/paper_forms.example.json`.

## Legal rule: every form is invented

- Never copy a real document or its layout. No State Emblem or Ashoka lions, no Aadhaar, PAN, passport, currency or real stamp paper, and no real office, bank or company name.
- Seals are plain geometric shapes: `waves`, `squares`, `hex`, `diamond`, `triangles`.
- Serial numbers are visibly fake, like `B-0000-01`. Names on the forms are made up.
- No client name, phone number or email in the forms file. This repository is public.
- No years. The checker stops with a message if it finds one, or if a Hindi or Gujarati text is missing.

## Use it between two stages

In the client config, give the stage that comes in a paper transition:

```json
"transition": { "type": "paper", "paper": "folder-open", "durationSec": 2.4 }
```

| `paper` | What happens |
|---|---|
| `page-curl` | A sheet drops in, a pen signs it, the page rolls away |
| `folder-open` | A tied docket drops in, the ribbon comes undone, the two covers swing open |
| `stamp-through` | A stamp hits the sheet, the round mark falls out, the camera goes through the hole |
| `split-reveal` | A pen draws a line down the sheet, the two halves roll apart |

- Leave `paper` out and the four moves take turns.
- Use 2.4 to 2.8 seconds. Picture and sound follow any length up to 4 seconds, but much shorter and the pen, ribbon and stamp cannot be read.
- On the first stage only the second half of the move is seen and heard: the film starts under the paper.
- The paper hides the whole picture from 24 % to 54 % of the move. The change of scene belongs in there; the film puts it at 50 %.

## Which form is shown

`stageForms` in the forms file is a list that is read round and round, so any number of stages works. To tie a form to one stage, add its stage id:

```json
"stageFormById": { "school-desk": "school_admission" }
```

Forms: `birth_slip`, `school_admission`, `scholarship`, `degree_folder`, `work_ledger`, `property_deed`, `pension_file`, `closing_folio`. `hi` prints Hindi with Gujarati under it. `gu` turns that round. English may be left out; the film does not use it.

### Own forms, without touching code

Put `paperForms` in the client config. It has the same shape as `config/paper_forms.example.json`, and whatever is left out comes from the example:

```json
"paperForms": {
  "office": { "hi": "नमूना कार्यालय", "gu": "નમૂના કાર્યાલય" },
  "forms": [ { "id": "own_form", "title": { "hi": "नमूना आवेदन पत्र", "gu": "નમૂના અરજી પત્ર" }, "...": "copy the rest from a form in the example file" } ],
  "stageFormById": { "school-desk": "own_form" }
}
```

- With own `forms` and no `stageForms`, the forms are used in the order they are written.
- Mistakes are named one by one before the first frame is drawn.
- The legal rule above holds for own forms too. The checker cannot see whether a text imitates a real document; a person has to look.
- Keep a client's own config out of this public repository.

## Use it in a scene (code)

```tsx
<OfficeSet time={time} locale="hi" clerk drawer={drawerSlide(time - officeDrawerAt(10))} />
```

- `OfficeSet`: the whole room. `clerk` is on by default; switch it off when the camera is close to the desk top. `drawer` goes from 0 (shut) to 1 (out) and moves the drawer in the steel almirah.
- `FlatLay`: one form from above with small tools around it.
- `DocketShot`: a tied docket. `untie` and `open` take it apart; `close` from 0 to 1 shuts it and ties the ribbon again.
- `HairlinePointers`, `ChamferCut`, `PaperGrain`, `LightConeShade`: thin lines with labels, a cut-corner opening, grain, a cone of light.

In code, `<PaperForms.Provider value={formsFromConfig(config.paperForms)}>` sets the forms. `PaperTransition` hands them on into its own canvas; for `OfficeSet`, `FlatLay` and `DocketShot` the provider has to stand inside the canvas.

Every movement is worked out from the time you pass in, so parallel render workers agree on every frame.

## Sound cues

`paperCues.ts` holds the sounds as data: file id, start, level, left or right.

The film plays only `transitionCues`. The other three are ready, but nothing calls them yet.

| Call | Gives |
|---|---|
| `transitionCues(config, startSec, fps)` | Rustle, pen, ribbon, stamp thud and paper flip of one move. The film adds these by itself |
| `stampCues(startSec, fps)` | Ink pad, then the thud 0.88 s later |
| `docketCloseCues(startSec, durationSec, fps)` | Cover, then ribbon |
| `officeCues(startSec, durationSec, fps)` | Fan hum, clock, almirah drawer, chai glass, bell, papers |

`officeDrawerAt(durationSec)` is the moment of the drawer sound; use it for the picture as well, as in the example above.

## Look at it

- `PaperWorldQA-Landscape` and `PaperWorldQA-Portrait`: one shot per frame.
- `PaperTransitionDemo-Landscape`: six seconds from the office, through the docket, into a home. Pass `config` to see another move.

## Known limits

- The sound library has no counter bell, stapler or fan. The nearest sounds are used and marked in the data.
- The drawer slides without a hand on it. Keep it at the edge of the picture or behind the desk.
- Small print on a form cannot be read in a full-page portrait shot. Go closer when the words matter.
- Paper bends and rolls, but it does not tear or crumple on its own.
- The Blender version of the office is `blender_pipeline/govt_office_set_build.py`. It has only been tried in small pictures on a CPU, never on a GPU.
