"""Bake the alpine watershed beyond the navigable valley. Units are metres."""

import base64
import json
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

rng = np.random.default_rng(809234)
N = 1260
span = 456
Z, X = np.mgrid[0:N, 0:N].astype("f") * 2 * span / (N - 1) - span


def noise(m, warp=0):
    n = round(2 * span / m)
    a = rng.normal(0, 1, (n, n)).astype("f")
    if warp:
        return map_coordinates(
            a,
            [
                (Z + warp * dz + span) * (n - 1) / (2 * span),
                (X + warp * dx + span) * (n - 1) / (2 * span),
            ],
            order=3,
            mode="reflect",
        )
    return zoom(a, N / n, order=3, mode="reflect")


def fade(a, b, x):
    v = np.clip((x - a) / (b - a), 0, 1)
    return v * v * (3 - 2 * v)


# Distort the crest lines at three scales before rainfall, rather than
# scattering disconnected cones along the edge of the visible area.
dx, dz = [18 * noise(89) + 5 * noise(19) + 1.2 * noise(4) for _ in range(2)]
u, v = X + dx, Z + dz
range_height = np.zeros_like(X)
caps = [
    (-272, -37, 106, 65),
    (-177, -208, 149, 71),
    (-26, -301, 78, 62),
    (91, -231, 102, 41),
    (177, -234, 139, 71),
    (296, -161, 87, 42),
    (296, 13, 115, 76),
    (232, 112, 71, 46),
    (263, 219, 135, 67),
    (141, 263, 120, 73),
    (21, 289, 92, 78),
    (-121, 290, 147, 63),
    (-238, 165, 99, 55),
    (-357, 135, 146, 84),
    (-324, -242, 143, 94),
    (-64, -407, 142, 119),
    (376, 21, 169, 96),
    (-122, 378, 132, 79),
]
for x, z, y, r in caps:
    dist = np.sqrt(((u - x) / r) ** 2 + ((v - z) / r) ** 2)
    range_height = np.maximum(range_height, y * np.exp(-1.13 * dist**1.14))
land = range_height + 22
for scale, amount, curl in [
    (83, 19, 0.91),
    (42, 13, 0.63),
    (20, 6.83, 0.53),
    (8, 3.42, 0.16),
    (3.5, 1.83, 0.043),
    (1.5, 0.93, 0),
]:
    ridge = 1 - np.abs(noise(scale, curl))
    land += amount * (ridge - 0.1) * np.clip(range_height / 74 + 0.22, 0.47, 1.3)
d = np.maximum(abs(X), abs(Z))
land = land * fade(159, 214, d) * fade(449, 386, d)
# Semi-Lagrangian runoff. Transport sediment down the steepest neighbouring
# slope. Deposition is strongest as the slope relaxes or the flow diverges.
runoff = np.ones_like(land)
scour = np.zeros_like(land)
for i in range(44):
    low = land.copy()
    src = np.arange(N * N, dtype=np.int32).reshape(N, N)
    target = src.copy()
    for offset in [-1, 1, -N, N, -1 - N, -1 + N, 1 - N, 1 + N]:
        other = np.roll(land, -offset)
        m = other < low
        low[m] = other[m]
        target[m] = src[m] + offset
    slope = land - low
    cap = np.maximum(slope, 0.0) ** 0.73 * (runoff**0.34)
    flow = np.minimum(np.maximum(0, cap - 0.207) * 0.025, slope * 0.36)
    scour += flow
    moved = np.bincount(
        target.ravel() % (N * N), weights=flow.ravel(), minlength=N * N
    ).reshape(N, N)
    land -= flow
    land += moved * 0.54
    runoff = 1.0 + 0.969 * np.bincount(
        target.ravel() % (N * N), weights=runoff.ravel(), minlength=N * N
    ).reshape(N, N).astype("f")
    if i % 3 == 0:
        land += 0.094 * (gaussian_filter(land, 1.0) - land)
land = gaussian_filter(land, 0.58)
land *= 1.0 - 0.369 * np.exp(-(((Z - 7) / 71.0) ** 2)) * fade(193, 289, abs(X))
land = np.maximum(land, 0)
land[d <= 157] = 0
occlude = sum((land - gaussian_filter(land, r)) / r for r in [2, 9, 21]) * 0.14
occlude += np.maximum(land - gaussian_filter(land, 1), 0) * 0.154
ao = np.clip(0.795 + occlude, 0, 1)
ao[land <= 0] = 0


def enc(array):
    return base64.b64encode(zlib.compress(array.tobytes(), 8)).decode()


y = np.rint(land * 179).astype("<u2")
y[:, 1:] = (y[:, 1:].astype(np.int32) - y[:, :-1]).astype("<u2")
a = np.rint(ao * 127).astype("u1")
data = {"span": span, "size": N, "H": enc(y), "A": enc(a)}
out = Path(__file__).resolve().parents[2] / "assets/wild/heights.js"
out.write_text(
    "// Generated offline by tools/frontier/ridges.py\nwindow.peaks="
    + json.dumps(data, separators=(",", ":"))
    + ";\n"
)
print(out, len(out.read_bytes()), np.percentile(land[d > 200], [50, 90, 95, 99, 100]))
