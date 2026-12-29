# Scene Index

Which scenes exist, where their code is and what happens in them. Everything here is the Three.js preview (Track A), a stylised-realistic look, not photoreal. All lengths are at 30 frames a second.

## 1. The film itself

`Master-Portrait` (1080×1920) and `Master-Landscape` (1920×1080), in `src/compositions/MasterComposition.tsx`. The list of stages, their order and their lengths come from one config file, so the film can have any number of stages.

| Config | Stages | Length |
| --- | --- | --- |
| `config/studio.config.json` | 8 life stages: 12, 30, 30, 32, 32, 34, 34 and 36 s | 240 s, 7,200 frames |
| `config/example.client.json` | hospital 12 s, street 28 s, school 36 s, family 36 s, old age 38 s | 150 s, 4,500 frames |

In both, every stage starts on the frame where the one before it ends. `src/config/timeline.ts` works this out.

## 2. The eight life stages

A stage is chosen with `sceneType` in the config. Stage 1 is in `src/lifeInMotion/stages/Stage01Hospital.tsx` with its parts in `stages/hospital/`; stages 2 to 8 are in `src/lifeInMotion/stages/LifeStages02To08.tsx`.

| `sceneType` | Component | What is in it | When the stage is long |
| --- | --- | --- | --- |
| `life-stage-01` | `Stage01Hospital` | Night outside Tapi Memorial Hospital, ambulance with its lights on, lobby, corridor, waiting father, nurse walking away, shut ward doors | The camera walks for 12 s, then creeps on towards the doors. The nurse stops 1.7 m before the doors at 16.8 s and waits with her chart |
| `life-stage-02` | `Stage02InfancyHome` | First home: cradle with the newborn, mother, curtains, ceiling fan, clock | Nobody changes place |
| `life-stage-03` | `Stage03Childhood` | Courtyard: brick wall, washing on the line, toys, two pigeons, mother, Arjun as a small boy | The boy walks for 5.75 s, then stands |
| `life-stage-04` | `Stage04School` | Classroom: chalkboard with figures only, six desks, teacher, Arjun and two classmates, fan, clock | Nobody changes place |
| `life-stage-05` | `Stage05Adolescence` | Study room: desk with laptop and lamp, bed, bookcase, clock | Nobody changes place |
| `life-stage-06` | `Stage06YoungAdulthood` | Architect's room: table with plans, card model, laptop | Nobody changes place |
| `life-stage-07` | `Stage07FamilyLife` | Evening meal: Arjun, wife and daughter at the table, fan, clock | Nobody changes place |
| `life-stage-08` | `Stage08OldAge` | Same kind of room in the evening: armchair, clock, pigeon on the sill, Arjun with his stick | He walks for 7.1 s, then rests on his stick and sways a little |

**Hospital rule:** the scene stays tense and only suggests. No birth scene, no delivery room, no blood, no Red Cross mark.

The other values for `sceneType` are `surat-street`, `surat-wet-rain`, `wrapper-3d`, `props-showcase`, `diagnostic-2d`, `blender-plate`, `banner-interstitial` and `end-card`.

## 3. Single scenes and older films

| Composition | File in `src/compositions/` | Size | Length |
| --- | --- | --- | --- |
| `ALifeInMotion-Landscape` | `ALifeInMotion.tsx` | 1920×1080 | 70 s, all eight stages |
| `Stage01-Hospital-Landscape`, `Stage01-Hospital-Portrait` | `ALifeInMotion.tsx` | both | 12 s |
| `Stage08-OldAge-Landscape` | `ALifeInMotion.tsx` | 1920×1080 | 8 s |
| `CharacterLineup-Landscape` | `ALifeInMotion.tsx` | 1920×1080 | 4 s, Arjun at eight ages |
| `SuratStreet3D-WetRain-Landscape` | `ALifeInMotion.tsx` | 1920×1080 | 10 s |
| `SuratStreet3D-Landscape`, `SuratStreet3D-Portrait` | `SuratStreet3D.tsx` | both | 12 s |
| `PropsShowcase3D-*`, `WrapperScene3D-*`, `DiagnosticTimeline2D-*` | one file each | both | 12 s |

In the 8 s and 70 s films the boy and the old man walk to the last frame, because the sound of those films has their steps to the end (`walkOn` in the code).

## 4. Sets of still pictures for checking

Each frame is a picture of its own: `HospitalWorldQA-*` (`src/lifeInMotion/stages/hospital/HospitalQA.tsx`), `CameraPresetQA-*` (`src/compositions/CameraPresetQA.tsx`), `SuratWorldQA-*`, `VehiclesQA-*`, `CharacterQA-*`, `PaperWorldQA-*` and `FontStress-*`. `PaperTransitionDemo-Landscape` and `Test05` to `Test07` are short moving tests. All are registered in `src/Root.tsx`.

## 5. Checks

```bash
node scripts/audit_hospital.mjs
node scripts/check_camera_clips.mjs --config config/studio.config.json
```

The first looks at the 12 s hospital shot in wide format. The second looks at every frame of the films, the eight camera moves and, with `--config`, the stages of that config in both formats. Neither needs a graphics card. Neither looks at the picture itself.

More: [lighting](LIGHTING_GUIDE.md), [cameras](CINEMATOGRAPHY_GUIDE.md), [movement](PHYSICS_GUIDE.md), [what is still open](NEXT_STEPS.md).
