"""Close listening cut for the volume-lighting demonstration. No dialogue."""

import base64
import io
import json
import os
from pathlib import Path

import numpy as np
import pyloudnorm as loud
import soundfile as sf
from scipy import signal

S = 48000
duration = 21
shape = (S * duration, 2)
mix = np.zeros(shape, dtype="f")
out = Path(os.getenv("FILM_WORK", "raw"))
base = Path(__file__).resolve().parents[2]


def bank(path, key):
    body = (base / "assets" / path).read_text().split("window." + key + "=")[1]
    return json.loads(body.strip().strip(";"))


field = bank("field.js", "fieldAudio")
fx = bank("wild/timbres.js", "timbres")
orchestra = bank("music.js", "valleyMusic")


def read(row):
    a, sr = sf.read(
        io.BytesIO(base64.b64decode(row[-1])), always_2d=True, dtype="float32"
    )
    if a.shape[1] == 1:
        a = np.repeat(a, 2, axis=1)
    return signal.resample_poly(a, S, sr, axis=0).astype("f") if sr != S else a


def sound(row, start, gain, tail=0, lead=0, pan=0, speed=1, attack=0.007, release=0.24):
    source = read(row)
    src = source[round(lead * S) :]
    if speed != 1:
        src = signal.resample_poly(src, 1000, round(1000 * speed), axis=0)
    ix = round(start * S)
    n = min(len(src), round((tail or duration) * S), len(mix) - ix)
    left = min(int(attack * S), n // 2)
    right = min(int(release * S), n // 2)
    x = src[:n].copy()
    x[:left] *= np.sin(np.linspace(0, np.pi / 2, left))[:, None]
    x[-right:] *= np.cos(np.linspace(0, np.pi / 2, right))[:, None]
    # Preserve the recorded dynamics within each cue.
    mix[ix : ix + n] += x * np.array([1 - pan, 1 + pan]) * gain


sound(orchestra["echo"], 0, 0.317, 21, 4.1, attack=1, release=2)
sound(field["night"], 0, 0.127, 9.6, 0, 0.14, attack=0.5, release=1.17)
sound(field["river"], 0, 0.104, 9.6, 0.51, 0.336, attack=1.3, release=0.787)
for t, vol, speed, pan, tail in [
    (0, 0.743, 1.031, 0.03, 6.3),
    (5.47, 0.571, 0.973, 0.34, 4.63),
    (9.4, 0.519, 0.914, -0.17, 4.33),
    (12.85, 0.414, 0.733, -0.074, 3.6),
    (15.825, 0.639, 0.851, 0.23, 5.175),
]:
    sound(field["fire"], t, vol, tail, 0.138, pan, speed, attack=0.311, release=0.461)
sound(fx["order"], 12.91, 0.086, 2.918, 0, 0.046, 0.843)
sound(fx["bump"], 14.324, 0.37, 0.634)
sound(fx["ring"], 14.41, 0.118, 0.8, 0, 0.157, 0.466)
sound(field["river"], 13.84, 0.183, 1.952, 0.711, -0.019, 0.389, attack=0.369)
sound(field["night"], 15.9, 0.169, 5.1, 0.54, 0.062, attack=0.344)
sound(fx["bell"], 18.556, 0.139, 0.95, 0, 0.19, 0.933)
sound(field["bells"], 16, 0.376, 4.8, 0.56, 0.21, 0.924, attack=0.38)
sound(field["moo3"], 17.136, 0.173, 1.952, 0, -0.24)
for i in range(7):
    sound(
        fx["hoof" + str(i % 3)],
        19.682 + i * 0.169,
        0.254,
        0.232,
        0,
        0.281 - 0.107 * i,
        1 + 0.038 * (i % 3),
    )
x = signal.sosfilt(
    signal.butter(2, 42, btype="highpass", fs=S, output="sos"), mix, axis=0
)
x[:13100] *= np.linspace(0, 1, 13100)[:, None]
x[-30000:] *= np.linspace(1, 0, 30000)[:, None]
meter = loud.Meter(S)
x *= 10 ** ((-18.46 - meter.integrated_loudness(x)) / 20)
x /= max(1.0, np.max(abs(x)) / 0.889)
print(
    "Hearth",
    len(x) / S,
    meter.integrated_loudness(x),
    "LUFS",
    np.max(abs(x)),
    flush=True,
)
sf.write(out / "fire-bus.wav", x, S, subtype="PCM_24")
