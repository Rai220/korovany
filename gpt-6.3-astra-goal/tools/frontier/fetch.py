"""Populate a build cache with the public sources in sources.json.

Usage: python3 tools/frontier/fetch.py /path/to/work
Use --check to validate local copies without contacting the network.
No download is needed by the game or by the tests.
"""

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

location = Path(__file__).resolve().parent
index = json.loads((location / "sources.json").read_text())
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("work", type=Path)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()


def verify(path, entry):
    if not path.is_file() or path.stat().st_size != entry["bytes"]:
        return False
    return hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"]


def acquire(pair):
    name, entry = pair
    target = args.work / name
    if verify(target, entry):
        return True
    if args.check:
        print("Missing or changed", name, file=sys.stderr)
        return False
    target.parent.mkdir(exist_ok=True, parents=True)
    tmp = target.with_suffix(target.suffix + ".part")
    try:
        subprocess.run(
            [
                "curl",
                "--retry",
                "2",
                "--connect-timeout",
                "10",
                "--max-time",
                "220",
                "--fail",
                "--silent",
                "--show-error",
                "--location",
                entry["url"],
                "--output",
                str(tmp),
            ],
            check=True,
        )
        if not verify(tmp, entry):
            print("Source digest changed", name, file=sys.stderr)
            return False
        tmp.replace(target)
        return True
    except subprocess.CalledProcessError:
        print("Fetch failed", name, file=sys.stderr)
        return False
    finally:
        tmp.unlink(missing_ok=True)


with ThreadPoolExecutor(3) as pool:
    results = list(pool.map(acquire, index.items()))
print(sum(results), "verified files from", len(index), "records")
if not all(results):
    raise SystemExit(1)
if not args.check:
    for src in (location / "portraits").glob("*.png"):
        shutil.copyfile(src, args.work / "likeness" / src.name)
