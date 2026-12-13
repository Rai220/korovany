"""Fetch the public-domain VSCO 2 CE source samples needed by the scorer.

All WAVs are build inputs only. Compare their git blob IDs against the pinned
tree, before the composer sees the audio.
"""

import argparse
import hashlib
import json
import os
import subprocess
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

commit = "440300901dfe9275fd84e0b7763af1f8443ae62e"
repo = "sgossner/VSCO-2-CE"
base = Path(os.environ.get("VALLEY_AUDIO", "orchestra"))
check_only = False


def run(url, path):
    if check_only:
        return False
    return (
        subprocess.run(
            [
                "curl",
                "-sSfL",
                "--connect-timeout",
                "7",
                "--max-time",
                "93",
                "--retry",
                "1",
                url,
                "-o",
                str(path),
            ],
            check=False,
            stderr=subprocess.PIPE,
        ).returncode
        == 0
    )


def select():
    base.mkdir(parents=True, exist_ok=True)
    index = base / "tree.json"
    if not index.exists() and not run(
        f"https://api.github.com/repos/{repo}/git/trees/{commit}?recursive=1", index
    ):
        raise RuntimeError("Cannot fetch VSCO catalogue")
    d = json.loads(index.read_text())
    assert d["sha"] == commit
    blobs = {item["path"]: item for item in d["tree"] if item["path"].endswith(".wav")}
    source = {}

    def part(key, folder, notes, dynamic=1):
        for note in notes.split():
            names = [
                p for p in blobs if p.startswith(folder + "/") and "_" + note + "_" in p
            ]
            if not names:
                raise KeyError((key, folder, note))
            tone = "_v" + str(dynamic) + "_" if isinstance(dynamic, int) else dynamic
            source[key + "-" + note] = next((q for q in names if tone in q), names[0])

    part("bass", "Strings/Solo Contrabass/SusNV", "G0 C1 E1 A1")
    part("bassShort", "Strings/Solo Contrabass/Spic", "G0 C1 E1 A1", 2)
    part("cello", "Strings/Cello Section/susvib", "C1 G1 B1 D2 F2 A2 C3 E3")
    part("short", "Strings/Cello Section/spic", "C1 G1 B1 D2 F2 A2 C3 E3", 2)
    part("trem", "Strings/Cello Section/trem", "G1 D2 A2")
    part("viola", "Strings/Viola Section/susvib", "D2 G2 B2 D3 F3 A3")
    part("violin", "Strings/Violin Section/susVib", "A2 D3 A3 C4 E4 G4")
    part("bows", "Strings/Violin Section/Spic", "A2 D3 A3 C4 E4", 2)
    part("solo", "Strings/Solo Violin/Arco Vib", "G3 C4 E4 A4 C5 E5", "_p.")
    part("flute", "Woodwinds/Flute/susvib", "C3 E3 A3 C4 E4")
    part("reed", "Woodwinds/Oboe/Vib", "D3 F3 A#3 D4")
    part("harp", "Strings/Harp", "A2 D2 F2 C3 G3 B3 D4 F4")
    part("horn", "Brass/F Horn/sus", "C1 G1 A#1 D2 F2 A2 C3", 2)
    part("brass", "Brass/F Horn/stac", "C1 G1 A#1 D2 F2 A2 C3", 3)
    part("tuba", "Brass/Tuba/sus", "A#0 D#1 A#1", 2)
    for k, name in [
        ("impact", "BDrumNewhit_v7_rr1"),
        ("bassDrum", "BDrumNewhit_v4_rr2"),
        ("tom", "LogDrumLo_MedM_v2_rr1"),
        ("frame", "Timpani/Timpani1_Hit_v3_rr1"),
        ("roll", "Timpani/Rolls/Timpani1_Roll_v3"),
        ("drum", "Snare2-HitNS_v3_rr1"),
        ("swell", "susCymb1-cresc-Median"),
        ("gong", "gongHit_f."),
        ("resonance", "susCymb1-hit_f_rr1"),
        ("bell", "Cowbell1_Hit_v2_rr1"),
        ("herd", "Cowbell1_Hit_v3_rr2"),
        ("anvil", "Anvil_Hit1_v2"),
        ("bowed", "susCymb1-bow-2"),
    ]:
        source[k] = next(p for p in blobs if p.startswith("Percussion/" + name))
    manifest = {a: [b, blobs[b]["sha"], blobs[b]["size"]] for a, b in source.items()}
    return manifest


def pull(entry):
    key, (name, oid, size) = entry
    path = base / (key + ".wav")

    def check(p):
        return (
            p.is_file()
            and p.stat().st_size == size
            and hashlib.sha1(f"blob {size}\0".encode() + p.read_bytes()).hexdigest()
            == oid
        )

    if check(path):
        return True
    if check_only:
        print("MISSING OR CHANGED", key, name, flush=True)
        return False
    temp = path.with_suffix(".part")
    for branch in [commit, "master"]:
        url = (
            f"https://raw.githubusercontent.com/{repo}/{branch}/"
            + urllib.parse.quote(name)
        )
        if run(url, temp) and check(temp):
            temp.replace(path)
            print(key, size, flush=True)
            return True
    print("FAILED", key, name, flush=True)
    return False


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check", action="store_true", help="Only verify locally cached samples"
    )
    check_only = parser.parse_args().check
    manifest = select()
    if not check_only:
        (base / "samples.json").write_text(json.dumps(manifest, indent=2))
    elif (
        not (base / "samples.json").exists()
        or json.loads((base / "samples.json").read_text()) != manifest
    ):
        raise SystemExit("Missing or changed samples.json")
    with ThreadPoolExecutor(5) as executor:
        status = list(executor.map(pull, manifest.items()))
    print("Verified", sum(status), "/", len(status))
    if not all(status):
        raise SystemExit(1)
