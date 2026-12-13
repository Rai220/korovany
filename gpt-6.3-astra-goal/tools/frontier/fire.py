"""Compile the simulated temperature field. The browser samples two slices in time."""

import base64
import json
import sys
import zlib
from pathlib import Path

import numpy as np


def main():
    frames = np.fromfile(sys.argv[1], dtype=np.uint8).reshape(64, 56, 92, 56)
    # Retain cold smoke separately as particles and spend precision on heat.
    warm = np.clip((frames.astype("f") - 46) * 0.438, 0, 91).astype("u1")
    atlas = (
        warm.reshape(8, 8, 56, 92, 56)
        .transpose(2, 0, 3, 1, 4)
        .reshape(56, 8 * 92, 8 * 56)
    )
    flicker = np.mean((frames / 255.0) ** 3, axis=(1, 2, 3))
    power = np.round(np.clip(flicker / flicker.mean(), 0.67, 1.34), 3)
    data = {
        "energy": power.tolist(),
        "volume": base64.b64encode(zlib.compress(atlas.tobytes(), 8)).decode(),
    }
    path = Path(__file__).resolve().parents[2] / "assets/wild/fire.js"
    path.write_text(
        "// Original volumetric simulation. See tools/frontier/pyro.cpp.\nwindow.fireData="
        + json.dumps(data, separators=(",", ":"))
        + ";\n"
    )
    print("Fire", path.stat().st_size)


if __name__ == "__main__":
    main()
