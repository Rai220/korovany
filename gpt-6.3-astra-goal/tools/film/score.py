"""Arrange a stereo score for the shot list. Read dry speech from the shipped
bank, so subtitles, game and video use exactly the same takes."""

import base64
import io
import json
import math
import os
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import ndimage, signal

GAME = Path(__file__).resolve().parents[2]
OUTPUT = Path(os.getenv("FILM_WORK", "raw"))


def read_bank(name, symbol):
    script = (GAME / "assets" / name).read_text()
    return json.loads(script.split("window." + symbol + "=", 1)[1].strip().rstrip(";"))


speech = read_bank("voices.js", "lines")
fxbank = read_bank("field.js", "fieldAudio")


def clip(bank, name):
    x, rate = sf.read(io.BytesIO(base64.b64decode(bank[name][-1])))
    if rate != S:
        raise ValueError(name)
    return x if x.ndim == 1 else x.mean(1)


np.random.seed(144)
S = 48000
duration = 67 if os.getenv("HUNT") == "1" else 55
N = S * duration
C = lambda: np.zeros((N, 2), dtype=np.float32)
orchestra, fx, dub = C(), C(), C()
rand = np.random.rand


def times(seconds):
    return np.arange(int(seconds * S)) / S


def put(dest, sec, w, v=1, pan=0):
    x = max(0, int(sec * S))
    y = min(len(dest), x + len(w))
    if x >= y:
        return
    a = w[: y - x].astype(np.float32) * v
    dest[x:y, 0] += a * math.sqrt(1 - pan)
    dest[x:y, 1] += a * math.sqrt(1 + pan)


def wind(length, cut, hi=0):
    b = signal.butter(2, cut, fs=S, output="sos", btype="highpass" if hi else "lowpass")
    return signal.sosfilt(b, np.random.normal(0, 0.41, int(S * length)))


def bell(sec, f, v=0.12, tail=1.0, pan=0):
    t = times(tail * 2.18)
    w = sum(
        a * np.sin(2 * np.pi * t * f * n) * np.exp(-t * b / tail)
        for n, a, b in [
            (1, 0.74, 2.51),
            (2.024, 0.34, 4.32),
            (3.164, 0.238, 7.83),
            (4.21, 0.22, 11),
            (5.73, 0.133, 14),
        ]
    )
    put(fx, sec, w * (1 - np.exp(-441 * t)), v, pan)


def drum(sec, v, f=82):
    t = times(0.67)
    pitch = (33 * t + (f - 33) * 0.093 * (1 - np.exp(-t / 0.093))) * 2 * np.pi
    put(
        orchestra,
        sec,
        (np.sin(pitch) * np.exp(-8.1 * t) + 0.89 * wind(0.67, 1300) * np.exp(-39 * t))
        * (1 - np.exp(-1641 * t)),
        v,
    )


def bow(sec, f, end, length, v, pan=0):
    t = times(length)
    ph = 2 * np.pi * (f * t + (end - f) * t * t / (2 * length))
    put(
        fx,
        sec,
        (np.sin(ph) + 0.061 * np.sin(2 * ph)) * np.sin(np.pi * t / length) ** 2,
        v,
        pan,
    )


def whoosh(sec, l, v=0.175, cut=2300):
    t = times(l)
    put(fx, sec, wind(l, cut) * np.sin(np.pi * t / l) ** 1.31, v)


def field(sec, name, volume, seconds=None, pan=0):
    x = clip(fxbank, name)
    if seconds is not None:
        x = x[: int(seconds * S)]
        edge = min(int(0.46 * S), len(x) // 4)
        x[:edge] *= np.sin(np.linspace(0, math.pi / 2, edge)) ** 2
        x[-edge:] *= np.cos(np.linspace(0, math.pi / 2, edge)) ** 2
    put(fx, sec, x, volume, pan)


def gallop(begin, end, period):
    for s in np.arange(begin, end, period):
        for off in [0, 0.077, 0.21]:
            t = times(0.193)
            a = s + off + rand() * 0.01
            z = (
                np.sin(2 * np.pi * (87 + rand() * 67) * t) * np.exp(-33 * t)
                + wind(0.193, 1632) * np.exp(-55 * t) * 2.13
            )
            put(fx, a, z * (1 - np.exp(-1406 * t)), 0.063, 0.4 * rand() - 0.2)


# The same quartet of orchestral themes heard on the roads, edited
# around the footfalls, speech and cuts. No duplicate melody under the film.
music = read_bank("music.js", "valleyMusic")
fxLayer = read_bank("wild/timbres.js", "timbres")


def source(bank, key):
    x, rate = sf.read(
        io.BytesIO(base64.b64decode(bank[key][1])), always_2d=True, dtype="float32"
    )
    if rate != S:
        x = signal.resample_poly(x, S, rate, axis=0)
    return x


def enter(sec, key, offset, length, gain, rise, fall):
    a = round(S * sec)
    n = min(N - a, round(S * length))
    x = source(music, key)[round(offset * S) : round(offset * S) + n]
    t = np.arange(n) / S
    amp = np.sin(np.clip(t / rise, 0, 1) * np.pi * 0.5) * np.sin(
        np.clip((length - t) / fall, 0, 1) * np.pi * 0.5
    )
    orchestra[a : a + n] += x * (amp * gain)[:, None]


if duration == 67:
    enter(0, "watch", 4.25, 5.81, 1.08, 0.31, 0.86)
    enter(4.66, "echo", 8.414, 12.91, 0.94, 0.761, 1.034)
    enter(16.41, "watch", 1.182, 10.681, 1.073, 0.43, 0.81)
    enter(25.977, "charge", 2.37, 27.156, 1.256, 0.54, 0.81)
    enter(52.8, "meadow", 46.1, 14.2, 1.05, 1.106, 1.29)
    field(0, "fire", 0.56, 4.97, -0.184)
    field(5.021, "river", 0.251, 11.718, 0.329)
    field(16.601, "fire", 0.356, 5.121, -0.274)
    field(22.43, "bells", 0.176, 4.58, 0.262)
    field(26.28, "moo1", 0.332, pan=-0.276)
    field(55.25, "fire", 0.274, 4.24, 0.147)
    whoosh(55.76, 2.48, 0.387, 1413)
    whoosh(56.044, 1.217, 0.247, 343)
    bell(58.46, 673, 0.073, 1.386)
    field(59.123, "morning", 0.17, 7.91, 0.154)
    field(59.41, "river", 0.226, 7.59, 0.284)
    gallop(11.05, 15.66, 0.717)
    gallop(22.13, 26.5, 0.611)
    gallop(35.046, 36.175, 0.422)
    for sec, f, vol, tail in [
        (0.684, 593, 0.126, 0.829),
        (16.957, 330, 0.079, 1.31),
        (17.251, 392, 0.081, 1.17),
        (17.6, 494, 0.154, 1.68),
        (26.552, 192, 0.247, 2.366),
        (33.866, 421, 0.154, 1.06),
        (46.232, 611, 0.142, 1.621),
        (52.927, 316, 0.233, 2.2),
        (55.316, 442, 0.128, 1.47),
        (65.926, 578, 0.146, 1.411),
    ]:
        bell(sec, f, vol, tail)
    for t in np.arange(0, 65, 5.17):
        whoosh(t, 5.69, 0.113, 936)
    for t in [26.56, 27.85, 29.13, 30.74, 38.756, 39.925, 41.633, 42.541]:
        whoosh(t - 0.21, 0.984, 0.519, 352)
        drum(t, 0.181, 89)
    for t in [33.073, 45.83]:
        put(fx, t, source(fxLayer, "flame").mean(1), 0.33, -0.29)
        whoosh(t, 1.67, 0.69, 916)
    for t in [27.46, 30.92, 38.63, 46.518, 52.715]:
        put(fx, t, source(fxLayer, "growl").mean(1), 0.296, 0.194)
    for t in [
        34.903,
        35.36,
        36.56,
        37.21,
        37.981,
        38.312,
        42.984,
        47.28,
        49.45,
        50.13,
        50.706,
        51.64,
        52.492,
        53.512,
    ]:
        put(fx, t, source(fxLayer, "bump").mean(1), 0.314, 0.13)
        drum(t, 0.213, 125)
    for t in [
        35.16,
        36.667,
        37.51,
        37.979,
        42.761,
        49.08,
        49.889,
        50.682,
        51.51,
        52.347,
    ]:
        whoosh(t - 0.16, 0.301, 0.313, 3371)
        put(fx, t, source(fxLayer, "clang").mean(1), 0.135, -0.212)
    for t in np.arange(41.548, 42.78, 0.233):
        whoosh(t, 0.844, 0.368, 2471)
    whoosh(42.578, 1.56, 0.584, 417)
    whoosh(52.17, 1.94, 0.447, 199)
else:
    enter(0.0, "meadow", 0.0, 12.37, 1.1, 0.48, 0.94)
    enter(11.66, "watch", 0, 8.426, 1.037, 0.52, 0.846)
    enter(19.213, "meadow", 24.56, 4.2, 0.84, 0.48, 0.74)
    enter(22.524, "echo", 4.36, 4.749, 1.183, 0.84, 0.84)
    enter(26.351, "charge", 0.0, 4.041, 1.01, 0.16, 0.514)
    enter(29.776, "echo", 26.21, 4.173, 1.183, 0.56, 0.468)
    enter(33.317, "meadow", 49.231, 5.86, 0.886, 0.64, 1.361)
    enter(37.709, "charge", 37.96, 8.266, 1.134, 1.187, 0.651)
    enter(45.352, "meadow", 49.231, 9.648, 1.17, 0.689, 0.695)
    for t, name, vol, pan in [
        (9.037, "cowbell", 0.213, 0.248),
        (23.993, "bell", 0.119, 0.21),
        (27.452, "flame", 0.157, -0.29),
        (41.044, "growl", 0.159, 0.12),
        (42.617, "flame", 0.27, 0.15),
        (43.417, "bell", 0.213, 0.17),
        (43.882, "bump", 0.237, -0.17),
    ]:
        put(fx, t, source(fxLayer, name).mean(1), vol, pan)
    bell(53.06, 586, 0.138, 1.412)
    for sec in [0.65, 1.031, 2.46, 4.61, 16.42, 17.315, 50.935]:
        bow(sec, 2261, 2976, 0.142, 0.027, -0.5)
        bow(sec + 0.126, 3042, 2363, 0.245, 0.026, -0.4)
    for t in np.arange(0, 53, 4.5):
        whoosh(t, 6, 0.12, 643)
    gallop(9.37, 16.06, 0.396)
    gallop(16.15, 19.26, 0.512)
    field(0.21, "morning", 0.125, 7.4)
    field(7.85, "moo3", 0.61, pan=-0.143)
    field(9.16, "bells", 0.155, 6.98, pan=0.147)
    field(13.75, "moo1", 0.53, pan=0.337)
    field(19.43, "river", 0.173, 2.22)
    field(23.0, "river", 0.142, 3.73)
    field(26.47, "fire", 0.244, 3.45)
    field(29.99, "moo2", 0.512, pan=0.13)
    field(37.64, "rain", 0.357, 7.49)
    field(45.175, "bells", 0.127, 5.31)
    for t in [
        8.93,
        10.91,
        12.33,
        14.912,
        15.12,
        19.45,
        23.33,
        26.76,
        31.61,
        45.292,
        47.925,
    ]:
        bell(t, 426 + 63 * rand(), 0.117, 0.719 - 0.13 * rand(), rand() * 0.511 - 0.27)
    for t, f in [(24.91, 329.63), (25.58, 392), (26.21, 493.88)]:
        bell(t, f, 0.164, 1.76)
    for sec in [26.94, 27.62, 28.37, 29.106]:
        whoosh(sec, 0.24, 0.432, 3556)
        drum(sec + 0.18, 0.212, 176)
    whoosh(33.36, 4.71, 0.227, 971)
    whoosh(37.543, 6.12, 0.183, 2961)
    whoosh(39.51, 2.517, 0.914, 173)
    whoosh(41.312, 3.22, 0.839, 149)
    for sec in [41.57, 42.68, 43.21, 43.66, 43.94, 44.47]:
        drum(sec, 0.47, 145)
    bell(43.877, 502, 0.201, 1.55)
    whoosh(43.48, 1.766, 0.296, 2284)
    for sec in np.arange(45.165, 50.21, 0.883):
        whoosh(sec, 0.66, 0.16, 900)
    whoosh(50, 4.4, 0.083, 1137)
voices = json.loads((OUTPUT / "cues.json").read_text())
duck = np.ones(N)
last = 0
for t, name in voices:
    v = clip(speech, name)
    assert t > last + 0.18, (name, t, last)
    last = t + len(v) / S
    assert last < duration - 0.05, (name, last)
    put(dub, t, v, 1.04 if name == "echo" else 0.954)
    print(f"{name:<11s} {t:.3f} - {last:.3f}")
    m = np.arange(N) / S
    fade = np.maximum(
        0,
        np.minimum(
            1, np.minimum((m - t + 0.22) / 0.25, (t + len(v) / S + 0.397 - m) / 0.419)
        ),
    )
    duck = np.minimum(duck, 1 - (0.702 if name == "echo" else 0.611) * fade)


def reverb(track, length, power):
    t = times(length)
    for i in range(2):
        refl = wind(length, 12780) * np.exp(-t * 4.9 / length)
        refl[:1397] = 0
        for j in [2512, 3518, 5373, 6930]:
            refl[j + i * 67] += 5
        refl *= power / np.sqrt(np.sum(refl * refl))
        track[:, i] += signal.fftconvolve(track[:, i], refl)[:N]


reverb(fx, 1.651, 0.221)
# Keep all dialogue dry, centre-panned and free of nonlinear stereo effects.
meter = pyln.Meter(S)
bed = orchestra * 0.936 + fx * 0.669
bed *= 10 ** ((-17.1 - meter.integrated_loudness(bed)) / 20)
bed *= duck[:, None]
track = bed + dub
fade = np.minimum(
    1, np.minimum(np.arange(N) / (S * 0.45), np.arange(N)[::-1] / (S * 0.72))
)
track *= fade[:, None]
for _ in range(2):
    track *= 10 ** ((-15.25 - meter.integrated_loudness(track)) / 20)
    pk = np.max(np.abs(track), axis=1)
    env = ndimage.maximum_filter1d(pk, int(0.144 * S))
    ride = np.interp(
        np.arange(N), np.arange(0, N, 48), ndimage.gaussian_filter1d(env[::48], 17.0)
    )
    track *= np.minimum(1, 0.793 / (ride + 1e-9))[:, None]
print(
    "Stereo mix",
    round(meter.integrated_loudness(track), 2),
    "LUFS /",
    round(20 * np.log10(np.abs(track).max()), 2),
    "dBFS",
)
for t, name in voices:
    seg = slice(int(t * S), int((t + 1.98) * S))
    noise = meter.integrated_loudness(bed[seg])
    level = meter.integrated_loudness(dub[seg])
    print(name, "over sound bed", round(level - noise, 1), "dB")
assert np.isfinite(track).all() and np.max(abs(track)) < 0.94
sf.write(OUTPUT / "mix.wav", track, S, "PCM_24")
