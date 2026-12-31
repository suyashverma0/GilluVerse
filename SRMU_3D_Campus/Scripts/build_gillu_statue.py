"""Generates a stylized 3D mascot statue model of Gillu (SRMU squirrel mascot)
from the Stage 3 reference photos (images.jpg, images__1_.jpg).

Outputs:
  - Exports/GLB/gillu_statue.glb  (self-contained PBR glTF 2.0 binary, Y-up glTF -> imports Z-up -Y-front in Blender)
  - Previews/Gillu/statue_preview.png (multi-angle software render for visual verification)

Coordinate convention inside the script:
  - Blender Z-up: +Z is up, -Y is forward (faces the gate), +X is character's left (viewer's right).
  - Height: 0.0 m (flat bottom of feet) to 4.0 m (tip of raised hair tuft / scroll).
  - When exporting GLB (glTF 2.0 spec is Y-up, +Z forward), we apply exact Blender glTF export transform:
      (x_gltf, y_gltf, z_gltf) = (x_b, z_b, -y_b)
    so that Blender's bpy.ops.import_scene.gltf brings it straight back as:
      +Z up, -Y forward (facing the gate), +X character's left (viewer's right).
"""

import json
import math
import struct
from pathlib import Path
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
GLB_OUT = ROOT / "Exports" / "GLB" / "gillu_statue.glb"
PREVIEW_DIR = ROOT / "Previews" / "Gillu"


# ---------------------------------------------------------------------------
# Minimal, rock-solid Mesh & GLB 2.0 Builder
# ---------------------------------------------------------------------------

class MeshPart:
    def __init__(self, name, material_idx, positions, normals, uvs, indices):
        self.name = name
        self.material_idx = int(material_idx)
        self.positions = np.asarray(positions, dtype=np.float32).reshape(-1, 3)
        self.normals = np.asarray(normals, dtype=np.float32).reshape(-1, 3)
        self.uvs = np.asarray(uvs, dtype=np.float32).reshape(-1, 2)
        self.indices = np.asarray(indices, dtype=np.uint32).reshape(-1, 3)


def compute_smooth_normals(pos, idx):
    n = np.zeros_like(pos, dtype=np.float64)
    v0 = pos[idx[:, 0]].astype(np.float64)
    v1 = pos[idx[:, 1]].astype(np.float64)
    v2 = pos[idx[:, 2]].astype(np.float64)
    fn = np.cross(v1 - v0, v2 - v0)
    np.add.at(n, idx[:, 0], fn)
    np.add.at(n, idx[:, 1], fn)
    np.add.at(n, idx[:, 2], fn)
    lens = np.linalg.norm(n, axis=1, keepdims=True)
    lens = np.where(lens < 1e-12, 1.0, lens)
    return (n / lens).astype(np.float32)


def make_grid_surface(name, mat_idx, grid, u_vals=None, v_vals=None, closed_u=False, closed_v=False, flip=False):
    """Build a triangulated mesh from a (nv, nu, 3) vertex grid."""
    nv, nu, _ = grid.shape
    pos = grid.reshape(-1, 3).astype(np.float32)
    if u_vals is None:
        u_vals = np.linspace(0.0, 1.0, nu, dtype=np.float32)
    if v_vals is None:
        v_vals = np.linspace(0.0, 1.0, nv, dtype=np.float32)
    uu, vv = np.meshgrid(u_vals, v_vals)
    uv = np.stack([uu, vv], axis=-1).reshape(-1, 2).astype(np.float32)

    tris = []
    v_end = nv if closed_v else nv - 1
    u_end = nu if closed_u else nu - 1
    for iv in range(v_end):
        iv1 = (iv + 1) % nv
        for iu in range(u_end):
            iu1 = (iu + 1) % nu
            a = iv * nu + iu
            b = iv * nu + iu1
            c = iv1 * nu + iu1
            d = iv1 * nu + iu
            if not flip:
                tris.append((a, b, c))
                tris.append((a, c, d))
            else:
                tris.append((a, c, b))
                tris.append((a, d, c))
    idx = np.asarray(tris, dtype=np.uint32)
    norms = compute_smooth_normals(pos, idx)

    # Average normals across seam when closed_u
    if closed_u:
        # Seam columns already share indices, so normals are already continuous!
        pass
    return MeshPart(name, mat_idx, pos, norms, uv, idx)


def catmull_rom(pts, samples_per_seg=12):
    """Evaluate a smooth Catmull-Rom spline through (N, 3) control points."""
    pts = np.asarray(pts, dtype=np.float64)
    n = len(pts)
    if n < 2:
        return pts
    ext = np.vstack([pts[0] + (pts[0] - pts[1]), pts, pts[-1] + (pts[-1] - pts[-2])])
    out = []
    for i in range(n - 1):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        ts = np.linspace(0.0, 1.0, samples_per_seg, endpoint=(i == n - 2))
        for t in ts:
            t2, t3 = t * t, t * t * t
            val = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(val)
    return np.asarray(out, dtype=np.float64)


def interp_scalar(vals, n_out):
    vals = np.asarray(vals, dtype=np.float64)
    x_in = np.linspace(0.0, 1.0, len(vals))
    x_out = np.linspace(0.0, 1.0, n_out)
    # Smooth cubic-like interpolation using cosine/Catmull-Rom
    ext = np.concatenate([[vals[0] + (vals[0] - vals[1])], vals, [vals[-1] + (vals[-1] - vals[-2])]])
    out = np.empty(n_out, dtype=np.float64)
    segs = len(vals) - 1
    for k, x in enumerate(x_out):
        s = min(int(x * segs), segs - 1)
        t = x * segs - s
        p0, p1, p2, p3 = ext[s], ext[s + 1], ext[s + 2], ext[s + 3]
        t2, t3 = t * t, t * t * t
        out[k] = 0.5 * (
            2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
        )
    return out


def parallel_transport_frames(curve, ref_up=None):
    """Compute twist-free (T, N, B) frames along a 3D curve."""
    n = len(curve)
    tangents = np.zeros_like(curve)
    tangents[0] = curve[1] - curve[0]
    tangents[-1] = curve[-1] - curve[-2]
    if n > 2:
        tangents[1:-1] = curve[2:] - curve[:-2]
    tangents /= np.maximum(np.linalg.norm(tangents, axis=1, keepdims=True), 1e-12)

    if ref_up is None:
        ref_up = np.array([0.0, -1.0, 0.0]) if abs(tangents[0, 1]) < 0.85 else np.array([1.0, 0.0, 0.0])
    ref_up = np.asarray(ref_up, dtype=np.float64)
    n0 = np.cross(ref_up, tangents[0])
    if np.linalg.norm(n0) < 1e-6:
        n0 = np.cross(np.array([0.0, 0.0, 1.0]), tangents[0])
    n0 /= np.linalg.norm(n0)

    normals = np.zeros_like(curve)
    binormals = np.zeros_like(curve)
    normals[0] = n0
    binormals[0] = np.cross(tangents[0], normals[0])
    for i in range(1, n):
        t_prev, t_cur = tangents[i - 1], tangents[i]
        v = np.cross(t_prev, t_cur)
        c = np.clip(np.dot(t_prev, t_cur), -1.0, 1.0)
        if np.linalg.norm(v) < 1e-8:
            normals[i] = normals[i - 1]
        else:
            axis = v / np.linalg.norm(v)
            angle = math.acos(c)
            # Rodrigues rotation
            ni = normals[i - 1]
            normals[i] = (
                ni * math.cos(angle)
                + np.cross(axis, ni) * math.sin(angle)
                + axis * np.dot(axis, ni) * (1.0 - math.cos(angle))
            )
            normals[i] /= np.maximum(np.linalg.norm(normals[i]), 1e-12)
        binormals[i] = np.cross(t_cur, normals[i])
        binormals[i] /= np.maximum(np.linalg.norm(binormals[i]), 1e-12)
    return tangents, normals, binormals


def sweep_tube(name, mat_idx, ctrl_pts, rx_ctrl, ry_ctrl=None, nu=28, samples_per_seg=10,
               cap_start=True, cap_end=True, ref_up=None, profile_fn=None, cap_scale=0.18,
               u_offset=0.0, flip=False):
    """Sweep a smooth tube along a Catmull-Rom spline with rounded end caps."""
    if ry_ctrl is None:
        ry_ctrl = rx_ctrl
    curve = catmull_rom(ctrl_pts, samples_per_seg=samples_per_seg)
    nv = len(curve)
    rx = np.maximum(interp_scalar(rx_ctrl, nv), 1e-4)
    ry = np.maximum(interp_scalar(ry_ctrl, nv), 1e-4)
    T, N, B = parallel_transport_frames(curve, ref_up=ref_up)

    # Optionally add dome cap rings
    rings = []
    v_coords = []
    if cap_start:
        for k in (0.02, 0.35, 0.72):
            off = -T[0] * (min(rx[0], ry[0]) * cap_scale * (1.0 - k))
            s = math.sqrt(max(k, 1e-4))
            rings.append((curve[0] + off, N[0], B[0], rx[0] * s, ry[0] * s, 0.0))
            v_coords.append(0.0)
    for i in range(nv):
        rings.append((curve[i], N[i], B[i], rx[i], ry[i], i / max(nv - 1, 1)))
        v_coords.append(i / max(nv - 1, 1))
    if cap_end:
        for k in (0.72, 0.35, 0.02):
            off = T[-1] * (min(rx[-1], ry[-1]) * cap_scale * (1.0 - k))
            s = math.sqrt(max(k, 1e-4))
            rings.append((curve[-1] + off, N[-1], B[-1], rx[-1] * s, ry[-1] * s, 1.0))
            v_coords.append(1.0)

    thetas = np.linspace(0.0, math.tau, nu, endpoint=False) + u_offset
    grid = np.empty((len(rings), nu, 3), dtype=np.float32)
    for iv, (c, n_v, b_v, r_x, r_y, t_v) in enumerate(rings):
        for iu, th in enumerate(thetas):
            px = math.cos(th) * r_x
            py = math.sin(th) * r_y
            if profile_fn is not None:
                px, py = profile_fn(px, py, th, t_v)
            grid[iv, iu] = c + n_v * px + b_v * py

    # Verify outward winding via signed volume test; flip if inverted
    part = make_grid_surface(name, mat_idx, grid, v_vals=np.asarray(v_coords, dtype=np.float32),
                             closed_u=True, flip=flip)
    center = grid.mean(axis=(0, 1))
    # Signed tetrahedron volume sum
    p0 = part.positions[part.indices[:, 0]] - center
    p1 = part.positions[part.indices[:, 1]] - center
    p2 = part.positions[part.indices[:, 2]] - center
    vol = np.sum(np.einsum("ij,ij->i", p0, np.cross(p1, p2))) / 6.0
    if vol < 0:
        part.indices = part.indices[:, [0, 2, 1]]
        part.normals = compute_smooth_normals(part.positions, part.indices)
    return part


def make_ellipsoid(name, mat_idx, center, radii, rot_euler=(0.0, 0.0, 0.0), nu=32, nv=20, deform_fn=None):
    """Create a smooth deformed ellipsoid with optional custom sculpting function."""
    cx, cy, cz = center
    rx, ry, rz = radii
    # Build rotation matrix (XYZ Euler)
    ax, ay, az = rot_euler
    Rx = np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
    Ry = np.array([[math.cos(ay), 0, math.sin(ay)], [0, 1, 0], [-math.sin(ay), 0, math.cos(ay)]])
    Rz = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]])
    R = Rz @ Ry @ Rx

    phis = np.linspace(0.015, math.pi - 0.015, nv)
    thetas = np.linspace(0.0, math.tau, nu, endpoint=False)
    grid = np.empty((nv, nu, 3), dtype=np.float32)
    for iv, ph in enumerate(phis):
        sp, cp = math.sin(ph), math.cos(ph)
        for iu, th in enumerate(thetas):
            ct, st = math.cos(th), math.sin(th)
            x, y, z = sp * ct * rx, sp * st * ry, cp * rz
            if deform_fn is not None:
                x, y, z = deform_fn(x, y, z, ph, th)
            grid[iv, iu] = R @ np.array([x, y, z]) + np.array([cx, cy, cz])
    part = make_grid_surface(name, mat_idx, grid, closed_u=True)
    # Fix winding if negative
    c = np.array([cx, cy, cz], dtype=np.float32)
    p0 = part.positions[part.indices[:, 0]] - c
    p1 = part.positions[part.indices[:, 1]] - c
    p2 = part.positions[part.indices[:, 2]] - c
    vol = np.sum(np.einsum("ij,ij->i", p0, np.cross(p1, p2))) / 6.0
    if vol < 0:
        part.indices = part.indices[:, [0, 2, 1]]
        part.normals = compute_smooth_normals(part.positions, part.indices)
    return part


def make_open_shell_arc(name, mat_idx, z_levels, r_x, r_y, theta_start_fn, theta_end_fn,
                        thickness=0.045, nu=36, nv=22, y_offset=0.0, x_offset=0.0, z_curve=None):
    """Build a solid-walled open shell (for varsity jacket, lapels, collar) wrapping from theta_start to theta_end."""
    # Angle convention: 0 = +X, pi/2 = +Y (back), -pi/2 = -Y (front), pi = -X
    outer = np.empty((nv, nu, 3), dtype=np.float32)
    inner = np.empty((nv, nu, 3), dtype=np.float32)
    uv_outer = np.empty((nv, nu, 2), dtype=np.float32)
    for iv in range(nv):
        tv = iv / max(nv - 1, 1)
        z = float(interp_scalar(z_levels, nv)[iv])
        rx = float(interp_scalar(r_x, nv)[iv])
        ry = float(interp_scalar(r_y, nv)[iv])
        a0 = theta_start_fn(tv)
        a1 = theta_end_fn(tv)
        for iu in range(nu):
            tu = iu / max(nu - 1, 1)
            th = a0 + (a1 - a0) * tu
            dz = z_curve(tv, tu) if z_curve is not None else 0.0
            nx, ny = math.cos(th), math.sin(th)
            outer[iv, iu] = (x_offset + (rx + thickness) * nx, y_offset + (ry + thickness) * ny, z + dz)
            inner[iv, iu] = (x_offset + (rx - 0.012) * nx, y_offset + (ry - 0.012) * ny, z + dz)
            uv_outer[iv, iu] = (tu, tv)

    parts = []
    # Outer face (outward normal)
    p_out = make_grid_surface(name + "_out", mat_idx, outer, closed_u=False)
    p_out.uvs = uv_outer.reshape(-1, 2)
    # Check outer normal faces away from torso center (0, 0, z_mid)
    mid_c = np.array([x_offset, y_offset, float(np.mean(z_levels))], dtype=np.float32)
    d = np.mean(np.sum((p_out.positions - mid_c) * p_out.normals, axis=1))
    if d < 0:
        p_out.indices = p_out.indices[:, [0, 2, 1]]
        p_out.normals = compute_smooth_normals(p_out.positions, p_out.indices)
    parts.append(p_out)

    # Inner face (inward normal)
    p_in = make_grid_surface(name + "_in", mat_idx, inner, closed_u=False, flip=True)
    d_in = np.mean(np.sum((p_in.positions - mid_c) * p_in.normals, axis=1))
    if d_in > 0:
        p_in.indices = p_in.indices[:, [0, 2, 1]]
        p_in.normals = compute_smooth_normals(p_in.positions, p_in.indices)
    parts.append(p_in)

    # Stitch 4 boundary edges (left edge, right edge, bottom edge, top edge)
    edges = [
        (outer[:, 0, :], inner[:, 0, :]),   # left vertical lapel edge (theta_start)
        (inner[:, -1, :], outer[:, -1, :]), # right vertical lapel edge (theta_end)
        (outer[0, :, :], inner[0, :, :]),   # bottom hem
        (inner[-1, :, :], outer[-1, :, :]), # top collar rim
    ]
    for ei, (ea, eb) in enumerate(edges):
        eg = np.stack([ea, eb], axis=0)
        ep = make_grid_surface(f"{name}_edge{ei}", mat_idx, eg, closed_u=False)
        parts.append(ep)
    return parts


def rotate_part(part, angle_rad, axis="Z", pivot=(0.0, 0.0, 0.0)):
    piv = np.asarray(pivot, dtype=np.float32)
    c, s = math.cos(angle_rad), math.sin(angle_rad)
    if axis == "Z":
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float32)
    elif axis == "Y":
        R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], dtype=np.float32)
    else:
        R = np.array([[1, 0, 0], [0, c, -s], [0, s, c]], dtype=np.float32)
    part.positions = (part.positions - piv) @ R.T + piv
    part.normals = part.normals @ R.T
    return part


def merge_parts(parts):
    """Merge parts sharing the same material_idx into one MeshPart per material."""
    grouped = {}
    for p in parts:
        grouped.setdefault(p.material_idx, []).append(p)
    merged = []
    for midx in sorted(grouped.keys()):
        plist = grouped[midx]
        pos_list, nrm_list, uv_list, idx_list = [], [], [], []
        offset = 0
        for p in plist:
            pos_list.append(p.positions)
            nrm_list.append(p.normals)
            uv_list.append(p.uvs)
            idx_list.append(p.indices + offset)
            offset += len(p.positions)
        merged.append(MeshPart(
            f"Gillu_Mat_{midx}",
            midx,
            np.concatenate(pos_list, axis=0),
            np.concatenate(nrm_list, axis=0),
            np.concatenate(uv_list, axis=0),
            np.concatenate(idx_list, axis=0),
        ))
    return merged


# ---------------------------------------------------------------------------
# Procedural Textures (subtle fur variation, crisp SR / MU lapel badges, eye gloss)
# ---------------------------------------------------------------------------

def png_bytes(img):
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def make_badge_texture(text, bg=(30, 26, 26), fg=(244, 244, 240), size=256):
    img = Image.new("RGB", (size, size), bg)
    draw = ImageDraw.Draw(img)
    # Subtle woven fabric grain
    rng = np.random.default_rng(7 if text == "SR" else 13)
    arr = np.asarray(img, dtype=np.float32)
    grain = (rng.normal(0, 4.0, (size, size, 1))).astype(np.float32)
    arr = np.clip(arr + grain, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr)
    draw = ImageDraw.Draw(img)
    font = None
    for fpath in (
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
        r"C:\Windows\Fonts\impact.ttf",
    ):
        try:
            font = ImageFont.truetype(fpath, int(size * 0.48))
            break
        except Exception:
            pass
    if font is None:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((size - tw) / 2 - bbox[0], (size - th) / 2 - bbox[1]), text, fill=fg, font=font)
    return png_bytes(img)


def make_fur_texture(base_rgb, amp=8.0, size=256, seed=1):
    rng = np.random.default_rng(seed)
    # Soft vertical fur-streak noise
    coarse = rng.normal(0, 1.0, (size // 4, size // 16))
    c_img = Image.fromarray(np.clip(coarse * 40 + 128, 0, 255).astype(np.uint8)).resize((size, size), Image.BICUBIC)
    fine = rng.normal(0, 1.0, (size, size))
    n = (np.asarray(c_img, dtype=np.float32) - 128.0) / 40.0 * 0.7 + fine * 0.3
    arr = np.asarray(base_rgb, dtype=np.float32)[None, None, :] + n[:, :, None] * amp
    return png_bytes(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)))


def make_eye_texture(size=256):
    img = Image.new("RGB", (size, size), (245, 245, 248))
    draw = ImageDraw.Draw(img)
    # Rich dark glossy iris centered
    cx, cy = size * 0.5, size * 0.52
    draw.ellipse((cx - size * 0.36, cy - size * 0.40, cx + size * 0.36, cy + size * 0.40), fill=(30, 20, 16))
    # Pupil
    draw.ellipse((cx - size * 0.24, cy - size * 0.26, cx + size * 0.24, cy + size * 0.26), fill=(10, 8, 10))
    # Bright white catchlights
    draw.ellipse((cx - size * 0.14, cy - size * 0.22, cx + size * 0.04, cy - size * 0.04), fill=(255, 255, 255))
    draw.ellipse((cx + size * 0.05, cy + size * 0.04, cx + size * 0.15, cy + size * 0.14), fill=(235, 240, 255))
    return png_bytes(img)


# ---------------------------------------------------------------------------
# Build Gillu Mascot Statue (Blender Z-up, -Y forward, 4.0 m tall)
# ---------------------------------------------------------------------------

def build_gillu():
    """
    Material table:
      0: Fur_DarkBrown     (rich chocolate brown painted fibreglass fur)
      1: Fur_CreamWhite    (belly stripe, chest tuft, cheeks, muzzle, inner tail swirl)
      2: Jacket_Charcoal   (matte dark charcoal-black varsity jacket)
      3: Jacket_SR         (charcoal fabric with crisp white 'SR' badge)
      4: Jacket_MU         (charcoal fabric with crisp white 'MU' badge)
      5: Mouth_Dark        (deep dark maroon-brown open smile cavity)
      6: Tongue_Pink       (warm rosy pink cartoon tongue)
      7: Tooth_White       (glossy bright white buck teeth)
      8: Nose_GlossBlack   (glossy jet black button nose)
      9: Eye_DarkGloss     (glossy expressive dark eyes)
     10: Eye_Catchlight    (bright white eye sparkle / sclera)
     11: Scroll_Paper      (off-white rolled diploma scroll)
     12: Tail_InnerGrey    (soft creamy-silver grey inner tail stripe)
    """
    parts = []

    # 1. TORSO & PEAR BELLY (z = 0.78 .. 2.58)
    torso_pts = [
        (0.0, 0.08, 0.76),
        (0.0, 0.05, 1.15),
        (0.0, 0.02, 1.55),
        (0.0, 0.02, 1.95),
        (0.0, 0.04, 2.30),
        (0.0, 0.04, 2.60),
    ]
    torso_rx = [0.50, 0.56, 0.52, 0.44, 0.40, 0.29]
    torso_ry = [0.41, 0.49, 0.46, 0.39, 0.35, 0.26]
    parts.append(sweep_tube("Torso", 0, torso_pts, torso_rx, torso_ry, nu=40, samples_per_seg=9, ref_up=(0, -1, 0)))

    # 2. CREAM-WHITE BELLY & CHEST PANEL (sits cleanly proud of front -Y, zero seam z-fighting!)
    belly_pts = [
        (0.0, -0.22, 0.77),
        (0.0, -0.31, 1.15),
        (0.0, -0.33, 1.55),
        (0.0, -0.28, 1.95),
        (0.0, -0.23, 2.30),
        (0.0, -0.18, 2.56),
    ]
    belly_rx = [0.24, 0.33, 0.32, 0.28, 0.26, 0.21]
    belly_ry = [0.19, 0.24, 0.22, 0.19, 0.18, 0.15]
    parts.append(sweep_tube("Belly_Cream", 1, belly_pts, belly_rx, belly_ry, nu=34, samples_per_seg=9, ref_up=(0, -1, 0)))

    # Soft tapered cream chest fur tuft feathers peeking cleanly between jacket lapels
    for k, (x0, z0, x1, z1, r0) in enumerate([
        (-0.08, 2.46, -0.12, 2.26, 0.075),
        (0.00, 2.48, 0.00, 2.20, 0.095),
        (0.08, 2.46, 0.12, 2.26, 0.075),
        (-0.04, 2.36, -0.06, 2.14, 0.065),
        (0.04, 2.36, 0.06, 2.14, 0.065),
    ]):
        parts.append(sweep_tube(
            f"ChestTuft_{k}", 1,
            [(x0, -0.37, z0), ((x0 + x1) * 0.5, -0.40, (z0 + z1) * 0.5), (x1, -0.38, z1)],
            [r0, r0 * 0.72, 0.015], [r0 * 0.55, r0 * 0.42, 0.012],
            nu=14, samples_per_seg=4,
        ))

    # 3. LEGS (wide heroic mascot stance, smoothly rounded hips, feet planted flat on z = 0.0!)
    for side_idx, sgn in enumerate((-1.0, 1.0)):
        label = "R" if sgn < 0 else "L"
        # Smooth hip blend ellipsoid connecting lower torso into outer thigh
        parts.append(make_ellipsoid(
            f"Hip_{label}", 0, (sgn * 0.36, 0.04, 1.08), (0.34, 0.36, 0.36),
            rot_euler=(0.0, sgn * 0.28, 0.0), nu=26, nv=18,
        ))
        leg_pts = [
            (sgn * 0.26, 0.04, 1.22),
            (sgn * 0.56, 0.03, 0.90),
            (sgn * 0.67, -0.01, 0.52),
            (sgn * 0.69, -0.03, 0.19),
            (sgn * 0.70, -0.05, 0.07),
        ]
        leg_rx = [0.28, 0.30, 0.23, 0.18, 0.21]
        leg_ry = [0.30, 0.32, 0.24, 0.20, 0.24]
        parts.append(sweep_tube(f"Leg_{label}", 0, leg_pts, leg_rx, leg_ry, nu=30, samples_per_seg=8, ref_up=(0, -1, 0)))

        # Broad flat squirrel foot resting solidly on z = 0.0
        foot = make_ellipsoid(
            f"Foot_{label}", 0,
            (sgn * 0.73, -0.18, 0.08),
            (0.24, 0.38, 0.115),
            rot_euler=(0.0, 0.0, sgn * -0.22),
            nu=28, nv=18,
            deform_fn=lambda x, y, z, ph, th: (x, y, max(z, -0.08)),
        )
        parts.append(foot)
        for ti, toff in enumerate((-0.11, 0.0, 0.11)):
            ang = sgn * -0.22
            tx = sgn * 0.73 + math.cos(ang) * toff - math.sin(ang) * (-0.43)
            ty = -0.18 + math.sin(ang) * toff + math.cos(ang) * (-0.43)
            parts.append(make_ellipsoid(
                f"Toe_{label}_{ti}", 0, (tx, ty, 0.055), (0.072, 0.125, 0.068),
                rot_euler=(0.0, 0.0, ang), nu=14, nv=10,
                deform_fn=lambda x, y, z, ph, th: (x, y, max(z, -0.055)),
            ))

    # 4. OPEN VARSITY / BOMBER JACKET (dark charcoal with crisp 'SR' and 'MU' lapels)
    j_z = [1.80, 1.98, 2.20, 2.40, 2.55]
    j_rx = [0.47, 0.46, 0.44, 0.43, 0.35]
    j_ry = [0.43, 0.42, 0.40, 0.39, 0.32]
    parts.extend(make_open_shell_arc(
        "JacketBody", 2, j_z, j_rx, j_ry,
        theta_start_fn=lambda tv: -math.pi / 2 + (0.46 + 0.16 * tv),
        theta_end_fn=lambda tv: 1.5 * math.pi - (0.46 + 0.16 * tv),
        thickness=0.062, nu=38, nv=16, y_offset=0.01,
    ))
    parts.extend(make_open_shell_arc(
        "JacketCollar", 2, [2.48, 2.58, 2.66], [0.38, 0.36, 0.34], [0.35, 0.33, 0.31],
        theta_start_fn=lambda tv: -math.pi / 2 + 0.60,
        theta_end_fn=lambda tv: 1.5 * math.pi - 0.60,
        thickness=0.054, nu=28, nv=8, y_offset=0.02,
    ))

    # Rounded shoulder caps so sleeves blend seamlessly into the torso jacket
    parts.append(make_ellipsoid("Shoulder_R", 2, (-0.39, 0.02, 2.38), (0.20, 0.21, 0.20), nu=20, nv=14))
    parts.append(make_ellipsoid("Shoulder_L", 2, (0.39, 0.02, 2.40), (0.21, 0.21, 0.20), nu=20, nv=14))

    # Crisp curved lapel patches for 'SR' (character right = viewer left, -X) and 'MU' (character left = viewer right, +X)
    def make_badge_patch(name, mat_idx, th_center, z_mid=2.26, w_ang=0.46, h_z=0.31, r_pad=0.088):
        nu_b, nv_b = 14, 12
        g = np.empty((nv_b, nu_b, 3), dtype=np.float32)
        for iv in range(nv_b):
            tv = iv / (nv_b - 1)
            z = z_mid - h_z / 2 + tv * h_z
            for iu in range(nu_b):
                tu = iu / (nu_b - 1)
                th = th_center - w_ang / 2 + tu * w_ang
                g[iv, iu] = ((0.44 + r_pad) * math.cos(th), 0.01 + (0.40 + r_pad) * math.sin(th), z)
        p = make_grid_surface(name, mat_idx, g, closed_u=False)
        c = np.array([0.0, 0.01, z_mid], dtype=np.float32)
        if np.mean(np.sum((p.positions - c) * p.normals, axis=1)) < 0:
            p.indices = p.indices[:, [0, 2, 1]]
            p.normals = compute_smooth_normals(p.positions, p.indices)
        uu = np.linspace(0.0, 1.0, nu_b, dtype=np.float32)
        vv = np.linspace(1.0, 0.0, nv_b, dtype=np.float32)
        ug, vg = np.meshgrid(uu, vv)
        p.uvs = np.stack([ug, vg], axis=-1).reshape(-1, 2).astype(np.float32)
        return p

    parts.append(make_badge_patch("Badge_SR", 3, -math.pi / 2 - 0.72, z_mid=2.26, w_ang=0.46, h_z=0.31, r_pad=0.088))
    parts.append(make_badge_patch("Badge_MU", 4, -math.pi / 2 + 0.72, z_mid=2.26, w_ang=0.46, h_z=0.31, r_pad=0.088))

    # 5. RIGHT ARM (character's right = viewer's left, -X) -> hanging down confidently
    r_sleeve_pts = [
        (-0.37, 0.02, 2.38),
        (-0.62, -0.01, 2.15),
        (-0.80, -0.05, 1.85),
        (-0.89, -0.10, 1.60),
    ]
    parts.append(sweep_tube("Sleeve_R", 2, r_sleeve_pts, [0.19, 0.16, 0.145, 0.13], nu=22, samples_per_seg=7))
    r_hand_pts = [
        (-0.89, -0.10, 1.60),
        (-0.92, -0.14, 1.46),
        (-0.94, -0.17, 1.35),
    ]
    parts.append(sweep_tube("Hand_R", 0, r_hand_pts, [0.11, 0.115, 0.07], [0.095, 0.08, 0.05], nu=18, samples_per_seg=6))
    for fi, (dx, dy, dz) in enumerate([(-0.07, -0.04, -0.14), (-0.01, -0.05, -0.16), (0.05, -0.04, -0.15), (0.09, -0.02, -0.09)]):
        parts.append(sweep_tube(
            f"Finger_R_{fi}", 0,
            [(-0.93 + dx * 0.4, -0.15 + dy * 0.3, 1.40), (-0.93 + dx, -0.17 + dy, 1.40 + dz)],
            [0.036, 0.024], nu=10, samples_per_seg=4,
        ))

    # 6. LEFT ARM (character's left = viewer's right, +X) -> raised triumphantly holding white scroll!
    l_sleeve_pts = [
        (0.36, 0.02, 2.40),
        (0.66, -0.02, 2.58),
        (0.96, -0.07, 2.78),
        (1.18, -0.12, 2.94),
    ]
    parts.append(sweep_tube("Sleeve_L", 2, l_sleeve_pts, [0.195, 0.165, 0.148, 0.132], nu=22, samples_per_seg=7))
    # Raised clenched paw gripping scroll
    l_paw = make_ellipsoid("Hand_L", 0, (1.28, -0.15, 3.03), (0.125, 0.115, 0.12), nu=20, nv=14)
    parts.append(l_paw)
    # Curled gripping fingers wrapping front of scroll
    for fi in range(4):
        fz = 2.97 + fi * 0.042
        parts.append(make_ellipsoid(f"Finger_L_{fi}", 0, (1.27, -0.25, fz), (0.08, 0.045, 0.028), nu=10, nv=8))

    # Rolled white diploma / scroll held high in raised left paw!
    scroll_pts = [
        (1.23, -0.17, 2.86),
        (1.29, -0.18, 3.08),
        (1.36, -0.20, 3.36),
        (1.40, -0.21, 3.52),
    ]
    parts.append(sweep_tube("DiplomaScroll", 11, scroll_pts, [0.068, 0.062, 0.070, 0.076], nu=22, samples_per_seg=6, cap_scale=0.1))
    # Dark inner hollow hints at top/bottom ends of scroll
    parts.append(make_ellipsoid("ScrollHollowTop", 5, (1.402, -0.211, 3.525), (0.040, 0.040, 0.015),
                                rot_euler=(0.06, -0.22, 0.0), nu=14, nv=8))

    # 7. GIANT BUSHY CURLED SQUIRREL TAIL (chunky S-curl peeking prominently on viewer's left!)
    tail_pts = [
        (0.0, 0.36, 0.90),
        (-0.34, 0.64, 1.15),
        (-0.74, 0.74, 1.62),
        (-0.98, 0.62, 2.20),
        (-1.00, 0.42, 2.75),
        (-0.78, 0.28, 3.06),
        (-0.56, 0.26, 2.94),
        (-0.62, 0.30, 2.66),
    ]
    tail_rx = [0.23, 0.33, 0.42, 0.44, 0.39, 0.32, 0.25, 0.14]
    tail_ry = [0.22, 0.30, 0.35, 0.35, 0.31, 0.26, 0.21, 0.13]
    parts.append(sweep_tube("Tail_Outer", 0, tail_pts, tail_rx, tail_ry, nu=32, samples_per_seg=10, ref_up=(0, -1, 0)))

    # Soft cream-grey inner tail swirl ribbon seated cleanly along inner curve
    tail_in_pts = [
        (-0.18, 0.22, 1.04),
        (-0.48, 0.40, 1.38),
        (-0.74, 0.43, 1.82),
        (-0.84, 0.31, 2.30),
        (-0.81, 0.16, 2.72),
        (-0.68, 0.11, 2.90),
    ]
    parts.append(sweep_tube("Tail_InnerStripe", 12, tail_in_pts, [0.13, 0.17, 0.20, 0.20, 0.16, 0.09], nu=22, samples_per_seg=9))

    # 8. HEAD & EXPRESSIVE CARTOON FACE (tilted cheerfully, centered around z = 3.06)
    head_parts = []
    hc = (0.0, -0.04, 3.06)

    # Dark chocolate-brown main cranium / back of head
    head_parts.append(make_ellipsoid(
        "Head_Crown", 0, hc, (0.48, 0.46, 0.46),
        deform_fn=lambda x, y, z, ph, th: (
            x * (1.0 + 0.10 * math.exp(-((z + 0.10) / 0.25) ** 2)),
            y,
            z,
        ),
        nu=40, nv=26,
    ))

    # Soft, playful swept-back dark brown hair tuft (matches images.jpg crest proportion)
    tuft_pts = [
        (-0.04, -0.10, 3.43),
        (0.02, -0.02, 3.57),
        (0.14, 0.06, 3.63),
        (0.28, 0.12, 3.58),
    ]
    head_parts.append(sweep_tube("HairTuft_Main", 0, tuft_pts, [0.22, 0.19, 0.13, 0.04], [0.19, 0.16, 0.10, 0.03], nu=20, samples_per_seg=6))
    tuft2_pts = [
        (-0.14, -0.06, 3.41),
        (-0.26, 0.00, 3.52),
        (-0.34, 0.06, 3.54),
    ]
    head_parts.append(sweep_tube("HairTuft_Side", 0, tuft2_pts, [0.14, 0.10, 0.03], nu=16, samples_per_seg=5))

    # Two cute squirrel ears perched on top-sides
    for sgn, lbl in ((-1.0, "R"), (1.0, "L")):
        ear_pts = [
            (sgn * 0.35, 0.02, 3.29),
            (sgn * 0.44, 0.04, 3.47),
            (sgn * 0.47, 0.05, 3.60),
        ]
        head_parts.append(sweep_tube(f"Ear_{lbl}", 0, ear_pts, [0.125, 0.098, 0.040], [0.08, 0.06, 0.028], nu=18, samples_per_seg=5))
        head_parts.append(make_ellipsoid(
            f"EarInner_{lbl}", 1, (sgn * 0.41, -0.03, 3.45), (0.056, 0.030, 0.092),
            rot_euler=(0.0, sgn * -0.25, 0.0), nu=14, nv=10,
        ))

    # Prominent puffy cream-white squirrel cheeks! (smooth high-res finish)
    for sgn, lbl in ((-1.0, "R"), (1.0, "L")):
        head_parts.append(make_ellipsoid(
            f"Cheek_{lbl}", 1, (sgn * 0.30, -0.28, 2.94), (0.31, 0.27, 0.235),
            rot_euler=(0.0, sgn * 0.12, sgn * 0.18), nu=36, nv=24,
        ))
    head_parts.append(make_ellipsoid("Muzzle_Bridge", 1, (0.0, -0.39, 3.04), (0.28, 0.24, 0.175), nu=34, nv=22))
    head_parts.append(make_ellipsoid("Chin_Cream", 1, (0.0, -0.30, 2.75), (0.25, 0.21, 0.13), nu=26, nv=16))
    for sgn, lbl in ((-1.0, "R"), (1.0, "L")):
        head_parts.append(sweep_tube(
            f"CheekTuft_{lbl}", 1,
            [(sgn * 0.50, -0.18, 2.98), (sgn * 0.60, -0.13, 3.02), (sgn * 0.65, -0.08, 3.00)],
            [0.085, 0.055, 0.014], nu=14, samples_per_seg=4,
        ))

    # Wide joyful open cartoon smile cavity (dark maroon-brown recessed in front of muzzle)
    head_parts.append(make_ellipsoid(
        "Mouth_Cavity", 5, (0.0, -0.505, 2.905), (0.218, 0.130, 0.155),
        deform_fn=lambda x, y, z, ph, th: (x, y, z - 0.025 * (1.0 - (x / 0.22) ** 2) if z > 0 else z),
        nu=28, nv=18,
    ))
    # Subtle streamlined upper smile lip rim right above teeth
    lip_pts = [(-0.22, -0.525, 2.995), (-0.11, -0.595, 3.035), (0.0, -0.618, 3.045), (0.11, -0.595, 3.035), (0.22, -0.525, 2.995)]
    head_parts.append(sweep_tube("UpperLip", 1, lip_pts, [0.028, 0.035, 0.038, 0.035, 0.028], nu=14, samples_per_seg=5))

    # Rosy pink cartoon tongue inside bottom of open mouth
    head_parts.append(make_ellipsoid("Tongue", 6, (0.0, -0.555, 2.825), (0.12, 0.082, 0.058), nu=18, nv=12))

    # TWO adorable glossy white squirrel buck teeth (incisors) hanging visibly over top of dark mouth!
    for sgn, lbl in ((-1.0, "R"), (1.0, "L")):
        tooth = make_ellipsoid(
            f"BuckTooth_{lbl}", 7, (sgn * 0.044, -0.625, 2.978), (0.036, 0.022, 0.054),
            nu=14, nv=12,
            deform_fn=lambda x, y, z, ph, th: (x * 0.90, y * 0.72, z),
        )
        head_parts.append(tooth)

    # Glossy jet-black upturned button nose right above the smile
    head_parts.append(make_ellipsoid("Nose", 8, (0.0, -0.640, 3.105), (0.068, 0.052, 0.050), nu=22, nv=16))
    head_parts.append(make_ellipsoid("Nose_Shine", 10, (-0.02, -0.680, 3.122), (0.018, 0.009, 0.013), nu=12, nv=8))

    # Large bright expressive cartoon eyes (with dark glossy iris/pupil + sparkling white catchlight!)
    for sgn, lbl in ((-1.0, "R"), (1.0, "L")):
        ex, ey, ez = sgn * 0.165, -0.430, 3.225
        head_parts.append(make_ellipsoid(f"Eye_Sclera_{lbl}", 10, (ex, ey, ez), (0.092, 0.068, 0.112),
                                         rot_euler=(0.0, 0.0, sgn * -0.18), nu=22, nv=16))
        head_parts.append(make_ellipsoid(f"Eye_Iris_{lbl}", 9, (ex * 0.96, ey - 0.044, ez - 0.005), (0.064, 0.042, 0.082),
                                         rot_euler=(0.0, 0.0, sgn * -0.18), nu=20, nv=14))
        head_parts.append(make_ellipsoid(f"Eye_Sparkle_{lbl}", 10, (ex * 0.88 - 0.02, ey - 0.082, ez + 0.028),
                                         (0.022, 0.012, 0.026), nu=12, nv=8))
        brow_pts = [
            (sgn * 0.07, -0.445, 3.365),
            (sgn * 0.16, -0.455, 3.415),
            (sgn * 0.25, -0.415, 3.375),
        ]
        head_parts.append(sweep_tube(f"Brow_{lbl}", 0, brow_pts, [0.022, 0.028, 0.018], nu=12, samples_per_seg=5))

    # Cheerful mascot head tilt toward viewer's left (-Y axis tilt / slight yaw toward viewer's right)
    for hp in head_parts:
        rotate_part(hp, -0.13, axis="Y", pivot=hc)
        rotate_part(hp, 0.10, axis="Z", pivot=hc)
    parts.extend(head_parts)

    # Normalize exact height to 4.0 m with base of feet cleanly at z = 0.0
    all_pts = np.concatenate([p.positions for p in parts], axis=0)
    z_min = float(all_pts[:, 2].min())
    z_max = float(all_pts[:, 2].max())
    scale = 4.0 / (z_max - z_min)
    for p in parts:
        p.positions[:, 2] -= z_min
        p.positions *= scale

    return merge_parts(parts)


# ---------------------------------------------------------------------------
# GLB 2.0 Writer (Blender Z-up -Y-front -> glTF Y-up +Z-front)
# ---------------------------------------------------------------------------

def to_gltf_coords(arr):
    """Exact inverse of Blender's glTF importer transform: (x, y, z)_b -> (x, z, -y)_g."""
    out = np.empty_like(arr)
    out[:, 0] = arr[:, 0]
    out[:, 1] = arr[:, 2]
    out[:, 2] = -arr[:, 1]
    return out


def export_glb(merged_parts, out_path):
    out_path.parent.mkdir(parents=True, exist_ok=True)

    # Build textures
    tex_brown = make_fur_texture((66, 40, 29), amp=6.0, seed=1)
    tex_cream = make_fur_texture((232, 224, 212), amp=4.0, seed=2)
    tex_jacket = make_fur_texture((32, 30, 32), amp=4.5, seed=3)
    tex_sr = make_badge_texture("SR", bg=(30, 28, 30), fg=(245, 244, 238))
    tex_mu = make_badge_texture("MU", bg=(30, 28, 30), fg=(245, 244, 238))
    tex_tail_in = make_fur_texture((184, 182, 180), amp=6.0, seed=4)

    image_blobs = [tex_brown, tex_cream, tex_jacket, tex_sr, tex_mu, tex_tail_in]
    materials_spec = [
        ("Gillu_Fur_DarkBrown", dict(base=(0.26, 0.16, 0.11, 1.0), tex=0, rough=0.48, metal=0.0)),
        ("Gillu_Fur_CreamWhite", dict(base=(0.91, 0.88, 0.83, 1.0), tex=1, rough=0.52, metal=0.0)),
        ("Gillu_Jacket_Charcoal", dict(base=(0.13, 0.12, 0.13, 1.0), tex=2, rough=0.62, metal=0.0)),
        ("Gillu_Jacket_SR", dict(base=(1.0, 1.0, 1.0, 1.0), tex=3, rough=0.60, metal=0.0)),
        ("Gillu_Jacket_MU", dict(base=(1.0, 1.0, 1.0, 1.0), tex=4, rough=0.60, metal=0.0)),
        ("Gillu_Mouth_Dark", dict(base=(0.07, 0.02, 0.025, 1.0), tex=None, rough=0.72, metal=0.0)),
        ("Gillu_Tongue_Pink", dict(base=(0.78, 0.24, 0.28, 1.0), tex=None, rough=0.42, metal=0.0)),
        ("Gillu_Tooth_White", dict(base=(0.97, 0.96, 0.93, 1.0), tex=None, rough=0.22, metal=0.0)),
        ("Gillu_Nose_GlossBlack", dict(base=(0.03, 0.03, 0.035, 1.0), tex=None, rough=0.14, metal=0.05)),
        ("Gillu_Eye_DarkGloss", dict(base=(0.04, 0.03, 0.025, 1.0), tex=None, rough=0.10, metal=0.05)),
        ("Gillu_Eye_Catchlight", dict(base=(0.98, 0.98, 0.99, 1.0), tex=None, rough=0.18, metal=0.0)),
        ("Gillu_Scroll_Paper", dict(base=(0.94, 0.92, 0.87, 1.0), tex=None, rough=0.70, metal=0.0)),
        ("Gillu_Tail_InnerGrey", dict(base=(0.72, 0.71, 0.70, 1.0), tex=5, rough=0.58, metal=0.0)),
    ]

    bin_buf = bytearray()
    buffer_views = []
    accessors = []

    def add_bytes(raw, target=None):
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        offset = len(bin_buf)
        bin_buf.extend(raw)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    # Embed PNG images
    gltf_images = []
    gltf_textures = []
    for i, blob in enumerate(image_blobs):
        bv_idx = add_bytes(blob)
        gltf_images.append({"bufferView": bv_idx, "mimeType": "image/png"})
        gltf_textures.append({"source": i, "sampler": 0})

    gltf_materials = []
    for mname, spec in materials_spec:
        pbr = {
            "roughnessFactor": spec["rough"],
            "metallicFactor": spec["metal"],
        }
        if spec["tex"] is not None:
            pbr["baseColorTexture"] = {"index": spec["tex"]}
        else:
            pbr["baseColorFactor"] = list(spec["base"])
        gltf_materials.append({"name": mname, "pbrMetallicRoughness": pbr, "doubleSided": True})

    primitives = []
    for p in merged_parts:
        pos_g = to_gltf_coords(p.positions).astype(np.float32)
        nrm_g = to_gltf_coords(p.normals).astype(np.float32)
        # Keep normals unit length
        nrm_g /= np.maximum(np.linalg.norm(nrm_g, axis=1, keepdims=True), 1e-8)
        uv_g = p.uvs.astype(np.float32)
        idx_g = p.indices.reshape(-1).astype(np.uint32)

        bv_pos = add_bytes(pos_g.tobytes(), target=34962)
        bv_nrm = add_bytes(nrm_g.tobytes(), target=34962)
        bv_uv = add_bytes(uv_g.tobytes(), target=34962)
        bv_idx = add_bytes(idx_g.tobytes(), target=34963)

        a_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos, "componentType": 5126, "count": len(pos_g), "type": "VEC3",
            "min": [float(v) for v in pos_g.min(axis=0)],
            "max": [float(v) for v in pos_g.max(axis=0)],
        })
        a_nrm = len(accessors)
        accessors.append({
            "bufferView": bv_nrm, "componentType": 5126, "count": len(nrm_g), "type": "VEC3",
        })
        a_uv = len(accessors)
        accessors.append({
            "bufferView": bv_uv, "componentType": 5126, "count": len(uv_g), "type": "VEC2",
        })
        a_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx, "componentType": 5125, "count": len(idx_g), "type": "SCALAR",
            "min": [int(idx_g.min())], "max": [int(idx_g.max())],
        })

        primitives.append({
            "attributes": {"POSITION": a_pos, "NORMAL": a_nrm, "TEXCOORD_0": a_uv},
            "indices": a_idx,
            "material": p.material_idx,
        })

    gltf = {
        "asset": {"version": "2.0", "generator": "SRMU_Gillu_Statue_Builder"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "Gillu_Mascot_Statue"}],
        "meshes": [{"name": "Gillu_Mascot_Mesh", "primitives": primitives}],
        "materials": gltf_materials,
        "textures": gltf_textures,
        "images": gltf_images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_buf)}],
    }

    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_buf), 0x004E4942))
        f.write(bin_buf)

    tris = sum(len(p.indices) for p in merged_parts)
    verts = sum(len(p.positions) for p in merged_parts)
    print(f"SAVED {out_path} ({total_len/1024:.1f} KB, {verts} verts, {tris} tris, {len(merged_parts)} materials)")
    return gltf, materials_spec


# ---------------------------------------------------------------------------
# Fast Software Rasterizer Preview (Matplotlib) so we can visually inspect!
# ---------------------------------------------------------------------------

def render_preview(merged_parts, materials_spec, out_path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection

    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    # Load SR / MU badge textures so preview renders the actual painted letters!
    badge_sr = np.asarray(Image.open(BytesIO(make_badge_texture("SR", bg=(30, 28, 30), fg=(245, 244, 238)))), dtype=np.float32) / 255.0
    badge_mu = np.asarray(Image.open(BytesIO(make_badge_texture("MU", bg=(30, 28, 30), fg=(245, 244, 238)))), dtype=np.float32) / 255.0
    mat_colors = [np.array(spec["base"][:3], dtype=np.float32) for _, spec in materials_spec]

    all_v = []
    all_c = []
    all_n = []
    for p in merged_parts:
        pos = p.positions
        idx = p.indices
        v = pos[idx]  # (T, 3, 3)
        fn = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
        nl = np.linalg.norm(fn, axis=1, keepdims=True)
        fn = fn / np.maximum(nl, 1e-8)
        all_v.append(v)
        all_n.append(fn)
        if p.material_idx in (3, 4):
            tex = badge_sr if p.material_idx == 3 else badge_mu
            tri_uv = p.uvs[idx].mean(axis=1)
            px = np.clip((tri_uv[:, 0] * (tex.shape[1] - 1)).astype(np.int32), 0, tex.shape[1] - 1)
            py = np.clip((tri_uv[:, 1] * (tex.shape[0] - 1)).astype(np.int32), 0, tex.shape[0] - 1)
            all_c.append(tex[py, px])
        else:
            all_c.append(np.tile(mat_colors[p.material_idx], (len(idx), 1)))
    V = np.concatenate(all_v, axis=0)
    N = np.concatenate(all_n, axis=0)
    C = np.concatenate(all_c, axis=0)

    def render_view(ax, yaw_deg, pitch_deg, title, center=(0.0, 0.0, 2.0), half_ext=2.35):
        yaw = math.radians(yaw_deg)
        pitch = math.radians(pitch_deg)
        # Camera at yaw=0 looks from -Y toward +Y
        cam_pos = np.array([
            math.sin(yaw) * math.cos(pitch),
            -math.cos(yaw) * math.cos(pitch),
            math.sin(pitch),
        ], dtype=np.float32)
        fwd = -cam_pos / np.linalg.norm(cam_pos)
        right = np.cross(fwd, np.array([0.0, 0.0, 1.0], dtype=np.float32))
        right /= np.linalg.norm(right)
        up = np.cross(right, fwd)

        ctr = np.array(center, dtype=np.float32)
        rel = V - ctr
        sx = rel @ right
        sy = rel @ up
        sz = rel @ fwd  # larger = further away

        # Simple directional + rim + ambient lighting
        l1 = cam_pos * 0.65 + np.array([-0.45, -0.35, 0.65], dtype=np.float32)
        l1 /= np.linalg.norm(l1)
        l2 = np.array([0.55, 0.65, 0.45], dtype=np.float32)
        l2 /= np.linalg.norm(l2)
        # Use abs dot for two-sided preview shading where edges meet
        d1 = np.maximum(np.sum(N * l1, axis=1), 0.0)
        d2 = np.maximum(np.sum(N * l2, axis=1), 0.0) * 0.35
        # Handle any inward-facing edge faces gracefully
        view_dot = np.sum(N * cam_pos, axis=1)
        keep = view_dot > -0.15
        d1 = np.where(view_dot < 0, np.maximum(np.sum(-N * l1, axis=1), 0.0), d1)
        shade = np.clip(0.32 + 0.68 * d1 + d2, 0.15, 1.15)[:, None]
        col = np.clip(C * shade, 0.0, 1.0)

        depth = sz.mean(axis=1)
        order = np.argsort(-depth)  # far to near
        order = order[keep[order]]

        polys = np.stack([sx[order], sy[order]], axis=-1)
        pc = PolyCollection(polys, facecolors=col[order], edgecolors="none", antialiaseds=False)
        ax.add_collection(pc)
        ax.set_xlim(-half_ext, half_ext)
        ax.set_ylim(-half_ext, half_ext)
        ax.set_aspect("equal")
        ax.set_facecolor("#a8bad0")
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title(title, fontsize=11, fontweight="bold")

    fig, axes = plt.subplots(2, 2, figsize=(10, 10), facecolor="#eef2f6")
    render_view(axes[0, 0], 0, 8, "Front (facing gate, -Y)", center=(0.15, 0.0, 2.0), half_ext=2.25)
    render_view(axes[0, 1], 180, 8, "Rear (+Y)", center=(-0.15, 0.0, 2.0), half_ext=2.25)
    render_view(axes[1, 0], 90, 8, "Side (+X)", center=(0.0, 0.05, 2.0), half_ext=2.25)
    render_view(axes[1, 1], 0, 4, "Head & Face Close-Up", center=(0.0, -0.1, 3.05), half_ext=0.95)
    plt.tight_layout()
    fig.savefig(out_path, dpi=140)
    plt.close(fig)
    print(f"RENDERED {out_path}")


if __name__ == "__main__":
    merged = build_gillu()
    _, mats = export_glb(merged, GLB_OUT)
    render_preview(merged, mats, PREVIEW_DIR / "statue_preview.png")
