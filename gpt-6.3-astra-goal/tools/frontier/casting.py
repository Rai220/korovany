"""Build the NPC faces from the three original portrait sheets."""

import base64
import io
import json

import mediapipe as mp
import numpy as np
from PIL import Image
from portrait import detect, kit, mould, opt, root, vision


def casting():
    records = []
    with vision.FaceLandmarker.create_from_options(opt) as detector:
        for filename, n in [("sixteen.png", 4), ("four.png", 2), ("traders.png", 2)]:
            atlas = Image.open(kit / filename).convert("RGB")
            size = atlas.width / n
            for i in range(n * n):
                x, y = i % n * size, i // n * size
                pic = atlas.crop((round(x), round(y), round(x + size), round(y + size)))
                print("face", len(records), flush=True)
                data = mp.Image(
                    image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(pic)
                )
                p = detect(detector, data)
                vals = mould(p, 1, True)
                stream = io.BytesIO()
                pic.save(stream, format="WEBP", quality=94)
                vals["map"] = base64.b64encode(stream.getvalue()).decode()
                records.append(vals)
    out = root / "assets/wild/cast.js"
    out.write_text(
        "// Original characters. See CREDITS.md for mesh generation.\nwindow.troupe="
        + json.dumps(records, separators=(",", ":"))
        + ";\n"
    )
    print(out, len(records), len(out.read_bytes()), flush=True)


if __name__ == "__main__":
    casting()
