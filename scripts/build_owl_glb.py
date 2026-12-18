#!/usr/bin/env python3
"""
Procedural GLB generator for the Magical Messenger Owl (Exploded View - High Detail).
Uses only Python stdlib: struct, json, math, zlib.
Outputs: assets/models/magical-messenger-owl-exploded.glb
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
# Mesh container & topology verification
# ---------------------------------------------------------------------------

class MeshData:
    def __init__(self, name, material_idx, assembled_pos, exploded_pos):
        self.name = name
        self.material_idx = material_idx
        self.assembled_pos = assembled_pos
        self.exploded_pos = exploded_pos
        self.positions = []
        self.colors = []
        self.indices = []
        self.normals = []

    def compute_normals_and_verify(self):
        n_verts = len(self.positions)
        nx = [0.0] * n_verts
        ny = [0.0] * n_verts
        nz = [0.0] * n_verts
        edge_counts = {}

        for i in range(0, len(self.indices), 3):
            i0, i1, i2 = self.indices[i], self.indices[i + 1], self.indices[i + 2]
            p0 = self.positions[i0]
            p1 = self.positions[i1]
            p2 = self.positions[i2]
            e1 = v_sub(p1, p0)
            e2 = v_sub(p2, p0)
            fn = v_cross(e1, e2)
            for idx in (i0, i1, i2):
                nx[idx] += fn[0]
                ny[idx] += fn[1]
                nz[idx] += fn[2]

            for a, b in ((i0, i1), (i1, i2), (i2, i0)):
                key = (a, b) if a < b else (b, a)
                edge_counts[key] = edge_counts.get(key, 0) + 1

        self.normals = []
        for idx in range(n_verts):
            self.normals.append(v_norm((nx[idx], ny[idx], nz[idx])))

        boundary_edges = sum(1 for c in edge_counts.values() if c != 2)
        if boundary_edges != 0:
            raise ValueError(
                f"Mesh '{self.name}' is not closed 2-manifold: {boundary_edges} non-2 edges"
            )

    def append_mesh(self, other_positions, other_colors, other_indices):
        # Ensure outward winding for each closed sub-mesh independently
        signed_vol = 0.0
        for i in range(0, len(other_indices), 3):
            p0 = other_positions[other_indices[i]]
            p1 = other_positions[other_indices[i + 1]]
            p2 = other_positions[other_indices[i + 2]]
            signed_vol += v_dot(p0, v_cross(p1, p2)) / 6.0

        fixed_indices = list(other_indices)
        if signed_vol < 0.0:
            for i in range(0, len(fixed_indices), 3):
                fixed_indices[i + 1], fixed_indices[i + 2] = fixed_indices[i + 2], fixed_indices[i + 1]

        offset = len(self.positions)
        self.positions.extend(other_positions)
        self.colors.extend(other_colors)
        self.indices.extend(idx + offset for idx in fixed_indices)


# ---------------------------------------------------------------------------
# Watertight primitive generators
# ---------------------------------------------------------------------------

def make_deformed_sphere(lat_steps, lon_steps, deform_fn):
    """Build a closed UV-sphere deformed by deform_fn(nx, ny, nz, phi, theta) -> (pos, color)."""
    positions = []
    colors = []
    indices = []

    p_n, c_n = deform_fn(0.0, 1.0, 0.0, 0.0, 0.0)
    positions.append(p_n)
    colors.append(c_n)

    for lat in range(1, lat_steps):
        phi = math.pi * lat / lat_steps
        sp = math.sin(phi)
        cp = math.cos(phi)
        for lon in range(lon_steps):
            theta = 2.0 * math.pi * lon / lon_steps
            nx = sp * math.cos(theta)
            ny = cp
            nz = sp * math.sin(theta)
            p, c = deform_fn(nx, ny, nz, phi, theta)
            positions.append(p)
            colors.append(c)

    south_idx = len(positions)
    p_s, c_s = deform_fn(0.0, -1.0, 0.0, math.pi, 0.0)
    positions.append(p_s)
    colors.append(c_s)

    for lon in range(lon_steps):
        next_lon = (lon + 1) % lon_steps
        indices.extend((0, 1 + next_lon, 1 + lon))

    for lat in range(lat_steps - 2):
        row0 = 1 + lat * lon_steps
        row1 = 1 + (lat + 1) * lon_steps
        for lon in range(lon_steps):
            next_lon = (lon + 1) % lon_steps
            i00 = row0 + lon
            i01 = row0 + next_lon
            i10 = row1 + lon
            i11 = row1 + next_lon
            indices.extend((i00, i01, i10))
            indices.extend((i01, i11, i10))

    last_row = 1 + (lat_steps - 2) * lon_steps
    for lon in range(lon_steps):
        next_lon = (lon + 1) % lon_steps
        indices.extend((south_idx, last_row + lon, last_row + next_lon))

    return positions, colors, indices


def make_closed_tube(t_steps, theta_steps, frame_fn):
    """Build a closed swept tube along a curve with capped ends."""
    positions = []
    colors = []
    indices = []

    c0, _, _, _, prof0 = frame_fn(0.0)
    _, _, col0 = prof0(0.0, 0.0)
    positions.append(c0)
    colors.append(col0)

    for ti in range(t_steps + 1):
        t = ti / t_steps
        center, _, nrm, binrm, prof = frame_fn(t)
        for si in range(theta_steps):
            theta = 2.0 * math.pi * si / theta_steps
            rx, ry, col = prof(t, theta)
            pos = v_add(center, v_add(v_scale(nrm, rx), v_scale(binrm, ry)))
            positions.append(pos)
            colors.append(col)

    end_idx = len(positions)
    c1, _, _, _, prof1 = frame_fn(1.0)
    _, _, col1 = prof1(1.0, 0.0)
    positions.append(c1)
    colors.append(col1)

    for si in range(theta_steps):
        nsi = (si + 1) % theta_steps
        indices.extend((0, 1 + si, 1 + nsi))

    for ti in range(t_steps):
        row0 = 1 + ti * theta_steps
        row1 = 1 + (ti + 1) * theta_steps
        for si in range(theta_steps):
            nsi = (si + 1) % theta_steps
            i00 = row0 + si
            i01 = row0 + nsi
            i10 = row1 + si
            i11 = row1 + nsi
            indices.extend((i00, i10, i01))
            indices.extend((i01, i10, i11))

    last_row = 1 + t_steps * theta_steps
    for si in range(theta_steps):
        nsi = (si + 1) % theta_steps
        indices.extend((end_idx, last_row + nsi, last_row + si))

    return positions, colors, indices


def make_closed_torus(major_r, minor_r, u_steps, v_steps, center=(0, 0, 0), axis="z", color=(0.85, 0.87, 0.90)):
    """Build a closed torus ring (watertight 2-manifold)."""
    positions = []
    colors = []
    indices = []

    for ui in range(u_steps):
        u = 2.0 * math.pi * ui / u_steps
        cu, su = math.cos(u), math.sin(u)
        for vi in range(v_steps):
            v = 2.0 * math.pi * vi / v_steps
            cv, sv = math.cos(v), math.sin(v)
            r = major_r + minor_r * cv
            if axis == "z":
                px, py, pz = r * cu, r * su, minor_r * sv
            elif axis == "y":
                px, py, pz = r * cu, minor_r * sv, r * su
            else:
                px, py, pz = minor_r * sv, r * cu, r * su
            positions.append((center[0] + px, center[1] + py, center[2] + pz))
            shade = 0.85 + 0.15 * cv
            colors.append((color[0] * shade, color[1] * shade, color[2] * shade))

    for ui in range(u_steps):
        nui = (ui + 1) % u_steps
        for vi in range(v_steps):
            nvi = (vi + 1) % v_steps
            i00 = ui * v_steps + vi
            i01 = ui * v_steps + nvi
            i10 = nui * v_steps + vi
            i11 = nui * v_steps + nvi
            indices.extend((i00, i10, i01))
            indices.extend((i01, i10, i11))

    return positions, colors, indices


def compute_parallel_frames(centers):
    """Compute smooth parallel-transport frames along a 3D polyline."""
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

    normals = [n0]
    binormals = [b0]
    for i in range(1, n):
        ti = tangents[i]
        prev_n = normals[-1]
        proj = v_sub(prev_n, v_scale(ti, v_dot(prev_n, ti)))
        if v_len(proj) < 1e-8:
            proj = v_cross(binormals[-1], ti)
        ni = v_norm(proj)
        bi = v_norm(v_cross(ti, ni))
        normals.append(ni)
        binormals.append(bi)
    return tangents, normals, binormals


def build_tube_from_centers(centers, theta_steps, radius_fn, color_fn):
    """Convenience wrapper to build a closed tube from a list of center points."""
    t_steps = len(centers) - 1
    tangents, normals, binormals = compute_parallel_frames(centers)

    def frame_fn(t):
        idx_f = t * t_steps
        i0 = min(int(idx_f), t_steps - 1)
        frac = idx_f - i0
        c = v_add(v_scale(centers[i0], 1.0 - frac), v_scale(centers[i0 + 1], frac))
        nrm = v_norm(v_add(v_scale(normals[i0], 1.0 - frac), v_scale(normals[i0 + 1], frac)))
        binrm = v_norm(v_add(v_scale(binormals[i0], 1.0 - frac), v_scale(binormals[i0 + 1], frac)))
        tan = v_norm(v_add(v_scale(tangents[i0], 1.0 - frac), v_scale(tangents[i0 + 1], frac)))

        def prof(tt, theta):
            rx, ry = radius_fn(tt, theta)
            col = color_fn(tt, theta)
            return rx, ry, col

        return c, tan, nrm, binrm, prof

    return make_closed_tube(t_steps, theta_steps, frame_fn)


# ---------------------------------------------------------------------------
# Palette colors
# ---------------------------------------------------------------------------

WHITE_FEATHER = (0.97, 0.96, 0.98)
CREAM_FEATHER = (0.92, 0.90, 0.95)
LAVENDER_TIP = (0.65, 0.59, 0.83)
SILVER_LAVENDER = (0.76, 0.72, 0.88)

TEAL_DARK = (0.06, 0.34, 0.38)
TEAL_MID = (0.11, 0.50, 0.54)
TEAL_LIGHT = (0.19, 0.64, 0.66)

LEATHER_DARK = (0.30, 0.16, 0.08)
LEATHER_MID = (0.45, 0.25, 0.13)
LEATHER_WORN = (0.58, 0.36, 0.20)
BRASS_BUCKLE = (0.86, 0.70, 0.32)

DRIFTWOOD_DARK = (0.31, 0.27, 0.23)
DRIFTWOOD_MID = (0.44, 0.39, 0.34)
DRIFTWOOD_LIGHT = (0.58, 0.53, 0.48)

SEAL_CRIMSON = (0.68, 0.12, 0.16)
SEAL_HIGHLIGHT = (0.84, 0.22, 0.24)


# ---------------------------------------------------------------------------
# 16 Owl Parts (High-Detail Organic & Accessory Sculpting)
# ---------------------------------------------------------------------------

def build_body(mat_idx):
    m = MeshData("body", mat_idx, (0.0, 0.125, 0.0), (0.0, 0.125, 0.0))

    def deform(nx, ny, nz, phi, theta):
        # Organic pear-shaped owl torso: proud rounded chest, tapered shoulders & rump
        belly = 1.0 + 0.14 * smoothstep(0.65, -0.45, ny) - 0.12 * smoothstep(-0.55, -1.0, ny)
        chest_puff = 1.0 + 0.11 * max(0.0, nz) * math.exp(-((ny - 0.12) ** 2) * 3.5)
        back_curve = 1.0 + 0.06 * max(0.0, -nz) * math.exp(-((ny + 0.05) ** 2) * 3.0)

        # Layered breast-scallop feather relief (overlapping chevron rows)
        row_phase = ny * 26.0 + 0.5 * math.cos(10.0 * theta)
        scallop_wave = max(0.0, math.sin(row_phase)) ** 1.6
        feather_relief = 0.0020 * scallop_wave * smoothstep(0.55, -0.75, ny)

        rx = 0.051 * belly + feather_relief
        ry = 0.062
        rz = 0.047 * belly * chest_puff * back_curve + feather_relief
        pos = (nx * rx, ny * ry, nz * rz)

        # Crisp silver-lavender feather tips along scallop ridges, flanks, and lower back
        back_mask = smoothstep(0.25, -0.75, nz) * 0.60
        lower_mask = smoothstep(0.25, -0.85, ny) * 0.75
        tip_t = clamp((back_mask + lower_mask) * (0.35 + 0.65 * scallop_wave), 0.0, 1.0)
        col = c_lerp(WHITE_FEATHER, LAVENDER_TIP, tip_t)
        return pos, col

    p, c, i = make_deformed_sphere(48, 64, deform)
    m.append_mesh(p, c, i)
    return m


def build_head(mat_idx):
    m = MeshData("head", mat_idx, (0.0, 0.230, 0.0), (0.0, 0.330, 0.0))

    def deform(nx, ny, nz, phi, theta):
        # Fluffy cheeks & broad owl cranium
        cheek = 1.0 + 0.11 * math.exp(-((ny + 0.18) ** 2) * 5.0) * (nx * nx)
        brow_ridge = 1.0 + 0.04 * math.exp(-((ny - 0.42) ** 2) * 14.0) * smoothstep(0.1, 0.7, nz)

        # Sculpted heart-shaped facial disc on +Z around left/right eye sockets
        eye_l = math.sqrt((nx - 0.36) ** 2 + (ny - 0.08) ** 2)
        eye_r = math.sqrt((nx + 0.36) ** 2 + (ny - 0.08) ** 2)
        min_eye_d = min(eye_l, eye_r)

        disc_indent = 0.0
        ruff_ridge = 0.0
        if nz > 0.25:
            front_w = smoothstep(0.25, 0.75, nz)
            disc_indent = -0.0045 * math.exp(-(min_eye_d ** 2) * 18.0) * front_w
            # Raised feathered ruff border framing the facial disc
            ruff_ridge = 0.0028 * math.exp(-((min_eye_d - 0.46) ** 2) * 32.0) * front_w

        # Crown & nape feather texture
        crown_wave = 0.0013 * math.sin(20.0 * theta + 5.0 * ny) * smoothstep(0.1, 0.85, ny)

        rx = 0.052 * cheek + crown_wave + ruff_ridge * 0.4
        ry = 0.047 * brow_ridge + ruff_ridge * 0.3
        rz = 0.046 + disc_indent + ruff_ridge + crown_wave
        pos = (nx * rx, ny * ry, nz * rz)

        # White facial disc, silver-lavender ruff border, crown, and back-of-head tips
        crown_mask = smoothstep(0.25, 0.95, ny) * (1.0 - 0.65 * smoothstep(0.35, 0.9, nz))
        back_mask = smoothstep(0.1, -0.75, nz) * 0.72
        ruff_tint = smoothstep(0.001, 0.0028, ruff_ridge) * 0.55
        tip_t = clamp(max(crown_mask, back_mask, ruff_tint), 0.0, 1.0)
        col = c_lerp(WHITE_FEATHER, SILVER_LAVENDER, tip_t * 0.88)
        return pos, col

    p, c, i = make_deformed_sphere(48, 64, deform)
    m.append_mesh(p, c, i)
    return m


def build_eyes(mat_idx):
    m = MeshData("eyes", mat_idx, (0.0, 0.236, 0.042), (0.0, 0.336, 0.148))

    for side in (-1.0, 1.0):
        cx = side * 0.020

        def deform_eye(nx, ny, nz, phi, theta, ox=cx):
            # Subtle convex cornea bulge at front center
            cornea = 1.0 + 0.14 * smoothstep(0.65, 1.0, nz)
            rx = 0.0138
            ry = 0.0148
            rz = 0.0095 * cornea
            pos = (ox + nx * rx, ny * ry, nz * rz)

            # Multi-ringed violet iris with radial striations, dark pupil, and rim highlight
            ang = math.atan2(ny, nx)
            stria = 0.5 + 0.5 * math.sin(24.0 * ang)
            if nz > 0.87:
                # Specular-like rim highlight dot + deep pupil
                if nx > 0.12 and ny > 0.12 and nz > 0.93:
                    col = (0.95, 0.90, 1.0)
                else:
                    col = (0.04, 0.01, 0.08)
            elif nz > 0.42:
                t = smoothstep(0.42, 0.87, nz)
                iris_outer = (0.74, 0.50, 0.98)
                iris_inner = (0.34, 0.10, 0.66)
                col = c_lerp(iris_outer, iris_inner, t * (0.75 + 0.25 * stria))
            else:
                col = (0.20, 0.07, 0.40)
            return pos, col

        p, c, i = make_deformed_sphere(28, 36, deform_eye)
        m.append_mesh(p, c, i)

    return m


def build_beak(mat_idx):
    m = MeshData("beak", mat_idx, (0.0, 0.222, 0.049), (0.0, 0.312, 0.175))

    def deform(nx, ny, nz, phi, theta):
        t_z = clamp((nz + 1.0) * 0.5, 0.0, 1.0)
        # Raised cere (fleshy ridge at beak base)
        cere = 1.0 + 0.22 * math.exp(-((t_z - 0.18) ** 2) * 65.0) * smoothstep(-0.2, 0.8, ny)
        # Sharp ridge along culmen (top) and hooked tip
        taper = 1.0 - 0.84 * (t_z ** 1.35)
        hook_y = -0.0078 * (t_z ** 2.2)
        culmen = 0.0012 * max(0.0, ny) * (1.0 - abs(nx))
        x = nx * 0.0098 * taper * cere
        y = ny * 0.0086 * taper * cere + hook_y + culmen
        z = nz * 0.0125
        # Slate-blue beak with slightly lighter cere & darker hooked tip
        if t_z < 0.26:
            col = c_lerp((0.46, 0.54, 0.68), (0.36, 0.44, 0.58), t_z / 0.26)
        else:
            col = c_lerp((0.36, 0.44, 0.58), (0.20, 0.25, 0.36), (t_z - 0.26) / 0.74)
        return (x, y, z), col

    p, c, i = make_deformed_sphere(26, 32, deform)
    m.append_mesh(p, c, i)
    return m


def build_head_tuft(mat_idx):
    m = MeshData("head_tuft", mat_idx, (0.0, 0.278, 0.002), (0.0, 0.445, 0.002))

    # Central curled plume + two flanking smaller curled side-plumes
    plumes = [
        (0.0, 1.0, 0.024, 1.45 * math.pi, 0.0082),
        (-0.0055, 0.75, 0.017, 1.25 * math.pi, 0.0055),
        (0.0055, 0.75, 0.017, 1.25 * math.pi, 0.0055),
    ]
    t_steps = 28
    for ox, sx_scale, height, max_ang, base_r in plumes:
        centers = []
        for i in range(t_steps + 1):
            t = i / t_steps
            ang = t * max_ang
            x = ox + (0.008 * math.sin(ang) * t) * sx_scale + (ox * 0.8 * t)
            y = height * t + 0.005 * math.sin(ang * 0.7)
            z = -0.006 * (1.0 - math.cos(ang)) * 0.65
            centers.append((x, y, z))

        def r_fn(t, theta, br=base_r):
            r = br * math.sin(math.pi * clamp(t * 0.85 + 0.12, 0.05, 0.98)) * (1.0 - 0.58 * t)
            r = max(r, 0.0010)
            flute = 1.0 + 0.14 * math.cos(5.0 * theta)
            return r * flute, r * 0.72 * flute

        def c_fn(t, theta):
            return c_lerp(WHITE_FEATHER, LAVENDER_TIP, smoothstep(0.32, 0.95, t))

        p, c, i = build_tube_from_centers(centers, 16, r_fn, c_fn)
        m.append_mesh(p, c, i)

    return m


def build_wing(name, side, mat_idx):
    ax = side * 0.054
    ex = side * 0.175
    m = MeshData(name, mat_idx, (ax, 0.128, -0.005), (ex, 0.128, -0.005))

    def deform(nx, ny, nz, phi, theta):
        t_down = (1.0 - ny) * 0.5  # 0 at shoulder, 1 at primary wingtip
        width_z = 0.037 * (1.0 - 0.52 * (t_down ** 1.5)) * (1.0 - 0.22 * max(0.0, ny))
        thick_x = 0.0115 * (1.0 - 0.50 * (t_down ** 1.4))

        # Cup inward around body and sweep primary tips backward
        cup_x = -side * 0.0085 * (nz * nz + 0.3 * t_down)
        sweep_z = -0.018 * (t_down ** 1.55)

        # Multi-layered covert/secondary/primary feather relief
        tier_step = 0.0015 * math.sin(ny * 22.0) * smoothstep(0.5, -0.8, ny)
        primary_lobes = 0.0026 * math.cos(6.0 * math.pi * nz) * smoothstep(-0.1, -0.95, ny)

        x = nx * thick_x + cup_x + side * tier_step * 0.6
        y = ny * 0.050 - abs(primary_lobes) * 0.7
        z = nz * width_z + sweep_z - primary_lobes * 0.5

        tip_mask = smoothstep(0.05, -0.92, ny)
        tier_tint = 0.5 + 0.5 * math.sin(ny * 22.0)
        col = c_lerp(WHITE_FEATHER, LAVENDER_TIP, clamp(tip_mask * (0.6 + 0.4 * tier_tint), 0.0, 1.0))
        return (x, y, z), col

    p, c, i = make_deformed_sphere(40, 48, deform)
    m.append_mesh(p, c, i)
    return m


def build_tail(mat_idx):
    m = MeshData("tail", mat_idx, (0.0, 0.085, -0.048), (0.0, 0.065, -0.175))

    def deform(nx, ny, nz, phi, theta):
        t_out = smoothstep(0.6, -0.92, nz)
        fan_x = 0.021 + 0.026 * t_out
        # 7 distinct overlapping tail-feather lobes + central rachis ridges
        lobe_wave = math.cos(7.0 * math.pi * nx)
        scallop = 0.0042 * lobe_wave * t_out
        rachis = 0.0012 * max(0.0, lobe_wave) * t_out
        x = nx * fan_x
        y = ny * 0.008 * (1.0 - 0.35 * t_out) - 0.017 * t_out + rachis
        z = nz * 0.027 - scallop
        col = c_lerp(WHITE_FEATHER, LAVENDER_TIP, clamp(t_out * (0.75 + 0.25 * (1.0 - abs(lobe_wave))), 0.0, 1.0))
        return (x, y, z), col

    p, c, i = make_deformed_sphere(36, 48, deform)
    m.append_mesh(p, c, i)
    return m


def build_foot(name, side, mat_idx):
    m = MeshData(name, mat_idx, (side * 0.030, 0.056, 0.008), (side * 0.048, -0.018, 0.015))

    # 1. Feathered ankle cuff (closed sphere)
    def deform_ankle(nx, ny, nz, phi, theta):
        x = nx * 0.0075
        y = 0.008 + ny * 0.009
        z = nz * 0.0075
        return (x, y, z), (0.42, 0.48, 0.58)

    p, c, i = make_deformed_sphere(16, 20, deform_ankle)
    m.append_mesh(p, c, i)

    # 2. 3 forward toes + 1 rear hallux, each with curved talon tip
    toe_specs = [
        (-0.48, 0.014),  # inner/outer front toe
        (0.0, 0.016),    # center front toe
        (0.48, 0.014),   # outer/inner front toe
        (math.pi, 0.011) # rear hallux
    ]
    for yaw, length in toe_specs:
        sx, sz = math.sin(yaw), math.cos(yaw)
        centers = []
        steps = 12
        for k in range(steps + 1):
            t = k / steps
            r_horiz = t * length
            # Arch over perch then curl down at talon tip
            y = 0.002 * math.sin(t * math.pi * 0.7) - 0.009 * (t ** 1.8)
            centers.append((sx * r_horiz, y, sz * r_horiz))

        def r_fn(t, theta):
            if t < 0.72:
                r = 0.0028 * (1.0 - 0.25 * t)
            else:
                # Sharp talon taper
                u = (t - 0.72) / 0.28
                r = 0.0021 * (1.0 - 0.85 * u)
            return max(r, 0.0003), max(r, 0.0003)

        def c_fn(t, theta):
            if t < 0.70:
                return (0.38, 0.44, 0.54)
            return c_lerp((0.38, 0.44, 0.54), (0.14, 0.17, 0.24), (t - 0.70) / 0.30)

        p, c, i = build_tube_from_centers(centers, 12, r_fn, c_fn)
        m.append_mesh(p, c, i)

    return m


def build_scarf(mat_idx):
    m = MeshData("scarf", mat_idx, (0.0, 0.180, 0.0), (0.0, 0.228, 0.0))

    t_steps = 88
    centers = []
    for i in range(t_steps + 1):
        t = i / t_steps
        if t < 0.18:
            u = t / 0.18
            x = -0.020 + 0.008 * math.sin(u * math.pi)
            y = -0.038 * (1.0 - u)
            z = 0.056 - 0.008 * u
        elif t < 0.84:
            u = (t - 0.18) / 0.66
            ang = 0.5 * math.pi + 0.34 + u * 2.0 * math.pi
            r_ring = 0.047
            x = r_ring * math.cos(ang)
            y = 0.0025 * math.sin(u * 2.0 * math.pi)
            z = r_ring * math.sin(ang)
        else:
            u = (t - 0.84) / 0.16
            x = -0.006 - 0.011 * u
            y = -0.028 * u
            z = 0.050 + 0.013 * u
        centers.append((x, y, z))

    def r_fn(t, theta):
        end_taper = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t)
        # Pronounced knitted cable & rib stitch geometry
        rib = 1.0 + 0.13 * math.sin(64.0 * math.pi * t) * math.cos(5.0 * theta)
        rx = (0.0028 + 0.0088 * end_taper) * rib
        ry = (0.0028 + 0.0108 * end_taper) * rib
        return rx, ry

    def c_fn(t, theta):
        stitch = 0.5 + 0.5 * math.sin(64.0 * math.pi * t + 2.2 * math.sin(theta))
        return c_lerp(TEAL_DARK, TEAL_LIGHT, 0.30 + 0.70 * stitch)

    p, c, i = build_tube_from_centers(centers, 24, r_fn, c_fn)
    m.append_mesh(p, c, i)
    return m


def build_pendant(mat_idx):
    m = MeshData("pendant", mat_idx, (0.0, 0.160, 0.056), (0.0, 0.210, 0.165))

    # 1. Crisp faceted/beveled crescent-moon body
    t_steps = 44
    centers = []
    for i in range(t_steps + 1):
        t = i / t_steps
        ang = lerp(-2.18, 2.18, t)
        r_arc = 0.0115
        centers.append((r_arc * math.cos(ang + 0.4), r_arc * math.sin(ang + 0.4), 0.0))

    def r_fn(t, theta):
        crescent_w = math.sin(math.pi * t) ** 0.72
        # Subtle faceted ridge
        facet = 1.0 + 0.12 * math.cos(4.0 * theta)
        rx = max(0.0005, 0.0036 * crescent_w * facet)
        ry = max(0.0005, 0.0021 * crescent_w * facet)
        return rx, ry

    def c_fn(t, theta):
        return c_lerp((0.76, 0.79, 0.85), (0.96, 0.97, 1.0), 0.5 + 0.5 * math.cos(theta))

    p, c, i = build_tube_from_centers(centers, 18, r_fn, c_fn)
    m.append_mesh(p, c, i)

    # 2. Closed silver bail/ring at top of crescent
    p2, c2, i2 = make_closed_torus(
        0.0032, 0.0010, 20, 10, center=(0.002, 0.0135, 0.0), axis="x", color=(0.88, 0.90, 0.94)
    )
    m.append_mesh(p2, c2, i2)
    return m


def build_satchel(mat_idx):
    m = MeshData("satchel", mat_idx, (0.056, 0.100, 0.022), (0.155, 0.085, 0.095))

    # 1. Main stitched leather pouch with overhanging flap
    def deform_pouch(nx, ny, nz, phi, theta):
        sx = math.copysign(abs(nx) ** 0.62, nx)
        sy = math.copysign(abs(ny) ** 0.68, ny)
        sz = math.copysign(abs(nz) ** 0.62, nz)

        flap = 0.0036 * smoothstep(-0.15, 0.35, ny) * smoothstep(0.05, 0.7, nz)
        # Subtle stitch bumps around flap edge
        stitch = 0.0007 * math.sin(24.0 * theta) * math.exp(-((ny + 0.05) ** 2) * 35.0) * smoothstep(0.2, 0.8, nz)

        x = sx * 0.0135
        y = sy * 0.0175
        z = sz * 0.0175 + flap + stitch

        edge = smoothstep(0.35, 0.95, max(abs(nx), abs(ny)))
        col = c_lerp(LEATHER_MID, LEATHER_WORN, edge * 0.75)
        if abs(ny) < 0.09 and nz > 0.25:
            col = LEATHER_DARK
        return (x, y, z), col

    p, c, i = make_deformed_sphere(28, 36, deform_pouch)
    m.append_mesh(p, c, i)

    # 2. Front brass buckle clasp
    p2, c2, i2 = make_closed_torus(
        0.0032, 0.0010, 16, 8, center=(0.0, -0.002, 0.021), axis="z", color=BRASS_BUCKLE
    )
    m.append_mesh(p2, c2, i2)

    # 3. Leather strap loop over the top
    strap_centers = []
    for k in range(21):
        u = k / 20.0
        ang = lerp(-0.15 * math.pi, 1.15 * math.pi, u)
        strap_centers.append((0.0, 0.014 + 0.011 * math.sin(ang), 0.016 * math.cos(ang)))

    p3, c3, i3 = build_tube_from_centers(
        strap_centers, 10, lambda t, th: (0.0022, 0.0012), lambda t, th: LEATHER_DARK
    )
    m.append_mesh(p3, c3, i3)
    return m


def build_parchment(mat_idx):
    m = MeshData("parchment", mat_idx, (0.060, 0.114, 0.028), (0.205, 0.135, 0.145))

    # 1. Rolled parchment cylinder with spiral wrap ridge
    t_steps = 28
    centers = []
    for i in range(t_steps + 1):
        s = (i / t_steps) - 0.5
        centers.append((s * 0.008, s * 0.028, s * 0.012))

    def r_fn(t, theta):
        spiral = 1.0 + 0.16 * ((theta % (2.0 * math.pi)) / (2.0 * math.pi))
        flare = 1.0 + 0.14 * (abs(t - 0.5) * 2.0) ** 3
        r = 0.0056 * spiral * flare
        return r, r

    def c_fn(t, theta):
        return c_lerp((0.88, 0.78, 0.58), (0.97, 0.91, 0.76), 0.5 + 0.5 * math.sin(theta))

    p, c, i = build_tube_from_centers(centers, 24, r_fn, c_fn)
    m.append_mesh(p, c, i)

    # 2. Crimson ribbon band around center
    p2, c2, i2 = make_closed_torus(
        0.0061, 0.0010, 20, 8, center=(0.0, 0.0, 0.0), axis="y", color=SEAL_CRIMSON
    )
    m.append_mesh(p2, c2, i2)

    # 3. Embossed wax seal on front of ribbon
    def deform_seal(nx, ny, nz, phi, theta):
        # Disc with crinkled wax edge
        crinkle = 1.0 + 0.15 * math.sin(7.0 * math.atan2(ny, nx))
        return (nx * 0.0038 * crinkle, ny * 0.0038 * crinkle, 0.0068 + nz * 0.0014), SEAL_HIGHLIGHT

    p3, c3, i3 = make_deformed_sphere(12, 18, deform_seal)
    m.append_mesh(p3, c3, i3)
    return m


def build_perch(mat_idx):
    m = MeshData("perch", mat_idx, (0.0, 0.042, 0.005), (0.0, -0.095, 0.005))

    t_steps = 60
    centers = []
    for i in range(t_steps + 1):
        t = i / t_steps
        s = t - 0.5
        x = s * 0.215
        y = 0.006 * math.sin(s * 5.2) + 0.004 * (s * s)
        z = 0.008 * math.cos(s * 4.5)
        centers.append((x, y, z))

    def r_fn(t, theta):
        taper = 0.52 + 0.48 * math.sin(math.pi * clamp(t * 0.85 + 0.08, 0.05, 0.95))
        twist = 9.0 * t
        # Deep gnarled bark ridges + knot burl
        flute = 1.0 + 0.18 * math.sin(6.0 * theta + twist) + 0.09 * math.cos(3.0 * theta - twist * 0.5)
        knot = 1.0 + 0.24 * math.exp(-((t - 0.28) ** 2) * 140.0)
        r = 0.0108 * taper * flute * knot
        return r, r * 0.92

    def c_fn(t, theta):
        grain = 0.5 + 0.5 * math.sin(6.0 * theta + 9.0 * t)
        return c_lerp(DRIFTWOOD_DARK, DRIFTWOOD_LIGHT, grain)

    p, c, i = build_tube_from_centers(centers, 28, r_fn, c_fn)
    m.append_mesh(p, c, i)

    # Small forked branchlet hook at +X end for lantern
    hook_centers = []
    for k in range(13):
        u = k / 12.0
        hook_centers.append((0.082 + u * 0.015, 0.004 - 0.008 * (u ** 1.4), 0.002 + 0.004 * u))

    p2, c2, i2 = build_tube_from_centers(
        hook_centers, 14,
        lambda t, th: (0.0038 * (1.0 - 0.45 * t), 0.0038 * (1.0 - 0.45 * t)),
        lambda t, th: DRIFTWOOD_MID,
    )
    m.append_mesh(p2, c2, i2)
    return m


def build_lantern(mat_idx):
    m = MeshData("lantern", mat_idx, (0.092, 0.015, 0.010), (0.115, -0.175, 0.015))

    # 1. Faceted 3D 5-pointed star lantern body
    def deform_star(nx, ny, nz, phi, theta):
        ang = math.atan2(ny, nx)
        star_wave = 0.5 + 0.5 * math.cos(5.0 * (ang - math.pi * 0.5))
        r_star = 0.0085 + 0.0120 * (star_wave ** 2.4)
        xy_len = math.sqrt(nx * nx + ny * ny)
        scale_xy = r_star if xy_len > 1e-6 else 0.010
        x = nx * scale_xy
        y = ny * scale_xy
        z = nz * (0.0082 + 0.0035 * (1.0 - xy_len))
        # Warm glowing core with slightly darker bronze-gold frame ribs
        col = c_lerp((0.88, 0.62, 0.14), (1.0, 0.94, 0.58), 1.0 - 0.55 * star_wave)
        return (x, y, z), col

    p, c, i = make_deformed_sphere(28, 45, deform_star)
    m.append_mesh(p, c, i)

    # 2. Top hanging bail/ring
    p2, c2, i2 = make_closed_torus(
        0.0038, 0.0011, 18, 8, center=(0.0, 0.0205, 0.0), axis="z", color=(0.86, 0.66, 0.22)
    )
    m.append_mesh(p2, c2, i2)
    return m


# ---------------------------------------------------------------------------
# GLB 2.0 Serializer
# ---------------------------------------------------------------------------

def pad4(data, pad_byte=b"\x00"):
    rem = len(data) % 4
    if rem == 0:
        return data
    return data + pad_byte * (4 - rem)


def build_glb(output_path):
    materials = [
        {"name": "mat_feathers_white_lavender", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.88}},
        {"name": "mat_eyes_violet", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.10, "roughnessFactor": 0.06}, "emissiveFactor": [0.06, 0.02, 0.14]},
        {"name": "mat_beak_slate", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.42}},
        {"name": "mat_scarf_teal", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.92}},
        {"name": "mat_pendant_silver", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.92, "roughnessFactor": 0.26}},
        {"name": "mat_satchel_leather", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.08, "roughnessFactor": 0.68}},
        {"name": "mat_parchment_warm", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.82}},
        {"name": "mat_perch_driftwood", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.02, "roughnessFactor": 0.90}},
        {"name": "mat_lantern_gold", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.65, "roughnessFactor": 0.25}, "emissiveFactor": [0.95, 0.68, 0.18]},
        {"name": "mat_feet_slate", "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.06, "roughnessFactor": 0.52}},
    ]

    meshes_data = [
        build_head(0),
        build_eyes(1),
        build_beak(2),
        build_head_tuft(0),
        build_body(0),
        build_wing("left_wing", +1.0, 0),
        build_wing("right_wing", -1.0, 0),
        build_tail(0),
        build_foot("left_foot", +1.0, 9),
        build_foot("right_foot", -1.0, 9),
        build_scarf(3),
        build_pendant(4),
        build_satchel(5),
        build_parchment(6),
        build_perch(7),
        build_lantern(8),
    ]

    bin_buf = bytearray()
    buffer_views = []
    accessors = []
    gltf_meshes = []
    gltf_nodes = []

    stats = []
    total_verts = 0
    total_tris = 0

    for idx, m in enumerate(meshes_data):
        m.compute_normals_and_verify()
        n_verts = len(m.positions)
        n_tris = len(m.indices) // 3
        total_verts += n_verts
        total_tris += n_tris
        stats.append((m.name, n_verts, n_tris))

        pos_bytes = bytearray()
        min_p = [float("inf")] * 3
        max_p = [float("-inf")] * 3
        for p in m.positions:
            for k in range(3):
                if p[k] < min_p[k]:
                    min_p[k] = p[k]
                if p[k] > max_p[k]:
                    max_p[k] = p[k]
            pos_bytes.extend(struct.pack("<3f", p[0], p[1], p[2]))

        pos_offset = len(bin_buf)
        bin_buf.extend(pos_bytes)
        pos_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": pos_offset, "byteLength": len(pos_bytes), "target": 34962})
        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv, "byteOffset": 0, "componentType": 5126,
            "count": n_verts, "type": "VEC3",
            "min": [round(v, 6) for v in min_p], "max": [round(v, 6) for v in max_p],
        })

        nrm_bytes = bytearray()
        for n in m.normals:
            nrm_bytes.extend(struct.pack("<3f", n[0], n[1], n[2]))
        nrm_offset = len(bin_buf)
        bin_buf.extend(nrm_bytes)
        nrm_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": nrm_offset, "byteLength": len(nrm_bytes), "target": 34962})
        nrm_acc = len(accessors)
        accessors.append({"bufferView": nrm_bv, "byteOffset": 0, "componentType": 5126, "count": n_verts, "type": "VEC3"})

        col_bytes = bytearray()
        for c in m.colors:
            col_bytes.extend(struct.pack("<3f", c[0], c[1], c[2]))
        col_offset = len(bin_buf)
        bin_buf.extend(col_bytes)
        col_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": col_offset, "byteLength": len(col_bytes), "target": 34962})
        col_acc = len(accessors)
        accessors.append({"bufferView": col_bv, "byteOffset": 0, "componentType": 5126, "count": n_verts, "type": "VEC3"})

        idx_bytes = bytearray()
        for v_i in m.indices:
            idx_bytes.extend(struct.pack("<H", v_i))
        while len(idx_bytes) % 4 != 0:
            idx_bytes.extend(b"\x00")
        idx_offset = len(bin_buf)
        bin_buf.extend(idx_bytes)
        idx_bv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": idx_offset, "byteLength": len(m.indices) * 2, "target": 34963})
        idx_acc = len(accessors)
        accessors.append({"bufferView": idx_bv, "byteOffset": 0, "componentType": 5123, "count": len(m.indices), "type": "SCALAR"})

        gltf_meshes.append({
            "name": m.name,
            "primitives": [{
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc, "COLOR_0": col_acc},
                "indices": idx_acc,
                "material": m.material_idx,
            }],
        })

        gltf_nodes.append({
            "name": m.name,
            "mesh": idx,
            "translation": [round(v, 5) for v in m.exploded_pos],
            "extras": {
                "assembledTranslation": [round(v, 5) for v in m.assembled_pos],
                "explodedTranslation": [round(v, 5) for v in m.exploded_pos],
            },
        })

    bin_padded = pad4(bytes(bin_buf), b"\x00")

    gltf = {
        "asset": {"version": "2.0", "generator": "scripts/build_owl_glb.py (stdlib glTF 2.0 builder)"},
        "scene": 0,
        "scenes": [{"name": "magical-messenger-owl-exploded", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_padded)}],
    }

    json_bytes = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_padded)

    with open(output_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_length))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_padded), 0x004E4942))
        f.write(bin_padded)

    crc = zlib.crc32(bin_padded)
    return stats, total_verts, total_tris, total_length, crc


if __name__ == "__main__":
    out_file = "assets/models/magical-messenger-owl-exploded.glb"
    stats, total_verts, total_tris, file_bytes, crc = build_glb(out_file)
    print(f"Generated {out_file} ({file_bytes} bytes, CRC32={crc:#010x})")
    print(f"Total vertices: {total_verts}, Total triangles: {total_tris}")
    for name, nv, nt in stats:
        print(f"  - {name}: {nv} verts, {nt} tris")
