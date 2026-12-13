#!/usr/bin/env python3
"""Compile local field recordings listed in CREDITS.md into a file:// sound bank.

For Freesound use the public HQ MP3 named with its numeric sound ID. For
Thimras use the two park_ambience_{birds,river}.wav files. Only the opening
seconds are decoded, irrespective of the duration of the source file.
"""

import argparse
import base64
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

HZ = 48000
# Filename, in point, seconds used, loop crossfade, high-pass, low-pass, channels
cues = {
    "moo1": ("233130.mp3", 0.594, 2.319, 0, 61, 9840, 1),
    "moo2": ("233129.mp3", 0.0, 1.908, 0, 62, 10200, 1),
    "moo3": ("233128.mp3", 0.064, 1.847, 0, 56, 9980, 1),
    "herd": ("391026.mp3", 0.21, 4.17, 0, 57, 11200, 1),
    "calf": ("391026.mp3", 5.61, 3.26, 0, 62, 11800, 1),
    "bells": ("320677.mp3", 1.13, 11.72, 0.87, 126, 10540, 2),
    "morning": ("park_ambience_birds.wav", 0.56, 23.44, 2.14, 319, 11800, 2),
    "river": ("park_ambience_river.wav", 1.49, 13.25, 2.24, 83, 10973, 2),
    "night": ("522298.mp3", 1.01, 13.49, 1.14, 510, 11500, 1),
    "fire": ("852107.mp3", 0.16, 8, 0.86, 69, 10000, 1),
    "rain": ("536843.mp3", 0.74, 16.461, 1.11, 96, 12200, 2),
}


def prep(src, work, options):
    name, start, dur, fade, hp, lp, ch = options
    data = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-nostdin",
            "-i",
            str(src / name),
            "-ss",
            str(start),
            "-t",
            str(dur),
            "-ac",
            str(ch),
            "-ar",
            str(HZ),
            "-f",
            "f32le",
            "pipe:1",
        ]
    )
    x = np.frombuffer(data, "<f4").reshape((-1, ch)).astype("float64")
    if len(x) < int(HZ * (dur - 0.04)):
        raise ValueError(f"Too short {name}")
    x = signal.sosfilt(signal.butter(2, [hp, lp], btype="bandpass", fs=HZ, output="sos"), x, axis=0)
    if fade > 0:
        # Equal-power overlap in the ambient sound only. Give the decoder a
        # cyclic lead and tail so gapless playback works even without Xing.
        n = int(fade * HZ)
        a = np.linspace(0, np.pi / 2, n)[:, None]
        x = np.concatenate([x[-n:] * np.cos(a) + x[:n] * np.sin(a), x[n:-n]])
    else:
        n = int(0.082 * HZ)
        x[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None] ** 2
        x[-n * 2 :] *= np.cos(np.linspace(0, np.pi / 2, n * 2))[:, None] ** 2
    x *= 10 ** ((-20 - pyln.Meter(HZ).integrated_loudness(x)) / 20)
    x = np.tanh(1.29 * x) * 0.83
    seconds = len(x) / HZ
    if fade:
        pad = int(0.171 * HZ)
        x = np.concatenate([x[-pad:], x, x[:pad]])
    path = work / "take.mp3"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ar",
            str(HZ),
            "-ac",
            str(ch),
            "-i",
            "pipe:0",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "144k" if ch == 2 else "104k",
            "-map_metadata",
            "-1",
            str(path),
        ],
        input=x.astype("<f4").tobytes(),
        check=True,
    )
    decoded, sr = sf.read(path)
    if len(decoded) < 0.95 * len(x) or sr != HZ:
        raise ValueError(name)
    return [round(seconds, 5) if fade else 0, base64.b64encode(path.read_bytes()).decode("ascii")]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path)
    root = parser.parse_args().sources
    with TemporaryDirectory() as work:
        fields = {id: prep(root, Path(work), args) for id, args in cues.items()}
    js = (
        "// See CREDITS.md for field recording sources.\nwindow.fieldAudio="
        + json.dumps(fields, separators=(",", ":"))
        + ";\n"
    )
    (Path(__file__).resolve().parent.parent / "assets" / "field.js").write_text(js)
    print("Compiled", len(fields), "recordings in", len(js), "bytes")
