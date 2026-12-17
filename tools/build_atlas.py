"""Reproducible NeuroQuest asset preparation. Run from the project root.

See docs/data.md for checksums, citations, terms and environment. The three
inputs in --raw are provided by their authors and are never read at runtime.
"""

import argparse
import gzip
import hashlib
import io
import json
import struct
import subprocess
import zipfile
from math import pi
from pathlib import Path

import nibabel as nib
import numpy as np
import vtk
from scipy.ndimage import gaussian_filter, maximum_filter, map_coordinates
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from vtk.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy

INPUTS = {
    "brain.glb": "e68797921f2aee77d0de39f8df752ec8266168cd03cad17f429f6deda393ac9d",
    "fsaverage-root.zip": "17b579e5102c75ce1b8b6a1194abdee9ee75aea5bcac33ad77acf3d77b232c16",
    "Atlas_80_Bundles.zip": "aec27af36bd7d25a18ea4c9aea02f8a3a6d92ddae19b0ca9792fc07727eea428",
}
# FreeSurfer CoordinateSystems, §8a. Invert this to take HCP842 RAS
# points into MNI305 (fsaverage). This is an atlas-level affine only.
M305_TO_152 = np.array(
    [
        [0.9975, -0.0073, 0.0176, -0.0429],
        [0.0146, 1.0009, -0.0024, 1.5496],
        [-0.0130, -0.0093, 0.9971, 1.1840],
        [0, 0, 0, 1],
    ]
)
TRACTS = ["SLF", "CC", "IFOF", "UF", "AF", "C", "ILF", "CST"]
ASSETS = Path("assets")
ATLAS = ASSETS / "anatomy"
VOLUME = ASSETS / "sections"
PATHS = ASSETS / "pathways"


def check_file(fp):
    with fp.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != INPUTS[fp.name]:
            raise ValueError(f"Unexpected input {fp}")


def extract(z, name):
    # Only explicitly requested members of the known releases.
    if not (raw / name).exists():
        z.extract(name, raw)
    return raw / name


def volume(name):
    image = nib.load(extract(fs_zip, f"fsaverage/mri/{name}.mgz"))
    assert image.shape == (256, 256, 256)
    # tkrRAS -> world is (R,S,-A). Transpose for contiguous [z,y,x]
    # samples, increasing posterior, superior, right respectively.
    a = np.array([[-1, 0, 0, 128], [0, 0, 1, -128], [0, -1, 0, 128], [0, 0, 0, 1]])
    assert np.array_equal(image.header.get_vox2ras_tkr(), a)
    assert np.array_equal(image.affine, a)
    return np.asanyarray(image.dataobj).transpose(2, 1, 0)[::-1, ::-1, ::-1]


def world(v):
    p = v[:, [0, 2, 1]].copy()
    p[:, 2] *= -1
    return p


def glb(path):
    with path.open("rb") as f:
        n = struct.unpack("<I", f.read(20)[12:16])[0]
        g = json.loads(f.read(n))
        f.read(8)
        data = f.read()
    assert len(g["meshes"]) == 25

    def get(k):
        a = g["accessors"][k]
        v = g["bufferViews"][a["bufferView"]]
        count = {"SCALAR": 1, "VEC3": 3}[a["type"]]
        return (
            np.frombuffer(
                data,
                dtype={5125: "<u4", 5126: "<f4"}[a["componentType"]],
                offset=v["byteOffset"] + a.get("byteOffset", 0),
                count=a["count"] * count,
            )
            .reshape(-1, 3)
            .copy()
        )

    for m in g["meshes"]:
        p = m["primitives"][0]
        v = world(get(p["attributes"]["POSITION"]))
        if m["name"].endswith(("_L", "_R")):
            assert (v[:, 0].mean() < 0) == m["name"].endswith("_L")
        yield m["name"], v, get(p["indices"])


def poly(v, f):
    points = vtk.vtkPoints()
    points.SetData(numpy_to_vtk(v, deep=True))
    idx = vtk.vtkCellArray()
    idx.SetCells(
        len(f),
        numpy_to_vtkIdTypeArray(
            np.ascontiguousarray(np.column_stack([np.full(len(f), 3), f]).ravel(), np.int64), deep=True
        ),
    )
    obj = vtk.vtkPolyData()
    obj.SetPoints(points)
    obj.SetPolys(idx)
    return obj


def arrays(src):
    obj = src.GetOutput()
    v = vtk_to_numpy(obj.GetPoints().GetData()).copy()
    f = vtk_to_numpy(obj.GetPolys().GetConnectivityArray()).copy().reshape(-1, 3)
    return v, f


def simplify(v, f, triangles):
    if triangles >= len(f):
        return v, f
    # Minimize quadric error on the full resolution, closed inputs. Check
    # the result as well so that a broken topology cannot pass unnoticed.
    s = vtk.vtkQuadricDecimation()
    s.VolumePreservationOn()
    s.SetInputData(poly(v, f))
    s.SetTargetReduction(1.0 - triangles / len(f))
    s.Update()
    return arrays(s)


def segmented(mask):
    """0.5 isosurface of the lightly smoothed 1 mm aseg labels."""
    im = vtk.vtkImageData()
    im.SetDimensions(*mask.shape[::-1])
    im.SetOrigin(-127, -127, -127)
    im.SetSpacing(1, 1, 1)
    im.GetPointData().SetScalars(
        numpy_to_vtk(gaussian_filter(mask.astype("f4"), 0.6).ravel(), deep=True)
    )
    contour = vtk.vtkFlyingEdges3D()
    contour.SetInputData(im)
    contour.SetValue(0, 0.5)
    smooth = vtk.vtkWindowedSincPolyDataFilter()
    smooth.SetInputConnection(contour.GetOutputPort())
    smooth.SetNumberOfIterations(15)
    smooth.SetPassBand(0.08)
    smooth.Update()
    return arrays(smooth)


def normals(v, f):
    tri = v[f]
    face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if np.einsum("ij,ij->", face, tri[:, 0] - v.mean(axis=0)) < 0:
        f[:, [1, 2]] = f[:, [2, 1]]
        face *= -1
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], face)
    return normalize(n)


def normalize(v):
    return v / np.maximum(0.00001, np.linalg.norm(v, axis=1, keepdims=True))


def neighbors(f, n):
    a = np.concatenate([f[:, 0], f[:, 1], f[:, 2]])
    b = np.concatenate([f[:, 1], f[:, 2], f[:, 0]])
    m = csr_matrix((np.ones(len(a), dtype="f4"), (a, b)), shape=(n, n))
    m = m + m.T
    return m.multiply(1 / np.maximum(1, m.sum(axis=1))).tocsr()


def exposure(v, n, f, adj, count):
    """Baked directional visibility. No displacement or invented folds."""
    center = (v.max(0) + v.min(0)) * 0.5
    cloud = np.vstack([v, v[f].mean(1)]) - center
    lights = np.zeros(len(v))
    area = lights.copy()
    cell = min(1.25, max(0.5, np.linalg.norm(v.max(0) - v.min(0)) / 204))
    for k in range(count):
        z = 2 * (k + 0.5) / count - 1
        t = k * pi * (3 - np.sqrt(5))
        p = np.array([np.sqrt(1 - z * z) * np.cos(t), np.sqrt(1 - z * z) * np.sin(t), z], "f4")
        u = np.cross(p, [0.0, 0.0, 1.0])
        u /= np.linalg.norm(u)
        w = np.cross(p, u)
        depth = cloud @ p
        idx = (cloud @ np.stack([u, w], axis=1).astype("f4") / cell + 132).astype("i4")
        ii = idx[:, 0] * 264 + idx[:, 1]
        assert ii.min() >= 0 and ii.max() < 264 * 264
        buf = np.full(264**2, -500, "f4")
        np.maximum.at(buf, ii, depth)
        buf = maximum_filter(buf.reshape(264, 264), size=3).ravel()
        wi = np.maximum(0, n @ p)
        area += wi
        gap = (buf[ii[: len(v)]] - depth[: len(v)]) / cell
        lights += wi * np.clip((3.25 - gap) * 0.56, 0, 1)
    vis = (lights / np.maximum(0.001, area)) ** 0.74
    return vis * 0.63 + (adj @ vis) * 0.37


def write_mesh(group, name, v, f, tree=None, annot=None):
    if name.startswith(("Cortex", "White", "Cerebellum", "BrainStem")):
        edges = np.sort(np.stack([f, np.roll(f, 1, axis=1)], axis=-1), axis=-1)
        _, counts = np.unique(edges.reshape(-1, 2), axis=0, return_counts=True)
        assert (counts == 2).all(), (name, "open or non-manifold edges")
    adj = neighbors(f, len(v))
    n = normals(v, f)
    n = normalize(n * 0.56 + (adj @ n) * 0.44)
    ao = exposure(v, n, f, adj, 96 if name.startswith("Cortex") else 48)
    # Signed, local mean curvature indicator, for shallow creases.
    curvature = np.sum(n * (v - adj @ v), axis=1)
    parcel = np.zeros((len(v), 4), "u1")
    if tree is not None:
        d, i = tree.query(v)
        assert np.percentile(d, 99) < 1.2 and d.max() < 2
        parcel[:, :2] = annot[i]
        print(
            " ",
            name,
            "nearest annotation vertex, mm P50/P99/max",
            np.percentile(d, [50, 99, 100]).round(4),
        )
        # Measure all original pial vertices against the final quantized
        # surface. Distance to a label vertex and distance to a mesh differ.
        surface = vtk.vtkImplicitPolyDataDistance()
        surface.SetInput(poly(np.round(v * 100) / 100, f))
        distance = np.abs([surface.EvaluateFunction(x) for x in tree.data])
        print(
            " ", name, "surface error, mm P50/P99/max", np.percentile(distance, [50, 99, 100]).round(4)
        )
        assert np.percentile(distance, 99) < 0.25 and distance.max() < 1.0
    parcel[:, 2] = (np.clip(ao, 0, 1) * 255).round()
    parcel[:, 3] = (np.clip(0.5 + curvature * 0.9, 0, 1) * 255).round()
    # position 3x int16, padding, normal 3x int8, padding, label/lighting 4x u8
    b = np.zeros((len(v), 16), "u1")
    b[:, :6] = np.ascontiguousarray(np.round(v * 100), "<i2").view("u1")
    b[:, 8:11] = np.ascontiguousarray(np.round(n * 127), "i1").view("u1")
    b[:, 12:] = parcel
    assert f.max() < len(v) and f.min() >= 0
    group.append((name, b, f.astype("<u4")))
    print(name, len(v), len(f))


def pack(group, name):
    tmp = raw / f"{name}.bin"
    with tmp.open("wb") as out:
        for k, v, f in group:
            out.write(struct.pack("<32sII", k.encode(), len(v), f.size))
            out.write(v.tobytes())
            out.write(f.tobytes())
    subprocess.run(["node", "tools/meshopt.cjs", tmp, ATLAS / f"{name}.glb"], check=True)


def surfaces():
    low, detail, deep, white = [], [], [], []
    aseg = volume("aseg")
    for name, v, f in glb(raw / "brain.glb"):
        if name.startswith("Cortex"):
            hemi = "lh" if name.endswith("_L") else "rh"
            p, faces = nib.freesurfer.read_geometry(extract(fs_zip, f"fsaverage/surf/{hemi}.pial"))
            p = world(p).astype("f4")
            tree = cKDTree(p)
            labels = []
            for atlas in ["aparc", "aparc.a2009s"]:
                ids, _, _ = nib.freesurfer.read_annot(
                    extract(fs_zip, f"fsaverage/label/{hemi}.{atlas}.annot")
                )
                labels.append(np.maximum(0, ids))
            annot = np.column_stack(labels)
            # Both source GLB cortex meshes include non-manifold edges.
            # Reduce the original pial surfaces directly for both levels.
            write_mesh(low, name, *simplify(p, faces, 24600), tree, annot)
            # Preserve more gyri in the on-demand detail level.
            write_mesh(detail, name, *simplify(p, faces, 128000), tree, annot)
            w, wf = nib.freesurfer.read_geometry(extract(fs_zip, f"fsaverage/surf/{hemi}.white"))
            write_mesh(white, "White_" + name[-1], *simplify(world(w).astype("f4"), wf, 46000))
        elif name.startswith(("Cerebellum", "BrainStem")):
            if name.startswith("Cerebellum"):
                # Reconstruct both sides from matching aseg. The source
                # right cerebellum contains a non-manifold edge.
                codes = [7, 8] if name.endswith("_L") else [46, 47]
                v, f = segmented(np.isin(aseg, codes))
            write_mesh(low, name, *simplify(v, f, 7600 if name != "BrainStem" else 3400))
            write_mesh(detail, name, v, f)
        else:
            write_mesh(deep, name, v, f)
    write_mesh(deep, "Callosum", *segmented((aseg >= 251) & (aseg <= 255)))
    pack(low, "surface")
    pack(detail, "detail")
    pack(deep, "deep")
    pack(white, "white")


def sections():
    # Paired intensity and parcellation at exactly the same voxel. DK 1000s
    # become 100..135, 2000s become 150..185. Keep the aseg codes intact.
    a = volume("aparc+aseg").astype("i4")
    t1 = volume("T1")
    assert np.max(a) <= 2035 and (a >= 0).all()
    a[a >= 2000] -= 1850
    a[a >= 1000] -= 900
    assert a.max() <= 255
    mask = a != 0
    crop = tuple(slice(i.min() - 2, i.max() + 3) for i in np.nonzero(mask))
    print("crop", crop)
    a = a[crop].astype("u1")
    values = np.stack([np.where(a, t1[crop], 0), a], axis=-1).astype("u1")
    meta = dict(
        origin=[int(s.start) - 127 for s in crop[::-1]],
        size=list(a.shape[::-1]),
        codes=np.unique(a).tolist(),
    )
    (VOLUME / "grid.json").write_text(json.dumps(meta, indent=2) + "\n")
    (VOLUME / "tissue.bin.gz").write_bytes(gzip.compress(values.tobytes(), 8, mtime=0))
    # Confirm laterality, plus anatomical registration of original deep meshes.
    labels = {
        "Thalamus": 10,
        "Caudate": 11,
        "Putamen": 12,
        "Pallidum": 13,
        "Hippocampus": 17,
        "Amygdala": 18,
        "Accumbens": 26,
        "VentralDC": 28,
        "LateralVentricle": 4,
        "BrainStem": 16,
        "FourthVentricle": 15,
        "ThirdVentricle": 14,
    }
    aseg = volume("aseg").astype("u1")
    for name, v, _ in glb(raw / "brain.glb"):
        if name.split("_")[0] not in labels:
            continue
        code = labels[name.split("_")[0]]
        if name.endswith("_R"):
            code = {4: 43, 10: 49, 11: 50, 12: 51, 13: 52, 17: 53, 18: 54, 26: 58, 28: 60}[code]
        labels_in_mesh = [code, code + 1] if code in (4, 43) else [code]
        verts = np.array(np.nonzero(np.isin(aseg, labels_in_mesh))).T[:, ::-1] - 127
        d = cKDTree(verts).query(v)[0]
        print(name, "distance to nearest same-label voxel, mm", np.percentile(d, [50, 95, 100]).round(2))
        assert np.percentile(d, 95) < 2.0


def pathways():
    """Retain actual samples, uniformly resampled by arc length."""
    rng = np.random.default_rng(842)
    atlas = zipfile.ZipFile(raw / "Atlas_80_Bundles.zip")
    out = io.BytesIO()
    m = np.linalg.inv(M305_TO_152)
    mask = (volume("aseg") != 0).astype("u1")
    meta = {}
    for bundle in TRACTS:
        sides = [""] if bundle == "CC" else ["_L", "_R"]
        rows = []
        for side in sides:
            src = extract(atlas, f"Atlas_80_Bundles/bundles/{bundle}{side}.trk")
            t = nib.streamlines.load(src)
            # TrackVis header -> NiBabel RAS+ mm, including voxel-center offset.
            assert t.header["voxel_order"] == b"RAS"
            n = min(1000 if bundle == "CC" else 330, len(t.streamlines))
            for i in rng.choice(len(t.streamlines), n, replace=False):
                p = t.streamlines[i]
                s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
                assert s[-1] > 0
                arc = np.linspace(0, s[-1], 48)
                a = np.column_stack([np.interp(arc, s, col) for col in p.T])
                row = world(a @ m[:3, :3].T + m[:3, 3])
                rows.append(row)
            if side:
                assert (np.mean(np.asarray(rows[-n:])[:, :, 0]) < 0) == (side == "_L")
        rng.shuffle(rows)
        pts = np.stack(rows)
        coverage = map_coordinates(
            mask, (pts.reshape(-1, 3)[:, ::-1].T + 127), order=0, mode="constant"
        ).mean()
        assert coverage > 0.88
        if bundle == "CC":
            assert np.mean((pts[:, :, 0].min(1) < 0) & (pts[:, :, 0].max(1) > 0)) > 0.95
        # Filter after sampling so the seed reproduces the same trajectories.
        if bundle not in {"SLF", "IFOF", "ILF"}:
            continue
        meta[bundle] = dict(
            offset=out.tell(), count=len(pts), samples=48, inBrain=round(float(coverage), 4)
        )
        print(bundle, meta[bundle])
        out.write(np.round(pts * 100).astype("<i2").tobytes())
    (PATHS / "bundles.json").write_text(json.dumps(meta, indent=2) + "\n")
    (PATHS / "streamlines.bin.gz").write_bytes(gzip.compress(out.getvalue(), 7, mtime=0))


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument("--raw", type=Path, required=True)
    arg.add_argument("steps", nargs="*", default=["surfaces", "sections", "pathways"])
    args = arg.parse_args()
    raw = args.raw
    for file in INPUTS:
        check_file(raw / file)
    with zipfile.ZipFile(raw / "fsaverage-root.zip") as fs_zip:
        outputs = {"sections": (VOLUME, sections), "surfaces": (ATLAS, surfaces), "pathways": (PATHS, pathways)}
        for step in args.steps:
            if step not in outputs:
                arg.error(f"Unknown asset group {step!r}. Use surfaces, sections or pathways.")
            directory, build = outputs[step]
            directory.mkdir(parents=True, exist_ok=True)
            build()
