"""Bake geodesic joint weights for the eight fighters in folk.js.

The imported meshes were sculpted as one piece. Solve on the surface,
not in ambient space: a man's tunic must not follow his passing hand.
Weld UV seams first and quantise only after normalisation. No source
models or external services are needed to repeat this step.
"""

import base64
import json
import zlib
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix, diags
from scipy.sparse.csgraph import dijkstra

ROOT = Path(__file__).resolve().parents[2] / "assets" / "wild"
PACK = json.loads(
    (ROOT / "folk.js").read_text().split("wildPacks.folk=")[-1].rstrip(" ;\n")
)

# Waist x/z, neck height/z, distance to ankle, shoulder, elbow, hand
# and the point of the prop. Measurements in the original rest space.
FITS = {
    "legion": [
        [0.047, -0.057, 1.623, -0.012, 0.169],
        [
            [-0.171, 1.493, -0.044],
            [-0.276, 1.232, -0.066],
            [-0.289, 0.958, 0.012],
            [-0.576, 0.226, 0.322],
        ],
        [
            [0.264, 1.493, -0.045],
            [0.352, 1.287, -0.071],
            [0.337, 1.161, 0.187],
            [0.478, 1.109, 0.198],
        ],
    ],
    "ash": [
        [0.079, -0.106, 1.716, -0.051, 0.238],
        [
            [-0.213, 1.553, -0.103],
            [-0.288, 1.307, -0.064],
            [-0.336, 1.026, 0.006],
            [-0.751, 0.272, 0.611],
        ],
        [
            [0.344, 1.553, -0.081],
            [0.467, 1.332, -0.041],
            [0.438, 1.091, 0.173],
            [0.566, 1.087, 0.239],
        ],
    ],
    "rogue": [
        [0.018, 0.02, 1.393, 0.182, 0.436],
        [
            [-0.219, 1.322, 0.044],
            [-0.519, 1.164, 0.056],
            [-0.757, 0.939, 0.084],
            [-0.777, 0.89, 0.086],
        ],
        [
            [0.227, 1.322, 0.044],
            [0.522, 1.164, 0.056],
            [0.757, 0.939, 0.084],
            [0.774, 0.89, 0.086],
        ],
    ],
    "dusk": [
        [0.017, -0.047, 1.546, 0.043, 0.246],
        [
            [-0.181, 1.416, -0.05],
            [-0.253, 1.233, -0.066],
            [-0.316, 0.978, -0.044],
            [-0.628, 0.626, -0.277],
        ],
        [
            [0.187, 1.425, -0.044],
            [0.34, 1.248, -0.056],
            [0.217, 1.109, 0.158],
            [0.631, 0.779, -0.275],
        ],
    ],
    "queen": [
        [0, -0.024, 1.53, 0.016, 0.157],
        [
            [-0.174, 1.434, -0.026],
            [-0.267, 1.228, -0.036],
            [-0.314, 0.944, 0.016],
            [-0.327, 0.881, 0.008],
        ],
        [
            [0.174, 1.434, -0.026],
            [0.267, 1.228, -0.036],
            [0.314, 0.944, 0.016],
            [0.327, 0.881, 0.008],
        ],
    ],
    "deserter": [
        [0.011, 0.045, 1.557, 0.087, 0.202],
        [
            [-0.303, 1.426, 0.043],
            [-0.463, 1.212, 0.078],
            [-0.501, 0.963, 0.168],
            [0.49, 0.505, 0.453],
        ],
        [
            [0.303, 1.426, 0.044],
            [0.462, 1.212, 0.071],
            [0.498, 0.957, 0.149],
            [0.479, 0.899, 0.164],
        ],
    ],
    "lord": [
        [0.031, -0.069, 1.701, -0.026, 0.249],
        [
            [-0.244, 1.624, -0.072],
            [-0.342, 1.358, -0.076],
            [-0.431, 1.333, 0.187],
            [-0.501, 1.932, 0.24],
        ],
        [
            [0.316, 1.625, -0.067],
            [0.392, 1.298, -0.054],
            [0.428, 1.183, 0.141],
            [0.412, 1.113, 0.26],
        ],
    ],
    "ranger": [
        [0, -0.014, 1.482, 0.014, 0.141],
        [
            [-0.194, 1.348, -0.045],
            [-0.27, 1.156, -0.05],
            [-0.276, 0.867, 0.142],
            [-0.774, 1.04, 0.162],
        ],
        [
            [0.194, 1.348, -0.045],
            [0.27, 1.156, -0.05],
            [0.276, 0.867, 0.142],
            [0.774, 1.04, 0.162],
        ],
    ],
}


def read_mesh(key, level):
    count, index_count, data = PACK[key]["lod"][level]
    raw = zlib.decompress(base64.b64decode(data))
    p = np.frombuffer(raw, "<u2", count * 3).reshape((-1, 3))
    q, idx = np.unique(p, axis=0, return_inverse=True)
    idx = idx.flatten()
    v = (q / 65535 - [0.5, 0, 0.5]) * PACK[key]["size"]
    tri = idx[
        np.frombuffer(raw, "<u2", index_count, offset=(12 if level else 13) * count)
    ].reshape((-1, 3))
    x, y = tri.flatten(), np.roll(tri, -1, axis=1).flatten()
    length = np.linalg.norm(v[x] - v[y], axis=1)
    g = csr_matrix((length, (x, y)), shape=(len(v),) * 2)
    return v, g.maximum(g.T), idx, tri


def samples(key):
    (x, z, y, h, leg), right, left = FITS[key]
    waist = y * 0.593

    def segment(a, b, num=7):
        return np.linspace(a, b, num).tolist()

    anchors = {
        "hip": [[x, waist, z], [x - 0.097, waist, z], [x + 0.097, waist, z]],
        "spine": [[x, waist + 0.096, z], [x, waist + 0.17, z]],
        "chest": [
            [x, y - 0.185, z],
            [x, y - 0.287, z],
            [x + 0.116, y - 0.21, z],
            [x - 0.116, y - 0.21, z],
        ],
        "neck": [[x, y + 0.012, h]],
        "skull": [[x, y + 0.111, h], [x, y + 0.197, h]],
        "cape": [],
    }
    if key in ("queen", "legion", "dusk", "rogue"):
        for s in (-1, 1):
            anchors["hip"] += segment(
                [x + 0.086 * s, waist + 0.051, z], [x + 0.182 * s, waist + 0.016, z]
            )
    if key == "ash":
        anchors["cape"] = segment([x, 1.34, -0.306], [x, 0.353, -0.371])
        for a in [-0.26, 0.26]:
            anchors["cape"] += segment([x + a, 1.14, -0.314], [x + a, 0.411, -0.396])
    if key == "queen":
        # The spare blade remains on the hip.
        anchors["hip"] += segment([-0.129, 1.128, 0.035], [-0.374, 0.36, -0.176])
        anchors["skull"] += [[0, 1.88, -0.112]]
    if key == "rogue":
        for side in (-1, 1):
            anchors["hip"] += segment(
                [side * 0.224, 0.969, -0.181], [side * 0.533, 0.912, -0.184]
            )
    for s, arm in ((-1, right), (1, left)):
        shoulder, elbow, wrist, tip = np.array(arm)
        k = str(s)
        anchors["arm" + k] = segment(
            0.91 * shoulder + 0.09 * elbow, 0.74 * elbow + 0.26 * shoulder
        )
        anchors["forearm" + k] = segment(
            0.76 * elbow + 0.24 * wrist, 0.74 * wrist + 0.26 * elbow
        )
        grip = anchors["wrist" + k] = segment(wrist, tip, 16)
        if s == 1 and key in ("ash", "lord", "legion"):
            bounds = {
                "ash": ([0.482, 1.312, 0.114], [0.697, 0.844, 0.323]),
                "lord": ([0.32, 1.431, 0.257], [0.569, 0.785, 0.411]),
                "legion": ([0.504, 1.365, 0.048], [0.551, 0.808, 0.232]),
            }
            grip += segment(*bounds[key], 13)
        if s == -1 and key == "lord":
            grip += segment([-0.467, 1.901, -0.376], [-0.467, 1.901, 0.467], 16)
            grip += segment(wrist, [-0.417, 0.75, 0.223], 9)
        if s == -1 and key == "ash":
            grip += segment([-0.333, 0.985, -0.022], [-0.273, 1.265, -0.56])
        if s == -1 and key == "deserter":
            grip += segment([0.13, 0.413, 0.46], [0.641, 0.836, 0.436])
            grip += segment([0.145, 0.471, 0.417], [0.535, 0.235, 0.437])
        if key == "ranger":
            grip += segment(wrist, [0, 0.837, 0.164])
        upper = [x + s * leg * 0.676, waist - 0.145, z]
        knee = [x + s * leg, 0.526, z + 0.034]
        ankle = [x + s * leg, 0.13, z]
        if key == "rogue":
            knee = [x + s * 0.442, 0.476, 0.192]
            ankle = [x + s * 0.538, 0.14, -0.036]
        anchors["thigh" + k] = segment(
            upper, np.array(knee) * 0.817 + np.array(upper) * 0.183
        )
        anchors["calf" + k] = segment(
            np.array(knee) * 0.795 + np.array(ankle) * 0.205,
            [ankle[0], 0.209, ankle[2]],
        )
        anchors["foot" + k] = [
            [ankle[0], 0.086, ankle[2]],
            [ankle[0] + s * 0.036, 0.056, ankle[2] + 0.121],
        ]
    return anchors


def weights(key, level):
    v, g, order, tri = read_mesh(key, level)
    anchors = samples(key)
    # Give each surface seed to its nearest centreline, then propagate
    # from the high-confidence part of each region across triangle edges.
    cost = []
    for refs in anchors.values():
        if not refs:
            cost.append(np.full(len(v), 1000.0))
        else:
            cost.append(
                np.linalg.norm(v[:, None, :] - np.array(refs), axis=-1).min(axis=1)
            )
    cost = np.array(cost)
    radius = cost.min(axis=0)
    names = list(anchors)
    result = []
    for j, name in enumerate(names):
        tolerance = 0.134
        if name.startswith(("arm", "forearm")):
            tolerance = 0.094
        if name.startswith("wrist"):
            tolerance = 0.077
        if name in ("hip", "spine", "chest"):
            tolerance = 0.207 if key != "rogue" else 0.17
        if name == "cape":
            tolerance = 0.108
        seed = np.where((cost[j] <= radius + 0.0001) & (cost[j] < tolerance))[0]
        if not len(seed):
            result.append(np.minimum(2 * cost[j], 10))
            continue
        geo = dijkstra(g, indices=seed, min_only=True, directed=False)
        geo = np.where(np.isfinite(geo), geo, cost[j])
        result.append(0.83 * geo + 0.39 * cost[j])
    field = np.array(result).T
    # Several meshes weld an accessory to the cloth behind it. Separate
    # just those short bridges before diffusion. Keep shoulders continuous.
    x, y, z = v.T
    part = field.argmin(axis=1)
    cut = np.zeros(len(tri), bool)
    sides = []
    for s in (-1, 1):
        arm = names.index("arm" + str(s))
        wrist = arm + 2
        mask = (part >= arm) & (part <= wrist)
        if key == "deserter" and s < 0:
            # The haft runs just in front of the belt.
            haft = (
                (abs(y - (0.726 - 0.442 * x)) < 0.092)
                & (z > 0.178 + 0.28 * (x + 0.14))
                & (x < 0.31)
            )
            mask |= haft | ((x > 0.088) & (y < 0.861) & (z > 0.293))
            mask &= ~((x > -0.382) & (z < 0.177 + 0.24 * (x + 0.166)) & (y < 1.0))
        if key == "ranger":
            mask &= (abs(x) > 0.224) | ((abs(y - 0.821) < 0.034) & (z > 0.118))
        if key == "ash" and s < 0:
            mask &= ~((z < -0.192) & (x > -0.333) & (y < 1.13))
        if key == "legion" and s < 0:
            # The outside edge of the boot extends to x = -0.266 m.
            # The lowest point of the object in the palm is at y = .226.
            # Do not cut boot triangles or seed them from the wrist.
            mask |= (x < -0.255) & (y < 1.19)
            mask &= y > 0.162
            mask &= ~((x > -0.21) & (y < 1.166))
        low = (part == wrist) | (y < FITS[key][2 if s == 1 else 1][2][1] + 0.071)
        weak = (part == wrist) & (y < 1.262)
        if key == "dusk" and s > 0:
            mask |= (x > 0.142) & (y > 1.04) & (y < 1.19) & (z > 0.143)
        if key == "legion" and s < 0:
            low |= y < 1.174
        if key == "ranger":
            mask &= x * s > 0
        sides.append(mask)
        if key == "ranger":
            continue
        mix = mask[tri].sum(axis=1)
        cut |= (mix > 0) & (mix < 3) & (low[tri].all(axis=1) | weak[tri].any(axis=1))
    if key == "ranger":
        core = ~(sides[0] | sides[1]) & (y < 1.107)
        for s in (-1, 1):
            arm = names.index("arm" + str(s))
            field[core, arm : arm + 3] = 10.0
    if cut.any():
        good = tri[~cut]
        u, b = good.flatten(), np.roll(good, -1, axis=1).flatten()
        g = csr_matrix((np.linalg.norm(v[u] - v[b], axis=1), (u, b)), shape=g.shape)
        g = g.maximum(g.T)
        for side, mask in zip((-1, 1), sides):
            arm = names.index("arm" + str(side))
            end = FITS[key][1 if side < 0 else 2][2][1]
            core = (y < end + 0.118) | (part == arm + 2)
            idx = np.where(core & mask)[0]
            others = [j for j in range(field.shape[1]) if j < arm or j > arm + 2]
            field[np.ix_(idx, others)] = 30
            field[(~mask) & (y < end + 0.109), arm : arm + 3] = 30
            if key == "deserter" and side < 0:
                field[mask & (x > -0.397) & (y < 1.0), arm + 2] = -0.31
    if key == "legion":
        # The skirt panels are joined at the back below the knees.
        region = (z < -0.117) & (y < 0.748) & (y > 0.151)
        for side in (-1, 1):
            m = names.index("calf" + str(side))
            field[region, m] = 0.023 + np.abs(x[region] - 0.051 - side * 0.13) * 0.268
    if key == "ranger":
        # Both gloves and the horizontal bow share the same motion.
        team = (sides[0] | sides[1]) & (y < 1.018)
        field[team, names.index("wrist-1")] = -0.27

    w = np.exp(-(field - field.min(axis=1)[:, None]) / 0.029)
    w /= w.sum(axis=1)[:, None]
    # Relax skinny triangles at elbows. Near-identical seam copies share
    # the same weights, irrespective of an island's UV coordinates.
    near = g.copy()
    near.data = 1.0 / (0.004 + near.data)
    near = diags(1.0 / np.maximum(np.asarray(near.sum(axis=1)).ravel(), 0.0001)) @ near
    for _ in range([11, 5, 2][level]):
        w = 0.33 * w + 0.67 * (near @ w)
    if key == "legion":
        # A rigid tread preserves its shape while the ankle pitches uphill.
        for side in (-1, 1):
            sole = ((x - 0.047) * side > 0) & (y < 0.099)
            blend = np.clip((0.099 - y[sole]) / 0.047, 0, 1)
            w[sole] *= 1.0 - blend[:, None]
            w[sole, names.index("foot" + str(side))] += blend
    idx = np.argsort(-w, axis=1, kind="stable")[:, :4]
    sel = np.take_along_axis(w, idx, axis=1)
    quant = np.rint(255.0 * sel / sel.sum(axis=1, keepdims=True)).astype(np.int16)
    quant[:, 0] += 255 - quant.sum(axis=1)
    return np.column_stack((idx, quant)).astype(np.uint8)[order], np.where(cut)[
        0
    ].astype("<u2")


def bake():
    rigs = {}
    for key, fit in FITS.items():
        data = []
        for j in range(3):
            data.append(
                [base64.b64encode(a.tobytes()).decode() for a in weights(key, j)]
            )
        rigs[key] = dict(fit=fit, names=list(samples(key)), levels=data)
    payload = json.dumps(rigs, ensure_ascii=True, separators=(",", ":"))
    (ROOT / "joints.js").write_text(
        "// Surface weights compiled from folk.js by tools/frontier/joints.py.\nwindow.actorJoints="
        + payload
        + ";\n"
    )
    print(len(rigs), "joint maps", len(payload), "bytes")


if __name__ == "__main__":
    bake()
