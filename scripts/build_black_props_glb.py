#!/usr/bin/env python3
"""
Procedural GLB generator for:
1. assets/models/black-candle.glb
2. assets/models/black-spellbook.glb
Uses only Python stdlib: struct, json, math, zlib.
"""

import json
import math
import struct
import zlib


# ---------------------------------------------------------------------------
# Vector math helpers
# ---------------------------------------------------------------------------

def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def v_norm(a):
    l = v_len(a)
    if l < 1e-12:
        return (0.0, 1.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def c_lerp(c1, c2, t):
    t = clamp(t, 0.0, 1.0)
    return (
        lerp(c1[0], c2[0], t),
        lerp(c1[1], c2[1], t),
        lerp(c1[2], c2[2], t),
    )


# ---------------------------------------------------------------------------
# Mesh container & GLB serializer
# ---------------------------------------------------------------------------

class MeshPart:
    def __init__(self, name, material_idx):
        self.name = name
        self.material_idx = material_idx
        self.positions = []
        self.colors = []
        self.indices = []
        self.normals = []

    def append_mesh(self, pos, col, idx):
        signed_vol = 0.0
        for i in range(0, len(idx), 3):
            p0, p1, p2 = pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]
            signed_vol += v_dot(p0, v_cross(p1, p2)) / 6.0
        fixed = list(idx)
        if signed_vol < 0.0:
            for i in range(0, len(fixed), 3):
                fixed[i + 1], fixed[i + 2] = fixed[i + 2], fixed[i + 1]
        off = len(self.positions)
        self.positions.extend(pos)
        self.colors.extend(col)
        self.indices.extend(i + off for i in fixed)

    def finalize(self):
        n = len(self.positions)
        nx, ny, nz = [0.0] * n, [0.0] * n, [0.0] * n
        edge_counts = {}
        for i in range(0, len(self.indices), 3):
            i0, i1, i2 = self.indices[i], self.indices[i + 1], self.indices[i + 2]
            fn = v_cross(v_sub(self.positions[i1], self.positions[i0]),
                         v_sub(self.positions[i2], self.positions[i0]))
            for k in (i0, i1, i2):
                nx[k] += fn[0]
                ny[k] += fn[1]
                nz[k] += fn[2]
            for a, b in ((i0, i1), (i1, i2), (i2, i0)):
                key = (a, b) if a < b else (b, a)
                edge_counts[key] = edge_counts.get(key, 0) + 1
        self.normals = [v_norm((nx[k], ny[k], nz[k])) for k in range(n)]
        bad = sum(1 for c in edge_counts.values() if c != 2)
        if bad != 0:
            raise ValueError(f"Part '{self.name}' has {bad} non-manifold edges")


def pad4(data, pad_byte=b"\x00"):
    rem = len(data) % 4
    return data if rem == 0 else data + pad_byte * (4 - rem)


def write_glb(output_path, scene_name, parts, materials):
    bin_buf = bytearray()
    buffer_views = []
    accessors = []
    gltf_meshes = []
    gltf_nodes = []

    total_verts = 0
    total_tris = 0

    for idx, part in enumerate(parts):
        part.finalize()
        nv = len(part.positions)
        nt = len(part.indices) // 3
        total_verts += nv
        total_tris += nt

        # POSITION
        pos_b = bytearray()
        min_p = [float("inf")] * 3
        max_p = [float("-inf")] * 3
        for p in part.positions:
            for k in range(3):
                if p[k] < min_p[k]:
                    min_p[k] = p[k]
                if p[k] > max_p[k]:
                    max_p[k] = p[k]
            pos_b.extend(struct.pack("<3f", *p))
        pos_off = len(bin_buf)
        bin_buf.extend(pos_b)
        pos_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": pos_off, "byteLength": len(pos_b), "target": 34962})
        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv, "byteOffset": 0, "componentType": 5126,
            "count": nv, "type": "VEC3",
            "min": [round(v, 6) for v in min_p], "max": [round(v, 6) for v in max_p],
        })

        # NORMAL
        nrm_b = bytearray()
        for n in part.normals:
            nrm_b.extend(struct.pack("<3f", *n))
        nrm_off = len(bin_buf)
        bin_buf.extend(nrm_b)
        nrm_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": nrm_off, "byteLength": len(nrm_b), "target": 34962})
        nrm_acc = len(accessors)
        accessors.append({"bufferView": nrm_bv, "byteOffset": 0, "componentType": 5126, "count": nv, "type": "VEC3"})

        # COLOR_0
        col_b = bytearray()
        for c in part.colors:
            col_b.extend(struct.pack("<3f", *c))
        col_off = len(bin_buf)
        bin_buf.extend(col_b)
        col_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": col_off, "byteLength": len(col_b), "target": 34962})
        col_acc = len(accessors)
        accessors.append({"bufferView": col_bv, "byteOffset": 0, "componentType": 5126, "count": nv, "type": "VEC3"})

        # INDICES
        idx_b = bytearray()
        for vi in part.indices:
            idx_b.extend(struct.pack("<H", vi))
        while len(idx_b) % 4 != 0:
            idx_b.extend(b"\x00")
        idx_off = len(bin_buf)
        bin_buf.extend(idx_b)
        idx_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": idx_off, "byteLength": len(part.indices) * 2, "target": 34963})
        idx_acc = len(accessors)
        accessors.append({"bufferView": idx_bv, "byteOffset": 0, "componentType": 5123, "count": len(part.indices), "type": "SCALAR"})

        gltf_meshes.append({
            "name": part.name,
            "primitives": [{
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc, "COLOR_0": col_acc},
                "indices": idx_acc,
                "material": part.material_idx,
            }],
        })
        gltf_nodes.append({"name": part.name, "mesh": idx})

    bin_padded = pad4(bytes(bin_buf), b"\x00")
    gltf = {
        "asset": {"version": "2.0", "generator": "scripts/build_black_props_glb.py"},
        "scene": 0,
        "scenes": [{"name": scene_name, "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_padded)}],
    }
    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_padded)
    with open(output_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_padded), 0x004E4942))
        f.write(bin_padded)
    crc = zlib.crc32(bin_padded)
    return total_verts, total_tris, total_len, crc


# ---------------------------------------------------------------------------
# Watertight primitive helpers
# ---------------------------------------------------------------------------

def make_deformed_sphere(lat_steps, lon_steps, deform_fn):
    pos, col, idx = [], [], []
    pn, cn = deform_fn(0.0, 1.0, 0.0, 0.0, 0.0)
    pos.append(pn)
    col.append(cn)
    for lat in range(1, lat_steps):
        phi = math.pi * lat / lat_steps
        sp, cp = math.sin(phi), math.cos(phi)
        for lon in range(lon_steps):
            theta = 2.0 * math.pi * lon / lon_steps
            p, c = deform_fn(sp * math.cos(theta), cp, sp * math.sin(theta), phi, theta)
            pos.append(p)
            col.append(c)
    s_idx = len(pos)
    ps, cs = deform_fn(0.0, -1.0, 0.0, math.pi, 0.0)
    pos.append(ps)
    col.append(cs)

    for lon in range(lon_steps):
        nlon = (lon + 1) % lon_steps
        idx.extend((0, 1 + nlon, 1 + lon))
    for lat in range(lat_steps - 2):
        r0 = 1 + lat * lon_steps
        r1 = 1 + (lat + 1) * lon_steps
        for lon in range(lon_steps):
            nlon = (lon + 1) % lon_steps
            idx.extend((r0 + lon, r0 + nlon, r1 + lon))
            idx.extend((r0 + nlon, r1 + nlon, r1 + lon))
    lr = 1 + (lat_steps - 2) * lon_steps
    for lon in range(lon_steps):
        nlon = (lon + 1) % lon_steps
        idx.extend((s_idx, lr + lon, lr + nlon))
    return pos, col, idx


def compute_parallel_frames(centers):
    n = len(centers)
    tangents = []
    for i in range(n):
        if i == 0:
            t = v_sub(centers[1], centers[0])
        elif i == n - 1:
            t = v_sub(centers[-1], centers[-2])
        else:
            t = v_sub(centers[i + 1], centers[i - 1])
        tangents.append(v_norm(t))
    t0 = tangents[0]
    ref = (0.0, 1.0, 0.0) if abs(t0[1]) < 0.9 else (1.0, 0.0, 0.0)
    n0 = v_norm(v_cross(ref, t0))
    b0 = v_norm(v_cross(t0, n0))
    normals, binormals = [n0], [b0]
    for i in range(1, n):
        ti = tangents[i]
        proj = v_sub(normals[-1], v_scale(ti, v_dot(normals[-1], ti)))
        if v_len(proj) < 1e-8:
            proj = v_cross(binormals[-1], ti)
        ni = v_norm(proj)
        bi = v_norm(v_cross(ti, ni))
        normals.append(ni)
        binormals.append(bi)
    return tangents, normals, binormals


def make_tube_from_centers(centers, theta_steps, radius_fn, color_fn):
    t_steps = len(centers) - 1
    tangents, normals, binormals = compute_parallel_frames(centers)
    pos, col, idx = [], [], []
    pos.append(centers[0])
    col.append(color_fn(0.0, 0.0))
    for ti in range(t_steps + 1):
        t = ti / t_steps
        c = centers[ti]
        nrm, binrm = normals[ti], binormals[ti]
        for si in range(theta_steps):
            theta = 2.0 * math.pi * si / theta_steps
            rx, ry = radius_fn(t, theta)
            p = v_add(c, v_add(v_scale(nrm, rx), v_scale(binrm, ry)))
            pos.append(p)
            col.append(color_fn(t, theta))
    end_idx = len(pos)
    pos.append(centers[-1])
    col.append(color_fn(1.0, 0.0))

    for si in range(theta_steps):
        nsi = (si + 1) % theta_steps
        idx.extend((0, 1 + si, 1 + nsi))
    for ti in range(t_steps):
        r0 = 1 + ti * theta_steps
        r1 = 1 + (ti + 1) * theta_steps
        for si in range(theta_steps):
            nsi = (si + 1) % theta_steps
            idx.extend((r0 + si, r1 + si, r0 + nsi))
            idx.extend((r0 + nsi, r1 + si, r1 + nsi))
    lr = 1 + t_steps * theta_steps
    for si in range(theta_steps):
        nsi = (si + 1) % theta_steps
        idx.extend((end_idx, lr + nsi, lr + si))
    return pos, col, idx


def make_closed_grid_slab(nx_steps, nz_steps, eval_fn):
    """
    Build a closed watertight 3D slab from a top & bottom surface over u in [0,1], v in [0,1].
    eval_fn(u, v, is_top) -> (pos, color).
    Top grid: (nx+1)*(nz+1), Bottom grid: (nx+1)*(nz+1), stitched cleanly around perimeter.
    """
    pos, col, idx = [], [], []
    w = nx_steps + 1
    h = nz_steps + 1
    for is_top in (True, False):
        for j in range(h):
            v = j / nz_steps
            for i in range(w):
                u = i / nx_steps
                p, c = eval_fn(u, v, is_top)
                pos.append(p)
                col.append(c)

    top_off = 0
    bot_off = w * h

    # Top faces
    for j in range(nz_steps):
        for i in range(nx_steps):
            a = top_off + j * w + i
            b = a + 1
            c = a + w
            d = c + 1
            idx.extend((a, c, b))
            idx.extend((b, c, d))

    # Bottom faces (reversed winding)
    for j in range(nz_steps):
        for i in range(nx_steps):
            a = bot_off + j * w + i
            b = a + 1
            c = a + w
            d = c + 1
            idx.extend((a, b, c))
            idx.extend((b, d, c))

    # Perimeter stitching: j=0 (front), j=nz (back), i=0 (left), i=nx (right)
    for i in range(nx_steps):
        # j=0 edge
        t0, t1 = top_off + i, top_off + i + 1
        b0, b1 = bot_off + i, bot_off + i + 1
        idx.extend((t0, t1, b0))
        idx.extend((t1, b1, b0))
        # j=nz_steps edge
        t0 = top_off + nz_steps * w + i
        t1 = t0 + 1
        b0 = bot_off + nz_steps * w + i
        b1 = b0 + 1
        idx.extend((t0, b0, t1))
        idx.extend((t1, b0, b1))

    for j in range(nz_steps):
        # i=0 edge
        t0, t1 = top_off + j * w, top_off + (j + 1) * w
        b0, b1 = bot_off + j * w, bot_off + (j + 1) * w
        idx.extend((t0, b0, t1))
        idx.extend((t1, b0, b1))
        # i=nx_steps edge
        t0 = top_off + j * w + nx_steps
        t1 = top_off + (j + 1) * w + nx_steps
        b0 = bot_off + j * w + nx_steps
        b1 = bot_off + (j + 1) * w + nx_steps
        idx.extend((t0, t1, b0))
        idx.extend((t1, b1, b0))

    return pos, col, idx


# ---------------------------------------------------------------------------
# 1. Black Candle GLB (~0.90 m tall, Y-up)
# ---------------------------------------------------------------------------

def build_black_candle(output_path):
    materials = [
        {"name": "mat_black_beeswax", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.78}},
        {"name": "mat_charred_wick", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.95}, "emissiveFactor": [0.18, 0.05, 0.01]},
        {"name": "mat_amber_flame", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.15}, "emissiveFactor": [1.0, 0.68, 0.16]},
    ]

    # Part 1: Tapered matte-black beeswax body + organic drips
    wax = MeshPart("candle_wax", 0)

    def deform_wax(nx, ny, nz, phi, theta):
        # Map sphere to tapered cylinder with cupped top wax pool
        h = 0.68
        y_norm = (ny + 1.0) * 0.5  # 0 at bottom, 1 at top
        r_horiz = math.sqrt(nx * nx + nz * nz)
        # Taper from 0.082 at base to 0.064 at top
        base_r = lerp(0.082, 0.064, y_norm)
        # Organic melted rim undulation at top
        rim_wave = 0.014 * math.sin(3.0 * theta + 0.5) + 0.008 * math.cos(5.0 * theta - 0.8)
        # Cupped wax pool on top face
        pool_dip = -0.022 * (1.0 - r_horiz ** 2) * smoothstep(0.82, 1.0, y_norm)
        y = y_norm * h + rim_wave * smoothstep(0.65, 1.0, y_norm) + pool_dip
        # Soft beeswax surface irregularity
        wax_bump = 1.0 + 0.022 * math.sin(4.0 * theta + y_norm * 5.0)
        x = nx * base_r * wax_bump
        z = nz * base_r * wax_bump
        # Matte charcoal-black beeswax with subtle warm sheen near top rim
        c_base = (0.045, 0.042, 0.048)
        c_rim = (0.095, 0.082, 0.075)
        col = c_lerp(c_base, c_rim, smoothstep(0.70, 1.0, y_norm))
        return (x, y, z), col

    p, c, i = make_deformed_sphere(44, 56, deform_wax)
    wax.append_mesh(p, c, i)

    # Organic melted wax drips down the sides
    drip_specs = [
        (0.3, 0.34, 0.013),
        (1.15, 0.22, 0.011),
        (2.1, 0.41, 0.014),
        (3.05, 0.27, 0.011),
        (4.1, 0.38, 0.013),
        (5.2, 0.19, 0.010),
    ]
    for ang, length, rad in drip_specs:
        centers = []
        steps = 16
        for k in range(steps + 1):
            t = k / steps
            y = 0.675 - t * length
            y_n = clamp(y / 0.68, 0.0, 1.0)
            r_surf = lerp(0.082, 0.064, y_n) + rad * 0.35
            wiggle = 0.05 * math.sin(t * 4.5)
            centers.append((r_surf * math.cos(ang + wiggle), y, r_surf * math.sin(ang + wiggle)))

        def r_fn(t, th, br=rad):
            # Bulbous droplet at bottom
            drop = 1.0 + 0.45 * math.exp(-((t - 0.88) ** 2) * 45.0)
            taper = smoothstep(1.0, 0.92, t) * (0.6 + 0.4 * smoothstep(0.0, 0.2, t))
            r = max(0.002, br * drop * taper)
            return r, r * 0.75

        p_d, c_d, i_d = build_tube_from_centers_wrap(centers, 12, r_fn, lambda t, th: (0.055, 0.050, 0.056))
        wax.append_mesh(p_d, c_d, i_d)

    # Part 2: Twisted charred wick
    wick = MeshPart("candle_wick", 1)
    wick_centers = []
    for k in range(13):
        t = k / 12.0
        wick_centers.append((0.005 * math.sin(t * 2.5), 0.655 + t * 0.082, 0.004 * math.cos(t * 2.0) - 0.004))
    p_w, c_w, i_w = make_tube_from_centers(
        wick_centers, 10,
        lambda t, th: (0.0045 * (1.0 - 0.3 * t), 0.0045 * (1.0 - 0.3 * t)),
        lambda t, th: c_lerp((0.04, 0.03, 0.03), (0.85, 0.28, 0.04), smoothstep(0.65, 1.0, t)),
    )
    wick.append_mesh(p_w, c_w, i_w)

    # Part 3: Glowing warm amber-gold teardrop flame
    flame = MeshPart("candle_flame", 2)

    def deform_flame(nx, ny, nz, phi, theta):
        y_n = (ny + 1.0) * 0.5  # 0 at base, 1 at tip
        # Teardrop profile: plump lower belly, tapering smoothly to curved tip
        taper = math.sin(math.pi * clamp(y_n * 0.85 + 0.08, 0.0, 1.0)) * (1.0 - 0.65 * (y_n ** 1.6))
        sway_x = 0.008 * (y_n ** 2.0)
        x = nx * 0.028 * taper + sway_x
        y = 0.725 + y_n * 0.175
        z = nz * 0.028 * taper
        # Bright white-gold core at bottom, rich amber-orange toward tip
        col = c_lerp((1.0, 0.96, 0.72), (1.0, 0.45, 0.06), smoothstep(0.15, 0.92, y_n))
        return (x, y, z), col

    p_f, c_f, i_f = make_deformed_sphere(28, 32, deform_flame)
    flame.append_mesh(p_f, c_f, i_f)

    nv, nt, fbytes, crc = write_glb(output_path, "black-candle", [wax, wick, flame], materials)
    return nv, nt, fbytes, crc


def build_tube_from_centers_wrap(centers, theta_steps, radius_fn, color_fn):
    return make_tube_from_centers(centers, theta_steps, radius_fn, color_fn)


# ---------------------------------------------------------------------------
# 2. Black Spellbook GLB (Open Hogwarts-style spellbook, Y-up)
# ---------------------------------------------------------------------------

def build_black_spellbook(output_path):
    materials = [
        {"name": "mat_black_leather", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.06, "roughnessFactor": 0.62}},
        {"name": "mat_tarnished_gold", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.88, "roughnessFactor": 0.34}},
        {"name": "mat_aged_parchment", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.86}},
    ]

    # Part 1: Black leather covers & ribbed spine
    cover = MeshPart("spellbook_cover", 0)

    def eval_cover(u, v, is_top):
        # u in [0, 1] across open width (-0.36 to +0.36), v in [0, 1] depth (-0.26 to +0.26)
        x_flat = (u - 0.5) * 0.74
        z = (v - 0.5) * 0.52
        ax = abs(x_flat)
        # Spine trough in center (ax < 0.045), angled covers outward (~13 deg)
        if ax < 0.045:
            spine_t = ax / 0.045
            y_base = -0.018 * math.cos(spine_t * math.pi * 0.5)
        else:
            y_base = (ax - 0.045) * 0.22

        thick = 0.014
        # Raised spine ribs on underside
        rib = 0.0
        if not is_top and ax < 0.042:
            for rz in (-0.18, -0.09, 0.0, 0.09, 0.18):
                rib += 0.008 * math.exp(-((z - rz) ** 2) * 3200.0) * (1.0 - (ax / 0.042) ** 2)

        y = y_base + (thick * 0.5 if is_top else -thick * 0.5 - rib)
        # Leather grain & worn edge highlight
        edge = smoothstep(0.35, 0.5, abs(u - 0.5)) * 0.5 + smoothstep(0.35, 0.5, abs(v - 0.5)) * 0.5
        col = c_lerp((0.045, 0.045, 0.052), (0.11, 0.10, 0.11), clamp(edge, 0.0, 1.0))
        return (x_flat, y, z), col

    p, c, i = make_closed_grid_slab(48, 36, eval_cover)
    cover.append_mesh(p, c, i)

    # Part 2: Aged cream parchment page blocks (left & right gull-wing pages)
    pages = MeshPart("spellbook_pages", 2)

    for side in (-1.0, 1.0):
        def eval_pages(u, v, is_top, s=side):
            # u=0 is spine gutter, u=1 is outer fore-edge
            x_dist = 0.012 + u * 0.325
            x = s * x_dist
            z = (v - 0.5) * 0.48
            # Gull-wing page curvature: rises from spine, arches, settles onto cover
            arch = 0.032 * math.sin(math.pi * (u ** 0.78))
            cover_y = max(0.0, (x_dist - 0.045) * 0.22) + 0.008
            page_h = lerp(0.014, 0.046, smoothstep(0.0, 0.25, u)) * (1.0 - 0.22 * smoothstep(0.85, 1.0, u))
            if is_top:
                # Subtle page flutter wave
                y = cover_y + page_h + arch + 0.003 * math.sin(u * math.pi * 2.0) * math.sin(v * math.pi)
            else:
                y = cover_y
            # Aged cream parchment: darker tea-stain toward outer edges & gutter
            stain = smoothstep(0.75, 1.0, u) * 0.5 + smoothstep(0.15, 0.0, u) * 0.4 + smoothstep(0.35, 0.5, abs(v - 0.5)) * 0.4
            col = c_lerp((0.93, 0.87, 0.72), (0.72, 0.62, 0.44), clamp(stain, 0.0, 1.0))
            return (x, y, z), col

        p_p, c_p, i_p = make_closed_grid_slab(32, 28, eval_pages)
        pages.append_mesh(p_p, c_p, i_p)

    # Part 3: Antique tarnished-gold corner clasps, trim & crest
    gold = MeshPart("spellbook_gold_trim", 1)

    # 4 corner clasps on the outer corners of the open covers
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            cx = sx * 0.355
            cz = sz * 0.245
            cy = (0.355 - 0.045) * 0.22

            def deform_corner(nx, ny, nz, phi, theta, ox=cx, oy=cy, oz=cz):
                px = ox + nx * 0.024
                py = oy + ny * 0.013
                pz = oz + nz * 0.024
                return (px, py, pz), (0.72, 0.56, 0.24)

            pg, cg, ig = make_deformed_sphere(12, 16, deform_corner)
            gold.append_mesh(pg, cg, ig)

    # Dark-gold crest medallion on the underside spine center
    def deform_crest(nx, ny, nz, phi, theta):
        # Diamond/shield crest on spine
        x = nx * 0.022 * (1.0 - 0.3 * abs(nz))
        y = -0.024 + ny * 0.006
        z = nz * 0.036
        return (x, y, z), (0.78, 0.62, 0.26)

    pc, cc, ic = make_deformed_sphere(14, 20, deform_crest)
    gold.append_mesh(pc, cc, ic)

    nv, nt, fbytes, crc = write_glb(output_path, "black-spellbook", [cover, pages, gold], materials)
    return nv, nt, fbytes, crc


if __name__ == "__main__":
    nv1, nt1, b1, c1 = build_black_candle("assets/models/black-candle.glb")
    print(f"Generated assets/models/black-candle.glb ({b1} bytes, CRC32={c1:#010x}): {nv1} verts, {nt1} tris")
    nv2, nt2, b2, c2 = build_black_spellbook("assets/models/black-spellbook.glb")
    print(f"Generated assets/models/black-spellbook.glb ({b2} bytes, CRC32={c2:#010x}): {nv2} verts, {nt2} tris")
