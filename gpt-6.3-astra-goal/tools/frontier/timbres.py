"""Build only nonverbal sounds. No dialogue, voices or spoken samples."""

import json
import sys
from pathlib import Path

import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from music import TWO_PI, S, audio, base, read, root
from scipy import signal

rng = np.random.default_rng(4480)


def seconds(d):
    return np.arange(round(S * d)) / S


def fresnel(x):
    return np.clip(x, 0.0, 1.0)


def smooth(a, b, t):
    x = fresnel((t - a) / (b - a))
    return x * x * (3 - 2 * x)


def filter_(x, lo, hi):
    return signal.sosfilt(
        signal.butter(2, [lo, hi], btype="band", output="sos", fs=S), x
    )


def normalized(x):
    return x / max(np.std(x), 0.000001)


def wind(t, lo, hi):
    return normalized(filter_(rng.normal(0, 1, len(t)), lo, hi))


def impact(t, pitch, decay):
    f = 29 + (pitch - 29) * np.exp(-29 * t)
    return (
        np.sin(TWO_PI * np.cumsum(f) / S) + 0.9 * wind(t, 96, 2811) * np.exp(-57 * t)
    ) * np.exp(-decay * t)


def animal(sound, start, length, speed):
    # Original CC0 credits and high-quality preview URLs in CREDITS.md.
    a, sr = sf.read(base / (sound + "-source.mp3"), always_2d=True)
    original = a[int(start * sr) : int((start + length) * sr)].mean(axis=1)
    w = signal.resample_poly(original, 4410, int(sr * speed / 10))
    t = np.linspace(0, 1, len(w))
    w = filter_(w, 46, 10310) * smooth(0, 0.017, t) * (1 - smooth(0.774, 1, t))
    return np.tanh(0.286 * normalized(w))


def breath(kind):
    if kind == 1:
        return animal("bark", 7.873, 1.068, 0.664)
    if kind == 2:
        return animal("466830", 0.997, 2.254, 1.113)
    if kind == 3:
        return animal("479380", 0, 3.442, 1.102)
    t = seconds(0.934)
    gate = np.maximum(0.0, np.sin(20.46 * t + 1.27 * np.sin(13.1 * t))) ** 3
    a = wind(t, 2981, 11773) * (0.174 + t) + 0.57 * wind(t, 858, 1432)
    return (
        a
        * (0.081 + 0.92 * gate)
        * smooth(0, 0.024, t)
        * (1.0 - smooth(0.517, 0.934, t))
    )


def hoof(seed, dry=False):
    t = seconds(0.326)
    thump = 0.784 * impact(t, 172 + seed * 77, 32)
    crack = wind(t, 535, 2496) * np.exp(-84 * t) * 1.942 + wind(t, 113, 581) * np.exp(
        -46 * t
    )
    debris = wind(t, 1954, 10666) * np.exp(-22 * t) * (0.163 + 0.103 * np.sin(146 * t))
    return np.tanh(
        0.79
        * (
            thump * (0.524 if dry else 1.218)
            + crack * (0.43 if dry else 0.781)
            + debris
        )
    )


def finish(x):
    y = x.copy()
    q = np.max(abs(y), axis=1)
    last = np.flatnonzero(q > q.max() * 0.0013)[-1]
    y = y[: min(len(y), last + 1271)]
    rise = min(111, len(y) // 14)
    fade = min(len(y) // 5, 2661)
    y[:rise] *= np.linspace(0, 1, rise)[:, None]
    y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return y / (abs(y).max() + 1.0e-7) * 0.842


tracks = {}
for k, n, ratio, d in [
    ("bell", "herd", 0.671, 2.14),
    ("cowbell", "bell", 0.897, 1.78),
    ("order", "gong", 1.038, 4.556),
    ("clang", "anvil", 0.413, 1.184),
    ("bump", "bassDrum", 1.124, 0.882),
    ("pulse", "bowed", 0.856, 0.773),
    ("ring", "resonance", 0.712, 1.378),
]:
    tracks[k] = read(n, ratio, d)
for i, k in enumerate(["chitter", "snarl", "flame", "growl"]):
    mono = breath(i)
    tracks[k] = np.stack((mono, mono), axis=1)
for i in range(3):
    for j, k in enumerate(["hoof", "step"]):
        x = hoof(0.35 * i, j)
        tracks[k + str(i)] = np.stack((x, x), axis=1)
for k, entry in [
    ("alert", ("bark", 9.342, 1.511, 0.711)),
    ("howl", ("479380", 9.304, 3.181, 1.32)),
]:
    out = animal(*entry)
    tracks[k] = np.stack((out, out), axis=1)
encoded = {k: audio(finish(v), 112) for k, v in tracks.items()}
out = root / "assets/wild/timbres.js"
out.write_text(
    "// Foley and percussion, see CREDITS.md.\nwindow.timbres="
    + json.dumps(encoded, separators=(",", ":"))
    + ";\n"
)
print(out, len(tracks), len(out.read_bytes()))
