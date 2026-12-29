# Sound and object map

Made by `node scripts/audio/build_sound_map.mjs` from `AUDIO/scene_cues.json`. Do not edit it by hand: change the cue sheet builder or the script, then run it again.

- Place is what the camera sees at the first and the last sound: degrees left or right of the middle of the picture, and metres. Directions come from the wide camera; the upright street has its own table. The upright hospital uses the wide mix: until second 6.5 its camera stands up to 0.7 m further left.
- The last column is the line of code that moves or places the object.
- `scripts/audio/check_audio.mjs` measures steps, stick, pens, clock, fans, curtains, drops, monitor and wheels against the picture. Birds, horns, voices, glasses and other small sounds are placed by hand. **Nobody has listened to the sound.**
- Sounds follow the scene's own clock in seconds. A shorter or longer stage does not shift them.

## Open gap: long stages

The client film plays each scene's own sounds once, then a calm background of the same place without single events (`stageSound` in `src/compositions/MasterComposition.tsx`). The picture goes on moving. In these stages the named things are silent after the given second:

| Config | Stage | Stage length | Own sounds end at | Moves on in silence |
|---|---|---|---|---|
| `config/studio.config.json` | first-home (life-stage-02) | 30 s | 7.5 s | fan blades, clock, curtains, the baby’s breath |
| `config/studio.config.json` | courtyard (life-stage-03) | 30 s | 6.6 s | washing, pigeons |
| `config/studio.config.json` | classroom (life-stage-04) | 32 s | 7.5 s | pens, seats, fan blades, clock |
| `config/studio.config.json` | study-room (life-stage-05) | 32 s | 7.5 s | pen, seat, fan blades, clock, curtains |
| `config/studio.config.json` | first-job (life-stage-06) | 34 s | 7.5 s | pen, seat, curtains |
| `config/studio.config.json` | family-home (life-stage-07) | 34 s | 7.5 s | fan blades, clock, curtains, clothing |
| `config/studio.config.json` | evening-light (life-stage-08) | 36 s | 8.0 s | fan blades, clock, curtains |
| `config/example.client.json` | street-walk (surat-street) | 28 s | 12.0 s | all vehicles, steps, tea glasses, birds |
| `config/example.client.json` | school-desk (life-stage-04) | 36 s | 7.5 s | pens, seats, fan blades, clock |
| `config/example.client.json` | family-home (life-stage-07) | 36 s | 7.5 s | fan blades, clock, curtains, clothing |
| `config/example.client.json` | evening-light (life-stage-08) | 38 s | 8.0 s | fan blades, clock, curtains |

A hospital stage longer than 12 s has the same gap: the nurse walks until second 16.8, her steps are not heard after 12. The fix is the same for all: probe each scene at the length of the longest stage, render those mixes, and give `stageMix` the new lengths.

## Hospital, in the long film (`01-birth-hospital`, 12 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| City beyond the gate | not in the picture: implied | 0.0 to 12.0 s | CITY_FAR | all around | none |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 56° left, 15 m → 150° left, behind, 21 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 38° right, 16 m → 142° right, behind, 20 m | `src/world/Tree.tsx:146` |
| Porch dripping after rain | drops fall off the porch | 76 times, 0.0 to 5.3 s | DROP_PAVER | 28° left, 10 m → 144° right, behind, 7 m | `src/lifeInMotion/stages/hospital/nightLights.tsx:28` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 6° right, 19 m → 157° right, behind, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 30° left, 19 m → 145° left, behind, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Nurse: clothing | walks, or shifts its weight | 22 times, 0.0 to 10.1 s | CLOTH_SHIFT | 6° left, 19 m → middle, 6 m | `src/humans/pose.ts:241` |
| WaitingFather: clothing | walks, or shifts its weight | 5 times, 1.0 to 10.5 s | CLOTH_SHIFT | 9° left, 24 m → 133° left, behind, 2 m | `src/humans/pose.ts:241` |
| WaitingFather: seat creak | shifts on the seat when the head turns | 3 times, 1.1 to 10.6 s | WOOD_CREAK | 9° left, 24 m → 134° left, behind, 2 m | `src/humans/pose.ts:281` |
| Infusion drops | infusion stand | 9 times, 0.6 to 11.4 s | DRIP | middle, 25 m → 124° right, behind, 2 m | `src/lifeInMotion/stages/hospital/equipment.tsx:126` |
| Infusion drops | infusion stand | 8 times, 1.1 to 11.7 s | DRIP | 8° left, 32 m → 12° left, 7 m | `src/lifeInMotion/stages/hospital/equipment.tsx:126` |
| Wall clock | the second hand jumps | 11 times, 1.0 to 11.0 s | CLOCK_TICK, CLOCK_TOCK | middle, 22 m → 137° right, behind, 5 m | `src/world/Interior.tsx:294` |
| Low pressure bed under a 64 to 74 BPM lub-dub; stops dead at the silence | not in the picture: implied | 0.0 to 10.2 s | THR_DR_011 | all around | none |
| Lub-dub, sub part | not in the picture: implied | 0.0 to 10.2 s | synth:sub_heartbeat_pulse | all around | none |
| The same beat three times higher, for speakers without bass | not in the picture: implied | 0.0 to 10.2 s | synth:sub_heartbeat_harmonics | all around | none |
| Soft low body between the beats | not in the picture: implied | 0.0 to 10.2 s | THR_TN_006 | all around | none |
| Quiet unresolved drone around the listener | not in the picture: implied | 0.0 to 10.3 s | THR_DR_010 | all around | none |
| Sub foundation of the drone | not in the picture: implied | 0.0 to 10.3 s | THR_DR_001 | all around | none |
| Ceiling ventilation: the room tone that stays alive in the silence | not in the picture: implied | 0.0 to 12.0 s | LOC_HS_004 | all around | none |
| Quiet corridor air | not in the picture: implied | 0.0 to 12.0 s | LOC_HS_001 | all around | none |
| Patient monitor in the right-hand alcove, 68 to 78 BPM | the trace peaks | 9 times, 3.2 to 9.8 s | MONITOR_BEEP | middle, 20 m → 32° right, 4 m | `src/lifeInMotion/stages/hospital/equipment.tsx:129` |
| Ballast hum of ceiling fitting 2 | the tired tube flickers | 3.0 to 10.2 s | LOC_HS_035 | middle, 22 m → middle, 4 m | `src/lifeInMotion/stages/hospitalFlicker.ts:12` |
| Arc crackle on every sag of computeTubeFlicker(t, 2, 101) | the tired tube flickers | 3.0 to 10.2 s | synth:ballast_flicker_crackle | middle, 22 m → middle, 4 m | `src/lifeInMotion/stages/hospitalFlicker.ts:12` |
| The dying letter of the name board: ballast buzz, a snap on every blink, filament whine, arc surge | one letter fails | 0.0 to 7.4 s | synth:sign_letter_arc | middle, 10 m → 174° right, behind, 11 m | `src/lifeInMotion/stages/hospitalFlicker.ts:35` |
| Crickets in the tree beds after rain, left behind at the glass doors | not in the picture: implied | 0.0 to 7.2 s | CRICKET_CHORUS | all around | none |
| Slow heavy steps of the unseen visitor: damp asphalt, then wet terrazzo | not in the picture: implied | 5 times, 0.3 to 4.1 s | STEP_WET | all around | none |
| Leather soles, still wet, on terrazzo | not in the picture: implied | 6 times, 5.0 to 9.8 s | HUM_FS_007 | all around | none |
| Nurse: footsteps (shoes) | walks, or shifts its weight | 21 times, 0.4 to 10.0 s | STEP_RUBBER_TILE | 6° left, 19 m → middle, 7 m | `src/humans/pose.ts:241` |
| Hinge strain at the closed wing doors; no slam | stays shut; only the pressure is heard | 8.2 s | HINGE_CREAK | middle, 20 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Frame taking the strain | stays shut; only the pressure is heard | 8.4 s | THR_TN_002 | middle, 20 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Heavy leaf pushing air: the pressure passes, the door does not open | stays shut; only the pressure is heard | 7.9 s | THR_RS_010 | middle, 21 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Ambulance idling outside, closed off by the glass | stands with its beacon on | 0.0 to 7.2 s | AMBULANCE_IDLE | 30° right, 8 m → 159° right, behind, 15 m | `src/lifeInMotion/stages/Stage01Hospital.tsx:53` |
| Two-tone siren dying away far behind the camera | not in the picture: implied | 0.4 to 5.8 s | synth:siren_tail_occluded | 117° right, behind, 15 m → 173° right, behind, 63 m | none |
| Wind across the entrance glazing, passing from the front to the sides | not in the picture: implied | 0.0 to 6.8 s | ENV_WN_011 | all around | none |
| Thin whistle at the mullions | not in the picture: implied | 0.0 to 6.8 s | ENV_WN_010 | all around | none |
| Rising pressure from behind the camera to the closed doors, 4.2 s | not in the picture: implied | 6.0 s | THR_RS_004 | all around | none |
| Breath-like rise | not in the picture: implied | 6.0 s | THR_RS_001 | all around | none |
| Rush of air | not in the picture: implied | 6.0 s | THR_RS_010 | all around | none |
| tensionAutomation.silenceGate holds every speaker down; one faint thump survives it | not in the picture: implied | 10.8 s | THR_IM_004 | all around | none |

## 02-infancy-home (`02-infancy-home`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | 19° right, 8 m → 25° right, 7 m | none |
| Curtain | moves in the wind | 3 times, 1.3 to 7.3 s | CURTAIN_GUST | middle, 7 m → 8° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | 6° right, 6 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 30° right, 5 m → 33° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 24° right, 6 m → 33° right, 5 m | `src/world/Curtain.tsx:42` |
| Ceiling fan: blade passing the camera side | turns | 9 times, 0.5 to 7.5 s | FAN_BLADE | middle, 3 m → middle, 2 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 8.0 s | FAN_MOTOR | middle, 4 m → middle, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 7 times, 1.0 to 7.0 s | CLOCK_TICK, CLOCK_TOCK | 37° left, 7 m → 45° left, 6 m | `src/world/Interior.tsx:294` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 29° right, 12 m → 34° right, 11 m | `src/world/Tree.tsx:146` |
| Sleeping newborn: breath | breathes | 3 times, 1.8 to 6.6 s | NEWBORN_BREATH | middle, 4 m → middle, 3 m | `src/humans/Newborn.tsx:69` |
| Mother: clothing | walks, or shifts its weight | 3 times, 2.0 to 6.7 s | CLOTH_SHIFT | 8° right, 4 m → 15° right, 2 m | `src/humans/pose.ts:241` |
| Morning sparrows outside | not in the picture: implied | 3 times, 0.5 to 5.7 s | SPARROW | 30° right, 9 m → 32° right, 9 m | none |
| Bulbul in the neem | not in the picture: implied | 2 times, 1.9 to 6.4 s | BULBUL | 37° right, 11 m → 35° right, 11 m | none |

## 03-early-childhood (`03-early-childhood`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Lane beyond the courtyard wall | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | all around | none |
| Protagonist_early-childhood: footsteps (sandals) | walks, or shifts its weight | 16 times, 0.0 to 7.5 s | STEP_CHILD_SANDAL | 15° left, 7 m → 27° right, 2 m | `src/humans/pose.ts:241` |
| Protagonist_early-childhood: clothing | walks, or shifts its weight | 16 times, 0.1 to 7.6 s | CLOTH_SHIFT | 15° left, 7 m → 26° right, 2 m | `src/humans/pose.ts:241` |
| Mother: clothing | walks, or shifts its weight | 3 times, 2.0 to 6.7 s | CLOTH_SHIFT | 15° left, 9 m → 22° left, 7 m | `src/humans/pose.ts:241` |
| Washing on the line | moves in the wind | 4 times, 0.9 to 6.9 s | SHEET_FLAP | 8° left, 9 m → 14° left, 8 m | `src/world/Curtain.tsx:42` |
| Washing on the line | moves in the wind | 5 times, 0.7 to 8.0 s | SHEET_FLAP | middle, 8 m → middle, 7 m | `src/world/Curtain.tsx:42` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 26° right, 13 m → 23° right, 12 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | middle, 16 m → 8° left, 14 m | `src/world/Tree.tsx:146` |
| Pigeon on the wall | nods, or flies | 0.8 s | PIGEON_COO | 25° right, 10 m | `src/lifeInMotion/physicsSystems.tsx:27` |
| Pigeon on the wall | nods, or flies | 3.3 s | PIGEON_COO | 23° right, 9 m | `src/lifeInMotion/physicsSystems.tsx:27` |
| Sparrows in the neem | not in the picture: implied | 4 times, 0.3 to 6.6 s | SPARROW | 26° right, 13 m → 6° left, 14 m | none |
| Bulbul | not in the picture: implied | 2 times, 1.5 to 5.6 s | BULBUL | middle, 16 m → 22° right, 13 m | none |

## 04-school-years (`04-school-years`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Classroom tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| Class next door, no words | not in the picture: implied | 0.0 to 8.0 s | MURMUR_CLASS | 30° left, 10 m → 34° left, 9 m | none |
| Ceiling fan: blade passing the camera side | turns | 11 times, 0.4 to 7.5 s | FAN_BLADE | 6° left, 5 m → middle, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 8.0 s | FAN_MOTOR | 6° left, 5 m → middle, 4 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 7 times, 1.0 to 7.0 s | CLOCK_TICK, CLOCK_TOCK | 29° right, 7 m → 37° right, 7 m | `src/world/Interior.tsx:294` |
| Protagonist_school-years: pen on paper | writes | 10 times, 0.4 to 7.6 s | PENCIL | 12° left, 4 m → middle, 3 m | `src/humans/pose.ts:408` |
| Protagonist_school-years: hand back to the margin | writes | 7.7 s | PAPER_SLIDE | middle, 3 m | `src/humans/pose.ts:408` |
| Protagonist_school-years: seat creak | shifts on the seat when the head turns | 2 times, 0.1 to 7.2 s | WOOD_CREAK | 19° left, 4 m → 15° left, 2 m | `src/humans/pose.ts:281` |
| Classmate_A: pen on paper | writes | 9 times, 0.5 to 7.7 s | PENCIL | 17° left, 6 m → 17° left, 5 m | `src/humans/pose.ts:408` |
| Classmate_A: hand back to the margin | writes | 7.7 s | PAPER_SLIDE | 17° left, 5 m | `src/humans/pose.ts:408` |
| Classmate_A: seat creak | shifts on the seat when the head turns | 6.0 s | WOOD_CREAK | 22° left, 5 m | `src/humans/pose.ts:281` |
| Classmate_B: pen on paper | writes | 11 times, 0.7 to 7.3 s | PENCIL | 20° right, 5 m → 35° right, 4 m | `src/humans/pose.ts:408` |
| Classmate_B: hand back to the margin | writes | 7.7 s | PAPER_SLIDE | 35° right, 4 m | `src/humans/pose.ts:408` |
| Classmate_B: seat creak | shifts on the seat when the head turns | 4.1 s | WOOD_CREAK | 25° right, 4 m | `src/humans/pose.ts:281` |
| Protagonist_school-years: clothing | walks, or shifts its weight | 4 times, 0.0 to 7.1 s | CLOTH_SHIFT | 18° left, 4 m → 13° left, 2 m | `src/humans/pose.ts:241` |
| Teacher: clothing | walks, or shifts its weight | 3 times, 1.4 to 6.2 s | CLOTH_SHIFT | 9° left, 7 m → 8° left, 6 m | `src/humans/pose.ts:241` |
| School bell in the yard | not in the picture: implied | 0.3 s | SCHOOL_BELL | 55° right, 13 m | none |
| Chalk on the board of the room behind | not in the picture: implied | 6 times, 5.0 to 7.1 s | CHALK | 18° right, 8 m → 19° right, 7 m | none |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 70° right, 9 m → 76° right, 9 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 110° right, behind, 7 m → 113° right, behind, 8 m | `src/world/Tree.tsx:146` |
| Birds in the school yard | not in the picture: implied | 2 times, 2.9 to 5.9 s | SPARROW | 72° right, 8 m → 109° right, behind, 8 m | none |

## 05-adolescence (`05-adolescence`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | 15° right, 8 m → 13° right, 6 m | none |
| Curtain | moves in the wind | 3 times, 1.3 to 7.3 s | CURTAIN_GUST | middle, 6 m → middle, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | middle, 6 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 21° right, 5 m → 22° right, 4 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 20° right, 6 m → 22° right, 5 m | `src/world/Curtain.tsx:42` |
| Ceiling fan: blade passing the camera side | turns | 9 times, 0.6 to 7.5 s | FAN_BLADE | 12° left, 3 m → 19° left, 2 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 8.0 s | FAN_MOTOR | 12° left, 4 m → 19° left, 2 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 7 times, 1.0 to 7.0 s | CLOCK_TICK, CLOCK_TOCK | 29° right, 6 m → 33° right, 5 m | `src/world/Interior.tsx:294` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 26° right, 12 m → 23° right, 10 m | `src/world/Tree.tsx:146` |
| Protagonist_adolescence: pen on paper | writes | 11 times, 0.4 to 7.6 s | PENCIL | 6° right, 5 m → middle, 4 m | `src/humans/pose.ts:408` |
| Protagonist_adolescence: hand back to the margin | writes | 7.7 s | PAPER_SLIDE | middle, 4 m | `src/humans/pose.ts:408` |
| Protagonist_adolescence: seat creak | shifts on the seat when the head turns | 2 times, 0.1 to 4.9 s | WOOD_CREAK | middle, 5 m → middle, 4 m | `src/humans/pose.ts:281` |
| Protagonist_adolescence: clothing | walks, or shifts its weight | 4 times, 0.0 to 7.1 s | CLOTH_SHIFT | middle, 5 m → middle, 3 m | `src/humans/pose.ts:241` |
| Laptop fan | stands open on the desk | 0.0 to 8.0 s | LOC_ED_021 | middle, 5 m → middle, 4 m | `src/lifeInMotion/stages/LifeStages02To08.tsx:56` |
| Crows settling outside | not in the picture: implied | 2 times, 1.6 to 4.7 s | CROW | 38° right, 13 m → 13° right, 15 m | none |
| Horn in the lane below | not in the picture: implied | 6.1 s | HORN_AUTO | 36° right, 16 m | none |

## 06-young-adulthood (`06-young-adulthood`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | 17° right, 8 m → 18° right, 7 m | none |
| Curtain | moves in the wind | 3 times, 1.3 to 7.3 s | CURTAIN_GUST | middle, 7 m → middle, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | middle, 7 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 24° right, 5 m → 25° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 21° right, 6 m → 25° right, 5 m | `src/world/Curtain.tsx:42` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 27° right, 12 m → 27° right, 11 m | `src/world/Tree.tsx:146` |
| Protagonist_young-adulthood: pen on paper | writes | 11 times, 0.4 to 7.6 s | PENCIL | middle, 5 m → middle, 3 m | `src/humans/pose.ts:408` |
| Protagonist_young-adulthood: hand back to the margin | writes | 7.7 s | PAPER_SLIDE | middle, 3 m | `src/humans/pose.ts:408` |
| Protagonist_young-adulthood: seat creak | shifts on the seat when the head turns | 2 times, 0.1 to 4.9 s | WOOD_CREAK | middle, 5 m → middle, 4 m | `src/humans/pose.ts:281` |
| Protagonist_young-adulthood: clothing | walks, or shifts its weight | 4 times, 0.0 to 7.1 s | CLOTH_SHIFT | middle, 5 m → middle, 3 m | `src/humans/pose.ts:241` |
| Laptop fan | stands open on the desk | 0.0 to 8.0 s | LOC_ED_021 | 8° left, 5 m → 11° left, 3 m | `src/lifeInMotion/stages/LifeStages02To08.tsx:56` |
| Scooter passing in the lane below | not in the picture: implied | 1.4 to 6.6 s | SCOOTER_RUN | 14° left, 25 m → 76° right, 24 m | none |
| Horn on the main road | not in the picture: implied | 2.2 s | HORN_FAR | 8° right, 25 m | none |

## 07-family-life (`07-family-life`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | 21° right, 9 m → 23° right, 8 m | none |
| Curtain | moves in the wind | 3 times, 1.3 to 7.3 s | CURTAIN_GUST | 7° right, 7 m → 8° right, 6 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | 8° right, 7 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 28° right, 6 m → 29° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 24° right, 7 m → 29° right, 6 m | `src/world/Curtain.tsx:42` |
| Ceiling fan: blade passing the camera side | turns | 9 times, 0.5 to 7.4 s | FAN_BLADE | middle, 4 m → middle, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 8.0 s | FAN_MOTOR | middle, 5 m → middle, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 7 times, 1.0 to 7.0 s | CLOCK_TICK, CLOCK_TOCK | 22° left, 8 m → 28° left, 7 m | `src/world/Interior.tsx:294` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 31° right, 13 m → 31° right, 12 m | `src/world/Tree.tsx:146` |
| Kitchen behind the camera: cutlery | not in the picture: implied | 2 times, 0.6 to 5.3 s | KITCHEN_FAR | 152° left, behind, 3 m → 168° left, behind, 4 m | none |
| Pot simmering in the kitchen | not in the picture: implied | 0.0 to 8.0 s | KETTLE | 154° left, behind, 3 m → 171° left, behind, 4 m | none |
| Steel tumblers on the table | stand on the table | 3 times, 1.4 to 6.5 s | STEEL_TOUCH | middle, 5 m → middle, 4 m | `src/lifeInMotion/stages/LifeStages02To08.tsx:92` |
| Protagonist_family-life: seat creak | shifts on the seat when the head turns | 5.8 s | WOOD_CREAK | 8° left, 5 m | `src/humans/pose.ts:281` |
| Protagonist_family-life: clothing | walks, or shifts its weight | 3 times, 0.9 to 5.7 s | CLOTH_SHIFT | 6° left, 6 m → 7° left, 4 m | `src/humans/pose.ts:241` |
| Wife: seat creak | shifts on the seat when the head turns | 4.8 s | WOOD_CREAK | 11° right, 5 m | `src/humans/pose.ts:281` |
| Wife: clothing | walks, or shifts its weight | 3 times, 2.3 to 7.1 s | CLOTH_SHIFT | 9° right, 5 m → 11° right, 4 m | `src/humans/pose.ts:241` |
| Daughter: seat creak | shifts on the seat when the head turns | 6.0 s | WOOD_CREAK | 24° right, 3 m | `src/humans/pose.ts:281` |
| Daughter: clothing | walks, or shifts its weight | 3 times, 1.2 to 5.9 s | CLOTH_SHIFT | 15° right, 4 m → 22° right, 3 m | `src/humans/pose.ts:241` |
| Evening crows | not in the picture: implied | 2.9 s | CROW | 47° right, 17 m | none |

## 08-old-age (`08-old-age`, 10 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 10.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 10.0 s | CITY_FAR | 14° right, 9 m → 8° right, 7 m | none |
| Curtain | moves in the wind | 4 times, 1.3 to 9.0 s | CURTAIN_GUST | middle, 7 m → 8° left, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | middle, 7 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 18° right, 6 m → 16° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 19° right, 7 m → 17° right, 5 m | `src/world/Curtain.tsx:42` |
| Ceiling fan: blade passing the camera side | turns | 11 times, 0.5 to 9.2 s | FAN_BLADE | middle, 4 m → 15° left, 2 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 10.0 s | FAN_MOTOR | middle, 4 m → 16° left, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 9 times, 1.0 to 9.0 s | CLOCK_TICK, CLOCK_TOCK | 26° right, 7 m → 25° right, 5 m | `src/world/Interior.tsx:294` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 24° right, 13 m → 17° right, 11 m | `src/world/Tree.tsx:146` |
| Protagonist_old-age: footsteps (sandals) | walks, or shifts its weight | 9 times, 0.0 to 9.5 s | STEP_OLD_SANDAL | middle, 6 m → 13° right, 4 m | `src/humans/pose.ts:241` |
| Cane tip on the floor | the stick is set down | 4 times, 2.3 to 9.5 s | CANE_TAP | middle, 5 m → 14° right, 3 m | `src/characters/gait.ts:144` |
| Protagonist_old-age: clothing | walks, or shifts its weight | 8 times, 0.5 to 8.9 s | CLOTH_SHIFT | middle, 6 m → 10° right, 3 m | `src/humans/pose.ts:241` |
| Pigeon on the sill | nods, or flies | 2 times, 0.8 to 4.1 s | PIGEON_COO | 14° right, 7 m → 12° right, 6 m | `src/lifeInMotion/physicsSystems.tsx:27` |
| Crows going home | not in the picture: implied | 2 times, 2.6 to 5.6 s | CROW | 40° right, 21 m → 7° right, 23 m | none |

## Hospital, on its own (`hospital`, 12 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| City beyond the gate | not in the picture: implied | 0.0 to 12.0 s | CITY_FAR | all around | none |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 56° left, 15 m → 150° left, behind, 21 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 38° right, 16 m → 142° right, behind, 20 m | `src/world/Tree.tsx:146` |
| Porch dripping after rain | drops fall off the porch | 76 times, 0.0 to 5.3 s | DROP_PAVER | 28° left, 10 m → 144° right, behind, 7 m | `src/lifeInMotion/stages/hospital/nightLights.tsx:28` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 6° right, 19 m → 157° right, behind, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 30° left, 19 m → 145° left, behind, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Nurse: clothing | walks, or shifts its weight | 22 times, 0.0 to 10.1 s | CLOTH_SHIFT | 6° left, 19 m → middle, 7 m | `src/humans/pose.ts:241` |
| WaitingFather: clothing | walks, or shifts its weight | 5 times, 1.0 to 10.5 s | CLOTH_SHIFT | 9° left, 24 m → 132° left, behind, 2 m | `src/humans/pose.ts:241` |
| WaitingFather: seat creak | shifts on the seat when the head turns | 3 times, 1.1 to 10.6 s | WOOD_CREAK | 9° left, 24 m → 133° left, behind, 2 m | `src/humans/pose.ts:281` |
| Infusion drops | infusion stand | 9 times, 0.6 to 11.4 s | DRIP | middle, 25 m → 124° right, behind, 2 m | `src/lifeInMotion/stages/hospital/equipment.tsx:126` |
| Infusion drops | infusion stand | 8 times, 1.1 to 11.7 s | DRIP | 8° left, 32 m → 12° left, 7 m | `src/lifeInMotion/stages/hospital/equipment.tsx:126` |
| Wall clock | the second hand jumps | 11 times, 1.0 to 11.0 s | CLOCK_TICK, CLOCK_TOCK | middle, 22 m → 136° right, behind, 5 m | `src/world/Interior.tsx:294` |
| Low pressure bed under a 64 to 74 BPM lub-dub; stops dead at the silence | not in the picture: implied | 0.0 to 10.2 s | THR_DR_011 | all around | none |
| Lub-dub, sub part | not in the picture: implied | 0.0 to 10.2 s | synth:sub_heartbeat_pulse | all around | none |
| The same beat three times higher, for speakers without bass | not in the picture: implied | 0.0 to 10.2 s | synth:sub_heartbeat_harmonics | all around | none |
| Soft low body between the beats | not in the picture: implied | 0.0 to 10.2 s | THR_TN_006 | all around | none |
| Quiet unresolved drone around the listener | not in the picture: implied | 0.0 to 10.3 s | THR_DR_010 | all around | none |
| Sub foundation of the drone | not in the picture: implied | 0.0 to 10.3 s | THR_DR_001 | all around | none |
| Ceiling ventilation: the room tone that stays alive in the silence | not in the picture: implied | 0.0 to 12.0 s | LOC_HS_004 | all around | none |
| Quiet corridor air | not in the picture: implied | 0.0 to 12.0 s | LOC_HS_001 | all around | none |
| Patient monitor in the right-hand alcove, 68 to 78 BPM | the trace peaks | 9 times, 3.2 to 9.8 s | MONITOR_BEEP | middle, 20 m → 32° right, 4 m | `src/lifeInMotion/stages/hospital/equipment.tsx:129` |
| Ballast hum of ceiling fitting 2 | the tired tube flickers | 3.0 to 10.2 s | LOC_HS_035 | middle, 22 m → middle, 4 m | `src/lifeInMotion/stages/hospitalFlicker.ts:12` |
| Arc crackle on every sag of computeTubeFlicker(t, 2, 101) | the tired tube flickers | 3.0 to 10.2 s | synth:ballast_flicker_crackle | middle, 22 m → middle, 4 m | `src/lifeInMotion/stages/hospitalFlicker.ts:12` |
| The dying letter of the name board: ballast buzz, a snap on every blink, filament whine, arc surge | one letter fails | 0.0 to 7.4 s | synth:sign_letter_arc | middle, 10 m → 174° right, behind, 11 m | `src/lifeInMotion/stages/hospitalFlicker.ts:35` |
| Crickets in the tree beds after rain, left behind at the glass doors | not in the picture: implied | 0.0 to 7.2 s | CRICKET_CHORUS | all around | none |
| Slow heavy steps of the unseen visitor: damp asphalt, then wet terrazzo | not in the picture: implied | 5 times, 0.3 to 4.1 s | STEP_WET | all around | none |
| Leather soles, still wet, on terrazzo | not in the picture: implied | 6 times, 5.0 to 9.8 s | HUM_FS_007 | all around | none |
| Nurse: footsteps (shoes) | walks, or shifts its weight | 21 times, 0.4 to 10.0 s | STEP_RUBBER_TILE | 6° left, 19 m → middle, 7 m | `src/humans/pose.ts:241` |
| Hinge strain at the closed wing doors; no slam | stays shut; only the pressure is heard | 8.2 s | HINGE_CREAK | middle, 20 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Frame taking the strain | stays shut; only the pressure is heard | 8.4 s | THR_TN_002 | middle, 20 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Heavy leaf pushing air: the pressure passes, the door does not open | stays shut; only the pressure is heard | 7.9 s | THR_RS_010 | middle, 21 m | `src/lifeInMotion/stages/hospital/wingDoors.tsx:51` |
| Ambulance idling outside, closed off by the glass | stands with its beacon on | 0.0 to 7.2 s | AMBULANCE_IDLE | 30° right, 8 m → 159° right, behind, 14 m | `src/lifeInMotion/stages/Stage01Hospital.tsx:53` |
| Two-tone siren dying away far behind the camera | not in the picture: implied | 0.4 to 5.8 s | synth:siren_tail_occluded | 117° right, behind, 15 m → 173° right, behind, 63 m | none |
| Wind across the entrance glazing, passing from the front to the sides | not in the picture: implied | 0.0 to 6.8 s | ENV_WN_011 | all around | none |
| Thin whistle at the mullions | not in the picture: implied | 0.0 to 6.8 s | ENV_WN_010 | all around | none |
| Rising pressure from behind the camera to the closed doors, 4.2 s | not in the picture: implied | 6.0 s | THR_RS_004 | all around | none |
| Breath-like rise | not in the picture: implied | 6.0 s | THR_RS_001 | all around | none |
| Rush of air | not in the picture: implied | 6.0 s | THR_RS_010 | all around | none |
| tensionAutomation.silenceGate holds every speaker down; one faint thump survives it | not in the picture: implied | 10.8 s | THR_IM_004 | all around | none |

## Old age, on its own (`old-age`, 8 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| Room tone | not in the picture: implied | 0.0 to 8.0 s | ROOM_TONE | all around | none |
| City through the window | not in the picture: implied | 0.0 to 8.0 s | CITY_FAR | 14° right, 9 m → 8° right, 7 m | none |
| Curtain | moves in the wind | 3 times, 1.3 to 7.3 s | CURTAIN_GUST | middle, 7 m → 8° left, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 3.0 s | RING_CLINK | middle, 7 m | `src/world/Curtain.tsx:42` |
| Curtain | moves in the wind | 3 times, 5.0 to 7.8 s | CURTAIN_GUST | 17° right, 5 m → 16° right, 5 m | `src/world/Curtain.tsx:42` |
| Curtain rings | moves in the wind | 2 times, 0.7 to 7.8 s | RING_CLINK | 19° right, 7 m → 16° right, 5 m | `src/world/Curtain.tsx:42` |
| Ceiling fan: blade passing the camera side | turns | 9 times, 0.5 to 7.5 s | FAN_BLADE | middle, 4 m → 16° left, 2 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Ceiling fan: motor | turns | 0.0 to 8.0 s | FAN_MOTOR | middle, 4 m → 16° left, 3 m | `src/lifeInMotion/physicsSystems.tsx:65` |
| Wall clock | the second hand jumps | 7 times, 1.0 to 7.0 s | CLOCK_TICK, CLOCK_TOCK | 26° right, 7 m → 25° right, 5 m | `src/world/Interior.tsx:294` |
| Neem tree: leaves | sways | 0.0 to 8.0 s | LEAVES | 24° right, 13 m → 17° right, 11 m | `src/world/Tree.tsx:146` |
| Protagonist_old-age: footsteps (sandals) | walks, or shifts its weight | 7 times, 0.0 to 7.2 s | STEP_OLD_SANDAL | middle, 6 m → 8° right, 4 m | `src/humans/pose.ts:241` |
| Cane tip on the floor | the stick is set down | 3 times, 2.3 to 7.1 s | CANE_TAP | middle, 5 m → 7° right, 4 m | `src/characters/gait.ts:144` |
| Protagonist_old-age: clothing | walks, or shifts its weight | 7 times, 0.5 to 7.7 s | CLOTH_SHIFT | middle, 6 m → 8° right, 4 m | `src/humans/pose.ts:241` |
| Pigeon on the sill | nods, or flies | 2 times, 0.8 to 4.1 s | PIGEON_COO | 14° right, 7 m → 12° right, 6 m | `src/lifeInMotion/physicsSystems.tsx:27` |
| Crows going home | not in the picture: implied | 2 times, 2.6 to 5.6 s | CROW | 39° right, 21 m → middle, 23 m | none |

## Street, wide (`street`, 12 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| City traffic beyond the block | not in the picture: implied | 0.0 to 12.0 s | CITY_FAR | all around | none |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 30° left, 10 m → 128° left, behind, 8 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 30° right, 14 m → 103° right, behind, 6 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | middle, 30 m → 10° left, 17 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 20° right, 28 m → 30° right, 15 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 112° left, behind, 8 m → 154° left, behind, 18 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 156° right, behind, 8 m → 173° right, behind, 21 m | `src/world/Tree.tsx:146` |
| Auto-rickshaw waiting for its passenger: engine | is parked | 0.0 to 12.0 s | AUTO_IDLE | 33° left, 7 m → 147° left, behind, 9 m | `src/surat/world/worldLayout.ts:308` |
| MovingAuto: engine | drives | 0.0 to 12.0 s | AUTO_RUN | 41° left, 3 m → 7° right, 54 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 32° left, 4 m → 7° right, 54 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: axles over the speed breaker | drives | 2 times, 3.8 to 4.1 s | BUMP | middle, 20 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: engine | drives | 0.0 to 12.0 s | SCOOTER_RUN | 11° right, 55 m → 174° left, behind, 33 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 11° right, 55 m → 174° left, behind, 33 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: axles over the speed breaker | drives | 2 times, 4.8 to 5.0 s | BUMP | 13° right, 19 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: engine | drives | 0.0 to 12.0 s | SEDAN_RUN | 9° left, 47 m → 63° right, 53 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 10° left, 48 m → 62° right, 52 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: engine | drives | 0.0 to 12.0 s | SEDAN_RUN | 58° right, 60 m → 15° left, 30 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 61° right, 63 m → 7° left, 29 m | `src/surat/world/traffic.ts:32` |
| Horns down the road | not in the picture: implied | 2 times, 2.1 to 7.9 s | HORN_FAR, HORN_AUTO | 7° right, 71 m → 180° right, behind, 23 m | none |
| NPC_WalkerWest: footsteps (shoes) | walks, or shifts its weight | 20 times, 0.4 to 11.5 s | STEP_SHOE_PAVER | 21° left, 13 m → 23° left, 11 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: footsteps (sandals) | walks, or shifts its weight | 22 times, 0.0 to 11.8 s | STEP_SANDAL_PAVER | 25° right, 26 m → 90° right, behind, 8 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: footsteps (sandals) | walks, or shifts its weight | 20 times, 0.5 to 11.5 s | STEP_SANDAL_PAVER | middle, 36 m → 16° left, 15 m | `src/humans/pose.ts:241` |
| NPC_ManFar: footsteps (shoes) | walks, or shifts its weight | 20 times, 0.2 to 11.8 s | STEP_SHOE_PAVER | 23° right, 28 m → 25° right, 25 m | `src/humans/pose.ts:241` |
| NPC_VegetableSeller: clothing | walks, or shifts its weight | 5 times, 1.4 to 10.9 s | CLOTH_SHIFT | 27° right, 19 m → 50° right, 10 m | `src/humans/pose.ts:241` |
| NPC_CartCustomer: clothing | walks, or shifts its weight | 5 times, 1.5 to 11.0 s | CLOTH_SHIFT | 26° right, 17 m → 51° right, 8 m | `src/humans/pose.ts:241` |
| NPC_Shopkeeper: clothing | walks, or shifts its weight | 5 times, 1.8 to 11.4 s | CLOTH_SHIFT | 27° right, 25 m → 42° right, 15 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: clothing | walks, or shifts its weight | 21 times, 0.1 to 11.7 s | CLOTH_SHIFT | middle, 37 m → 16° left, 15 m | `src/humans/pose.ts:241` |
| NPC_ManFar: clothing | walks, or shifts its weight | 19 times, 0.4 to 11.3 s | CLOTH_SHIFT | 23° right, 28 m → 25° right, 25 m | `src/humans/pose.ts:241` |
| NPC_ChaiSeller: clothing | walks, or shifts its weight | 5 times, 2.3 to 11.9 s | CLOTH_SHIFT | 20° left, 17 m → 52° left, 9 m | `src/humans/pose.ts:241` |
| NPC_ChaiElder: clothing | walks, or shifts its weight | 5 times, 0.2 to 9.7 s | CLOTH_SHIFT | 12° left, 19 m → 33° left, 10 m | `src/humans/pose.ts:241` |
| NPC_ChaiFriend: clothing | walks, or shifts its weight | 5 times, 1.6 to 11.1 s | CLOTH_SHIFT | 12° left, 19 m → 35° left, 9 m | `src/humans/pose.ts:241` |
| NPC_WalkerWest: clothing | walks, or shifts its weight | 21 times, 0.0 to 11.7 s | CLOTH_SHIFT | 21° left, 12 m → 24° left, 10 m | `src/humans/pose.ts:241` |
| NPC_AutoPassenger: clothing | walks, or shifts its weight | 5 times, 0.4 to 10.0 s | CLOTH_SHIFT | 41° left, 7 m → 132° left, behind, 8 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: clothing | walks, or shifts its weight | 21 times, 0.1 to 11.4 s | CLOTH_SHIFT | 25° right, 26 m → 83° right, 8 m | `src/humans/pose.ts:241` |
| Tea boiling in the pan on the stall | tea stall | 0.0 to 12.0 s | KETTLE | 15° left, 19 m → 51° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| Chai glasses on the counter | tea stall | 5 times, 1.2 to 10.4 s | GLASS_CLINK, GLASS_SET | 16° left, 18 m → 44° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| NPC_ChaiElder: glass lowered to the saucer | the glass is lowered | 2 times, 3.0 to 9.5 s | GLASS_SET | 14° left, 17 m → 30° left, 10 m | `src/humans/pose.ts:289` |
| Talk at the chai stall, no words | people talk | 0.0 to 12.0 s | MURMUR_STREET | 11° left, 20 m → 40° left, 8 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Talk at the vegetable cart, no words | people talk | 0.0 to 12.0 s | MURMUR_STREET | 24° right, 19 m → 56° right, 7 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 17° left, 22 m → 51° left, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 13° left, 25 m → 38° left, 16 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 49° right, 13 m → 123° right, behind, 10 m | `src/surat/world/facadeKit.tsx:79` |
| Pole transformer | stands in its yard | 0.0 to 12.0 s | LOC_HS_035 | 27° right, 36 m → 37° right, 24 m | `src/surat/world/worldLayout.ts:213` |
| Pan of the vegetable seller’s scale | vegetable cart | 2 times, 2.9 to 6.1 s | STEEL_TOUCH | 25° right, 18 m → 30° right, 14 m | `src/surat/StreetLife.tsx:132` |
| Shop awnings in the breeze | cloth moves in the breeze | 5 times, 1.4 to 9.1 s | AWNING_FLAP | 39° right, 14 m → 33° right, 18 m | `src/surat/StreetLife.tsx:32` |
| Sparrows in the neem trees | not in the picture: implied | 5 times, 0.4 to 9.7 s | SPARROW | 32° left, 10 m → 27° right, 17 m | none |
| Bulbul on a balcony | not in the picture: implied | 2 times, 3.7 to 8.6 s | BULBUL | 19° left, 17 m → 40° right, 15 m | none |
| Crow on the cable | not in the picture: implied | 2 times, 1.5 to 6.2 s | CROW | middle, 27 m → middle, 21 m | none |
| Pigeon on a parapet: coos as it turns round | turns round on the parapet | 3 times, 4.4 to 9.3 s | PIGEON_COO | 27° left, 20 m → 43° left, 17 m | `src/surat/world/pigeons.tsx:27` |

## Street, upright (`street-portrait`, 12 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| City traffic beyond the block | not in the picture: implied | 0.0 to 12.0 s | CITY_FAR | all around | none |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 30° left, 10 m → 127° left, behind, 8 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 30° right, 14 m → 103° right, behind, 6 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | middle, 30 m → 10° left, 17 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 20° right, 28 m → 30° right, 15 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 113° left, behind, 8 m → 153° left, behind, 18 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 12.0 s | LEAVES | 154° right, behind, 9 m → 174° right, behind, 21 m | `src/world/Tree.tsx:146` |
| Auto-rickshaw waiting for its passenger: engine | is parked | 0.0 to 12.0 s | AUTO_IDLE | 32° left, 7 m → 145° left, behind, 9 m | `src/surat/world/worldLayout.ts:308` |
| MovingAuto: engine | drives | 0.0 to 12.0 s | AUTO_RUN | 39° left, 3 m → 8° right, 54 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 30° left, 4 m → 8° right, 54 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: axles over the speed breaker | drives | 2 times, 3.8 to 4.1 s | BUMP | middle, 20 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: engine | drives | 0.0 to 12.0 s | SCOOTER_RUN | 11° right, 55 m → 174° left, behind, 33 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 11° right, 55 m → 173° left, behind, 33 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: axles over the speed breaker | drives | 2 times, 4.8 to 5.0 s | BUMP | 13° right, 19 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: engine | drives | 0.0 to 12.0 s | SEDAN_RUN | 9° left, 47 m → 63° right, 53 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 11° left, 48 m → 62° right, 52 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: engine | drives | 0.0 to 12.0 s | SEDAN_RUN | 58° right, 60 m → 15° left, 30 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: tyres on the road | drives | 0.0 to 12.0 s | TYRE_DRY | 60° right, 64 m → 7° left, 29 m | `src/surat/world/traffic.ts:32` |
| Horns down the road | not in the picture: implied | 2 times, 2.1 to 7.9 s | HORN_FAR, HORN_AUTO | 7° right, 71 m → 180° left, behind, 23 m | none |
| NPC_WalkerWest: footsteps (shoes) | walks, or shifts its weight | 20 times, 0.4 to 11.5 s | STEP_SHOE_PAVER | 20° left, 13 m → 24° left, 11 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: footsteps (sandals) | walks, or shifts its weight | 22 times, 0.0 to 11.8 s | STEP_SANDAL_PAVER | 25° right, 26 m → 91° right, behind, 7 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: footsteps (sandals) | walks, or shifts its weight | 20 times, 0.5 to 11.5 s | STEP_SANDAL_PAVER | middle, 36 m → 16° left, 15 m | `src/humans/pose.ts:241` |
| NPC_ManFar: footsteps (shoes) | walks, or shifts its weight | 20 times, 0.2 to 11.8 s | STEP_SHOE_PAVER | 23° right, 28 m → 25° right, 25 m | `src/humans/pose.ts:241` |
| NPC_VegetableSeller: clothing | walks, or shifts its weight | 5 times, 1.4 to 10.9 s | CLOTH_SHIFT | 27° right, 19 m → 50° right, 10 m | `src/humans/pose.ts:241` |
| NPC_CartCustomer: clothing | walks, or shifts its weight | 5 times, 1.5 to 11.0 s | CLOTH_SHIFT | 26° right, 17 m → 51° right, 8 m | `src/humans/pose.ts:241` |
| NPC_Shopkeeper: clothing | walks, or shifts its weight | 5 times, 1.8 to 11.4 s | CLOTH_SHIFT | 27° right, 25 m → 42° right, 15 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: clothing | walks, or shifts its weight | 21 times, 0.1 to 11.7 s | CLOTH_SHIFT | middle, 37 m → 16° left, 15 m | `src/humans/pose.ts:241` |
| NPC_ManFar: clothing | walks, or shifts its weight | 19 times, 0.4 to 11.3 s | CLOTH_SHIFT | 23° right, 28 m → 26° right, 24 m | `src/humans/pose.ts:241` |
| NPC_ChaiSeller: clothing | walks, or shifts its weight | 5 times, 2.3 to 11.9 s | CLOTH_SHIFT | 20° left, 17 m → 52° left, 9 m | `src/humans/pose.ts:241` |
| NPC_ChaiElder: clothing | walks, or shifts its weight | 5 times, 0.2 to 9.7 s | CLOTH_SHIFT | 12° left, 19 m → 33° left, 10 m | `src/humans/pose.ts:241` |
| NPC_ChaiFriend: clothing | walks, or shifts its weight | 5 times, 1.6 to 11.1 s | CLOTH_SHIFT | 12° left, 19 m → 35° left, 10 m | `src/humans/pose.ts:241` |
| NPC_WalkerWest: clothing | walks, or shifts its weight | 21 times, 0.0 to 11.7 s | CLOTH_SHIFT | 21° left, 12 m → 24° left, 10 m | `src/humans/pose.ts:241` |
| NPC_AutoPassenger: clothing | walks, or shifts its weight | 5 times, 0.4 to 10.0 s | CLOTH_SHIFT | 40° left, 7 m → 131° left, behind, 8 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: clothing | walks, or shifts its weight | 21 times, 0.1 to 11.4 s | CLOTH_SHIFT | 25° right, 26 m → 83° right, 8 m | `src/humans/pose.ts:241` |
| Tea boiling in the pan on the stall | tea stall | 0.0 to 12.0 s | KETTLE | 15° left, 19 m → 51° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| Chai glasses on the counter | tea stall | 6 times, 1.0 to 11.5 s | GLASS_CLINK, GLASS_SET | 17° left, 18 m → 49° left, 8 m | `src/surat/world/chaiStall.tsx:40` |
| NPC_ChaiElder: glass lowered to the saucer | the glass is lowered | 2 times, 3.0 to 9.5 s | GLASS_SET | 14° left, 17 m → 31° left, 10 m | `src/humans/pose.ts:289` |
| Talk at the chai stall, no words | people talk | 0.0 to 12.0 s | MURMUR_STREET | 11° left, 20 m → 41° left, 9 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Talk at the vegetable cart, no words | people talk | 0.0 to 12.0 s | MURMUR_STREET | 24° right, 19 m → 56° right, 7 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 17° left, 22 m → 51° left, 13 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 14° left, 25 m → 38° left, 16 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 12.0 s | AC_UNIT | 49° right, 13 m → 124° right, behind, 10 m | `src/surat/world/facadeKit.tsx:79` |
| Pole transformer | stands in its yard | 0.0 to 12.0 s | LOC_HS_035 | 26° right, 36 m → 37° right, 24 m | `src/surat/world/worldLayout.ts:213` |
| Pan of the vegetable seller’s scale | vegetable cart | 2 times, 2.9 to 6.1 s | STEEL_TOUCH | 25° right, 18 m → 30° right, 14 m | `src/surat/StreetLife.tsx:132` |
| Shop awnings in the breeze | cloth moves in the breeze | 5 times, 1.4 to 9.1 s | AWNING_FLAP | 39° right, 14 m → 33° right, 18 m | `src/surat/StreetLife.tsx:32` |
| Sparrows in the neem trees | not in the picture: implied | 5 times, 0.4 to 9.7 s | SPARROW | 31° left, 10 m → 27° right, 17 m | none |
| Bulbul on a balcony | not in the picture: implied | 2 times, 3.7 to 8.6 s | BULBUL | 19° left, 17 m → 40° right, 15 m | none |
| Crow on the cable | not in the picture: implied | 2 times, 1.5 to 6.2 s | CROW | middle, 27 m → middle, 21 m | none |
| Pigeon on a parapet: coos as it turns round | turns round on the parapet | 3 times, 4.4 to 9.3 s | PIGEON_COO | 27° left, 20 m → 43° left, 17 m | `src/surat/world/pigeons.tsx:27` |

## Street in the rain (`street-rain`, 10 s)

| Object | What it does | When | Sound | Place in the picture | Code |
|---|---|---|---|---|---|
| City traffic beyond the block | not in the picture: implied | 0.0 to 10.0 s | CITY_FAR | all around | none |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 39° left, 10 m → 125° left, behind, 8 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 26° right, 13 m → 91° right, behind, 6 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 6° left, 29 m → 13° left, 18 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 16° right, 27 m → 24° right, 16 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 117° left, behind, 9 m → 155° left, behind, 18 m | `src/world/Tree.tsx:146` |
| Neem tree: leaves | sways | 0.0 to 10.0 s | LEAVES | 160° right, behind, 9 m → 171° right, behind, 20 m | `src/world/Tree.tsx:146` |
| Auto-rickshaw waiting for its passenger: engine | is parked | 0.0 to 10.0 s | AUTO_IDLE | 44° left, 7 m → 145° left, behind, 9 m | `src/surat/world/worldLayout.ts:308` |
| MovingAuto: engine | drives | 0.0 to 10.0 s | AUTO_RUN | 62° left, 3 m → middle, 44 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: tyres on the wet road | drives | 0.0 to 10.0 s | TYRE_WET | 52° left, 4 m → middle, 44 m | `src/surat/world/traffic.ts:32` |
| MovingAuto: axles over the speed breaker | drives | 2 times, 3.8 to 4.1 s | BUMP | middle, 20 m → middle, 19 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: engine | drives | 0.0 to 10.0 s | SCOOTER_RUN | 8° right, 54 m → 178° left, behind, 19 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: tyres on the wet road | drives | 0.0 to 10.0 s | TYRE_WET | 8° right, 54 m → 178° left, behind, 20 m | `src/surat/world/traffic.ts:32` |
| MovingScooter: axles over the speed breaker | drives | 2 times, 4.8 to 5.0 s | BUMP | 9° right, 18 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: engine | drives | 0.0 to 10.0 s | SEDAN_RUN | 13° left, 47 m → 51° right, 46 m | `src/surat/world/traffic.ts:32` |
| MovingSedan: tyres on the wet road | drives | 0.0 to 10.0 s | TYRE_WET | 14° left, 47 m → 50° right, 45 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: engine | drives | 0.0 to 10.0 s | SEDAN_RUN | 55° right, 59 m → middle, 28 m | `src/surat/world/traffic.ts:32` |
| MovingCoach: tyres on the wet road | drives | 0.0 to 10.0 s | TYRE_WET | 58° right, 62 m → 8° right, 28 m | `src/surat/world/traffic.ts:32` |
| Horns down the road | not in the picture: implied | 2 times, 2.1 to 7.9 s | HORN_AUTO, HORN_FAR | middle, 71 m → 178° right, behind, 25 m | none |
| NPC_WalkerWest: footsteps (shoes) | walks, or shifts its weight | 17 times, 0.4 to 9.8 s | STEP_WET | 27° left, 13 m → 33° left, 10 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: footsteps (sandals) | walks, or shifts its weight | 18 times, 0.0 to 9.6 s | STEP_WET | 21° right, 25 m → 67° right, 8 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: footsteps (sandals) | walks, or shifts its weight | 17 times, 0.5 to 9.8 s | STEP_WET | 5° left, 36 m → 18° left, 17 m | `src/humans/pose.ts:241` |
| NPC_ManFar: footsteps (shoes) | walks, or shifts its weight | 16 times, 0.2 to 9.4 s | STEP_WET | 19° right, 27 m → 22° right, 23 m | `src/humans/pose.ts:241` |
| NPC_VegetableSeller: clothing | walks, or shifts its weight | 4 times, 1.4 to 8.5 s | CLOTH_SHIFT | 23° right, 19 m → 45° right, 10 m | `src/humans/pose.ts:241` |
| NPC_CartCustomer: clothing | walks, or shifts its weight | 4 times, 1.5 to 8.6 s | CLOTH_SHIFT | 20° right, 18 m → 45° right, 8 m | `src/humans/pose.ts:241` |
| NPC_Shopkeeper: clothing | walks, or shifts its weight | 4 times, 1.8 to 9.0 s | CLOTH_SHIFT | 23° right, 25 m → 36° right, 15 m | `src/humans/pose.ts:241` |
| NPC_WalkerFar: clothing | walks, or shifts its weight | 18 times, 0.1 to 9.9 s | CLOTH_SHIFT | middle, 36 m → 18° left, 17 m | `src/humans/pose.ts:241` |
| NPC_ManFar: clothing | walks, or shifts its weight | 16 times, 0.4 to 9.5 s | CLOTH_SHIFT | 19° right, 27 m → 22° right, 23 m | `src/humans/pose.ts:241` |
| NPC_ChaiSeller: clothing | walks, or shifts its weight | 4 times, 2.3 to 9.5 s | CLOTH_SHIFT | 23° left, 18 m → 53° left, 10 m | `src/humans/pose.ts:241` |
| NPC_ChaiElder: clothing | walks, or shifts its weight | 5 times, 0.2 to 9.7 s | CLOTH_SHIFT | 17° left, 19 m → 44° left, 9 m | `src/humans/pose.ts:241` |
| NPC_ChaiFriend: clothing | walks, or shifts its weight | 4 times, 1.6 to 8.7 s | CLOTH_SHIFT | 16° left, 20 m → 39° left, 10 m | `src/humans/pose.ts:241` |
| NPC_WalkerWest: clothing | walks, or shifts its weight | 18 times, 0.0 to 9.9 s | CLOTH_SHIFT | 29° left, 12 m → 33° left, 10 m | `src/humans/pose.ts:241` |
| NPC_AutoPassenger: clothing | walks, or shifts its weight | 4 times, 0.4 to 7.6 s | CLOTH_SHIFT | 49° left, 8 m → 134° left, behind, 8 m | `src/humans/pose.ts:241` |
| NPC_WalkerEast: clothing | walks, or shifts its weight | 18 times, 0.1 to 9.7 s | CLOTH_SHIFT | 21° right, 25 m → 66° right, 8 m | `src/humans/pose.ts:241` |
| Tea boiling in the pan on the stall | tea stall | 0.0 to 10.0 s | KETTLE | 21° left, 19 m → 51° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| Chai glasses on the counter | tea stall | 4 times, 0.8 to 8.1 s | GLASS_CLINK, GLASS_SET | 20° left, 18 m → 50° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| NPC_ChaiElder: glass lowered to the saucer | the glass is lowered | 2 times, 3.0 to 9.5 s | GLASS_SET | 18° left, 17 m → 42° left, 9 m | `src/humans/pose.ts:289` |
| Talk at the chai stall, no words | people talk | 0.0 to 10.0 s | MURMUR_STREET | 17° left, 20 m → 42° left, 9 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Talk at the vegetable cart, no words | people talk | 0.0 to 10.0 s | MURMUR_STREET | 20° right, 18 m → 46° right, 8 m | `src/surat/world/SuratStreetScene.tsx:65` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 10.0 s | AC_UNIT | 22° left, 22 m → 52° left, 14 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 10.0 s | AC_UNIT | 19° left, 25 m → 40° left, 17 m | `src/surat/world/facadeKit.tsx:79` |
| Air-conditioner outdoor unit | hangs on the house front | 0.0 to 10.0 s | AC_UNIT | 46° right, 12 m → 116° right, behind, 10 m | `src/surat/world/facadeKit.tsx:79` |
| Pole transformer | stands in its yard | 0.0 to 10.0 s | LOC_HS_035 | 23° right, 35 m → 31° right, 24 m | `src/surat/world/worldLayout.ts:213` |
| Pan of the vegetable seller’s scale | vegetable cart | 2 times, 2.9 to 6.1 s | STEEL_TOUCH | 20° right, 18 m → 29° right, 11 m | `src/surat/StreetLife.tsx:132` |
| Shop awnings in the breeze | cloth moves in the breeze | 5 times, 1.4 to 9.1 s | AWNING_FLAP | 33° right, 14 m → 31° right, 16 m | `src/surat/StreetLife.tsx:32` |
| Rain on the road and pavers | falls | 0.0 to 10.0 s | RAIN_ROAD | all around | `src/surat/world/rain.tsx:43` |
| Rain on a shop awning | cloth moves in the breeze | 0.0 to 10.0 s | RAIN_ROOF | 34° right, 14 m → 88° right, 8 m | `src/surat/StreetLife.tsx:32` |
| Rain on a shop awning | cloth moves in the breeze | 0.0 to 10.0 s | RAIN_ROOF | 21° right, 27 m → 33° right, 16 m | `src/surat/StreetLife.tsx:32` |
| Rain on a shop awning | cloth moves in the breeze | 0.0 to 10.0 s | RAIN_ROOF | 10° left, 30 m → 20° left, 19 m | `src/surat/StreetLife.tsx:32` |
| Rain pattering on the tea stall tarpaulin | tea stall | 0.0 to 10.0 s | RAIN_CANVAS | 20° left, 19 m → 52° left, 9 m | `src/surat/world/chaiStall.tsx:40` |
| Rain on the vegetable cart canopy | vegetable cart | 0.0 to 10.0 s | RAIN_CANVAS | 20° right, 20 m → 40° right, 9 m | `src/surat/StreetLife.tsx:132` |
| Drops off the tarpaulin edge | drops fall off an edge | 71 times, 0.1 to 9.8 s | DROP_PAVER | 18° left, 19 m → 49° left, 8 m | `src/surat/world/rain.tsx:112` |
| Drops off the balconies | drops fall off an edge | 136 times, 0.2 to 9.9 s | DROP_PAVER | 54° right, 9 m → 80° right, 8 m | `src/surat/world/rain.tsx:112` |
| Rain on the auto-rickshaw hood | is parked | 0.0 to 10.0 s | RAIN_CANVAS | 39° left, 7 m → 141° left, behind, 8 m | `src/surat/world/worldLayout.ts:308` |
| Rain on the parked car roof | is parked | 0.0 to 10.0 s | RAIN_TIN | 12° right, 28 m → 17° right, 17 m | `src/surat/world/worldLayout.ts:308` |
| Rain on the air-conditioner casing | hangs on the house front | 0.0 to 10.0 s | RAIN_TIN | 22° left, 22 m → 52° left, 14 m | `src/surat/world/facadeKit.tsx:79` |
| Rain in the neem canopy | sways | 0.0 to 10.0 s | RAIN_LEAVES | 39° left, 10 m → 125° left, behind, 8 m | `src/world/Tree.tsx:146` |
| Rain in the neem canopy | sways | 0.0 to 10.0 s | RAIN_LEAVES | 26° right, 13 m → 91° right, behind, 6 m | `src/world/Tree.tsx:146` |
| Rain in the neem canopy | sways | 0.0 to 10.0 s | RAIN_LEAVES | 6° left, 29 m → 13° left, 18 m | `src/world/Tree.tsx:146` |
| Rain in the neem canopy | sways | 0.0 to 10.0 s | RAIN_LEAVES | 16° right, 27 m → 24° right, 16 m | `src/world/Tree.tsx:146` |
| Water running into the gutter grate | water runs into the grate | 0.0 to 10.0 s | GUTTER | 19° left, 13 m → 88° left, 5 m | `src/surat/world/road.tsx:123` |
| Water running into the gutter grate | water runs into the grate | 0.0 to 10.0 s | GUTTER | 21° right, 12 m → 100° right, behind, 4 m | `src/surat/world/road.tsx:123` |
| Water running into the gutter grate | water runs into the grate | 0.0 to 10.0 s | GUTTER | 8° left, 21 m → 22° left, 10 m | `src/surat/world/road.tsx:123` |
| Water running into the gutter grate | water runs into the grate | 0.0 to 10.0 s | GUTTER | 15° right, 21 m → 29° right, 10 m | `src/surat/world/road.tsx:123` |
| Distant thunder | not in the picture: implied | 2 times, 1.2 to 6.4 s | THUNDER | 10° left, 203 m → 35° right, 188 m | none |
| Pigeon flying over: wingbeats | nods, or flies | 41 times, 0.1 to 9.8 s | WINGBEAT | 11° right, 21 m → 158° right, behind, 6 m | `src/lifeInMotion/physicsSystems.tsx:27` |
| Pigeon flying over: wingbeats | nods, or flies | 41 times, 0.1 to 9.8 s | WINGBEAT | 8° right, 23 m → 169° right, behind, 6 m | `src/lifeInMotion/physicsSystems.tsx:27` |

## Paper transitions

Times are parts of the transition, from 0 to 1, in `BEATS` of `src/paperWorld/paperCues.ts`. The client film plays them with `transitionCues`. The film player gives each sound its level but not its `pan`, so all paper sounds come from the middle.

## Silent on purpose

| Object | Why |
|---|---|
| Hospital monitor after 10.2 s, nurse from 10.2 to 11.6 s | Held silence. Open question for the client: see [NEXT_STEPS.md](NEXT_STEPS.md) |
| Hospital trolley | It is parked. Its three sounds are in the sheet, switched off |
| Hospital entrance doors | They stand open and never move |
| Drops from the name board | They fall 10 cm onto the porch roof |
| Ambulance: rear door latch | The ambulance doors and ramp stay shut in this shot. Enable when they move and set t to the moment rearDoorsOpenPhase / rampDeployPhase changes. |
| Ambulance: rear door hinges | The ambulance doors and ramp stay shut in this shot. Enable when they move and set t to the moment rearDoorsOpenPhase / rampDeployPhase changes. |
| Ambulance: ramp unfolding | The ambulance doors and ramp stay shut in this shot. Enable when they move and set t to the moment rearDoorsOpenPhase / rampDeployPhase changes. |
| Optional story beat behind the closed doors; off until the story is approved | Waits for the story flag postSilenceCue in AUDIO/spatial_manifest.json. |
| Rain on an umbrella | No umbrella exists in the scene yet. Enable and attach to the walker when one is added. |
| Small fans in the shops, house plants, dust in the light | Too small or too far away to be heard over the street or the room |
| Pigeons on the parapets in the rain | They turn round now and then; the rain covers it |
| Titles, captions, end card, and the changes that are not paper | Graphics, not objects |
