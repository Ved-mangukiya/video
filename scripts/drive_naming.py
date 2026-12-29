#!/usr/bin/env python3
"""Standard IST-dated (YYYY-MM-DD) naming helper for Google Drive renders.

Never writes inside the git repository. Keeps contiguous `frame_%04d.(png|exr)`
sequences untouched inside date-named folders so ffmpeg & checkpoint resume keep
working cleanly, while giving every delivered photo, GLB, blend, and MP4 a
clean, sortable name:

  Vehicles:  <vehicle>_<view>_<locale>_<mode>_<YYYY-MM-DD>.png
  Hospital:  hospital_<view>_<locale>_<mode>_<YYYY-MM-DD>.png
  Office:    office_<view>_<locale>_<mode>_<YYYY-MM-DD>.png
  Videos:    <scene>_<locale>_<orientation>_<mode>_<YYYY-MM-DD>.mp4
  Exports:   <MK_DRIVE_ROOT>/exports_dated/<YYYY-MM-DD>/ (+ MANIFEST_<YYYY-MM-DD>.md)

CLI:
  python3 scripts/drive_naming.py --print-date
  python3 scripts/drive_naming.py --organize /content/drive/MyDrive/MK_Advisor_3D
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import shutil
import sys
from typing import Optional

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
_SAFE_RE = re.compile(r"[^a-z0-9]+")
_VEH_RE = re.compile(
    r"^(?P<vehicle>[a-z_]+)_(?P<idx>\d+)_(?P<view>[a-z0-9_]+?)(?:_(?P<wet>wet))?_(?P<mode>draft|hero)(?:_(?P<rest>[a-z0-9_-]+))?\.png$",
    re.IGNORECASE,
)
_SET_RE = re.compile(
    r"^(?P<scene>hosp|office)_(?P<view>[a-z0-9_]+?)_(?P<mode>draft|qa_strip|hero_approved|hero)_(?P<locale>en|hi|gu)(?:_(?P<date>\d{4}-\d{2}-\d{2}))?\.png$",
    re.IGNORECASE,
)
_MP4_RE = re.compile(r"^(?P<stem>.+)\.mp4$", re.IGNORECASE)
_DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")


def ist_date() -> str:
    return datetime.datetime.now(IST).strftime("%Y-%m-%d")


def slug(value: str) -> str:
    return _SAFE_RE.sub("_", value.strip().lower()).strip("_")


def _repo_root() -> str:
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _inside_repo(path: str) -> bool:
    repo = os.path.realpath(_repo_root())
    target = os.path.realpath(path)
    try:
        return os.path.commonpath([repo, target]) == repo
    except ValueError:
        return False


def build_media_name(
    scene: str,
    locale: str,
    orientation_or_view: str,
    mode: str,
    ext: str,
    date_str: Optional[str] = None,
) -> str:
    d = date_str or ist_date()
    if not _DATE_RE.fullmatch(d):
        raise ValueError(f"Expected YYYY-MM-DD date, got {d!r}")
    parts = [slug(scene), slug(orientation_or_view), slug(locale), slug(mode), d]
    clean_ext = ext.lstrip(".").lower()
    return "_".join(p for p in parts if p) + "." + clean_ext


def _dated_vehicle_name(filename: str, fallback_locale: str, date_str: str) -> Optional[str]:
    m = _VEH_RE.match(filename)
    if not m:
        return None
    view = m.group("view") + ("_wet" if m.group("wet") else "")
    rest = m.group("rest") or ""
    date_m = _DATE_RE.search(rest)
    d = date_m.group(0) if date_m else date_str
    locale = fallback_locale
    if rest:
        toks = [t for t in rest.split("_") if t and not _DATE_RE.fullmatch(t)]
        if toks and toks[0].lower() in ("en", "hi", "gu"):
            locale = toks[0].lower()
    return build_media_name(m.group("vehicle"), locale, view, m.group("mode"), "png", d)


def _dated_set_name(filename: str, date_str: str) -> Optional[str]:
    m = _SET_RE.match(filename)
    if not m:
        return None
    d = m.group("date") or date_str
    return build_media_name("hospital" if m.group("scene").lower() == "hosp" else "office", m.group("locale"), m.group("view"), m.group("mode"), "png", d)


def organize_drive(drive_root: str, date_str: str, locale: str = "hi", dry_run: bool = False) -> dict:
    if _inside_repo(drive_root):
        raise SystemExit(f"Refusing to organize inside git repository: {drive_root}")
    if not os.path.isdir(drive_root):
        raise SystemExit(f"Drive root not found: {drive_root}")

    out_root = os.path.join(drive_root, "exports_dated", date_str)
    photos_dir = os.path.join(out_root, "photos")
    videos_dir = os.path.join(out_root, "videos")
    assets_dir = os.path.join(out_root, "assets_3d")

    entries: list[dict] = []
    taken: set[str] = set()

    def _collect(src: str, dst_dir: str, dst_name: str, kind: str) -> None:
        stem, ext = os.path.splitext(dst_name)
        n = 2
        while os.path.join(dst_dir, dst_name) in taken:     # two pictures with one name: number them, or the second would replace the first
            dst_name = f"{stem}_{n}{ext}"
            n += 1
        dst = os.path.join(dst_dir, dst_name)
        taken.add(dst)
        size_mb = round(os.path.getsize(src) / 1e6, 3)
        if not dry_run:
            os.makedirs(dst_dir, exist_ok=True)
            shutil.copy2(src, dst)
        entries.append({
            "kind": kind,
            "name": dst_name,
            "relative_export": os.path.relpath(dst, drive_root),
            "source": os.path.relpath(src, drive_root),
            "size_mb": size_mb,
            "date": date_str,
        })

    # 1. Vehicle QA photos
    veh_qa = os.path.join(drive_root, "qa", "vehicles")
    if os.path.isdir(veh_qa):
        for root, _, names in os.walk(veh_qa):
            for n in sorted(names):
                if n.lower().endswith(".png"):
                    new_name = _dated_vehicle_name(n, locale, date_str) or f"{slug(os.path.splitext(n)[0])}_{date_str}.png"
                    _collect(os.path.join(root, n), photos_dir, new_name, "photo_vehicle")

    # 2. Hospital and records office QA photos
    for scene in ("hospital", "office"):
        folder = os.path.join(drive_root, "qa", scene)
        if not os.path.isdir(folder):
            continue
        for n in sorted(os.listdir(folder)):
            if n.lower().endswith(".png"):
                new_name = _dated_set_name(n, date_str) or f"{scene}_{slug(os.path.splitext(n)[0])}_{date_str}.png"
                _collect(os.path.join(folder, n), photos_dir, new_name, f"photo_{scene}")

    # 3. Master MP4 videos
    mp4_dir = os.path.join(drive_root, "renders", "masters_mp4")
    if os.path.isdir(mp4_dir):
        for n in sorted(os.listdir(mp4_dir)):
            m = _MP4_RE.match(n)
            if not m:
                continue
            stem = m.group("stem")
            new_name = n if _DATE_RE.search(stem) else f"{slug(stem)}_{date_str}.mp4"
            _collect(os.path.join(mp4_dir, n), videos_dir, new_name, "video_mp4")

    # 4. 3D assets (.glb & .blend)
    for sub in ("assets/vehicles", "assets/hospital", "assets/office"):
        folder = os.path.join(drive_root, sub)
        if not os.path.isdir(folder):
            continue
        for n in sorted(os.listdir(folder)):
            stem, ext = os.path.splitext(n)
            if ext.lower() not in (".glb", ".blend"):
                continue
            new_name = n if _DATE_RE.search(stem) else f"{slug(stem)}_{date_str}{ext.lower()}"
            _collect(os.path.join(folder, n), assets_dir, new_name, "asset_3d")

    entries.sort(key=lambda e: (e["kind"], e["name"]))
    summary = {
        "date_ist": date_str,
        "drive_root": drive_root,
        "export_dir": out_root,
        "total_files": len(entries),
        "total_mb": round(sum(e["size_mb"] for e in entries), 2),
        "entries": entries,
    }

    if not dry_run:
        os.makedirs(out_root, exist_ok=True)
        json_path = os.path.join(out_root, f"MANIFEST_{date_str}.json")
        with open(json_path, "w", encoding="utf-8") as fh:
            json.dump(summary, fh, indent=2, ensure_ascii=False)
        md_lines = [
            f"# Drive Render Index — {date_str} (IST)",
            "",
            f"- **Total files:** {summary['total_files']}",
            f"- **Total size:** {summary['total_mb']:.2f} MB",
            "",
            "| Type | Dated Filename | Size (MB) | Original Source |",
            "| --- | --- | ---: | --- |",
        ]
        for e in entries:
            md_lines.append(f"| `{e['kind']}` | `{e['name']}` | {e['size_mb']:.2f} | `{e['source']}` |")
        md_path = os.path.join(out_root, f"MANIFEST_{date_str}.md")
        with open(md_path, "w", encoding="utf-8") as fh:
            fh.write("\n".join(md_lines) + "\n")

    return summary


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--print-date", action="store_true", help="Print today's IST date (YYYY-MM-DD)")
    ap.add_argument("--organize", help="MK_DRIVE_ROOT directory to index into exports_dated/<YYYY-MM-DD>/")
    ap.add_argument("--date", default="", help="Override YYYY-MM-DD date (defaults to today IST)")
    ap.add_argument("--locale", default="hi", choices=("hi", "gu", "en"), help="Fallback locale for untagged vehicle PNGs")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)

    date_str = args.date or ist_date()
    if not _DATE_RE.fullmatch(date_str):
        ap.error(f"--date must be YYYY-MM-DD, got {date_str!r}")
    if args.print_date:
        print(date_str)
    if args.organize:
        res = organize_drive(args.organize, date_str, locale=args.locale, dry_run=args.dry_run)
        print(f"[naming] {res['total_files']} files ({res['total_mb']:.2f} MB) -> {res['export_dir']}")
    if not args.print_date and not args.organize:
        ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
