"""Validate final media, using the playable game's own MP3s as an audio reference."""

import argparse
import base64
import io
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

root = Path(__file__).resolve().parents[2]
rate = 48000
cues = (root / "src/reels.js").read_text().split("function theatre", 1)[0]


def sheet(name):
    schedule = cues.split("const " + name, 1)[1].split(";", 1)[0]
    return {
        k: float(v)
        for v, k in re.findall(r"\[([0-9.]+),\s*'([a-zA-Z0-9]+)'\]", schedule)
    }


times = sheet("filmCues")
hunt = sheet("huntCues")
valley = sheet("valleyCues")
manifest = json.loads((root / "tools/dubbing.json").read_text())
bank = json.loads(
    (root / "assets/voices.js")
    .read_text()
    .split("window.lines=", 1)[1]
    .strip()
    .rstrip(";")
)


def samples(name):
    return sf.read(io.BytesIO(base64.b64decode(bank[name][3])))


def check_bank(again):
    assert len(manifest["cast"]) == 21 and len(bank) == 129
    assert set(bank) == set(manifest["lines"])
    lengths = []
    levels = []
    peaks = []
    for code, (person, caption, duration, encoded) in bank.items():
        item = manifest["lines"][code]
        assert [person, caption] == [item["actor"], item["text"]]
        assert (root / "tools/actors" / manifest["cast"][person]["sample"]).exists()
        wave, sr = samples(code)
        assert wave.ndim == 1 and sr == rate
        assert np.isfinite(wave).all() and abs(len(wave) / rate - duration) < 0.002
        peaks.append(np.abs(wave).max())
        levels.append(pyln.Meter(rate).integrated_loudness(wave))
        lengths.append(duration)
        if again:
            assert (again / (code + ".mp3")).read_bytes() == base64.b64decode(
                encoded
            ), code
    assert min(peaks) > 0.06 and max(peaks) < 0.92
    assert min(levels) > -23 and max(levels) < -15
    print(
        f"{len(lengths)} clips, {sum(lengths):.3f} seconds, {min(levels):.2f} to {max(levels):.2f} LUFS, peak {max(peaks):.4f}"
    )
    if again:
        print("All MP3s match the new render.")
    reel, sr = sf.read(root / "media/voices.mp3")
    assert sr == rate and reel.ndim == 1
    match_lines(reel, manifest["reel"])


def match_lines(mix, keys, expected=None):
    # Correlation locates the mixed take without relying on its nominal cue.
    # This tests the actual content, not just container timestamps.
    last = -0.01
    center = mix if mix.ndim == 1 else mix.mean(1)
    for key in keys:
        reference, sr = samples(key)
        peaks = signal.correlate(center, reference, mode="valid", method="fft")
        start = int(peaks.argmax())
        seconds = start / sr
        end = start + len(reference)
        corr = np.corrcoef(reference, center[start:end])[1, 0]
        assert corr > 0.67, (key, seconds, corr)
        assert seconds >= last - 0.001, (key, last, seconds)
        if expected is not None:
            assert abs(seconds - expected[key]) < 0.02, (key, seconds)
        last = end / sr
        if mix.ndim > 1:
            side = mix[start:end, 0] - mix[start:end, 1]
            if np.abs(side).max() > 0.0001:
                # No second delayed voice should appear in the side channel.
                assert abs(np.corrcoef(reference, side)[1, 0]) < 0.126, key
        print(f"  {key:<10} {seconds:06.3f} - {last:06.3f}   r = {corr:.3f}")


def check_movie(name, keys, width, height, frames, fps, expected=None):
    path = root / "media" / name
    details = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-of", "json", "-show_streams", str(path)]
        )
    )
    video, audio = details["streams"]
    assert (
        video["codec_name"] == "h264"
        and audio["codec_name"] == "aac"
        and audio["channels"] == 2
    )
    assert (
        video["width"],
        video["height"],
        int(video["nb_frames"]),
        video["r_frame_rate"],
    ) == (
        width,
        height,
        frames,
        str(fps) + "/1",
    )
    assert abs(float(video["duration"]) - float(audio["duration"])) < 0.025
    print(name, frames, "frames")
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-threads",
        "2",
        "-filter_threads",
        "2",
        "-i",
        str(path),
    ]
    raw = subprocess.check_output(
        cmd + ["-an", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "pipe:1"]
    )
    low = np.frombuffer(raw, dtype=np.uint8).reshape(frames, 64 * 36)
    middle = low[fps:-fps]
    assert (
        middle.mean(axis=1).min() > 25 and middle.std(axis=1).min() > 12
    ), "Blank or clipped frame"
    pcm = subprocess.check_output(
        cmd + ["-vn", "-f", "f32le", "-ac", "2", "-ar", str(rate), "pipe:1"]
    )
    wave = np.frombuffer(pcm, dtype="<f4").reshape((-1, 2))
    assert np.isfinite(wave).all() and abs(wave).max() < 0.98
    level = pyln.Meter(rate).integrated_loudness(wave)
    print(f"  mix {level:.1f} LUFS, sample peak {abs(wave).max():.3f}")
    assert -36 < level < -8
    match_lines(wave, keys, expected)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--compare", type=Path, help="Optional path to rerendered finals/ directory"
    )
    args = p.parse_args()
    check_bank(args.compare)
    assert len(times) == 11 and len(hunt) == 11 and len(valley) == 4
    check_movie("raid.mp4", ["intro"], 1920, 1080, 1440, 60)
    check_movie("duel.mp4", [], 1920, 1080, 1560, 60)
    check_movie("comparison.mp4", [], 1920, 1080, 2340, 60)
    check_movie("hearth.mp4", [], 1920, 1080, 1260, 60)
    check_movie("korovany.mp4", times, 1920, 1080, 3300, 60, times)
    check_movie("hunt.mp4", hunt, 1920, 1080, 4020, 60, hunt)
    check_movie("valley.mp4", valley, 1920, 1080, 2760, 60, valley)
    check_movie("ground.mp4", [], 1920, 1080, 2100, 60)
    check_movie(
        "first-ride.mp4",
        ["intro", "steal", "sale", "myCow", "ashRoad", "glide", "ashBell"],
        1600,
        900,
        1005,
        25,
    )
