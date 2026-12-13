"""Orchestrate four original themes for the pass. No online playback.

Input: the 97 verified CC0 samples selected by frontier/samples.py in
VALLEY_AUDIO. Generate separate PCM masters, ready-to-loop stereo playback
files, and a compact bank of non-verbal action sounds for the game.
"""

import base64
import json
import math
import os
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
import pyloudnorm as loud
import soundfile as sf
from scipy import ndimage, signal

S = 44100
root = Path(__file__).resolve().parents[1]
base = Path(os.environ.get("VALLEY_AUDIO", "orchestra"))
score = base / "masters"
score.mkdir(exist_ok=True, parents=True)
TWO_PI = math.tau


def midi(k):
    family, n = k.split("-")
    offset = 1 if family in ("solo", "harp") else 2
    return (
        12 * (int(n[-1]) + offset)
        + {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[n[0]]
        + ("#" in n)
    )


selector = json.loads((base / "samples.json").read_text())
keys = {}
for k in selector:
    if "-" in k:
        keys.setdefault(k.split("-")[0], []).append((midi(k), k))


@lru_cache(maxsize=120)
def load(k):
    x, sr = sf.read(base / (k + ".wav"), always_2d=True, dtype="float32")
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    assert sr == S
    x = signal.sosfilt(
        signal.butter(2, 31, fs=S, btype="highpass", output="sos"), x, axis=0
    )
    # Use the first clear onset to compensate for the varying lead-in
    # of each instrument. Keep the breath and bow attack.
    energy = np.mean(x * x, axis=1)
    start = max(0, np.argmax(energy > energy.max() * 0.0015) - 851)
    x = x[start:]
    x[:64] *= np.linspace(0, 1, 64)[:, None]
    # Use a 220 ms window for dynamics. A drum tail shouldn't turn an
    # otherwise well-matched accent into the loudest hit of the piece.
    level = ndimage.uniform_filter1d(energy, size=9772).max() ** 0.5
    x = x / max(0.000001, level)
    return x.astype("f")


def tune(fam, note):
    m, k = min(keys[fam], key=lambda a: abs(a[0] - note))
    return k, 2 ** ((note - m) / 12)


def read(k, speed, seconds):
    x = load(k)
    n = min(int(S * seconds), int((len(x) - 2) / speed))
    t = np.arange(n, dtype="f") * speed
    ii = t.astype("i")
    a = t - ii
    return (x[ii] * (1 - a[:, None]) + x[ii + 1] * a[:, None]).astype("f")


def smoothstep(x):
    return x * x * (3 - 2 * x)


def room(y, length, volume, seed):
    rng = np.random.default_rng(seed)
    n = len(y)
    L = int(S * length)
    time = np.arange(L) / S
    reverb = np.zeros_like(y)
    for c in range(2):
        ir = rng.normal(0, 1, L) * np.exp(-time * 6.11 / length)
        ir = signal.sosfilt(
            signal.butter(2, [103, 6862], btype="bandpass", fs=S, output="sos"), ir
        )
        ir[:1226] = 0
        for ix, v in [(1783, 0.133), (2337, 0.113), (3588, -0.089), (5127, 0.042)]:
            ir[ix + c * 157] += v * 56
        ir *= volume / np.sqrt(np.sum(ir**2))
        halo = (y[:, c] + 0.391 * y[:, 1 - c]) * 0.817
        reverb[:, c] = signal.fftconvolve(halo, ir)[:n]
    y += reverb


class Hall:
    def __init__(self, key, bpm, bars, beats=4):
        self.key = key
        self.beat = 60 / bpm
        self.seconds = bars * beats * self.beat
        self.orchestra = np.zeros((int((self.seconds + 21) * S), 2), dtype="f")
        self.random = np.random.default_rng(63251 + bars + len(key))
        self.beats = beats
        self.count = 0

    def add(
        self, t, k, speed, len_beats, amp, pan=0, attack=0.01, release=0.15, slide=0
    ):
        self.count += 1
        length = len_beats * self.beat
        speed *= 2 ** (self.random.uniform(-0.025, 0.025) / 12)
        offset = t * self.beat + self.random.uniform(-0.011, 0.017) + slide
        v = read(k, speed, length)
        end = len(v)
        up = min(end // 2, max(91, round(attack * S)))
        down = min(end // 2, max(164, round(release * S)))
        env = np.ones(end, dtype="f")
        env[:up] = smoothstep(np.arange(up, dtype="f") / up)
        env[-down:] *= smoothstep(np.arange(down, dtype="f")[::-1] / down)
        env *= amp * self.random.uniform(0.901, 1.068)
        if length > 0.5:
            env *= 1.0 - 0.092 * np.cos(2.473 + np.arange(end) * 3.995 / S)
        v *= env[:, None]
        v[:, 0] *= np.sqrt(1 - pan)
        v[:, 1] *= np.sqrt(1 + pan)
        start = int(S * offset)
        if start < 0:
            start += round(self.seconds * S)
        self.orchestra[start : start + end] += v[: len(self.orchestra) - start]

    def note(self, t, part, note, b, amp, pan=0, attack=0.108, release=0.35, slide=0):
        k, speed = tune(part, note)
        self.add(t, k, speed, b, amp, pan, attack, release, slide)

    def hit(self, t, key, amp, ratio=1.0, pan=0, b=5):
        self.add(t, key, ratio, b, amp, pan, 0.001, 0.28)

    def pair(self, t, note, b, amp, part="violin"):
        self.note(t, part, note, b + 0.12, amp, -0.338, 0.246, 0.44)
        self.note(
            t + 0.042, part, note - 0.132, b - 0.033, amp * 0.411, 0.514, 0.328, 0.397
        )

    def sustain(self, start, bass, fifth, third, up, b, amp):
        note = self.note
        note(start, "bass", bass, b + 0.448, 0.183 * amp, 0.134, 0.213, 0.387)
        note(start, "cello", bass + 12, b + 0.519, 0.17 * amp, 0.388, 0.117, 0.362)
        note(
            start + 0.076, "viola", fifth, b + 0.181, 0.123 * amp, -0.401, 0.219, 0.419
        )
        note(start + 0.142, "viola", third, b + 0.073, 0.104 * amp, 0.167, 0.32, 0.392)
        if up:
            self.pair(start + 0.027, up, b, 0.083 * amp)

    def finish(self, level=-17.9):
        y = self.orchestra
        n = round(self.seconds * S)
        # A concert room on the instruments only. It never receives speech.
        room(
            y,
            3.11 if self.key == "echo" else 2.63,
            0.447 if self.key != "charge" else 0.341,
            7531,
        )
        x = y[:n].copy()
        tail = y[n:]
        x[: len(tail)] += tail
        hp = signal.butter(3, 32, btype="highpass", fs=S, output="sos")
        x = signal.sosfilt(hp, x, axis=0).astype("f")
        meter = loud.Meter(S)
        x *= 10 ** ((level - meter.integrated_loudness(x)) / 20)
        # A look-ahead peak rider controlled by the louder channel.
        limit = ndimage.maximum_filter1d(abs(x).max(axis=1), size=3631)
        limit = ndimage.uniform_filter1d(
            np.minimum(1.0, 0.872 / np.maximum(0.001, limit)), size=1891
        )
        x *= limit[:, None]
        x[0] = x[-1] = (x[0] + x[-1]) * 0.5
        sf.write(score / (self.key + ".wav"), x, S, subtype="PCM_24")
        print(
            self.key,
            self.count,
            "events",
            round(n / S, 2),
            "seconds",
            round(meter.integrated_loudness(x), 2),
            "LUFS",
            round(20 * math.log10(abs(x).max()), 2),
            "dBFS",
            flush=True,
        )
        return audio(x, 160)


def audio(x, bitrate):
    target = score / "master.mp3"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-f",
            "f32le",
            "-ar",
            str(S),
            "-ac",
            "2",
            "-i",
            "pipe:",
            "-c:a",
            "libmp3lame",
            "-b:a",
            str(bitrate) + "k",
            str(target),
        ],
        input=x.astype("<f4").tobytes(),
        check=True,
    )
    a = target.read_bytes()
    return [len(x) / S, base64.b64encode(a).decode()]


# Low pedal and open fifths alternate with a rising minor sixth.
# The same D–A–F–E cell reappears in the relay, down one octave.
D = (38, 57, 53, 64)
A = (33, 52, 60, 64)
B = (34, 53, 62, 69)
F = (41, 60, 57, 65)
C = (36, 55, 64, 67)
G = (31, 50, 58, 65)
H = (33, 52, 61, 69)


def crossing():
    h = Hall("meadow", 78, 24)
    harmony = [D, B, F, C, D, G, B, A, D, C, B, G, F, C, D, H, D, B, F, C, G, B, D, A]
    for j, chord in enumerate(harmony):
        t = j * 4
        root, fifth, third, up = chord
        strength = (
            0.65
            if j < 4
            else 0.86
            if j < 8
            else 0.63
            if j < 12
            else 1.1
            if j < 21
            else 0.69
        )
        h.sustain(
            t, root, fifth, third, up if j >= 3 and j != 23 else None, 4, strength
        )
        if j % 2 == 0:
            h.hit(t, "bassDrum", 0.181 * strength, 0.753)
            h.note(t, "harp", root + 12, 4, 0.139, -0.291, 0.003)
        # Harp answers the bow across the stereo image.
        if 4 <= j < 12 or j > 17:
            for offset, n in [(1.49, fifth), (2.0, third), (3.51, up - 12)]:
                h.note(t + offset, "harp", n, 3.21, 0.066, -0.24, 0.002)
        if 10 <= j < 22:
            for offset, n in [
                (0, root + 12),
                (0.75, fifth),
                (1.5, root + 12),
                (2.51, root + 12),
                (3, fifth),
            ]:
                h.note(t + offset, "short", n, 0.819, 0.093, 0.35, 0.006, 0.186)
        if j in (0, 8, 16):
            h.hit(t, "bell", 0.033, 0.722, 0.52)
        if 13 <= j < 20:
            h.note(t, "horn", root + 12, 4.13, 0.123, 0.198, 0.157)
    phrases = [
        (0, 62, 3.22),
        (3, 69, 1.417),
        (4, 65, 2.73),
        (6.5, 64, 0.891),
        (7.32, 62, 2.034),
        (11.06, 60, 1.164),
        (12, 55, 2.34),
        (14.52, 60, 1.174),
        (16, 62, 3.61),
        (19.29, 57, 1.182),
        (20.35, 58, 2.638),
        (23.0, 62, 0.884),
        (24.23, 65, 2.712),
        (26.683, 64, 1.353),
        (28, 60, 3.194),
    ]
    for t, n, b in phrases:
        h.note(t, "solo", n, b + 0.123, 0.206, -0.246, 0.044, 0.261)
    for t, n, b in [
        (32.0, 74, 3.67),
        (36, 72, 2.42),
        (38.51, 67, 1.776),
        (40, 65, 3.11),
        (43.0, 62, 2.13),
        (46.0, 58, 1.651),
    ]:
        h.note(t, "flute", n, b + 0.13, 0.138, -0.34, 0.096, 0.269)
    for t, n, b in phrases[:10]:
        h.note(t + 48, "horn", n - 12, b + 0.236, 0.143, -0.299, 0.077, 0.326)
    for t, n, b in phrases[:14]:
        if t + 64 > 87:
            break
        h.pair(t + 64, n + 12, b + 0.296, 0.181)
        if t % 4 == 0:
            h.note(t + 64, "horn", n, b + 0.212, 0.107, 0.172, 0.16, 0.311)
    h.hit(62.23, "resonance", 0.052, 0.781, 0.119, 6.0)
    h.note(89, "solo", 65, 2.2, 0.172, 0.26)
    h.note(91.12, "solo", 64, 2.47, 0.131, 0.19)
    h.note(93.17, "harp", 57, 3.61, 0.116, -0.24, 0.002)
    return h.finish(-18.214)


def crypt():
    h = Hall("echo", 57, 16)
    chords = [
        D,
        D,
        (34, 53, 57, 62),
        A,
        G,
        G,
        D,
        D,
        B,
        A,
        D,
        D,
        (31, 50, 58, 62),
        B,
        (33, 52, 62, 64),
        H,
    ]
    for j, (bass, fifth, third, up) in enumerate(chords):
        t = 4 * j
        h.note(t, "bass", bass, 4.647, 0.176, 0.037, 0.317, 0.724)
        h.note(t, "trem", bass + 12, 4.417, 0.084, -0.362, 0.721, 0.664)
        h.note(t + 0.04, "viola", fifth, 4.364, 0.118, 0.376, 0.589, 0.619)
        if j % 4 == 0:
            h.hit(t, "gong", 0.124, 0.749, -0.163, 9)
            h.hit(t + 0.018, "anvil", 0.031, 0.189, 0.513, 4)
        if j in (2, 3, 5, 9, 10, 12, 13, 14):
            h.note(t + 0.3, "violin", up, 4.135, 0.073, 0.269, 0.682, 0.723)
        if j in (2, 7, 11, 15):
            h.note(t + 0.27, "harp", third + 12, 5.77, 0.109, -0.414, 0.004)
            h.note(t + 2.576, "harp", fifth, 4.0, 0.069, 0.626, 0.003)
        if j in (6, 14):
            h.hit(t + 2, "bowed", 0.048, 0.673, 0.474, 5)
    for t, n, b in [
        (4, 62, 3.782),
        (8, 57, 2.912),
        (11.53, 53, 3.84),
        (15, 52, 3.09),
        (20, 50, 3.67),
        (24, 45, 4.268),
        (32, 53, 2.437),
        (34, 58, 2.237),
        (36, 57, 3.827),
        (40, 62, 3.764),
        (44, 57, 2.276),
        (47.8, 62, 4.126),
        (52, 65, 2.33),
        (54, 64, 1.975),
        (56, 57, 4.27),
    ]:
        h.note(t, "cello", n, b, 0.202, 0.093, 0.336, 0.534)
    for t, n, b in [
        (9.25, 65, 2.47),
        (13.5, 64, 3.77),
        (25.1, 69, 3.25),
        (43.25, 74, 3.1),
        (46.0, 72, 3.41),
        (52.55, 70, 2.73),
        (55, 69, 3.46),
    ]:
        h.note(t, "flute", n, b, 0.091, -0.464, 0.227, 0.615)
    return h.finish(-19.886)


def pursuit(watch=False):
    h = Hall("watch" if watch else "charge", 116 if watch else 151, 32)
    chords = [
        D,
        D,
        B,
        C,
        D,
        D,
        G,
        H,
        D,
        B,
        F,
        C,
        D,
        B,
        G,
        A,
        G,
        D,
        B,
        C,
        G,
        B,
        A,
        A,
        D,
        D,
        B,
        C,
        G,
        B,
        D,
        H,
    ]
    for j, (bass, fifth, third, up) in enumerate(chords):
        t = 4 * j
        quiet = watch and j < 8 or 16 <= j < 20
        strength = 0.52 if quiet else 0.778 if j < 8 or watch else 1.07
        h.note(t, "bass", bass, 4.417, 0.138 * strength, 0.16, 0.151, 0.345)
        h.note(t + 0.03, "viola", third, 4.12, 0.123 * strength, -0.264, 0.128, 0.3)
        if not quiet:
            h.note(t, "tuba", bass, 2.54, 0.131 * strength, 0.333, 0.037, 0.286)
            h.note(t, "violin", up, 3.921, 0.149 * strength, -0.415, 0.116, 0.312)
        # Syncopated, slightly laid-back low strings; spiccato strokes are
        # allowed to decay before the next bow or the drum transient.
        run = [bass, bass + 12, fifth, third, bass, fifth, bass + 12, up]
        for i, n in enumerate(run):
            beat = t + 0.5 * i + (0.024 if i % 2 else 0)
            if i in (0, 4) or (j % 2 == 1 and i == 6):
                h.note(
                    beat,
                    "bassShort",
                    bass,
                    0.911,
                    0.211 * strength,
                    0.012,
                    0.001,
                    0.117,
                )
            if quiet and i not in (0, 3, 4, 6):
                continue
            vel = (0.219 if i in (0, 3, 4, 7) else 0.118) * strength
            if n < 45:
                n += 12
            h.note(beat, "short", n, 0.961, vel, -0.144, 0.0017, 0.126)
            if not quiet and i in (2, 3, 5, 7):
                h.note(
                    beat + 0.016,
                    "bows",
                    n + 12 if n <= 62 else n,
                    0.858,
                    vel * 0.714,
                    0.389,
                    0.004,
                    0.127,
                )
        for pulse, amp, tone in [
            (0, 0.331, 0.847),
            (2.48, 0.173, 0.914),
            (3.0, 0.241, 1.061),
        ]:
            h.hit(
                t + pulse, "impact" if pulse == 0 else "bassDrum", amp * strength, tone
            )
        if not quiet:
            for k in [1.5, 2.0, 3.5]:
                h.hit(
                    t + k, "tom", 0.137 * strength, 0.94 if k == 2.0 else 1.144, 0.526
                )
            if not watch or j >= 22:
                h.hit(t + 2, "drum", 0.174 * strength, 0.715, -0.369)
                if j % 4 == 3:
                    h.hit(t + 3.5, "drum", 0.146, 0.841, -0.398)
                    h.hit(t + 3.75, "drum", 0.115, 0.869, -0.292)
            if j % 8 == 0:
                h.hit(t, "resonance", 0.163, 0.812, 0.137, 9)
                h.hit(t, "gong", 0.193, 0.963, -0.412, 16)
            if j % 4 == 3:
                h.hit(t + 1, "roll", 0.171, 0.87, 0.14, 2.985)
        if j >= 7 and j % 8 == 7 and j < 31:
            h.hit(t - 3, "swell", 0.071, 1.673, 0.14, 7)
        if not quiet:
            for k in [0, 1.5, 3.0]:
                h.note(
                    t + k,
                    "brass",
                    bass + 12,
                    1.017,
                    (0.175 if k == 0 else 0.109) * strength,
                    0.141,
                    0.002,
                    0.143,
                )
            if j in (11, 21, 23, 26, 29):
                h.hit(t + 3, "anvil", 0.086, 0.449, 0.497)
        elif watch:
            h.hit(t, "herd", 0.047, 0.639, 0.593)
    calls = [
        (0, 50, 2.976),
        (3, 57, 2.671),
        (5.51, 53, 1.916),
        (7.33, 52, 1.214),
        (8.35, 50, 3.727),
        (12, 48, 3.655),
        (16, 50, 4.651),
        (20, 57, 3.667),
        (24, 55, 2.78),
        (26.89, 53, 1.627),
        (28, 52, 3.916),
    ]
    for start in [0, 32, 64, 96]:
        for i, (t, m, b) in enumerate(calls):
            if start == 64 and i in (0, 1, 2):
                continue
            if start == 32 and i > 7:
                continue
            strength = 0.246 if start != 64 else 0.157
            h.note(
                start + t,
                "cello" if watch else "horn",
                m,
                b + 0.216,
                strength,
                0.233,
                0.054,
                0.217,
            )
            if not watch and start in (32, 96):
                h.pair(start + t, m + 12, b + 0.177, 0.192)
            if watch and start != 0:
                h.note(start + t, "reed", m + 12, b + 0.087, 0.136, -0.18, 0.077, 0.22)
        h.hit(start + 28, "frame", 0.167, 0.825, 0.39, 6)
    return h.finish(-17.68 if watch else -17.24)


def publish():
    tracks = {
        "meadow": crossing(),
        "echo": crypt(),
        "charge": pursuit(),
        "watch": pursuit(True),
    }
    text = json.dumps(tracks, separators=(",", ":"))
    (root / "assets/music.js").write_text(
        "// Original loop stems. Sources in tools/music.py.\nwindow.valleyMusic="
        + text
        + ";\n"
    )


if __name__ == "__main__":
    publish()
