"""A single stereo mix for the synchronised, two-camera impact comparison."""

import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

target = Path(sys.argv[1])
chapters = json.loads(sys.argv[2])
home = Path(__file__).resolve().parents[2] / "assets"
hz = 48000
starts = np.cumsum([0] + [q[2] for q in chapters])
length = round(starts[-1] * hz)
master = np.zeros((length, 2), dtype=np.float32)
rng = np.random.default_rng(81273)


def bank(file, symbol):
    return json.loads(
        (home / file)
        .read_text()
        .split("window." + symbol + "=", 1)[-1]
        .strip()
        .rstrip(";")
    )


music = bank("music.js", "valleyMusic")
field = bank("field.js", "fieldAudio")
effects = bank("wild/timbres.js", "timbres")


def source(record):
    wave, sr = sf.read(
        io.BytesIO(base64.b64decode(record[-1])), dtype="float32", always_2d=True
    )
    return signal.resample_poly(wave, hz, sr, axis=0) if sr != hz else wave


def add(time, wave, gain, pan=0):
    start = round(hz * time)
    if start >= length:
        return
    signal = wave[: length - start]
    if signal.ndim == 1:
        signal = signal[:, None]
    level = gain * np.array([np.sqrt(1 - pan), np.sqrt(1 + pan)])
    master[start : start + len(signal)] += signal * level


def sound(name, t, amp, pan=0, sec=None):
    a = field if name in field else effects
    x = source(a[name]).mean(axis=1)
    if sec:
        x = x[: round(sec * hz)].copy()
        t1 = min(hz // 4, len(x) // 3)
        x[:t1] *= np.linspace(0, 1, t1)
        x[-t1:] *= np.linspace(1, 0, t1)
    add(t, x, amp, pan)


def strike(t, force):
    sound("bump", t, 0.341 * force, 0.093)
    v = np.arange(round(0.849 * hz)) / hz
    sub = (
        np.sin(2 * np.pi * (49 * v + 3.843 * (1 - np.exp(-29.1 * v))))
        * (1 - np.exp(-344 * v))
        * np.exp(-6.33 * v)
    )
    gravel = signal.sosfilt(
        signal.butter(3, 2450, fs=hz, output="sos"), rng.standard_normal(len(v))
    ) * np.exp(-12.46 * v)
    add(t, 0.147 * sub + 0.055 * gravel, force)


theme = source(music["watch"])[round(hz * 8.4) : round(hz * 8.4) + length]
theme *= 10 ** ((-23.5 - pyln.Meter(hz).integrated_loudness(theme)) / 20)
add(0, theme, 1)
sound("river", 0, 0.089, 0.3, 7)
sound("morning", 6.87, 0.098, -0.25, 4.2)
for i in (0, 1, 3, 4, 5):
    t = starts[i] + 0.65
    if i in (0, 1):
        sound("clang", t, 0.124, -0.131)
    else:
        sound("snarl" if i == 3 else "growl", t - 0.571, 0.123, 0.195)
    strike(t + 0.714, 1 if i in (0, 1, 3) else 1.27)

flare = starts[6]
sound("bell", flare, 0.147, 0.261)
sound("growl", flare, 0.208, -0.177)
strike(flare + 1.094, 1.56)
sound("fire", flare, 0.267, 0.317, 1.747)
strike(flare + 1.632, 0.683)
death = starts[7]
sound("bump", death + 0.566, 0.392)
sound("growl", death + 0.567, 0.204, 0.264)
strike(death + 1.54, 1.47)
sound("fire", death + 3.36, 0.322, 0.142, 3.968)
sound("flame", death + 4.41, 0.225, -0.103)
sound("bells", death + 6.612, 0.106, -0.151, 4.715)
sound("morning", death + 6.83, 0.136, 0.24, 4.386)
sound("cowbell", death + 8.72, 0.17, 0.31)
meter = pyln.Meter(hz)
master *= 10 ** ((-18.5 - meter.integrated_loudness(master)) / 20)
master = 0.921 * np.tanh(master / 0.925)
assert np.isfinite(master).all() and abs(master).max() < 0.96
sf.write(target / "cast.wav", master, hz, subtype="PCM_24")
print(
    "Footfall comparison",
    length / hz,
    "s,",
    round(meter.integrated_loudness(master), 2),
    "LUFS",
)
