"""Print a coarse ASCII view of a frame plus colour stats, so composition can be checked without opening it.

Usage: python tools/imgmap.py image.png [cols]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAMP = " .:-=+*#%@"


def main() -> None:
    path = Path(sys.argv[1])
    cols = int(sys.argv[2]) if len(sys.argv) > 2 else 44
    im = Image.open(path).convert("RGB")
    w, h = im.size
    rows = max(8, int(cols * h / w * 0.5))
    small = im.resize((cols, rows), Image.LANCZOS)
    a = np.asarray(small).astype(float)
    lum = 0.2126 * a[:, :, 0] + 0.7152 * a[:, :, 1] + 0.0722 * a[:, :, 2]
    lo, hi = np.percentile(lum, 2), np.percentile(lum, 98)
    span = max(1.0, hi - lo)
    print(f"{path.name} {w}x{h}  mean RGB {a[:,:,0].mean():.0f}/{a[:,:,1].mean():.0f}/{a[:,:,2].mean():.0f}  "
          f"lum p2/p50/p98 {lo:.0f}/{np.median(lum):.0f}/{hi:.0f}")
    for r in range(rows):
        line = ""
        for c in range(cols):
            v = (lum[r, c] - lo) / span
            line += RAMP[min(len(RAMP) - 1, max(0, int(v * (len(RAMP) - 1) + 0.5)))]
        print(line)
    # dominant hues in quadrants
    names = ["TL", "TR", "BL", "BR"]
    for i, (ys, xs) in enumerate([(slice(0, rows // 2), slice(0, cols // 2)), (slice(0, rows // 2), slice(cols // 2, cols)),
                                  (slice(rows // 2, rows), slice(0, cols // 2)), (slice(rows // 2, rows), slice(cols // 2, cols))]):
        q = a[ys, xs].reshape(-1, 3).mean(axis=0)
        print(f"  {names[i]} RGB {q[0]:3.0f}/{q[1]:3.0f}/{q[2]:3.0f}")


if __name__ == "__main__":
    main()
