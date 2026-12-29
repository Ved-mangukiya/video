#!/usr/bin/env python3
"""
PROJECT: A LIFE IN MOTION — MediaPipe 21-Point Hand Landmark -> Rigify Finger Retargeter

Modes:
  1. Extract (standalone Python with `mediapipe` + `opencv-python` installed):
       python3 blender_pipeline/hand_mediapipe_retarget.py --extract video.mp4 --out hand_motion.json
  2. Apply inside Blender (`bpy`):
       blender --background scene.blend --python blender_pipeline/hand_mediapipe_retarget.py -- \
         --apply hand_motion.json --armature Arjun_Rig --side R
  3. Self-test vector angle math (pure Python stdlib, runs anywhere):
       python3 blender_pipeline/hand_mediapipe_retarget.py --self-test
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Dict, List, Optional, Tuple

try:
    import bpy  # type: ignore
except ImportError:
    bpy = None

Vec3 = Tuple[float, float, float]

# Standard MediaPipe 21-point hand chains -> Blender Rigify bone prefixes
FINGER_CHAINS: Dict[str, List[Tuple[int, int, int, str]]] = {
    "thumb":  [(0, 1, 2, "thumb.01"),  (1, 2, 3, "thumb.02"),  (2, 3, 4, "thumb.03")],
    "index":  [(0, 5, 6, "f_index.01"), (5, 6, 7, "f_index.02"), (6, 7, 8, "f_index.03")],
    "middle": [(0, 9, 10, "f_middle.01"), (9, 10, 11, "f_middle.02"), (10, 11, 12, "f_middle.03")],
    "ring":   [(0, 13, 14, "f_ring.01"), (13, 14, 15, "f_ring.02"), (14, 15, 16, "f_ring.03")],
    "pinky":  [(0, 17, 18, "f_pinky.01"), (17, 18, 19, "f_pinky.02"), (18, 19, 20, "f_pinky.03")],
}


def compute_joint_bend_rad(p_prev: Vec3, p_joint: Vec3, p_next: Vec3) -> float:
    """
    Returns anatomical flexion angle in radians (0.0 = straight, ~1.5 = deeply curled)
    between incoming bone vector (p_joint - p_prev) and outgoing vector (p_next - p_joint).
    """
    v1 = (p_joint[0] - p_prev[0], p_joint[1] - p_prev[1], p_joint[2] - p_prev[2])
    v2 = (p_next[0] - p_joint[0], p_next[1] - p_joint[1], p_next[2] - p_joint[2])
    l1 = math.sqrt(v1[0] ** 2 + v1[1] ** 2 + v1[2] ** 2)
    l2 = math.sqrt(v2[0] ** 2 + v2[1] ** 2 + v2[2] ** 2)
    if l1 < 1e-6 or l2 < 1e-6:
        return 0.0
    dot = (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (l1 * l2)
    dot = max(-1.0, min(1.0, dot))
    # Clamp strictly within comfortable human flexion range [0..95°]
    return max(0.0, min(math.radians(95.0), math.acos(dot)))


def landmarks_to_rigify_curls(landmarks_21: List[Vec3]) -> Dict[str, float]:
    """Converts 21 3D hand landmarks into a dictionary of Rigify bone X-flexion radians."""
    if len(landmarks_21) != 21:
        raise ValueError(f"Expected 21 hand landmarks, got {len(landmarks_21)}")
    curls: Dict[str, float] = {}
    for _, chain in FINGER_CHAINS.items():
        for i_prev, i_joint, i_next, bone_prefix in chain:
            curls[bone_prefix] = round(
                compute_joint_bend_rad(landmarks_21[i_prev], landmarks_21[i_joint], landmarks_21[i_next]),
                4,
            )
    return curls


def extract_from_video(video_path: str, out_json: str) -> None:
    """Runs MediaPipe Hands on a real reference video and writes per-frame Rigify curl JSON."""
    try:
        import cv2  # type: ignore
        import mediapipe as mp  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Install `mediapipe` and `opencv-python` locally to extract hand motion from video."
        ) from exc

    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames_out = []
    with mp.solutions.hands.Hands(static_image_mode=False, max_num_hands=1, min_detection_confidence=0.6) as hands:
        f_idx = 0
        while cap.isOpened():
            ok, img = cap.read()
            if not ok:
                break
            res = hands.process(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
            if res.multi_hand_landmarks:
                lms = [(lm.x, lm.y, lm.z) for lm in res.multi_hand_landmarks[0].landmark]
                frames_out.append({"frame": f_idx + 1, "bones": landmarks_to_rigify_curls(lms)})
            f_idx += 1
    cap.release()

    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump({"fps": fps, "frames": frames_out}, fh, indent=2)
    print(f"Extracted {len(frames_out)} hand frames -> {out_json}")


def apply_to_blender_rig(json_path: str, armature_name: str, side: str = "R", noise_strength: float = 0.008) -> None:
    """Maps extracted Rigify flexion JSON onto a Blender Rigify hand rig with Bezier easing."""
    if bpy is None:
        raise RuntimeError("Run inside Blender (bpy unavailable).")

    arm = bpy.data.objects.get(armature_name)
    if arm is None or arm.type != "ARMATURE":
        raise ValueError(f"Armature '{armature_name}' not found.")

    with open(json_path, "r", encoding="utf-8") as fh:
        data = json.load(fh)

    pbones = arm.pose.bones
    if not any(f"{chain[0][3]}.{side}" in pbones for chain in FINGER_CHAINS.values()):
        raise ValueError(f"'{armature_name}' has no Rigify finger bones (f_index.01.{side} ...); generate the Rigify rig first")
    # The video keeps its own frame rate; the scene plays at the project's.
    scene_fps = bpy.context.scene.render.fps / bpy.context.scene.render.fps_base
    ratio = scene_fps / float(data.get("fps") or scene_fps)
    for entry in data["frames"]:
        frame = 1 + (int(entry["frame"]) - 1) * ratio
        for prefix, angle in entry["bones"].items():
            bname = f"{prefix}.{side}"
            if bname in pbones:
                b = pbones[bname]
                b.rotation_mode = "XYZ"
                b.rotation_euler[0] = float(angle)
                b.keyframe_insert("rotation_euler", index=0, frame=frame)

    if arm.animation_data and arm.animation_data.action:
        for fc in arm.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
            if any(p in fc.data_path for p in ("f_index", "f_middle", "f_ring", "f_pinky", "thumb")):
                mod = fc.modifiers.new(type="NOISE")
                mod.strength = noise_strength
                mod.scale = 18.0


def run_self_test() -> None:
    """Validates curl angle math on a synthetic 21-point semi-curled hand."""
    lms: List[Vec3] = [(0.0, 0.0, 0.0)] * 21
    # Straight thumb
    lms[1], lms[2], lms[3], lms[4] = (0.02, 0.02, 0.0), (0.04, 0.05, 0.0), (0.06, 0.08, 0.0), (0.08, 0.11, 0.0)
    # Index curled 45° at PIP, 60° at DIP
    lms[5] = (0.02, 0.09, 0.0)
    lms[6] = (0.02, 0.14, 0.0)
    lms[7] = (0.02, 0.175, 0.035)
    lms[8] = (0.02, 0.175, 0.075)
    curls = landmarks_to_rigify_curls(lms)
    assert abs(curls["thumb.02"]) < 0.05, f"Expected straight thumb, got {curls['thumb.02']}"
    assert 0.70 < curls["f_index.02"] < 0.85, f"Expected ~45° index PIP curl, got {curls['f_index.02']}"
    assert 0.70 < curls["f_index.03"] < 0.85, f"Expected ~45° relative index DIP curl, got {curls['f_index.03']}"
    print("Self-test PASSED:", json.dumps({k: curls[k] for k in ("thumb.02", "f_index.02", "f_index.03")}))


def script_args() -> List[str]:
    """Inside Blender only what follows `--` is ours; the rest are Blender's own arguments."""
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1:]
    return [] if bpy is not None and bpy.app.binary_path else sys.argv[1:]


def main(argv: Optional[List[str]] = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--extract")
    parser.add_argument("--out")
    parser.add_argument("--apply")
    parser.add_argument("--armature", default="Arjun_Rig")
    parser.add_argument("--side", default="R")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(script_args() if argv is None else argv)

    if args.self_test:
        run_self_test()
    elif args.extract and args.out:
        extract_from_video(args.extract, args.out)
    elif args.apply:
        apply_to_blender_rig(args.apply, args.armature, args.side)
    else:
        parser.error("nothing to do: pass --self-test, --extract VIDEO --out JSON, or --apply JSON")


if __name__ == "__main__":
    main()
