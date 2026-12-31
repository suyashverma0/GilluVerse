"""Merges Exports/GLB/gillu_statue.glb directly onto node GILLU_STATUE_MOUNT inside
Exports/GLB/SRMU_Campus_Stage3.glb, saving Exports/GLB/SRMU_Campus_With_Gillu.glb.

Also renders a multi-angle platform verification image showing Gillu mounted on the
actual striped drum pedestal, planters, granite slab, and twin-arm light/banners from Stage 3.
"""

import argparse
import json
import math
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CAMPUS_SRC = ROOT / "Exports" / "GLB" / "SRMU_Campus_Stage3.glb"
STATUE_SRC = ROOT / "Exports" / "GLB" / "gillu_statue.glb"
CAMPUS_OUT = ROOT / "Exports" / "GLB" / "SRMU_Campus_With_Gillu.glb"
VERIFY_IMG = ROOT / "Previews" / "Gillu" / "platform_verified.png"


def read_glb(path):
    with open(path, "rb") as f:
        magic, version, total = struct.unpack("<III", f.read(12))
        assert magic == 0x46546C67 and version == 2, f"Not a valid GLB 2.0: {path}"
        jl, jt = struct.unpack("<II", f.read(8))
        assert jt == 0x4E4F534A
        gltf = json.loads(f.read(jl))
        bl, bt = struct.unpack("<II", f.read(8))
        assert bt == 0x004E4942
        blob = bytearray(f.read(bl))
    return gltf, blob


def write_glb(gltf, blob, path):
    while len(blob) % 4 != 0:
        blob.append(0)
    gltf["buffers"][0]["byteLength"] = len(blob)
    jbytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jbytes) % 4 != 0:
        jbytes += b" "
    total = 12 + 8 + len(jbytes) + 8 + len(blob)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(struct.pack("<II", len(blob), 0x004E4942))
        f.write(blob)
    print(f"SAVED {path} ({total / (1024 * 1024):.2f} MB)")


def read_accessor(gltf, blob, idx):
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"]
    ctype = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[acc["componentType"]]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[acc["type"]]
    arr = np.frombuffer(blob, dtype=ctype, count=count * ncomp, offset=offset)
    return arr.reshape(count, ncomp) if ncomp > 1 else arr


def merge_statue_into_campus(height_m=3.8, yaw_deg=0.0):
    cg, cb = read_glb(CAMPUS_SRC)
    sg, sb = read_glb(STATUE_SRC)

    # Compute statue bounds in glTF coordinates (Y-up, +Z forward)
    all_pts = []
    for mesh in sg["meshes"]:
        for prim in mesh["primitives"]:
            all_pts.append(read_accessor(sg, sb, prim["attributes"]["POSITION"]))
    pts = np.concatenate(all_pts, axis=0)
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    foot_pts = pts[pts[:, 1] < lo[1] + 0.25]
    scale = height_m / float(hi[1] - lo[1])
    # Center X/Z on the feet so the toes sit cleanly behind the front terracotta planters
    # rather than getting pushed forward by the bulky rear tail.
    pivot_x = float((foot_pts[:, 0].min() + foot_pts[:, 0].max()) * 0.5)
    pivot_z = float((foot_pts[:, 2].min() + foot_pts[:, 2].max()) * 0.5)
    print(f"STATUE raw height={hi[1]-lo[1]:.3f}m -> scale={scale:.4f} -> placed height={height_m:.2f}m")
    print(f"STATUE foot X span scaled: [{(foot_pts[:,0].min()-pivot_x)*scale:.2f}, {(foot_pts[:,0].max()-pivot_x)*scale:.2f}] m")
    print(f"STATUE foot Z span scaled: [{(foot_pts[:,2].min()-pivot_z)*scale:.2f}, {(foot_pts[:,2].max()-pivot_z)*scale:.2f}] m")
    print(f"STATUE tail/body Z span scaled: [{(lo[2]-pivot_z)*scale:.2f}, {(hi[2]-pivot_z)*scale:.2f}] m")

    # Rebase binary blob from statue onto end of campus blob
    while len(cb) % 4 != 0:
        cb.append(0)
    base_byte = len(cb)
    cb.extend(sb)

    bv_off = len(cg.setdefault("bufferViews", []))
    acc_off = len(cg.setdefault("accessors", []))
    img_off = len(cg.setdefault("images", []))
    samp_off = len(cg.setdefault("samplers", []))
    tex_off = len(cg.setdefault("textures", []))
    mat_off = len(cg.setdefault("materials", []))
    mesh_off = len(cg.setdefault("meshes", []))
    node_off = len(cg.setdefault("nodes", []))

    for bv in sg.get("bufferViews", []):
        nbv = dict(bv)
        nbv["buffer"] = 0
        nbv["byteOffset"] = bv.get("byteOffset", 0) + base_byte
        cg["bufferViews"].append(nbv)

    for acc in sg.get("accessors", []):
        nacc = dict(acc)
        if "bufferView" in nacc:
            nacc["bufferView"] += bv_off
        cg["accessors"].append(nacc)

    for img in sg.get("images", []):
        nimg = dict(img)
        if "bufferView" in nimg:
            nimg["bufferView"] += bv_off
        cg["images"].append(nimg)

    for samp in sg.get("samplers", []):
        cg["samplers"].append(dict(samp))

    for tex in sg.get("textures", []):
        ntex = dict(tex)
        if "source" in ntex:
            ntex["source"] += img_off
        if "sampler" in ntex:
            ntex["sampler"] += samp_off
        cg["textures"].append(ntex)

    for mat in sg.get("materials", []):
        nmat = json.loads(json.dumps(mat))
        pbr = nmat.get("pbrMetallicRoughness", {})
        if "baseColorTexture" in pbr:
            pbr["baseColorTexture"]["index"] += tex_off
        if "metallicRoughnessTexture" in pbr:
            pbr["metallicRoughnessTexture"]["index"] += tex_off
        if "normalTexture" in nmat:
            nmat["normalTexture"]["index"] += tex_off
        cg["materials"].append(nmat)

    for mesh in sg.get("meshes", []):
        nmesh = json.loads(json.dumps(mesh))
        for prim in nmesh["primitives"]:
            prim["attributes"] = {k: v + acc_off for k, v in prim["attributes"].items()}
            if "indices" in prim:
                prim["indices"] += acc_off
            if "material" in prim:
                prim["material"] += mat_off
        cg["meshes"].append(nmesh)

    # Create child node with exact scale/centering offset, parented to GILLU_STATUE_MOUNT!
    mount_idx = next(i for i, n in enumerate(cg["nodes"]) if n.get("name") == "GILLU_STATUE_MOUNT")
    yaw_r = math.radians(yaw_deg)
    # Translation centers X/Z and places exact foot bottom at y=0 in mount local space
    tx = -pivot_x * scale
    ty = -float(lo[1]) * scale
    tz = -pivot_z * scale
    statue_node = {
        "name": "Gillu_Mascot_Statue",
        "mesh": mesh_off,
        "translation": [tx, ty, tz],
        "scale": [scale, scale, scale],
    }
    if abs(yaw_r) > 1e-6:
        statue_node["rotation"] = [0.0, math.sin(yaw_r / 2.0), 0.0, math.cos(yaw_r / 2.0)]
    cg["nodes"].append(statue_node)
    cg["nodes"][mount_idx].setdefault("children", []).append(node_off)

    write_glb(cg, cb, CAMPUS_OUT)
    return cg, cb, mount_idx


def quat_to_mat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ], dtype=np.float32)


def render_platform_verification(cg, cb, mount_idx):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection

    mount = cg["nodes"][mount_idx]
    m_pos = np.asarray(mount["translation"], dtype=np.float32)
    m_rot = quat_to_mat(mount["rotation"])

    # Gather platform meshes + banner/pole + Gillu statue inside 10m radius around mount
    keep_prefixes = (
        "Gillu_Platform_",
        "Gillu_Mascot_Statue",
        "Landscaping_Improvements_S2_banner_",
        "Landscaping_Improvements_S2_steel",
        "Landscaping_Improvements_S2_concrete",
    )

    def node_world_matrix(node):
        M = np.eye(4, dtype=np.float32)
        if "scale" in node:
            M[:3, :3] *= np.asarray(node["scale"], dtype=np.float32)[None, :]
        if "rotation" in node:
            M[:3, :3] = quat_to_mat(node["rotation"]) @ M[:3, :3]
        if "translation" in node:
            M[:3, 3] = np.asarray(node["translation"], dtype=np.float32)
        return M

    parent_map = {}
    for pi, n in enumerate(cg["nodes"]):
        for ci in n.get("children", []):
            parent_map[ci] = pi

    def full_mat(ni):
        M = node_world_matrix(cg["nodes"][ni])
        cur = ni
        while cur in parent_map:
            cur = parent_map[cur]
            M = node_world_matrix(cg["nodes"][cur]) @ M
        return M

    all_v, all_n, all_c = [], [], []
    # Base color lookup (sRGB approximate for software preview)
    mat_override = {
        "S2_platform_black": [0.12, 0.12, 0.13],
        "S2_letter_white": [0.92, 0.92, 0.90],
        "S2_dry_ground": [0.46, 0.37, 0.25],
        "S2_granite": [0.28, 0.28, 0.29],
        "S2_iron": [0.16, 0.16, 0.18],
        "S2_terracotta": [0.68, 0.27, 0.18],
        "S2_banner_blue": [0.18, 0.26, 0.56],
        "S2_banner_teal": [0.18, 0.44, 0.46],
        "S2_steel": [0.58, 0.60, 0.64],
        "S2_concrete": [0.68, 0.67, 0.65],
        "Gillu_Fur_DarkBrown": [0.26, 0.16, 0.11],
        "Gillu_Fur_CreamWhite": [0.91, 0.88, 0.83],
        "Gillu_Jacket_Charcoal": [0.13, 0.12, 0.13],
        "Gillu_Jacket_SR": [0.13, 0.12, 0.13],
        "Gillu_Jacket_MU": [0.13, 0.12, 0.13],
        "Gillu_Mouth_Dark": [0.07, 0.02, 0.025],
        "Gillu_Tongue_Pink": [0.78, 0.24, 0.28],
        "Gillu_Tooth_White": [0.97, 0.96, 0.93],
        "Gillu_Nose_GlossBlack": [0.03, 0.03, 0.035],
        "Gillu_Eye_DarkGloss": [0.04, 0.03, 0.025],
        "Gillu_Eye_Catchlight": [0.98, 0.98, 0.99],
        "Gillu_Scroll_Paper": [0.94, 0.92, 0.87],
        "Gillu_Tail_InnerGrey": [0.72, 0.71, 0.70],
    }

    for ni, node in enumerate(cg["nodes"]):
        name = node.get("name", "")
        if "mesh" not in node or not any(name.startswith(p) for p in keep_prefixes):
            continue
        M = full_mat(ni)
        mesh = cg["meshes"][node["mesh"]]
        for prim in mesh["primitives"]:
            pos = read_accessor(cg, cb, prim["attributes"]["POSITION"]).astype(np.float32)
            idx = read_accessor(cg, cb, prim["indices"]).astype(np.int32).reshape(-1, 3)
            # Transform to mount-local frame where +Z faces gate, +Y is up!
            pw = (pos @ M[:3, :3].T) + M[:3, 3]
            # Clip huge campus-wide landscaping batches to local 9 m around platform
            tri = pw[idx]
            cen = tri.mean(axis=1)
            dist_xz = np.hypot(cen[:, 0] - m_pos[0], cen[:, 2] - m_pos[2])
            if name.startswith("Landscaping_"):
                keep = dist_xz < 6.5
                if not np.any(keep):
                    continue
                tri = tri[keep]
            # Convert to mount-local coords (so yaw=0 always looks straight at Gillu's front!)
            tri_local = (tri - m_pos) @ m_rot
            fn = np.cross(tri_local[:, 1] - tri_local[:, 0], tri_local[:, 2] - tri_local[:, 0])
            fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-8)

            mname = cg["materials"][prim["material"]].get("name", "") if "material" in prim else ""
            col = np.asarray(mat_override.get(mname, [0.55, 0.55, 0.55]), dtype=np.float32)
            all_v.append(tri_local)
            all_n.append(fn)
            all_c.append(np.tile(col, (len(tri_local), 1)))

    # Add a ground paver plane around platform for visual context
    gp = np.array([
        [[-5.0, -1.93, -5.0], [5.0, -1.93, -5.0], [5.0, -1.93, 5.0]],
        [[-5.0, -1.93, -5.0], [5.0, -1.93, 5.0], [-5.0, -1.93, 5.0]],
    ], dtype=np.float32)
    all_v.append(gp)
    all_n.append(np.array([[0, 1, 0], [0, 1, 0]], dtype=np.float32))
    all_c.append(np.array([[0.58, 0.55, 0.52], [0.58, 0.55, 0.52]], dtype=np.float32))

    V = np.concatenate(all_v, axis=0)
    N = np.concatenate(all_n, axis=0)
    C = np.concatenate(all_c, axis=0)

    def render_view(ax, yaw_deg, pitch_deg, title, center=(0.0, 1.8, 0.0), half_ext=4.2):
        # glTF Y-up, +Z forward (facing gate)
        yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
        cam_dir = np.array([
            math.sin(yaw) * math.cos(pitch),
            math.sin(pitch),
            math.cos(yaw) * math.cos(pitch),
        ], dtype=np.float32)
        fwd = -cam_dir
        right = np.cross(fwd, np.array([0.0, 1.0, 0.0], dtype=np.float32))
        right /= np.linalg.norm(right)
        up = np.cross(right, fwd)

        rel = V - np.asarray(center, dtype=np.float32)
        sx, sy, sz = rel @ right, rel @ up, rel @ fwd

        l1 = cam_dir * 0.55 + np.array([-0.4, 0.75, 0.35], dtype=np.float32)
        l1 /= np.linalg.norm(l1)
        view_dot = np.sum(N * cam_dir, axis=1)
        d1 = np.where(view_dot < 0, np.maximum(np.sum(-N * l1, axis=1), 0.0), np.maximum(np.sum(N * l1, axis=1), 0.0))
        shade = np.clip(0.36 + 0.68 * d1, 0.2, 1.15)[:, None]
        col = np.clip(C * shade, 0.0, 1.0)

        depth = sz.mean(axis=1)
        order = np.argsort(-depth)
        polys = np.stack([sx[order], sy[order]], axis=-1)
        ax.add_collection(PolyCollection(polys, facecolors=col[order], edgecolors="none", antialiaseds=False))
        ax.set_xlim(-half_ext, half_ext)
        ax.set_ylim(-half_ext, half_ext)
        ax.set_aspect("equal")
        ax.set_facecolor("#a8bad0")
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title(title, fontsize=11, fontweight="bold")

    fig, axes = plt.subplots(2, 2, figsize=(11, 11), facecolor="#eef2f6")
    render_view(axes[0, 0], 0, 8, "Platform Front (from Main Gate)", center=(0.0, 2.0, 0.0), half_ext=4.6)
    render_view(axes[0, 1], -35, 14, "Platform 3/4 Front", center=(0.0, 2.0, 0.0), half_ext=4.6)
    render_view(axes[1, 0], 90, 10, "Platform Side", center=(0.0, 2.0, -0.6), half_ext=4.6)
    render_view(axes[1, 1], 165, 14, "Platform Rear", center=(0.0, 2.0, -0.4), half_ext=4.6)
    plt.tight_layout()
    VERIFY_IMG.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(VERIFY_IMG, dpi=140)
    plt.close(fig)
    print(f"RENDERED {VERIFY_IMG}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--height", type=float, default=3.8)
    ap.add_argument("--yaw", type=float, default=0.0)
    a = ap.parse_args()
    cg, cb, mi = merge_statue_into_campus(height_m=a.height, yaw_deg=a.yaw)
    render_platform_verification(cg, cb, mi)
