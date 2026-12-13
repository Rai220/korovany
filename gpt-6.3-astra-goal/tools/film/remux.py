"""Trim calibration swatches outside the actual gameplay. Align the page's
output to its own AudioContext samples. No edit or time warp within the take."""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

src = Path(sys.argv[1])


def run(*args):
    return subprocess.check_output(
        [
            "ffmpeg",
            "-nostdin",
            "-y",
            "-v",
            "error",
            "-threads",
            "2",
            "-filter_threads",
            "2",
            *map(str, args),
        ]
    )


video = src / "gameplay-video.webm"
audio = src / "gameplay-audio.webm"
timing = json.loads((src / "sync.json").read_bytes())
pixels = run(
    "-i",
    video,
    "-vf",
    "crop=16:16:6:6,scale=2:2,format=rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
)
pix = np.frombuffer(pixels, dtype=np.uint8).reshape((-1, 2, 2, 3)).mean(axis=(1, 2))
marker = (pix[:, 0] > 201) & (pix[:, 1] < 70) & (pix[:, 2] > 201)
cuts = np.flatnonzero(np.diff(marker)) + 1
start, stop = cuts[-2:]
at, until = [v[1] for v in timing["marks"]]
duration = (stop - start) / 25
print(
    "Camera frames",
    start,
    "through",
    stop - 1,
    round(duration, 3),
    "seconds, difference vs sound:",
    round(duration - until + at, 3),
)
assert not np.any(marker[start:stop]) and abs(duration - until + at) < 0.132
assert timing["voices"][0][2] >= at + 0.012, "capture missed the voice lead-in"
assert timing["voices"][-1][2] + timing["voices"][-1][3] <= at + duration - 0.14
for v in timing["voices"]:
    print(v[0], round(v[2] - at, 3), v[3])
run(
    "-ss",
    start / 25,
    "-i",
    video,
    "-ss",
    round(at, 6),
    "-i",
    audio,
    "-t",
    round(duration, 3),
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-threads",
    3,
    "-crf",
    "21",
    "-maxrate",
    "5900k",
    "-bufsize",
    "7400k",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-af",
    f"afade=t=out:st={duration - 0.32}:d=0.31",
    "-metadata",
    "title=Корованы · Первый угон",
    "-movflags",
    "+faststart",
    src / "ride.mp4",
)
