"""Build the offline GLB / glTF packs. Textures are re-encoded by ImageMagick.
The skin and animation tracks are computed by the game on the loaded surfaces.
No browser requests for art are made outside the game directory.
"""

import argparse
import base64
import ctypes
import hashlib
import json
import os
import struct
import subprocess
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import meshoptimizer as opt
import numpy as np

# meshoptimizer's Python wrapper currently leaves the attribute simplifier
# untyped on arm64. Give ctypes the native ABI, including size_t strides.
fn = opt.simplifier.lib.meshopt_simplifyWithAttributes
if fn.argtypes is None:
    ptr = ctypes.c_void_p
    size = ctypes.c_size_t
    fn.argtypes = [
        ptr,
        ptr,
        size,
        ptr,
        size,
        size,
        ptr,
        size,
        ptr,
        size,
        ptr,
        size,
        ctypes.c_float,
        ctypes.c_uint,
        ptr,
    ]
    fn.restype = size

BASE = Path(__file__).resolve().parents[2]
OUT = BASE / "assets/wild"
lib = Path(os.environ.get("VALLEY_LIBRARY", "source"))
cache = lib.parent / "build-cache"


def files(k):
    return lib / (k + ".gltf"), lib / (k + ".glb")


def gltf(k):
    f, b = files(k)
    if f.exists():
        j = json.loads(f.read_text())
        raw = (lib / (k + ".bin")).read_bytes()
    else:
        z = b.read_bytes()
        assert z[:4] == b"glTF"
        end = 20 + struct.unpack_from("<I", z, 12)[0]
        j = json.loads(z[20:end])
        raw = z[end + 8 :]

    def view(i):
        v = j["bufferViews"][i]
        off = v.get("byteOffset", 0)
        return memoryview(raw)[off : off + v["byteLength"]]

    def read(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        t = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1"}[a["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        stride = v.get("byteStride", np.dtype(t).itemsize * n)
        return np.ndarray(
            (a["count"], n),
            dtype=t,
            buffer=view(a["bufferView"]),
            offset=a.get("byteOffset", 0),
            strides=(stride, np.dtype(t).itemsize),
        ).copy()

    def image(i):
        return bytes(view(j["images"][j["textures"][i]["source"]]["bufferView"]))

    return j, read, image


def geom(k, part=0):
    j, read, _ = gltf(k)
    pr = j["meshes"][part]["primitives"][0]
    at = pr["attributes"]
    return (
        read(at["POSITION"]),
        read(at["NORMAL"]),
        read(at["TEXCOORD_0"]),
        read(pr["indices"]).ravel().astype(np.uint32),
    )


def tex(k, normal=False):
    if files(k)[0].exists():
        return (lib / (k + ("-nor_gl.jpg" if normal else "-Diffuse.jpg"))).read_bytes()
    j, _, image = gltf(k)
    mat = j["materials"][0]
    return image(
        (
            mat["normalTexture"]
            if normal
            else mat["pbrMetallicRoughness"]["baseColorTexture"]
        )["index"]
    )


def magick(blob, *args):
    return subprocess.check_output(["magick", "-", "-strip", *args], input=blob)


def webp(blob, size, q):
    return magick(blob, "-resize", f"{size}x{size}>", "-quality", str(q), "webp:-")


def b64(x):
    return base64.b64encode(x).decode("ascii")


def merged(v, p, n, uv, f, raw):
    # For distant LODs use one vertex per physical location and integrate
    # the scanned albedo at those vertices. This removes the UV seam floor
    # without stretching texture coordinates on simplified silhouettes.
    image = np.frombuffer(
        magick(raw, "-resize", "512x512!", "-depth", "8", "rgb:-"), np.uint8
    ).reshape(512, 512, 3)
    pix = np.clip((uv * 512).astype(int), 0, 511)
    albedo = image[pix[:, 1], pix[:, 0]].astype("f")
    _, idx, remap = np.unique(
        np.round(v, 5), axis=0, return_index=True, return_inverse=True
    )
    remap = remap.ravel()
    weights = np.bincount(remap).reshape(-1, 1)

    def avg(arr):
        out = np.zeros((len(idx), arr.shape[1]), dtype="f")
        np.add.at(out, remap, arr)
        return out / weights

    normals = avg(n)
    normals /= np.maximum(1e-7, np.linalg.norm(normals, axis=1, keepdims=True))
    return v[idx], p[idx], normals, avg(albedo), remap[f].astype(np.uint32)


def prune(v, f, attr, target, detail=False):
    if target >= len(f) // 3:
        return f
    d = np.empty_like(f)
    w = np.array(
        (
            [0.064, 0.064, 0.064, 0.13, 0.13]
            if detail
            else [0.017, 0.017, 0.017, 0.00013, 0.00013, 0.00013]
        ),
        dtype="f",
    )
    c = opt.simplify_with_attributes(
        d,
        f,
        v,
        np.ascontiguousarray(attr, dtype="f"),
        w,
        attribute_count=len(w),
        target_index_count=target * 3,
        target_error=0.094 if detail else 0.436,
        options=0 if detail else opt.SIMPLIFY_PRUNE,
    )
    if not detail and c > target * 4.24:
        c = opt.simplify_sloppy(
            d, f, v, target_index_count=target * 3, target_error=0.086
        )
    return d[:c].copy()


def pack(p, n, vt, f, hi=True):
    idx, inv = np.unique(f, return_inverse=True)
    if len(idx) > 65534 or not len(idx):
        raise ValueError(("bad vertex count", len(idx)))
    # 16-bit position and UV, 8-bit signed normals. One DEFLATE block per mesh.
    inv = inv.ravel().astype(np.uint32)
    order = np.empty_like(inv)
    opt.optimize_vertex_cache(order, inv, vertex_count=len(idx))
    points = np.round(np.clip(p[idx], 0, 1) * 65535).astype("<u2").tobytes()
    norm = np.round(np.clip(n[idx], -1, 1) * 127).astype(np.int8).tobytes()
    extra = (
        np.round(np.clip(vt[idx], 0, 1) * 65535).astype("<u2")
        if hi
        else np.rint(np.clip(vt[idx], 0, 255)).astype(np.uint8)
    )
    return [
        len(idx),
        len(inv),
        b64(
            zlib.compress(
                points + norm + extra.tobytes() + order.astype("<u2").tobytes(), 8
            )
        ),
    ]


def bake(job):
    key, k, shape, cap, texSize, normalSize, *rest = job
    options = rest[0] if rest else {}
    ident = hashlib.sha256(
        json.dumps(job).encode() + Path(__file__).read_bytes()
    ).hexdigest()[:9]
    saved = cache / (key + "-" + ident + ".json")
    if saved.exists():
        return key, json.loads(saved.read_text())
    v, n, u, f = geom(k, options.get("part", 0))
    if options.get("spin"):
        spin = np.deg2rad(options["spin"])
        mat = np.array(
            [
                [np.cos(spin), 0, np.sin(spin)],
                [0, 1, 0],
                [-np.sin(spin), 0, np.cos(spin)],
            ],
            dtype="f",
        )
        v = v @ mat.T
        n = n @ mat.T
    low, high = v.min(0), v.max(0)
    origin = low.copy()
    if "bottom" in options:
        origin[1] += options["bottom"] * (high[1] - low[1])
        f3 = f.reshape(-1, 3)
        f = f3[v[f3, 1].mean(1) > origin[1]].ravel()
    p = np.clip((v - origin) / (high - origin), 0.0, 1.0)
    if not shape:
        shape = list(map(float, high - origin))
    elif isinstance(shape, (int, float)):
        shape = list(map(float, (high - origin) * shape / (high - origin)[1]))
    shape = np.array(shape, dtype="f")
    inverse = (high - origin) / shape
    n = n * inverse
    n /= np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-8)
    model = np.ascontiguousarray(p * shape, dtype="f")
    atlas = tex(k)
    out = {"src": k, "size": [round(float(o), 6) for o in shape], "lod": [], "maps": []}
    # Preserve topology and painted UVs on the highest level.
    near = prune(model, f, np.column_stack((n, u)), cap[0], True)
    out["lod"].append(pack(p, n, u, near))
    if len(cap) > 1:
        poly, places, normals, colors, faces = merged(model, p, n, u, f, atlas)
        attrs = np.column_stack((normals, colors))
        for target in cap[1:]:
            reduced = prune(poly, faces, attrs, target)
            out["lod"].append(pack(places, normals, colors, reduced, False))
    out["maps"].append(b64(webp(atlas, texSize, 89)))
    if normalSize:
        out["maps"].append(b64(webp(tex(k, True), normalSize, 82)))
    out["licence"] = (
        "https://polyhaven.com/a/" + k
        if files(k)[0].exists()
        else "https://mint.gg/free-3d-models/" + k
    )
    blob = json.dumps(out, separators=(",", ":"))
    print(key, [q[1] // 3 for q in out["lod"]], len(blob) // 1024, "KiB", flush=True)
    saved.write_text(blob)
    return key, out


def run(name):
    tasks = json.loads(Path(__file__).with_name("packs.json").read_text())[name]
    cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as executor:
        pack = dict(executor.map(bake, tasks))
    # Several independent meshes can use the same atlas. Only the first
    # reference carries the bytes; prepareCollection decodes each once.
    maps = {}
    for model in pack.values():
        name_key = model["src"]
        if name_key not in maps:
            maps[name_key] = model["maps"]
        else:
            assert maps[name_key] == model["maps"]
            model["maps"] = []
    script = (
        "// CC0 sources and authoring notes in CREDITS.md.\nwindow.wildPacks??={};window.wildPacks."
        + name
        + "="
        + json.dumps(pack, separators=(",", ":"))
        + ";\n"
    )
    tmp = cache / (name + ".js")
    tmp.write_text(script)
    (OUT / (name + ".js")).write_text(script)
    print("Pack", name, len(script) // 1024, "KiB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="+")
    for group in parser.parse_args().names:
        run(group)
