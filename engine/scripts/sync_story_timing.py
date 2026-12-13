"""Retarget a story's spoken-word frame markers after a new narration take.

Shot boundaries and hand-set camera keys stay untouched. Only entries in the
`export const F = {...}` block move. Each marker keeps its original offset from
the nearest word in the reference take, so intentional leads/lags survive.

    python engine/scripts/sync_story_timing.py story.ts old-words.json new-words.json
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("story", type=Path)
    ap.add_argument("old_words", type=Path)
    ap.add_argument("new_words", type=Path)
    ap.add_argument("--fps", type=int, default=30)
    args = ap.parse_args()

    old = json.loads(args.old_words.read_text(encoding="utf-8"))
    new = json.loads(args.new_words.read_text(encoding="utf-8"))
    if len(old) != len(new):
        raise SystemExit(f"word counts differ: {len(old)} reference, {len(new)} new")
    mismatches = [(i, a["w"], b["w"]) for i, (a, b) in enumerate(zip(old, new))
                  if a["w"].casefold() != b["w"].casefold()]
    if mismatches:
        raise SystemExit(f"word sequences differ, first: {mismatches[0]}")

    text = args.story.read_text(encoding="utf-8")
    match = re.search(r"export const F = \{(.*?)\n\};", text, re.S)
    if not match:
        raise SystemExit("no exported F block found")
    changes = []

    def replace(m: re.Match) -> str:
        key, frame_text = m.group(1), m.group(2)
        frame = int(frame_text)
        t = frame / args.fps
        i = min(range(len(old)), key=lambda j: abs(old[j]["s"] - t))
        offset = t - old[i]["s"]
        new_frame = max(0, round((new[i]["s"] + offset) * args.fps))
        changes.append((key, frame, new_frame))
        return f"{key}: {new_frame}"

    block = re.sub(r"(\w+): (\d+)", replace, match.group(1))
    updated = text[:match.start(1)] + block + text[match.end(1):]
    args.story.write_text(updated, encoding="utf-8")
    moved = [c for c in changes if c[1] != c[2]]
    largest = max(changes, key=lambda c: abs(c[1] - c[2])) if changes else ("none", 0, 0)
    print(f"{len(moved)} of {len(changes)} markers moved; largest {largest}")


if __name__ == "__main__":
    main()
