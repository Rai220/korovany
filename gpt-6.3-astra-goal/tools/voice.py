#!/usr/bin/env python3
"""Dubbing workbench. No synthesizer runs in the game.

Supply a separate work directory. With --models, render missing takes with
MLX on Apple Silicon. To use a manually directed take, put NAME.wav in the
work directory. Without --models all source recordings must be local.
--install replaces the complete game bank and the dry listening reel.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import os
import re
import subprocess
from math import gcd
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import ndimage, signal

HERE = Path(__file__).resolve().parent
GAME = HERE.parent
HZ = 48000
MODELS = {"vox": "VoxCPM2-bf16", "fish": "fish-audio-s2-pro-8bit"}


def srconvert(a, s):
    return a if s == HZ else signal.resample_poly(a, HZ // gcd(s, HZ), s // gcd(s, HZ))


def measure(y):
    return pyln.Meter(HZ, block_size=min(0.4, len(y) / HZ * 0.51)).integrated_loudness(y)


def frame_rms(y, n=480):
    a = y[: len(y) // n * n].reshape(-1, n)
    return np.sqrt(np.mean(a * a, axis=1) + 1e-13)


def tighten(x, pause=0.419):
    # Preserve breaths. Only cut the centre of unusually long silences.
    frames = frame_rms(x)
    threshold = min(
        np.quantile(frames, 0.78) * 0.075,
        max(np.quantile(frames, 0.9) * 0.024, np.quantile(frames, 0.06) * 1.83),
    )
    threshold = max(0.000095, threshold)
    gaps = np.flatnonzero(np.diff(np.r_[False, frames < threshold, False])).reshape(-1, 2)
    for a, b in reversed(gaps):
        if b - a < max(55, round(100 * pause) + 10):
            continue
        if a == 0 or b == len(frames):
            continue
        old = (b - a) * 480
        d = round((old - HZ * pause) / 2)
        mid = (a + b) * 240
        n = round(0.007 * HZ)
        # Fade to silence on either side of the cut, never overlap phrases.
        s, t = mid - d, mid + d
        x[s - n : s] *= np.linspace(1.0, 0.0, n)
        x[t : t + n] *= np.linspace(0.0, 1.0, n)
        x = np.r_[x[:s], x[t:]]
    return x


def master(path, goal=-18.0, pause=0.417, trim=(0, 0), clean=False):
    x, sr = sf.read(path, dtype="float64")
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = srconvert(x, sr)
    x = x[round(trim[0] * HZ) : len(x) - round(trim[1] * HZ)].copy()
    if len(x) < HZ * 0.202 or not np.isfinite(x).all():
        raise ValueError(str(path))
    x = signal.sosfilt(signal.butter(2, 63, "high", fs=HZ, output="sos"), x)
    peak = np.max(abs(x))
    if peak < 0.00001:
        raise ValueError("Silent take " + str(path))
    x *= 0.67 / peak
    frames = frame_rms(x)
    threshold = max(0.00051, np.quantile(frames, 0.93) * 0.014)
    active = np.flatnonzero(frames > threshold)
    if active.size == 0:
        raise ValueError(str(path))
    x = x[max(0, active[0] * 480 - 3700) : min((active[-1] + 1) * 480 + 6800, len(x))]
    x = tighten(x, pause)
    if clean:
        # Soft expansion only when there is a stationary room tone.
        level = np.sqrt(np.clip(ndimage.uniform_filter1d(x * x, 1008), 0, None))
        floor = max(np.quantile(level, 0.055), 0.000118)
        ratio = np.clip((level / floor - 1) / 4.9, 0, 1)
        x *= 0.24 + 0.76 * ndimage.gaussian_filter1d(ratio[::96], 6).repeat(96)[: len(x)]
    n = min(int(0.012 * HZ), len(x) // 5)
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    x[-n * 2 :] *= np.cos(np.linspace(0, np.pi / 2, n * 2)) ** 2
    # Gentle offline level riding with 70ms lookahead. No shift, chorus,
    # echo, artificial stereo or room convolution.
    x *= 10 ** ((goal - measure(x)) / 20)
    for k in range(3):
        peaks = ndimage.maximum_filter1d(abs(x), round(0.142 * HZ))
        env = np.interp(
            np.arange(len(x)), np.arange(0, len(x), 48), ndimage.gaussian_filter1d(peaks[::48], 16.5)
        )
        x *= np.minimum(1, 0.661 / (env + 1e-6))
        x *= 10 ** ((goal - measure(x)) / 20)
    x = np.where(abs(x) < 0.51, x, np.sign(x) * (0.51 + 0.225 * np.tanh((abs(x) - 0.51) / 0.225)))
    return np.r_[np.zeros(480), x, np.zeros(1008)].astype("<f4")


def encode(x, bitrate=160):
    return subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "f32le",
            "-ar",
            str(HZ),
            "-ac",
            "1",
            "-i",
            "pipe:0",
            "-af",
            "aresample=48000",
            "-c:a",
            "libmp3lame",
            "-b:a",
            str(bitrate) + "k",
            "-ar",
            "48000",
            "-ac",
            "1",
            "-write_xing",
            "0",
            "-f",
            "mp3",
            "pipe:1",
        ],
        input=x.astype("<f4").tobytes(),
    )


def synthesize(models, jobs):
    """Load one set of local weights at a time. Never attempt a network fallback."""
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", TOKENIZERS_PARALLELISM="false")
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    mx.set_cache_limit(384 * 1024**2)
    mx.set_memory_limit(13 * 1024**3)
    for family, folder in MODELS.items():
        pending = [job for job in jobs if job[1]["model"] == family]
        if not pending:
            continue
        root = (models / folder).resolve()
        if not root.is_dir():
            raise FileNotFoundError(root)
        model = load_model(root)
        for out, take, actor in pending:
            txt = take.get("reading", take["text"])
            seed = take["seed"]
            mx.random.seed(seed)
            np.random.seed(seed)
            ref = HERE / "actors" / actor["sample"]
            maxlen = max(135, round(len(txt) * 2.71 + 86))
            kwargs = {"text": txt, "instruct": take.get("direction", "")}
            if family == "vox":
                kwargs.update(
                    ref_audio=str(ref),
                    cfg_value=take["cfg"],
                    inference_timesteps=take["steps"],
                    max_tokens=maxlen,
                )
            else:
                a, s = sf.read(ref, dtype="float32")
                rate = model.sample_rate
                if s != rate:
                    a = signal.resample_poly(a, rate // gcd(s, rate), s // gcd(s, rate))
                kwargs.update(
                    ref_audio=mx.array(a),
                    ref_text=actor["text"],
                    temperature=take["temperature"],
                    top_p=0.82,
                    top_k=39,
                    max_tokens=maxlen + 120,
                    verbose=False,
                )
            parts = []
            for result in model.generate(**kwargs):
                parts.append(np.array(result.audio.astype(mx.float32)).flatten())
                sr = int(result.sample_rate)
            if not parts:
                raise ValueError("Empty take " + str(out))
            y = np.concatenate(parts)
            if not np.isfinite(y).all():
                raise ValueError("Invalid take " + str(out))
            sf.write(out, y / max(1.0, np.amax(abs(y)) / 0.977), sr, subtype="PCM_24")
            print(f"{out.name}   {len(y) / sr:.2f}s", flush=True)
        del model
        mx.clear_cache()


def write_atomic(path, data):
    staging = path.with_suffix(path.suffix + ".new")
    staging.write_bytes(data)
    staging.replace(path)


def audition(data, args):
    if args.actor not in data["cast"]:
        raise ValueError("Choose a voice from " + ", ".join(data["cast"]))
    if args.install or args.only:
        raise ValueError("--say writes auditions only. Use dubbing.json for game dialogue.")
    reading = args.say.strip()
    if not reading or args.takes < 1:
        raise ValueError("Enter a non-empty line and a positive number of takes")
    name = Path(data["cast"][args.actor]["sample"]).stem
    key = hashlib.sha256((reading + args.direction + args.engine).encode()).hexdigest()[:8]
    for i in range(args.takes):
        seed = args.seed + i
        take = {
            "actor": args.actor,
            "model": args.engine,
            "seed": seed,
            "text": reading.replace(chr(769), ""),
        }
        if args.engine == "vox":
            take.update(
                reading=reading,
                direction=args.direction
                or "Warm, playful and spontaneous, close natural Russian dialogue",
                cfg=1.96,
                steps=12,
            )
        else:
            style = args.direction.strip(" []") or "friendly"
            take.update(reading=f"[{style}] {reading}", temperature=0.67)
        yield f"{name}_{key}_{seed}", take


def build(args):
    data = json.loads((HERE / "dubbing.json").read_text())
    jobs = []
    raw = {}
    takes = data["lines"] if args.say is None else dict(audition(data, args))
    selection = args.only or list(takes)
    cache = args.work.resolve() / "synthesis"
    cache.mkdir(parents=True, exist_ok=True)
    work = args.work.resolve()
    work.mkdir(parents=True, exist_ok=True)
    finished = work / "finals"
    finished.mkdir(exist_ok=True)
    for code in selection:
        take = takes[code]
        if not re.fullmatch("[A-Za-z0-9_]+", code):
            raise ValueError(code)
        actor = data["cast"][take["actor"]]
        ref = HERE / "actors" / actor["sample"]
        if not ref.is_file():
            raise FileNotFoundError(ref)
        source = work / (code + ".wav")
        if not source.is_file():
            if take["model"] == "reference":
                source = ref
            else:
                # An intentional NAME.wav overrides the generated take. The
                # synthetic cache tracks voice, reading, delivery and seed.
                stamp = hashlib.sha256(
                    json.dumps([actor, take], sort_keys=True).encode() + ref.read_bytes()
                ).hexdigest()[:16]
                source = cache / (code + "_" + stamp + ".wav")
                if not source.is_file():
                    jobs.append((source, take, actor))
        raw[code] = source
    if jobs:
        if args.models is None:
            raise ValueError(
                f"{len(jobs)} WAV sources missing. Pass --models or supply recordings in {work}"
            )
        synthesize(args.models, jobs)
    bank = {}
    if args.install and args.only:
        current = (GAME / "assets" / "voices.js").read_text()
        bank = json.loads(current.split("window.lines=", 1)[1].strip().rstrip(";"))
    reel = {}
    for code in selection:
        take = takes[code]
        x = master(
            raw[code],
            goal=take.get("level", -17.5),
            pause=take.get("pause", 0.417),
            trim=take.get("trim", (0, 0)),
            clean=take.get("clean", False),
        )
        mp3 = encode(x)
        decoded, rate = sf.read(io.BytesIO(mp3))
        duration = round(len(decoded) / rate, 4)
        level = measure(decoded)
        peak = np.max(abs(decoded))
        if (
            decoded.ndim != 1
            or not duration > 0.35
            or rate != HZ
            or not 0.06 < peak < 0.93
            or not -23 < level < -15
        ):
            raise ValueError((code, duration, rate, level, peak))
        if code in data["reel"]:
            reel[code] = x
        write_atomic(finished / (code + ".mp3"), mp3)
        if args.say is not None:
            write_atomic(
                finished / (code + ".json"),
                (json.dumps(take, ensure_ascii=False, indent=2) + "\n").encode(),
            )
        # No performer instruction or stress marker is displayed in captions.
        bank[code] = [take["actor"], take["text"], duration, base64.b64encode(mp3).decode("ascii")]
        print(f"{code:16s} {duration:5.2f}s  {level:5.1f} LUFS  {peak:.3f} peak")
    if args.install:
        for code, take in data["lines"].items():
            if bank.get(code, [])[:2] != [take["actor"], take["text"]]:
                raise ValueError(f"Unrendered caption or character change: {code}")
        bank = {code: bank[code] for code in data["lines"]}
        demo = None
        if reel:
            audio = []
            for code in data["reel"]:
                if code not in reel:
                    clip = base64.b64decode(bank[code][-1])
                    reel[code] = sf.read(io.BytesIO(clip), dtype="float32")[0]
                audio.extend((reel[code], np.zeros(round(HZ * 0.258), "<f4")))
            demo = encode(np.concatenate(audio), 192)
        output = "// Compiled by tools/voice.py. Local mono MP3.\nwindow.lines="
        output += json.dumps(bank, ensure_ascii=False, separators=(",", ":")) + ";\n"
        from voice_index import make_index
        raw_bank = output.encode("utf-8")
        write_atomic(GAME / "assets" / "voices.js", raw_bank)
        write_atomic(GAME / "assets" / "voice-index.js", make_index(raw_bank))
        if demo is not None:
            write_atomic(GAME / "media" / "voices.mp3", demo)
        print(f"Installed {len(bank)} takes for {len(data['cast'])} characters")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("work", type=Path, help="Directory for raw/adjusted NAME.wav and finals/NAME.mp3")
    p.add_argument("--models", type=Path, help="Parent directory of already downloaded MLX models")
    p.add_argument("--only", nargs="+", help="List of line keys, for auditioning")
    p.add_argument("--install", action="store_true")
    p.add_argument("--say", help="An original line for an audition, without modifying the game")
    p.add_argument("--actor", default="Риззи")
    p.add_argument("--engine", choices=tuple(MODELS), default="vox")
    p.add_argument(
        "--direction", default="", help="Acting direction for VoxCPM2 or a brief emotion for Fish"
    )
    p.add_argument("--seed", type=int, default=2007)
    p.add_argument("--takes", type=int, default=1)
    build(p.parse_args())
