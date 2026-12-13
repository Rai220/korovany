"""Compile the 16 world packs and the orchestral bank from local inputs.
Run fetch.py and samples.py first. No downloads in this command.
The default mode verifies a fresh build and never rewrites the runtime.
"""

import argparse
import filecmp
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parents[1]


def assemble(work, publish):
    env = os.environ.copy()
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    env["VALLEY_AUDIO"] = str(work / "orchestra")

    def step(*args, **kwargs):
        subprocess.run(args, env=env, check=True, **kwargs)

    step(sys.executable, here / "fetch.py", work, "--check")
    step(sys.executable, here / "samples.py", "--check")
    with tempfile.TemporaryDirectory(prefix="korovany-rebuild-", dir=work) as path:
        dest = Path(path)
        src = dest / "tools" / "frontier"
        src.mkdir(parents=True)
        for pattern in ["*.py", "*.cpp", "packs.json"]:
            for item in here.glob(pattern):
                shutil.copyfile(item, src / item.name)
        shutil.copyfile(here.parent / "music.py", src.parent / "music.py")
        (dest / "assets/wild").mkdir(parents=True)
        shutil.copyfile(root / "assets/loom.webp", dest / "assets/loom.webp")
        face = dest / "likeness"
        face.mkdir()
        for name in ["canonical_face_model.obj", "face_landmarker.task"]:
            shutil.copyfile(work / "likeness" / name, face / name)
        for image in (here / "portraits").glob("*.png"):
            shutil.copyfile(image, face / image.name)
        # The mesh and texture caches are derived from the parent of library.
        # Start clean even if this author has other builds in the work folder.
        library = dest / "library"
        library.symlink_to(work / "library", target_is_directory=True)
        env.update(VALLEY_FACE=str(face), VALLEY_LIBRARY=str(library))
        for key in ["portrait", "casting", "surfaces", "rapids", "ridges"]:
            step(sys.executable, src / (key + ".py"))
        step(
            sys.executable,
            src / "foundry.py",
            "animals",
            "folk",
            "places",
            "crags",
            "hall",
        )
        step(sys.executable, src / "joints.py")
        compiler = os.environ.get(
            "CXX", "clang++" if platform.system() == "Darwin" else "c++"
        )
        options = ["-O3", "-ffast-math", "-std=c++17"]
        if platform.system() == "Darwin":
            options.append("-fblocks")
        step(compiler, *options, src / "pyro.cpp", "-o", dest / "plume")
        with (dest / "plume.r8").open("wb") as volume:
            step(dest / "plume", stdout=volume)
        step(sys.executable, src / "fire.py", dest / "plume.r8")
        step(sys.executable, src / "timbres.py")
        step(sys.executable, src.parent / "music.py")
        expected = sorted((root / "assets/wild").glob("*.js")) + [
            root / "assets/music.js"
        ]
        built = sorted((dest / "assets/wild").glob("*.js")) + [dest / "assets/music.js"]
        if len(built) != 17 or [f.name for f in expected] != [f.name for f in built]:
            raise RuntimeError("Unexpected set of runtime files")
        changes = []
        for old, new in zip(expected, built):
            rel = old.relative_to(root)
            same = filecmp.cmp(new, old, shallow=False)
            print(
                "IDENTICAL" if same else "DIFF",
                rel,
                hashlib.sha256(new.read_bytes()).hexdigest(),
            )
            if not same:
                changes.append((old, new))
        if publish:
            for old, new in changes:
                shutil.copyfile(new, old)
            print("Replaced", len(changes), "packs")
        elif changes:
            raise SystemExit(f"{len(changes)} differing packs. Runtime left alone.")
        else:
            print("Verified", len(built), "of", len(expected), "packs, byte for byte.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path, help="Prepared build cache")
    parser.add_argument(
        "--write", action="store_true", help="Install compiled packs in this checkout"
    )
    args = parser.parse_args()
    assemble(args.work.resolve(), args.write)
