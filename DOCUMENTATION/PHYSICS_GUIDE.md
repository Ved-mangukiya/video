# Movement Guide

What moves in the scenes, where the code is, and what is not simulated.

## 1. The one rule

Everything is worked out from the frame number. Twenty render workers can each start at another frame and their parts still fit together. Never use `Date.now()`, `Math.random()`, or the time step of `useFrame` for movement. For a random-looking choice use `hashFloat01` in `src/surat/world/deterministicRng.ts`, which gives the same answer every time.

## 2. What moves

| What | File | How |
| --- | --- | --- |
| Walking people | `src/characters/gait.ts`, `src/humans/pose.ts` | A planted foot stays on its spot while the body passes over it. The speed given to the figure must be the speed at which the scene moves it |
| Clothes of people | `src/humans/clothSim.ts` | Real cloth simulation in overlapping windows of a few seconds, so any frame can be worked out without the ones before it |
| Curtains and washing | `src/world/Curtain.tsx` | Cloth fixed at the rod or the line, moved by wind |
| Wet ground and shiny floors | `src/world/MirrorSurface.tsx`, `src/surat/world/road.tsx` | They mirror the scene; puddles near the gutters |
| Rain, splashes, drips | `src/surat/world/rain.tsx` | Drips from the edges of roofs, also at the hospital porch after the rain |
| Trees | `src/world/Tree.tsx` | Leaves sway in the wind |
| Traffic | `src/surat/world/traffic.ts` | Repeats every 24 seconds |
| Birds | `src/lifeInMotion/physicsSystems.tsx` (`AmbientBird`), `src/surat/world/pigeons.tsx` | Sitting or flying |
| Ceiling fan | `src/lifeInMotion/physicsSystems.tsx` (`CeilingFan`) | Turns at a steady speed |
| Wall clock | `src/world/Interior.tsx` (`WallClock`) | The second hand jumps once a second |
| Heart monitor in the hospital | `src/lifeInMotion/stages/hospital/equipment.tsx` (`heartPhase`) | The line runs for the whole stage: 68 beats a minute, rising to 78 between 3.2 and 10.2 s. Its sound uses the same beats |
| Failing ceiling tube and sign letter | `src/lifeInMotion/stages/hospitalFlicker.ts` | See the [lighting guide](LIGHTING_GUIDE.md) |

## 3. Walks in a long stage

A stage can last any time, but a room is a few metres wide. A person who walks therefore stops while they are still well in the picture. Their steps follow a clock that slows down, so no foot slides:

| Who | Stops at | Then | Code |
| --- | --- | --- | --- |
| Nurse, stage 1 | 16.8 s, 1.7 m before the shut doors | waits with her chart | `nurseWalk` in `stages/hospital/layout.ts` |
| Small boy, stage 3 | 6.1 s | stands, breathes, looks about | `boyClock` in `stages/LifeStages02To08.tsx` |
| Old man, stage 8 | 7.1 s | leans on his stick, both feet down, and sways 8 mm | `oldClock` in `stages/LifeStages02To08.tsx` |

Anyone who adds a walk has to do the same. The camera check does not look for people who walk through walls.

## 4. Checks

```bash
node scripts/audit_characters.mjs    # feet, cloth and hands of every kind of person
node scripts/audit_hospital.mjs      # nobody in the hospital walks into anything
```

## 5. Limits

- No simulated liquids that pour or splash. Rain and puddles are drawn by formulas.
- Cloth does not collide with itself.
- The old man does not blink while he rests on his stick, because his whole pose follows the slowed clock.
- Finer cloth is made in Blender (Track B, `blender_pipeline/`). That side has not run on a graphics card yet.
