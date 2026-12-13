"""Author the new Rizzi face. No camera or landmark detector in the game.
Place a neutral, front-facing reference gaze.png and the MediaPipe supporting
files in the source directory. Construct an articulated 3D mesh in metres with
anatomical eyelid and mouth loops. Emit deltas relative to the bound face.
"""

import base64
import json
import os
import subprocess
import zlib
from collections import Counter
from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

root = Path(__file__).resolve().parents[2]
kit = Path(os.environ["VALLEY_FACE"])
task = kit / "face_landmarker.task"
image = kit / "gaze.png"
topology = kit / "canonical_face_model.obj"
opt = vision.FaceLandmarkerOptions(
    base_options=python.BaseOptions(model_asset_path=str(task))
)


def detect(detector, frame):
    result = detector.detect(frame)
    if len(result.face_landmarks) != 1:
        raise ValueError("Missing frontal face")
    return np.array([(q.x, q.y, q.z) for q in result.face_landmarks[0]]) * 1254


def mould(p, subdivisions=2, fit=False):
    src = p.copy()
    if fit:
        centre = p[[468, 473]].mean(0)
        ratio = 0.37 * 608 / (p[454, 0] - p[234, 0]) + 0.63 * 711 / (
            p[152, 1] - p[10, 1]
        )
        p = (p - centre) * ratio + np.array([635.0, 514.0, 1.0])
    faces = np.array(
        [
            [int(z.split("/")[0]) - 1 for z in line.split()[1:]]
            for line in topology.read_text().splitlines()
            if line.startswith("f ")
        ]
    )
    edges = Counter(tuple(sorted(e)) for t in faces for e in zip(t, np.roll(t, 1)))
    perimeter = [e for e, c in edges.items() if c == 1]
    ring = list(perimeter.pop())
    while perimeter:
        edge = next(e for e in perimeter if ring[-1] in e)
        perimeter.remove(edge)
        ring.append(sum(edge) - ring[-1])
    ring = ring[:-1]
    eyes = [
        [
            [33, 246, 161, 160, 159, 158, 157, 173, 133],
            [33, 7, 163, 144, 145, 153, 154, 155, 133],
        ],
        [
            [362, 398, 384, 385, 386, 387, 388, 466, 263],
            [362, 382, 381, 380, 374, 373, 390, 249, 263],
        ],
    ]
    lips = [
        [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308],
        [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
    ]
    for item in eyes + [lips]:
        faces = faces[~np.isin(faces, np.asarray(item)).all(1)]
    # Project the reconstructed surface onto the rest-pose skull. The photo is
    # UV data. It is never used as a camera-facing plane or a sprite animation.
    U, V, D = p[:468].T
    x = (U - 635.0 - (V - 514) * 0.009) * 0.000232
    y = 0.067 + (516.0 - V) * 0.000222
    z = 0.087 - D * 0.000213 + (V - 510.0) * 0.000027

    def sat(x):
        return np.clip(x, 0, 1)

    def smooth(a, b, v):
        t = sat((v - a) / (b - a))
        return t * t * (3 - 2 * t)

    uv = src[:468, :2].copy() / 1254
    # Calibrate the eye sockets in 3D, preserving the shape of both corners.
    eyes_out = []
    for k, (upper, lower) in enumerate(eyes):
        c = (x[upper[0]] + x[upper[-1]]) * 0.5
        yc = 0.0674
        eyes_out.append([round(c, 6), yc, 0.07737])
        for ii in [*upper, *lower]:
            r = ((x[ii] - c) / 0.01765) ** 2 + ((y[ii] - yc) / 0.01672) ** 2
            z[ii] = 0.07737 + 0.014232 * np.sqrt(max(0.015, 1 - r)) + 0.00028
            uv[ii, 1] += -0.0026 if ii in upper else 0.0017
        for i in range(1, 8):
            a, b = upper[i], lower[i]
            u = (x[a] + x[b]) * 0.5
            x[a] = 0.483 * u + 0.517 * x[a]
            x[b] = 0.483 * u + 0.517 * x[b]
    for i in lips[0][1:-1]:
        uv[i, 1] -= 0.0009
    for i in lips[1][1:-1]:
        uv[i, 1] += 0.0011
    v = np.column_stack((x, y, z))
    # Roll beyond the temples, chin and forehead into the skull, so profiles
    # meet the neck behind the cheekbone without a visible seam.
    mid = np.asarray(ring)
    n = len(mid)
    layers = [v]
    maps = [uv]
    for i, t in enumerate([0.26, 0.52, 0.78, 1.0]):
        a = v[mid].copy()
        u = uv[mid].copy()
        crown = smooth(0.084, 0.124, a[:, 1])
        jaw = smooth(0.032, -0.044, a[:, 1])
        a[:, 1] += t * (0.063 * crown + 0.052 * jaw) - 0.0046 * np.sin(t * np.pi) * jaw
        a[:, 0] *= 1.0 + 0.071 * np.sin(np.pi * t) - 0.26 * jaw * t - 0.14 * t * t
        a[:, 2] -= t * (0.078 + 0.064 * crown + 0.039 * jaw)
        centre = [0.48, 0.51]
        u += t * 0.128 * (np.array(centre) - u)
        start = len(v) + i * n
        prev = mid if i == 0 else np.arange(start - n, start)
        new = np.arange(start, start + n)
        strip = np.vstack(
            (
                np.column_stack((prev, np.roll(prev, -1), new)),
                np.column_stack((np.roll(prev, -1), np.roll(new, -1), new)),
            )
        )
        a0, b0 = prev[0], prev[1]
        if any(
            a0 in tri and np.roll(tri, -1)[list(tri).index(a0)] == b0 for tri in faces
        ):
            strip = strip[:, ::-1]
        faces = np.concatenate((faces, strip))
        layers.append(a)
        maps.append(u)
    v = np.vstack(layers)
    uv = np.vstack(maps)
    # Use anatomical falloff for the mandible, lip recoil, brows and eye closure.
    X, Y, Z = v.T
    u = np.abs(X)
    jaw = smooth(0.033, -0.018, Y) * smooth(0.005, 0.062, Z)
    oral = np.exp(-((X / 0.027) ** 2 + ((Y + 0.003) / 0.023) ** 2)) * smooth(
        0.056, 0.091, Z
    )
    lower = smooth(-0.0003, -0.008, Y)
    lower[lips[0]] = 0
    lower[lips[1]] = 1
    lower[[78, 308]] = 0.48
    say = np.column_stack(
        (
            -0.044 * X * oral,
            -0.012 * jaw * lower - 0.009 * oral * lower + 0.0031 * oral * (1 - lower),
            -0.0046 * jaw * lower + 0.001 * oral,
        )
    )
    pucker = np.column_stack((-X * 0.489 * oral, 0.0008 * oral, 0.0107 * oral))
    corners = smooth(0.002, 0.027, u) * oral
    smile = np.column_stack(
        (np.sign(X) * 0.0097 * corners, 0.0181 * corners, -0.003 * oral)
    )
    brow = (
        smooth(0.069, 0.078, Y)
        * np.exp(-(((u - 0.027) / 0.023) ** 2 + ((Y - 0.084) / 0.017) ** 2))
        * smooth(0.039, 0.084, Z)
    )
    lift = np.column_stack((X * 0.038 * brow, 0.0107 * brow, 0.002 * brow))
    tense = np.column_stack((-X * 0.215 * brow, -0.00513 * brow, 0.00074 * brow))
    blink = np.zeros_like(v)
    for k, (upper, bottom) in enumerate(eyes):
        c = eyes_out[k][0]
        for i in range(1, 8):
            a, b = upper[i], bottom[i]
            spot = v[a] * 0.21 + v[b] * 0.79
            spot[2] = 0.07833 + 0.01425 * np.sqrt(
                max(
                    0.021,
                    1.0
                    - ((spot[0] - c) / 0.01765) ** 2
                    - ((spot[1] - 0.0674) / 0.01672) ** 2,
                )
            )
            blink[a] = spot - v[a]
            blink[b] = spot - v[b]
            blink[a, 1] -= 0.000241
            blink[b, 1] += 0.000241
    # Cache the influence of the immediate eyelid fold.
    for i in range(468):
        if np.linalg.norm(blink[i]) > 0:
            continue
        b = np.argmin(np.linalg.norm(v[i] - v[np.ravel(eyes)], axis=1))
        b = np.ravel(eyes)[b]
        dist = np.linalg.norm(v[i] - v[b])
        if dist < 0.0063:
            blink[i] = blink[b] * (1 - dist / 0.0063) * 0.694
    keys = [say, pucker, smile, lift, tense, blink]
    # One smooth subdivision with a narrow bevel around the open boundaries.
    # Original 468 indices remain the anchors for the cornea and dental arch.
    packed = np.column_stack([v, uv, *keys])
    for level in range(subdivisions):
        count = len(packed)
        a, b, c = faces.T
        edge = np.vstack((faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]))
        opposite = np.concatenate((c, a, b))
        edge.sort(axis=1)
        uniq, rev, num = np.unique(
            edge, axis=0, return_inverse=True, return_counts=True
        )
        rev = rev.ravel()
        sums = np.zeros((len(uniq), packed.shape[1]))
        np.add.at(sums, rev, packed[opposite])
        wall = packed[uniq[:, 0]] + packed[uniq[:, 1]]
        inserted = wall * 0.5
        inserted[num == 2] = wall[num == 2] * 0.375 + sums[num == 2] * 0.125
        val = np.zeros(len(packed))
        neigh = np.zeros_like(packed)
        for i in [0, 1]:
            np.add.at(neigh, uniq[:, i], packed[uniq[:, 1 - i]])
            np.add.at(val, uniq[:, i], 1)
        blend = np.full(len(packed), 0.186)
        blend[np.ravel(uniq[num == 1])] = 0.0
        packed += blend[:, None] * (neigh / np.maximum(1, val)[:, None] - packed)
        d, e, f = np.split(rev + count, 3)
        faces = np.vstack(
            [np.column_stack(t) for t in [(a, d, f), (d, b, e), (f, e, c), (d, e, f)]]
        )
        packed = np.vstack((packed, inserted))

    def b64(data):
        return base64.b64encode(data).decode()

    def pack(a):
        return b64(zlib.compress(a.tobytes(), 8))

    data = {
        "p": pack(np.rint(packed[:, :3] * 100000).astype("<i2")),
        "uv": pack(np.rint(packed[:, 3:5] * 65535).astype("<u2")),
        "tri": pack(faces.astype("<u2")),
        "morphs": [
            pack(np.rint(packed[:, 5 + j * 3 : 8 + j * 3] * 200000).astype("<i2"))
            for j in range(len(keys))
        ],
        "centres": eyes_out,
        "eyes": eyes,
        "lips": lips,
    }
    return data


def single():
    with vision.FaceLandmarker.create_from_options(opt) as detector:
        p = detect(detector, mp.Image.create_from_file(str(image)))
    data = mould(p)
    colour = subprocess.check_output(
        ["magick", str(image), "-strip", "-quality", "94", "webp:-"]
    )
    data = {"map": base64.b64encode(colour).decode(), **data}
    out = root / "assets/wild/portrait.js"
    out.write_text(
        "// Rizzi. Original game design and derived 3D mesh. See CREDITS.md.\nwindow.likeness="
        + json.dumps(data, separators=(",", ":"))
        + ";\n"
    )
    print(out, len(out.read_bytes()))


if __name__ == "__main__":
    single()
