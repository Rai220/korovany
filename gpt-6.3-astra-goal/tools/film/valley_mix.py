"""One copy of each voice, referencing the same samples used by both rigs."""

from pathlib import Path
import base64
import io
import json
import sys
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

out = Path(sys.argv[1])
shots = json.loads(sys.argv[2])
speech = json.loads(
    (Path(__file__).resolve().parents[2] / "assets/voices.js")
    .read_text()
    .split("window.lines=", 1)[1]
    .strip()
    .rstrip(";")
)
hz = 48000
seconds = sum(s[2] for s in shots)
music, rate = sf.read(out / "travel.mp3", always_2d=True, dtype="float32")
if rate != hz:
    music = signal.resample_poly(music, hz, rate, axis=0)
size = round(seconds * hz)
music = music[:size]
meter = pyln.Meter(hz)
music *= 10 ** ((-23.12 - meter.integrated_loudness(music)) / 20)
dub = np.zeros(size, dtype=np.float32)
offset = 0
for shot in shots:
    if len(shot) > 3:
        k = shot[3]
        voice, rate = sf.read(io.BytesIO(base64.b64decode(speech[k][-1])))
        at = round((offset + 0.171) * hz)
        assert rate == hz and len(voice) < (shot[2] - 0.18) * hz
        dub[at : at + len(voice)] = voice * 0.986
    offset += shot[2]
music *= np.interp(
    np.arange(size) / hz, [0, 19.81, 20.8, seconds], [0.418, 0.418, 1.0, 1.0]
)[:, None]
mix = music + dub[:, None]
assert np.abs(mix).max() < 0.956
sf.write(out / "cast.wav", mix, hz, subtype="PCM_24")
print("Side-by-side", seconds, "s,", round(meter.integrated_loudness(mix), 2), "LUFS")
