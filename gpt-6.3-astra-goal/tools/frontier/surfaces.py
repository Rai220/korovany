"""Bundle unmodified Poly Haven surfaces and sky captures as WebP for file://."""

import base64
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

lib = Path(os.getenv("VALLEY_LIBRARY", "source"))
root = Path(__file__).resolve().parents[2]


def encode(spec):
    name, n, quality = spec
    f = lib / name
    out = (lib.parent / "build-cache") / (name + str(n) + "q" + str(quality) + ".webp")
    out.parent.mkdir(parents=True, exist_ok=True)
    if not out.exists():
        subprocess.run(
            [
                "magick",
                str(f),
                "-limit",
                "thread",
                "2",
                "-resize",
                str(n) + "x" + str(n) + ">",
                "-strip",
                "-quality",
                str(quality),
                str(out),
            ],
            check=True,
        )
    return base64.b64encode(out.read_bytes()).decode()


def group(name, jobs):
    with ThreadPoolExecutor(3) as pool:
        values = list(pool.map(encode, jobs))
    output = {
        j[0].split("-")[0] + "." + j[0].split("-")[1].split(".")[0]: v
        for j, v in zip(jobs, values)
    }
    script = (
        "// Poly Haven, CC0. Local WebP texture data.\nwindow."
        + name
        + "="
        + json.dumps(output, separators=(",", ":"))
        + ";\n"
    )
    print(name, len(jobs), len(script) // 1024, "KiB", flush=True)
    (root / "assets" / "wild" / (name + ".js")).write_text(script)


def all_images():
    keys = [
        "medieval_wood",
        "old_stone_wall",
        "roof_slates_02",
        "grass_ground",
        "rock_face_04",
        "slate_floor_03",
        "brown_mud_rocks_01",
        "pine_bark",
        "brown_leather",
        "mossy_rock",
        "grass_path_3",
        "forest_ground_04",
        "dark_rock_02",
        "rusty_metal_03",
        "mossy_stone_wall",
        "brown_mud_dry",
        "metal_plate_02",
        "poly_wool_herringbone",
        "rough_linen",
        "fabric_leather_01",
    ]
    group(
        "strata",
        [(k + "-Diffuse.jpg", 640, 87) for k in keys]
        + [(k + "-nor_gl.jpg", 512, 83) for k in keys],
    )
    group(
        "clouds",
        [
            (k + "_puresky-sky.jpg", n, 91)
            for k, n in [
                ("kloofendal_48d_partly_cloudy", 3584),
                ("wasteland_clouds", 3072),
                ("kloofendal_overcast", 2560),
                ("qwantani_moonrise", 2560),
            ]
        ],
    )
    leaves = []
    for k in [
        "fir_tree_01",
        "tree_small_02",
        "grass_medium_01",
        "grass_bermuda_01",
        "fern_02",
    ]:
        suffixes = (
            ["twig_diff.jpg", "twig_alpha.png"]
            if k.endswith("_01") and k.startswith("fir")
            else ["leaves_diff.jpg", "leaves_alpha.png"]
            if k == "tree_small_02"
            else ["Diffuse.jpg", "Alpha.png"]
        )
        leaves += [
            (k + "-" + s, 1024 if k == "fir_tree_01" else 736, 91 if "jpg" in s else 88)
            for s in suffixes
        ]
    group("needlework", leaves)
    fabric = base64.b64encode((root / "assets/loom.webp").read_bytes()).decode()
    (root / "assets/wild/loom.js").write_text("window.faceLoom='" + fabric + "';\n")


if __name__ == "__main__":
    all_images()
