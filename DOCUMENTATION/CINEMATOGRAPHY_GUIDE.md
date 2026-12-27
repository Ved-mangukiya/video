# Cinematography Guide — Camera Rigs & Lens Language

## Rig System (`src/lifeInMotion/cameraRigs.ts`)
- **`CinemaSplineCamera`**: Deterministic Catmull-Rom position & lookAt interpolation with quintic S-curve inertia easing (`smoothCameraEase`), gentle micro-operator breathing, and optional curvature-driven **FPV banking roll** (`bankStrength`, clamped `±0.14 rad`).
- **`CameraRig`** (`src/components/SceneEnvironment3D.tsx`): Straightforward deterministic `position.set + lookAt` rig guaranteeing Remotion's `<ThreeCanvas>` never snaps backward when `camZ <= 0`.

## Lens Focal Length Conventions (`lensMmToFovDeg`)
- `35mm`: Establishing exteriors, monsoon street, Stage 01 FPV entrance glide.
- `40–42mm`: Intimate domestic rooms, classroom, adolescent study.
- `45–50mm`: Young adult studio, compressed emotional Stage 08 old-age finale.
- Eye-level camera heights: `1.45m–1.72m` (except exterior crane approach starting at `2.6m`).

## Composition Rules
- Restrained natural framing inspired by Christopher Nolan's *Oppenheimer*.
- No extreme fisheye distortion, no Dutch tilts, no arbitrary whip-pans, no fake miniature tilt-shift depth of field.
