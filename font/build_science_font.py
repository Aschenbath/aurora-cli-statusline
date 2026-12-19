import math
import os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 2048
ADV_W = 1126  # Exact Consolas monospace advance width
ASCENT = 1521
DESCENT = -527
LINE_GAP = 350

Y_MID = 665.0
AMP = 585.0
CELL_DTHETA = math.pi / 2.0


def add_cw_poly(pen, pts):
    if len(pts) < 3:
        return
    area2 = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area2 += x1 * y2 - x2 * y1
    if area2 > 0:
        pts = list(reversed(pts))
    pen.moveTo((round(pts[0][0]), round(pts[0][1])))
    for x, y in pts[1:]:
        pen.lineTo((round(x), round(y)))
    pen.closePath()


def add_ccw_poly(pen, pts):
    if len(pts) < 3:
        return
    area2 = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area2 += x1 * y2 - x2 * y1
    if area2 < 0:
        pts = list(reversed(pts))
    pen.moveTo((round(pts[0][0]), round(pts[0][1])))
    for x, y in pts[1:]:
        pen.lineTo((round(x), round(y)))
    pen.closePath()


def add_rect(pen, x0, y0, x1, y1):
    if x1 <= x0 or y1 <= y0:
        return
    add_cw_poly(pen, [(x0, y0), (x0, y1), (x1, y1), (x1, y0)])


def add_circle(pen, cx, cy, r, steps=20, hole=False):
    pts = []
    for i in range(steps):
        a = 2.0 * math.pi * i / steps
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    if hole:
        add_ccw_poly(pen, pts)
    else:
        add_cw_poly(pen, pts)


def add_ring(pen, cx, cy, r_out, r_in, steps=28):
    add_circle(pen, cx, cy, r_out, steps=steps, hole=False)
    if r_in > 5:
        add_circle(pen, cx, cy, r_in, steps=steps, hole=True)


def add_stroke_polyline(pen, pts, half_w, clip_x0=None, clip_x1=None):
    """Stroke an open polyline with constant perpendicular width (miter-clamped)."""
    if len(pts) < 2:
        return
    # Optionally clip segments against [clip_x0, clip_x1]
    segs = []
    for i in range(len(pts) - 1):
        p0 = pts[i]
        p1 = pts[i + 1]
        if clip_x0 is not None and clip_x1 is not None:
            clipped = clip_segment_x(p0, p1, clip_x0, clip_x1)
            if clipped is not None:
                segs.append(clipped)
        else:
            segs.append((p0, p1))

    # Merge contiguous segments into polylines
    chains = []
    for a, b in segs:
        if chains and math.hypot(chains[-1][-1][0] - a[0], chains[-1][-1][1] - a[1]) < 1.5:
            chains[-1].append(b)
        else:
            chains.append([a, b])

    for chain in chains:
        if len(chain) < 2:
            continue
        left = []
        right = []
        n = len(chain)
        for i in range(n):
            p = chain[i]
            if i == 0:
                dx = chain[1][0] - p[0]
                dy = chain[1][1] - p[1]
            elif i == n - 1:
                dx = p[0] - chain[i - 1][0]
                dy = p[1] - chain[i - 1][1]
            else:
                dx1 = p[0] - chain[i - 1][0]
                dy1 = p[1] - chain[i - 1][1]
                l1 = math.hypot(dx1, dy1) or 1.0
                dx2 = chain[i + 1][0] - p[0]
                dy2 = chain[i + 1][1] - p[1]
                l2 = math.hypot(dx2, dy2) or 1.0
                dx = dx1 / l1 + dx2 / l2
                dy = dy1 / l1 + dy2 / l2
            ln = math.hypot(dx, dy)
            if ln < 1e-6:
                nx, ny = 0.0, 1.0
            else:
                nx, ny = -dy / ln, dx / ln
            # Flush vertical cut if sitting right on clip boundary
            if clip_x0 is not None and (abs(p[0] - clip_x0) < 0.5 or abs(p[0] - clip_x1) < 0.5):
                # Compute vertical half-height from slope
                if i == 0:
                    sx, sy = chain[1][0] - p[0], chain[1][1] - p[1]
                else:
                    sx, sy = p[0] - chain[i - 1][0], p[1] - chain[i - 1][1]
                if abs(sx) > 1e-3:
                    m = sy / sx
                    hy = min(half_w * 2.5, half_w * math.sqrt(1.0 + m * m))
                    left.append((p[0], p[1] + hy))
                    right.append((p[0], p[1] - hy))
                    continue
            left.append((p[0] + nx * half_w, p[1] + ny * half_w))
            right.append((p[0] - nx * half_w, p[1] - ny * half_w))
        add_cw_poly(pen, left + list(reversed(right)))


def clip_segment_x(p0, p1, x0, x1):
    ax, ay = p0
    bx, by = p1
    if (ax < x0 and bx < x0) or (ax > x1 and bx > x1):
        return None
    dx = bx - ax
    dy = by - ay
    if abs(dx) < 1e-6:
        if x0 <= ax <= x1:
            return (p0, p1)
        return None
    t0, t1 = 0.0, 1.0
    if ax < x0:
        t0 = max(t0, (x0 - ax) / dx)
    elif ax > x1:
        t0 = max(t0, (x1 - ax) / dx)
    if bx < x0:
        t1 = min(t1, (x0 - ax) / dx)
    elif bx > x1:
        t1 = min(t1, (x1 - ax) / dx)
    if t1 <= t0 + 1e-5:
        return None
    return ((ax + t0 * dx, ay + t0 * dy), (ax + t1 * dx, ay + t1 * dy))


def add_clipped_ellipse_ring(pen, cx, cy, rx, ry, angle_rad, half_w, clip_x0, clip_x1, shift_x=0.0, steps=64, skip_fn=None):
    """Draw a tilted elliptical orbit clipped to [clip_x0, clip_x1] and shifted by -shift_x."""
    ca = math.cos(angle_rad)
    sa = math.sin(angle_rad)
    run = []
    for i in range(steps + 1):
        t = 2.0 * math.pi * (i / steps)
        lx = rx * math.cos(t)
        ly = ry * math.sin(t)
        wx = cx + lx * ca - ly * sa
        wy = cy + lx * sa + ly * ca
        visible = True if skip_fn is None else (not skip_fn(t, wx, wy))
        if visible:
            run.append((wx - shift_x, wy))
        else:
            if len(run) >= 2:
                add_stroke_polyline(pen, run, half_w, clip_x0 - shift_x, clip_x1 - shift_x)
            run = []
    if len(run) >= 2:
        add_stroke_polyline(pen, run, half_w, clip_x0 - shift_x, clip_x1 - shift_x)


def add_clipped_circle(pen, cx, cy, r, clip_x0, clip_x1, shift_x=0.0, steps=20):
    """Draw a filled circle clipped to horizontal cell bounds [clip_x0, clip_x1]."""
    if cx + r <= clip_x0 or cx - r >= clip_x1:
        return
    pts = []
    for i in range(steps):
        a = 2.0 * math.pi * i / steps
        x = max(clip_x0, min(clip_x1, cx + r * math.cos(a))) - shift_x
        y = cy + r * math.sin(a)
        pts.append((x, y))
    add_cw_poly(pen, pts)


# ---------------------------------------------------------------------------
# 1. DNA Classic & Ghost (0xE900..0xE90F, 0xE920..0xE92F)
# ---------------------------------------------------------------------------
def strand_y(theta, sign):
    return Y_MID + sign * AMP * math.sin(theta)


def strand_dydx(theta, sign):
    return sign * AMP * math.cos(theta) * (CELL_DTHETA / ADV_W)


def strand_z(theta, sign):
    return sign * math.cos(theta)


def draw_dna_segment(pen, theta0, sign, t_start, t_end, base_r, depth_mod):
    steps = max(4, round((t_end - t_start) * 16))
    top_pts, bot_pts = [], []
    for i in range(steps + 1):
        t = t_start + (t_end - t_start) * (i / steps)
        x = t * ADV_W
        theta = theta0 + t * CELL_DTHETA
        y = strand_y(theta, sign)
        m = strand_dydx(theta, sign)
        z = strand_z(theta, sign)
        r = base_r + depth_mod * z
        hy = r * math.sqrt(1.0 + m * m)
        top_pts.append((x, y + hy))
        bot_pts.append((x, y - hy))
    add_cw_poly(pen, top_pts + list(reversed(bot_pts)))


def draw_dna_strand(pen, theta0, sign, base_r, depth_mod, gap_sin=0.28):
    samples = 40
    runs, in_run, start = [], False, 0.0
    for i in range(samples + 1):
        t = i / samples
        theta = theta0 + t * CELL_DTHETA
        vis = not ((strand_z(theta, sign) < 0.0) and (abs(math.sin(theta)) < gap_sin))
        if vis and not in_run:
            in_run, start = True, t
        elif not vis and in_run:
            in_run = False
            runs.append((start, t))
    if in_run:
        runs.append((start, 1.0))
    for t0, t1 in runs:
        if t1 - t0 > 0.02:
            draw_dna_segment(pen, theta0, sign, t0, t1, base_r, depth_mod)


def build_dna_glyph(theta0, with_rungs=True):
    pen = TTGlyphPen(None)
    if with_rungs:
        theta1 = theta0 + CELL_DTHETA
        for k in range(math.floor(theta0 / math.pi) - 1, math.ceil(theta1 / math.pi) + 2):
            for frac in (0.26, 0.50, 0.74):
                tr = (k + frac) * math.pi
                xc = ((tr - theta0) / CELL_DTHETA) * ADV_W
                x0, x1 = max(0.0, xc - 38.0), min(float(ADV_W), xc + 38.0)
                if x1 - x0 < 10.0:
                    continue
                ya, yb = strand_y(tr, +1.0), strand_y(tr, -1.0)
                if abs(ya - yb) >= 160.0:
                    add_rect(pen, x0, min(ya, yb), x1, max(ya, yb))
        draw_dna_strand(pen, theta0, +1.0, 80.0, 28.0, 0.28)
        draw_dna_strand(pen, theta0, -1.0, 80.0, 28.0, 0.28)
    else:
        draw_dna_strand(pen, theta0, +1.0, 44.0, 15.0, 0.26)
        draw_dna_strand(pen, theta0, -1.0, 44.0, 15.0, 0.26)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 2. ECG Heartbeat Waveform (0xE940..0xE94F) + Flatline (0xE950)
# ---------------------------------------------------------------------------
def ecg_y(u):
    """Textbook P-QRS-T complex for u in [0, 1) (1 beat = 4 cells)."""
    u = u % 1.0
    base = Y_MID - 100.0
    # Smooth P-wave
    if 0.14 <= u <= 0.26:
        t = (u - 0.14) / 0.12
        return base + 150.0 * math.sin(math.pi * t)
    # Q dip
    if 0.33 <= u < 0.38:
        t = (u - 0.33) / 0.05
        return base - 190.0 * t
    # R towering peak
    if 0.38 <= u < 0.43:
        t = (u - 0.38) / 0.05
        return (base - 190.0) + (190.0 + 790.0) * t
    # R down to S trough
    if 0.43 <= u < 0.49:
        t = (u - 0.43) / 0.06
        return (base + 790.0) - (790.0 + 340.0) * t
    # S recovery to baseline
    if 0.49 <= u < 0.54:
        t = (u - 0.49) / 0.05
        return (base - 340.0) + 340.0 * t
    # Smooth T-wave
    if 0.62 <= u <= 0.80:
        t = (u - 0.62) / 0.18
        return base + 230.0 * math.sin(math.pi * t)
    return base


def build_ecg_glyph(phase_idx):
    pen = TTGlyphPen(None)
    # 1 full beat = 4 cells = 16 phase steps -> 1 cell spans du = 0.25
    u0 = phase_idx / 16.0
    steps = 36
    pts = []
    for i in range(steps + 1):
        t = i / steps
        pts.append((t * ADV_W, ecg_y(u0 + t * 0.25)))
    add_stroke_polyline(pen, pts, half_w=54.0, clip_x0=0.0, clip_x1=float(ADV_W))
    return pen.glyph()


def build_ecg_flatline():
    pen = TTGlyphPen(None)
    base = Y_MID - 100.0
    add_rect(pen, 70, base - 32, 470, base + 32)
    add_rect(pen, 650, base - 32, 1056, base + 32)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 3. Quantum Wavepacket / Interference (0xE960..0xE96F) + Collapsed (0xE970)
# ---------------------------------------------------------------------------
def build_quantum_glyph(phase_idx):
    pen = TTGlyphPen(None)
    # 1 envelope lobe = 2 cells (dtheta = pi/2 per cell), carrier = 3x freq
    theta0 = (phase_idx / 16.0) * (2.0 * math.pi)
    steps = 36
    carrier_pts = []
    env_top = []
    env_bot = []
    for i in range(steps + 1):
        t = i / steps
        x = t * ADV_W
        th = theta0 + t * CELL_DTHETA
        env = abs(math.sin(th))
        y_car = Y_MID + AMP * 0.96 * math.sin(th) * math.cos(4.0 * th)
        carrier_pts.append((x, y_car))
        env_top.append((x, Y_MID + AMP * 0.96 * env))
        env_bot.append((x, Y_MID - AMP * 0.96 * env))
    add_stroke_polyline(pen, carrier_pts, half_w=48.0, clip_x0=0.0, clip_x1=float(ADV_W))
    # Subtle envelope contour
    add_stroke_polyline(pen, env_top, half_w=24.0, clip_x0=0.0, clip_x1=float(ADV_W))
    add_stroke_polyline(pen, env_bot, half_w=24.0, clip_x0=0.0, clip_x1=float(ADV_W))
    return pen.glyph()


def build_quantum_collapsed():
    pen = TTGlyphPen(None)
    add_rect(pen, 0, Y_MID - 24, ADV_W, Y_MID + 24)
    add_circle(pen, ADV_W * 0.5, Y_MID, 76, steps=14)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 4. Electromagnetic Solenoid / Particle Accelerator (0xE980..0xE98F, empty 0xE990..0xE99F)
# ---------------------------------------------------------------------------
def build_solenoid_glyph(phase_idx, powered=True):
    pen = TTGlyphPen(None)
    # Clean 1 coil per cell (1126 units spacing) so every magnetic ring reads crisply
    spacing = float(ADV_W)
    shift = (phase_idx / 16.0) * spacing
    beam_y0 = Y_MID - 58.0
    beam_y1 = Y_MID + 58.0

    rx = 260.0
    ry = 560.0
    for k in range(-1, 3):
        cx = k * spacing + shift
        # Back arc of solenoid loop (left side of ellipse, cos < 0)
        add_clipped_ellipse_ring(
            pen, cx, Y_MID, rx, ry, 0.24,
            half_w=42.0 if powered else 34.0,
            clip_x0=0.0, clip_x1=float(ADV_W),
            steps=44,
            skip_fn=lambda t, wx, wy: math.cos(t) > -0.05 or (powered and abs(wy - Y_MID) < 150.0),
        )
        # Front arc of solenoid loop (right side of ellipse, cos >= 0)
        add_clipped_ellipse_ring(
            pen, cx, Y_MID, rx, ry, 0.24,
            half_w=68.0 if powered else 42.0,
            clip_x0=0.0, clip_x1=float(ADV_W),
            steps=44,
            skip_fn=lambda t, wx, wy: math.cos(t) < -0.05,
        )

    if powered:
        # High-energy central particle beam with traveling photon packet
        add_rect(pen, 0, beam_y0, ADV_W, beam_y1)
        pulse_x = ((phase_idx * 2) / 16.0) * ADV_W
        for offset in (-ADV_W, 0.0, ADV_W):
            px = pulse_x + offset
            add_clipped_circle(pen, px, Y_MID, 138.0, 0.0, float(ADV_W), steps=18)

    return pen.glyph()


# ---------------------------------------------------------------------------
# 5. Lab Vernier / Mechanical Power Reserve (0xE9A0..0xE9A3)
# ---------------------------------------------------------------------------
def build_vernier_glyph(kind):
    pen = TTGlyphPen(None)
    rail_y = 220.0
    if kind == "minor":
        add_rect(pen, 0, rail_y, ADV_W, rail_y + 56)
        for i in range(4):
            xc = (i + 0.5) * (ADV_W / 4.0)
            h = 460 if i == 2 else 280
            add_rect(pen, xc - 28, rail_y + 56, xc + 28, rail_y + 56 + h)
    elif kind == "major":
        add_rect(pen, 0, rail_y, ADV_W, rail_y + 56)
        for i in range(4):
            xc = (i + 0.5) * (ADV_W / 4.0)
            h = 840 if i == 0 else (460 if i == 2 else 280)
            w = 42 if i == 0 else 28
            add_rect(pen, xc - w, rail_y + 56, xc + w, rail_y + 56 + h)
    elif kind == "needle":
        add_rect(pen, 0, rail_y, ADV_W, rail_y + 56)
        # Tall precision diamond pointer
        xc = ADV_W * 0.5
        add_cw_poly(pen, [
            (xc, 1280),
            (xc + 180, 960),
            (xc + 55, 960),
            (xc + 55, rail_y + 56),
            (xc - 55, rail_y + 56),
            (xc - 55, 960),
            (xc - 180, 960),
        ])
    elif kind == "empty":
        add_rect(pen, 0, rail_y, ADV_W, rail_y + 42)
        for i in range(4):
            xc = (i + 0.5) * (ADV_W / 4.0)
            add_rect(pen, xc - 20, rail_y + 42, xc + 20, rail_y + 220)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 6. PCB Circuit Trace + Vias (0xE9A8..0xE9AF)
# ---------------------------------------------------------------------------
def build_pcb_glyph(variant, powered=True):
    pen = TTGlyphPen(None)
    hw = 54.0 if powered else 34.0
    hi = Y_MID + 320.0
    lo = Y_MID - 320.0
    v = variant % 4
    if v == 0:
        add_stroke_polyline(pen, [(0, hi), (ADV_W, hi)], hw, 0, ADV_W)
        add_stroke_polyline(pen, [(0, lo), (360, lo), (660, Y_MID), (ADV_W, Y_MID)], hw, 0, ADV_W)
        if powered:
            add_ring(pen, 560, hi, 145, 62, steps=20)
    elif v == 1:
        add_stroke_polyline(pen, [(0, hi), (340, hi), (640, Y_MID), (ADV_W, Y_MID)], hw, 0, ADV_W)
        add_stroke_polyline(pen, [(0, Y_MID), (340, Y_MID), (640, lo), (ADV_W, lo)], hw, 0, ADV_W)
        if powered:
            add_circle(pen, 880, lo, 95, steps=16)
    elif v == 2:
        add_stroke_polyline(pen, [(0, Y_MID), (400, Y_MID), (700, hi), (ADV_W, hi)], hw, 0, ADV_W)
        add_stroke_polyline(pen, [(0, lo), (ADV_W, lo)], hw, 0, ADV_W)
        if powered:
            add_ring(pen, 360, lo, 145, 62, steps=20)
    else:
        add_stroke_polyline(pen, [(0, hi), (ADV_W, hi)], hw, 0, ADV_W)
        add_stroke_polyline(pen, [(0, lo), (ADV_W, lo)], hw, 0, ADV_W)
        add_stroke_polyline(pen, [(260, hi), (560, Y_MID), (860, lo)], hw * 0.85, 0, ADV_W)
        if powered:
            add_circle(pen, 560, Y_MID, 115, steps=18)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 7. Rutherford Atomic Nucleus Model (2-cell wide: Left 0xE9B0+f, Right 0xE9C0+f)
# ---------------------------------------------------------------------------
def build_atom_half(phase_idx, side):
    """side: 0 = left cell [0..ADV_W], 1 = right cell [ADV_W..2*ADV_W]."""
    pen = TTGlyphPen(None)
    cx = float(ADV_W)  # centered cleanly across the 2-cell badge!
    cy = Y_MID
    bleed = 22.0
    x0 = 0.0 if side == 0 else float(ADV_W) - bleed
    x1 = float(ADV_W) + bleed if side == 0 else float(ADV_W * 2)
    shift_x = 0.0 if side == 0 else float(ADV_W)

    # Central atomic nucleus
    add_clipped_circle(pen, cx, cy, 185.0, x0, x1, shift_x=shift_x, steps=24)

    # 3 classic tilted electron orbits (0 deg, +60 deg, -60 deg)
    rx = 950.0
    ry = 345.0
    orbit_angles = (0.0, math.pi / 3.0, -math.pi / 3.0)
    electron_offsets = (0.0, 2.0 * math.pi / 3.0, 4.0 * math.pi / 3.0)
    phi = (phase_idx / 16.0) * (2.0 * math.pi)

    for ang, e_off in zip(orbit_angles, electron_offsets):
        add_clipped_ellipse_ring(
            pen, cx, cy, rx, ry, ang,
            half_w=48.0,
            clip_x0=x0, clip_x1=x1, shift_x=shift_x,
            steps=64,
        )
        # Revolving electron dot
        et = phi + e_off
        lx = rx * math.cos(et)
        ly = ry * math.sin(et)
        ca, sa = math.cos(ang), math.sin(ang)
        ex = cx + lx * ca - ly * sa
        ey = cy + lx * sa + ly * ca
        add_clipped_circle(pen, ex, ey, 118.0, x0, x1, shift_x=shift_x, steps=18)

    return pen.glyph()


# ---------------------------------------------------------------------------
# 8. Black Hole / Accretion Disk Planet (2-cell wide: Left 0xE9D0+f, Right 0xE9E0+f)
# ---------------------------------------------------------------------------
def build_planet_half(phase_idx, side):
    pen = TTGlyphPen(None)
    cx = float(ADV_W)
    cy = Y_MID
    bleed = 22.0
    x0 = 0.0 if side == 0 else float(ADV_W) - bleed
    x1 = float(ADV_W) + bleed if side == 0 else float(ADV_W * 2)
    shift_x = 0.0 if side == 0 else float(ADV_W)

    ang = -0.32
    rx = 990.0
    ry = 285.0
    core_r = 395.0

    # Back half of ring (y > cy in local coords -> sin(t) > 0), clipped behind core
    add_clipped_ellipse_ring(
        pen, cx, cy, rx, ry, ang, half_w=54.0,
        clip_x0=x0, clip_x1=x1, shift_x=shift_x, steps=64,
        skip_fn=lambda t, wx, wy: math.sin(t) < 0.0 or math.hypot(wx - cx, wy - cy) < core_r + 70.0,
    )

    # Event horizon hollow sphere ring (clipped to half cell)
    add_clipped_ellipse_ring(
        pen, cx, cy, core_r, core_r, 0.0, half_w=68.0,
        clip_x0=x0, clip_x1=x1, shift_x=shift_x, steps=56,
        skip_fn=lambda t, wx, wy: False,
    )
    # Inner gravitational singularity dot
    add_clipped_circle(pen, cx, cy, 138.0, x0, x1, shift_x=shift_x, steps=18)

    # Front half of accretion ring (sin(t) <= 0)
    add_clipped_ellipse_ring(
        pen, cx, cy, rx, ry, ang, half_w=74.0,
        clip_x0=x0, clip_x1=x1, shift_x=shift_x, steps=64,
        skip_fn=lambda t, wx, wy: math.sin(t) > 0.05,
    )

    # Orbiting photon knot
    et = (phase_idx / 16.0) * (2.0 * math.pi)
    lx, ly = rx * math.cos(et), ry * math.sin(et)
    ca, sa = math.cos(ang), math.sin(ang)
    ex, ey = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
    if math.sin(et) <= 0.0 or math.hypot(ex - cx, ey - cy) >= core_r + 40.0:
        add_clipped_circle(pen, ex, ey, 122.0, x0, x1, shift_x=shift_x, steps=18)

    return pen.glyph()


# ---------------------------------------------------------------------------
# 9. Resonating Benzene Ring (1-cell wide: 0xE9F0..0xE9F7)
# ---------------------------------------------------------------------------
def build_benzene_glyph(phase_idx):
    pen = TTGlyphPen(None)
    cx = ADV_W * 0.5
    cy = Y_MID
    r_out = 510.0
    rot = (phase_idx / 8.0) * (math.pi / 3.0)
    verts = [
        (cx + r_out * math.cos(rot + i * math.pi / 3.0), cy + r_out * math.sin(rot + i * math.pi / 3.0))
        for i in range(6)
    ]
    # Outer hexagon
    add_stroke_polyline(pen, verts + [verts[0]], half_w=54.0)
    # 3 alternating conjugated double bonds inside
    r_in = 345.0
    for i in (0, 2, 4):
        a0 = rot + i * math.pi / 3.0 + 0.14
        a1 = rot + (i + 1) * math.pi / 3.0 - 0.14
        p0 = (cx + r_in * math.cos(a0), cy + r_in * math.sin(a0))
        p1 = (cx + r_in * math.cos(a1), cy + r_in * math.sin(a1))
        add_stroke_polyline(pen, [p0, p1], half_w=46.0)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 10. Centrifuge / Gyroscope Rotor (1-cell wide: 0xEA00..0xEA0F)
# ---------------------------------------------------------------------------
def build_gyro_glyph(phase_idx):
    pen = TTGlyphPen(None)
    cx = ADV_W * 0.5
    cy = Y_MID
    add_ring(pen, cx, cy, 515.0, 425.0, steps=32)
    add_circle(pen, cx, cy, 120.0, steps=16)
    base_ang = -(phase_idx / 16.0) * (2.0 * math.pi)
    for b in range(3):
        a = base_ang + b * (2.0 * math.pi / 3.0)
        p0 = (cx + 120 * math.cos(a), cy + 120 * math.sin(a))
        p1 = (cx + 310 * math.cos(a + 0.25), cy + 310 * math.sin(a + 0.25))
        p2 = (cx + 420 * math.cos(a + 0.55), cy + 420 * math.sin(a + 0.55))
        add_stroke_polyline(pen, [p0, p1, p2], half_w=56.0)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 11. Twin-Channel FFT Spectrum Bars (1-cell wide: 0xEA10..0xEA1F)
# ---------------------------------------------------------------------------
def build_fft_glyph(level_idx):
    """16 preset twin-bar pairs (left_h, right_h) in [1..8] with floating peak cap."""
    pen = TTGlyphPen(None)
    pairs = [
        (1, 1), (2, 1), (1, 3), (3, 2),
        (2, 4), (4, 3), (3, 5), (5, 4),
        (4, 6), (6, 5), (5, 7), (7, 6),
        (6, 8), (8, 6), (7, 8), (8, 8),
    ]
    hl, hr = pairs[level_idx % 16]
    y_base = 110.0
    step_h = 135.0
    # Left micro-column
    add_rect(pen, 110, y_base, 470, y_base + hl * step_h)
    if hl < 8:
        cap_y = y_base + min(8, hl + 1) * step_h + 25
        add_rect(pen, 110, cap_y, 470, cap_y + 62)
    # Right micro-column
    add_rect(pen, 656, y_base, 1016, y_base + hr * step_h)
    if hr < 8:
        cap_y = y_base + min(8, hr + 1) * step_h + 25
        add_rect(pen, 656, cap_y, 1016, cap_y + 62)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 12. Lab Radar Sweep (2-cell wide: Left 0xEA20+f, Right 0xEA30+f)
# ---------------------------------------------------------------------------
def build_radar_half(phase_idx, side):
    pen = TTGlyphPen(None)
    cx = float(ADV_W)
    cy = Y_MID
    bleed = 22.0
    x0 = 0.0 if side == 0 else float(ADV_W) - bleed
    x1 = float(ADV_W) + bleed if side == 0 else float(ADV_W * 2)
    shift_x = 0.0 if side == 0 else float(ADV_W)

    # Outer & inner range rings
    add_clipped_ellipse_ring(pen, cx, cy, 620.0, 620.0, 0.0, 48.0, x0, x1, shift_x=shift_x, steps=56)
    add_clipped_ellipse_ring(pen, cx, cy, 330.0, 330.0, 0.0, 32.0, x0, x1, shift_x=shift_x, steps=44)
    # Crosshair
    add_stroke_polyline(pen, [(cx - 620 - shift_x, cy), (cx + 620 - shift_x, cy)], 24.0, x0 - shift_x, x1 - shift_x)
    if side == 0:
        add_rect(pen, ADV_W - 24, cy - 620, ADV_W + bleed, cy + 620)
    else:
        add_rect(pen, -bleed, cy - 620, 24, cy + 620)

    # Rotating sweep arm
    ang = -(phase_idx / 16.0) * (2.0 * math.pi)
    tip_x = cx + 600.0 * math.cos(ang)
    tip_y = cy + 600.0 * math.sin(ang)
    add_stroke_polyline(pen, [(cx - shift_x, cy), (tip_x - shift_x, tip_y)], 56.0, x0 - shift_x, x1 - shift_x)
    # Target blip
    blip_x = cx + 430.0 * math.cos(0.75)
    blip_y = cy + 430.0 * math.sin(0.75)
    add_clipped_circle(pen, blip_x, blip_y, 92.0, x0, x1, shift_x=shift_x, steps=14)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 14. Newton's Cradle (2-cell wide: Left 0xEA50+f, Right 0xEA60+f)
# ---------------------------------------------------------------------------
def build_cradle_half(phase_idx, side):
    pen = TTGlyphPen(None)
    bleed = 22.0
    x0 = 0.0 if side == 0 else float(ADV_W) - bleed
    x1 = float(ADV_W) + bleed if side == 0 else float(ADV_W * 2)
    shift_x = 0.0 if side == 0 else float(ADV_W)

    bar_y = 1230.0
    # Top frame rail
    add_rect(pen, max(x0, 240.0) - shift_x, bar_y - 36, min(x1, 2012.0) - shift_x, bar_y + 36)

    # 4 spheres suspended from top rail; outer left/right swing alternately!
    cx_base = float(ADV_W)
    r_ball = 135.0
    spacing = 278.0
    string_len = 810.0
    anchors = [cx_base + (i - 1.5) * spacing for i in range(4)]

    # Smooth pendulum angle across 16 frames
    s = math.sin((phase_idx / 16.0) * (2.0 * math.pi))
    ang_left = min(0.0, s) * 0.62   # swings left when s < 0
    ang_right = max(0.0, s) * 0.62  # swings right when s > 0
    angs = (ang_left, 0.0, 0.0, ang_right)

    for ax, ang in zip(anchors, angs):
        bx = ax + string_len * math.sin(ang)
        by = bar_y - string_len * math.cos(ang)
        add_stroke_polyline(pen, [(ax - shift_x, bar_y), (bx - shift_x, by)], 26.0, x0 - shift_x, x1 - shift_x)
        add_clipped_circle(pen, bx, by, r_ball, x0, x1, shift_x=shift_x, steps=18)

    return pen.glyph()


# ---------------------------------------------------------------------------
# 15. Isotope / Radiation Trefoil Spinner (1-cell wide: 0xEA70..0xEA7F)
# ---------------------------------------------------------------------------
def build_isotope_glyph(phase_idx):
    pen = TTGlyphPen(None)
    cx = ADV_W * 0.5
    cy = Y_MID
    add_circle(pen, cx, cy, 130.0, steps=18)
    rot = -(phase_idx / 16.0) * (2.0 * math.pi)
    r_in = 205.0
    r_out = 515.0
    half_span = math.pi / 6.0  # 60 deg wedge per blade
    for b in range(3):
        a_mid = rot + b * (2.0 * math.pi / 3.0)
        pts = []
        steps = 10
        for i in range(steps + 1):
            a = (a_mid - half_span) + (2.0 * half_span) * (i / steps)
            pts.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a)))
        for i in range(steps, -1, -1):
            a = (a_mid - half_span) + (2.0 * half_span) * (i / steps)
            pts.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a)))
        add_cw_poly(pen, pts)
    return pen.glyph()


# ---------------------------------------------------------------------------
# 13. Seamless Pill Caps (0xEA40 left, 0xEA41 right)
# ---------------------------------------------------------------------------
def build_pill_cap(side):
    pen = TTGlyphPen(None)
    cy = Y_MID
    r = 640.0
    pts = []
    if side == "left":
        # Semicircle bulging left, flush right edge at x = ADV_W
        cx = float(ADV_W)
        steps = 20
        for i in range(steps + 1):
            a = math.pi / 2.0 + math.pi * (i / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    else:
        cx = 0.0
        steps = 20
        for i in range(steps + 1):
            a = -math.pi / 2.0 + math.pi * (i / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    add_cw_poly(pen, pts)
    return pen.glyph()


# =========================================================================
# Vol.2 Bars (0xEA80..0xEBB3)
# =========================================================================
def add_diamond_v2(pen, cx, cy, rx, ry):
    add_cw_poly(pen, [(cx, cy + ry), (cx + rx, cy), (cx, cy - ry), (cx - rx, cy)])


def add_capsule_v2(pen, x0, x1, cy, ry, clip_x0=0.0, clip_x1=ADV_W, stroke_w=None):
    if x1 <= clip_x0 or x0 >= clip_x1:
        return
    r = min(ry, (x1 - x0) * 0.48)
    pts = []
    for i in range(13):
        a = -math.pi / 2.0 + math.pi * (i / 12.0)
        pts.append((x1 - r + r * math.cos(a), cy + ry * math.sin(a)))
    for i in range(13):
        a = math.pi / 2.0 + math.pi * (i / 12.0)
        pts.append((x0 + r + r * math.cos(a), cy + ry * math.sin(a)))
    if stroke_w is None:
        add_cw_poly(pen, [(max(clip_x0, min(clip_x1, x)), y) for x, y in pts])
    else:
        pts.append(pts[0])
        add_stroke_polyline(pen, pts, stroke_w, clip_x0, clip_x1)


# 16. Logic Eye Diagram (0xEA80..0xEA8F lit, 0xEA90 empty)
def build_eye_glyph(phase_idx):
    pen = TTGlyphPen(None)
    period = 2.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    amp = 430.0

    def eye_curve(u, sign):
        s = math.sin(2.0 * math.pi * u)
        v = math.tanh(2.1 * s) / math.tanh(2.1)
        return Y_MID + sign * amp * v

    pts_pos, pts_neg = [], []
    for i in range(37):
        x = (i / 36.0) * ADV_W
        u = ((x + shift) % period) / period
        pts_pos.append((x, eye_curve(u, +1)))
        pts_neg.append((x, eye_curve(u, -1)))
    add_stroke_polyline(pen, pts_pos, 52.0, 0.0, ADV_W)
    add_stroke_polyline(pen, pts_neg, 52.0, 0.0, ADV_W)
    add_rect(pen, 0, Y_MID + amp + 95, ADV_W, Y_MID + amp + 135)
    add_rect(pen, 0, Y_MID - amp - 135, ADV_W, Y_MID - amp - 95)
    for k in range(-2, 4):
        for u_mark, kind in ((0.25, "eye"), (0.75, "eye"), (0.0, "cross"), (0.5, "cross")):
            wx = (k + u_mark) * period - shift
            if -120 <= wx <= ADV_W + 120:
                if kind == "eye":
                    add_rect(pen, max(0, wx - 110), Y_MID - 32, min(ADV_W, wx + 110), Y_MID + 32)
                elif 0 <= wx <= ADV_W:
                    add_rect(pen, max(0, wx - 28), Y_MID + amp + 20, min(ADV_W, wx + 28), Y_MID + amp + 135)
                    add_rect(pen, max(0, wx - 28), Y_MID - amp - 135, min(ADV_W, wx + 28), Y_MID - amp - 20)
    return pen.glyph()


def build_eye_empty():
    pen = TTGlyphPen(None)
    y0 = Y_MID - 240.0
    add_rect(pen, 0, y0 - 26, ADV_W, y0 + 26)
    add_rect(pen, ADV_W * 0.47, y0 + 26, ADV_W * 0.53, y0 + 115)
    return pen.glyph()


# 17. Optical Fiber Total Internal Reflection (0xEAA0..0xEAAF lit, 0xEAB0 empty)
def build_fiber_glyph(phase_idx):
    pen = TTGlyphPen(None)
    wall_y = 470.0
    add_rect(pen, 0, Y_MID + wall_y + 20, ADV_W, Y_MID + wall_y + 72)
    add_rect(pen, 0, Y_MID - wall_y - 72, ADV_W, Y_MID - wall_y - 20)
    period = 2.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    ray_amp = wall_y - 10.0

    def tri_y(wx, extra=0.0, scale=1.0):
        u = ((wx + shift + extra) % period) / period
        tri = 4.0 * u - 1.0 if u < 0.5 else 3.0 - 4.0 * u
        return Y_MID + (ray_amp * scale) * tri

    xs = [0.0, ADV_W]
    for k in range(-2, 4):
        for frac in (0.0, 0.5):
            vx = (k + frac) * period - shift
            if 0.0 < vx < ADV_W:
                xs.append(vx)
    xs.sort()
    add_stroke_polyline(pen, [(x, tri_y(x)) for x in xs], 58.0, 0.0, ADV_W)

    xs2 = [0.0, ADV_W]
    for k in range(-2, 4):
        for frac in (0.0, 0.5):
            vx = (k + frac) * period - shift - period * 0.5
            if 0.0 < vx < ADV_W:
                xs2.append(vx)
    xs2.sort()
    add_stroke_polyline(pen, [(x, tri_y(x, period * 0.5, 0.88)) for x in xs2], 24.0, 0.0, ADV_W)

    for k in range(-2, 4):
        for frac, sgn in ((0.0, -1), (0.5, +1)):
            vx = (k + frac) * period - shift
            if -90 <= vx <= ADV_W + 90:
                add_clipped_circle(pen, vx, Y_MID + sgn * ray_amp, 95.0, 0.0, ADV_W, steps=16)
    return pen.glyph()


def build_fiber_empty():
    pen = TTGlyphPen(None)
    wall_y = 470.0
    add_rect(pen, 0, Y_MID + wall_y + 20, ADV_W, Y_MID + wall_y + 68)
    add_rect(pen, 0, Y_MID - wall_y - 68, ADV_W, Y_MID - wall_y - 20)
    add_rect(pen, 180, Y_MID - 18, 440, Y_MID + 18)
    add_rect(pen, 686, Y_MID - 18, 946, Y_MID + 18)
    return pen.glyph()


# 18. Turing Punch Tape (0xEAC0..0xEACF lit, 0xEAD0 empty)
TAPE_BITS_TOP = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1]
TAPE_BITS_BOT = [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0]


def build_tape_glyph(phase_idx):
    pen = TTGlyphPen(None)
    y_top, y_bot = Y_MID + 510.0, Y_MID - 510.0
    add_rect(pen, 0, y_top - 48, ADV_W, y_top)
    add_rect(pen, 0, y_bot, ADV_W, y_bot + 48)
    period = 4.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    col_step = period / 16.0
    for k in range(-2, 20):
        wx = k * col_step - shift
        if -120 <= wx <= ADV_W + 120:
            bit_i = k % 16
            add_clipped_circle(pen, wx, Y_MID, 38.0, 0.0, ADV_W, steps=12)
            if TAPE_BITS_TOP[bit_i]:
                if TAPE_BITS_TOP[(bit_i + 1) % 16] and (bit_i % 2 == 0):
                    add_capsule_v2(pen, wx - 70, wx + col_step + 70, Y_MID + 255, 115, 0.0, ADV_W)
                elif not (TAPE_BITS_TOP[(bit_i - 1) % 16] and ((bit_i - 1) % 2 == 0)):
                    add_clipped_circle(pen, wx, Y_MID + 255, 112.0, 0.0, ADV_W, steps=16)
            if TAPE_BITS_BOT[bit_i]:
                add_clipped_circle(pen, wx, Y_MID - 255, 112.0, 0.0, ADV_W, steps=16)
            elif 30 <= wx <= ADV_W - 30:
                add_rect(pen, wx - 22, Y_MID - 275, wx + 22, Y_MID - 235)
    return pen.glyph()


def build_tape_empty():
    pen = TTGlyphPen(None)
    y_top, y_bot = Y_MID + 510.0, Y_MID - 510.0
    add_rect(pen, 0, y_top - 42, ADV_W, y_top)
    add_rect(pen, 0, y_bot, ADV_W, y_bot + 42)
    for fx in (0.25, 0.75):
        add_circle(pen, ADV_W * fx, Y_MID, 38.0, steps=12)
    return pen.glyph()


# 19. Conjugated Polymer / Benzene Chain (0xEAE0..0xEAEF lit, 0xEAF0..0xEAFF empty)
def build_polymer_glyph(phase_idx, lit=True):
    pen = TTGlyphPen(None)
    period = 4.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    sw = 56.0 if lit else 34.0
    r = 460.0
    bx_base = 0.25 * period
    x_start = bx_base + r
    x_end = period + bx_base - r
    span = x_end - x_start

    for rep in (-1, 0, 1):
        ox = rep * period - shift
        bcx = ox + bx_base
        hex_pts = [(bcx + r * math.cos(math.radians(a)), Y_MID + r * math.sin(math.radians(a)))
                   for a in (0, 60, 120, 180, 240, 300, 0)]
        add_stroke_polyline(pen, hex_pts, sw, 0.0, ADV_W)
        if lit:
            r_in = r * 0.67
            for a0, a1 in ((10, 50), (130, 170), (250, 290)):
                p0 = (bcx + r_in * math.cos(math.radians(a0)), Y_MID + r_in * math.sin(math.radians(a0)))
                p1 = (bcx + r_in * math.cos(math.radians(a1)), Y_MID + r_in * math.sin(math.radians(a1)))
                add_stroke_polyline(pen, [p0, p1], 36.0, 0.0, ADV_W)
            add_clipped_circle(pen, bcx, Y_MID, 65.0, 0.0, ADV_W, steps=16)

        amp_z = 360.0
        z_pts = [
            (ox + x_start, Y_MID),
            (ox + x_start + span * 0.25, Y_MID + amp_z),
            (ox + x_start + span * 0.50, Y_MID - amp_z),
            (ox + x_start + span * 0.75, Y_MID + amp_z),
            (ox + x_end, Y_MID),
        ]
        add_stroke_polyline(pen, z_pts, sw, 0.0, ADV_W)
        if lit:
            for seg_i in (1, 3):
                ax, ay = z_pts[seg_i]
                bx, by = z_pts[seg_i + 1]
                dx, dy = bx - ax, by - ay
                ln = math.hypot(dx, dy)
                nx, ny = -dy / ln, dx / ln
                off = 120.0
                p0 = (ax + dx * 0.16 + nx * off, ay + dy * 0.16 + ny * off)
                p1 = (ax + dx * 0.84 + nx * off, ay + dy * 0.84 + ny * off)
                add_stroke_polyline(pen, [p0, p1], 34.0, 0.0, ADV_W)
            for px, py in z_pts[1:-1]:
                add_clipped_circle(pen, px, py, 74.0, 0.0, ADV_W, steps=14)
    return pen.glyph()


# 20. Myelin Axon (0xEB00..0xEB0F lit, 0xEB10..0xEB1F empty)
def build_axon_glyph(phase_idx, lit=True):
    pen = TTGlyphPen(None)
    period = 2.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    add_rect(pen, 0, Y_MID - (42 if lit else 26), ADV_W, Y_MID + (42 if lit else 26))
    for rep in (-1, 0, 1):
        ox = rep * period - shift
        cx0 = ox + 0.16 * period
        cx1 = ox + 0.84 * period
        if lit:
            add_capsule_v2(pen, cx0, cx1, Y_MID, 355.0, 0.0, ADV_W, stroke_w=58.0)
            add_clipped_circle(pen, (cx0 + cx1) * 0.5, Y_MID + 150.0, 72.0, 0.0, ADV_W, steps=14)
            nx = ox
            if -180 <= nx <= ADV_W + 180:
                pts = [
                    (nx, Y_MID + 510), (nx + 130, Y_MID + 130), (nx + 210, Y_MID),
                    (nx + 130, Y_MID - 130), (nx, Y_MID - 510), (nx - 130, Y_MID - 130),
                    (nx - 210, Y_MID), (nx - 130, Y_MID + 130),
                ]
                clipped = [(max(0.0, min(ADV_W, x)), y) for x, y in pts]
                if max(x for x, _ in clipped) - min(x for x, _ in clipped) > 6:
                    add_cw_poly(pen, clipped)
        else:
            add_capsule_v2(pen, cx0, cx1, Y_MID, 310.0, 0.0, ADV_W, stroke_w=32.0)
    return pen.glyph()


# 21. LIGO Gravitational Chirp (0xEB20..0xEB37, 0xEB38 empty)
def build_chirp_glyph(tier, phase8):
    pen = TTGlyphPen(None)
    cycles = (0.25, 0.50, 1.00)[tier]
    amp = (265.0, 415.0, 545.0)[tier]
    sw = (46.0, 52.0, 56.0)[tier]
    theta0 = (phase8 / 8.0) * (2.0 * math.pi)
    dtheta = cycles * (2.0 * math.pi)
    pts = [((i / 44.0) * ADV_W, Y_MID + amp * math.sin(theta0 + (i / 44.0) * dtheta)) for i in range(45)]
    add_stroke_polyline(pen, pts, sw, 0.0, ADV_W)
    add_rect(pen, 80, Y_MID - 14, 340, Y_MID + 14)
    add_rect(pen, 786, Y_MID - 14, 1046, Y_MID + 14)
    if tier == 2:
        add_rect(pen, 200, Y_MID + amp + 28, 420, Y_MID + amp + 56)
        add_rect(pen, 700, Y_MID - amp - 56, 920, Y_MID - amp - 28)
    return pen.glyph()


def build_chirp_empty():
    pen = TTGlyphPen(None)
    add_rect(pen, 0, Y_MID - 22, ADV_W, Y_MID + 22)
    add_rect(pen, ADV_W * 0.48, Y_MID - 120, ADV_W * 0.52, Y_MID + 120)
    return pen.glyph()


# 22. Karman Vortex Street (0xEB40..0xEB4F lit, 0xEB50 empty)
def build_vortex_glyph(phase_idx):
    pen = TTGlyphPen(None)
    period = 2.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    wake = [((i / 32.0) * ADV_W, Y_MID + 145.0 * math.sin(2.0 * math.pi * ((((i / 32.0) * ADV_W + shift) % period) / period)))
            for i in range(33)]
    add_stroke_polyline(pen, wake, 34.0, 0.0, ADV_W)
    for rep in (-1, 0, 1):
        ox = rep * period - shift
        for u_pos, y_off, spin in ((0.25, +285.0, -1.0), (0.75, -285.0, +1.0)):
            cx, cy = ox + u_pos * period, Y_MID + y_off
            if -420 <= cx <= ADV_W + 420:
                spts = []
                for j in range(35):
                    f = j / 34.0
                    ang = spin * (f * 1.85 * 2.0 * math.pi)
                    rad = 38.0 + 235.0 * f
                    spts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
                add_stroke_polyline(pen, spts, 40.0, 0.0, ADV_W)
                add_clipped_circle(pen, cx, cy, 52.0, 0.0, ADV_W, steps=12)
    return pen.glyph()


def build_vortex_empty():
    pen = TTGlyphPen(None)
    for dy in (-260.0, 0.0, +260.0):
        add_rect(pen, 0, Y_MID + dy - 18, ADV_W, Y_MID + dy + 18)
    return pen.glyph()


# 23. Clockwork Interlocking Gears (0xEB60..0xEB6F lit, 0xEB70 empty)
def build_gear_glyph(phase_idx, lit=True):
    pen = TTGlyphPen(None)
    cx, cy = ADV_W * 0.5, Y_MID
    teeth = 8
    pitch_angle = (2.0 * math.pi) / teeth
    phi = (phase_idx / 16.0) * pitch_angle
    r_root, r_tip, r_rim_in, r_hub = 425.0, 562.0, 290.0, 135.0
    outer = []
    for k in range(teeth):
        base = phi + k * pitch_angle
        outer.append((cx + r_root * math.cos(base - 0.30 * pitch_angle), cy + r_root * math.sin(base - 0.30 * pitch_angle)))
        outer.append((cx + r_tip  * math.cos(base - 0.16 * pitch_angle), cy + r_tip  * math.sin(base - 0.16 * pitch_angle)))
        outer.append((cx + r_tip  * math.cos(base + 0.16 * pitch_angle), cy + r_tip  * math.sin(base + 0.16 * pitch_angle)))
        outer.append((cx + r_root * math.cos(base + 0.30 * pitch_angle), cy + r_root * math.sin(base + 0.30 * pitch_angle)))
    add_cw_poly(pen, outer)
    if lit:
        for s in range(4):
            a_start = phi + s * (math.pi / 2.0) + 0.22
            a_end = phi + (s + 1) * (math.pi / 2.0) - 0.22
            hole = [(cx + r_rim_in * math.cos(a_start + (a_end - a_start) * (j / 8.0)),
                     cy + r_rim_in * math.sin(a_start + (a_end - a_start) * (j / 8.0))) for j in range(9)]
            hole += [(cx + r_hub * math.cos(a_end - (a_end - a_start) * (j / 8.0)),
                      cy + r_hub * math.sin(a_end - (a_end - a_start) * (j / 8.0))) for j in range(9)]
            add_ccw_poly(pen, hole)
        add_circle(pen, cx, cy, 56.0, steps=14, hole=True)
    else:
        add_circle(pen, cx, cy, 340.0, steps=24, hole=True)
    return pen.glyph()


# 24. Feynman Propagator (0xEB80..0xEB8F lit, 0xEB90 tip, 0xEB91 empty)
def add_wavy_photon_v2(pen, p0, p1, waves=4.0, amp=78.0, half_w=38.0):
    ax, ay = p0
    bx, by = p1
    dx, dy = bx - ax, by - ay
    ln = math.hypot(dx, dy)
    if ln < 1e-3:
        return
    nx, ny = -dy / ln, dx / ln
    pts = []
    for i in range(49):
        t = i / 48.0
        env = math.sin(math.pi * t) ** 0.35
        off = amp * env * math.sin(2.0 * math.pi * waves * t)
        pts.append((ax + dx * t + nx * off, ay + dy * t + ny * off))
    add_stroke_polyline(pen, pts, half_w, 0.0, ADV_W)


def add_arrow_head_v2(pen, cx, cy, size=110.0):
    if cx + size < 0 or cx - size > ADV_W:
        return
    pts = [
        (max(0.0, min(ADV_W, cx + size)), cy),
        (max(0.0, min(ADV_W, cx - size * 0.65)), cy + size * 0.72),
        (max(0.0, min(ADV_W, cx - size * 0.25)), cy),
        (max(0.0, min(ADV_W, cx - size * 0.65)), cy - size * 0.72),
    ]
    if max(x for x, _ in pts) - min(x for x, _ in pts) > 8:
        add_cw_poly(pen, pts)


def build_feynman_glyph(phase_idx):
    pen = TTGlyphPen(None)
    period = 4.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    y_top, y_bot = Y_MID + 435.0, Y_MID - 435.0
    add_rect(pen, 0, y_top - 38, ADV_W, y_top + 38)
    add_rect(pen, 0, y_bot - 38, ADV_W, y_bot + 38)
    for rep in (-1, 0, 1):
        ox = rep * period - shift
        v1a, v1b = (ox + 0.12 * period, y_bot), (ox + 0.38 * period, y_top)
        v2a, v2b = (ox + 0.62 * period, y_top), (ox + 0.88 * period, y_bot)
        add_wavy_photon_v2(pen, v1a, v1b)
        add_wavy_photon_v2(pen, v2a, v2b)
        for vx, vy in (v1a, v1b, v2a, v2b):
            add_clipped_circle(pen, vx, vy, 92.0, 0.0, ADV_W, steps=16)
        add_arrow_head_v2(pen, ox + 0.50 * period, y_top, 110.0)
        add_arrow_head_v2(pen, ox + 0.00 * period, y_bot, 110.0)
    return pen.glyph()


def build_feynman_tip():
    pen = TTGlyphPen(None)
    cx, cy = ADV_W * 0.45, Y_MID
    add_stroke_polyline(pen, [(0, Y_MID + 435), (cx, cy)], 42.0, 0.0, ADV_W)
    add_stroke_polyline(pen, [(0, Y_MID - 435), (cx, cy)], 42.0, 0.0, ADV_W)
    pts = []
    for i in range(16):
        a = (i / 16.0) * 2.0 * math.pi
        r = 390.0 if (i % 2 == 0) else 155.0
        pts.append((max(0.0, min(ADV_W, cx + r * math.cos(a))), cy + r * math.sin(a)))
    add_cw_poly(pen, pts)
    return pen.glyph()


def build_feynman_empty():
    pen = TTGlyphPen(None)
    for dy in (-220.0, +220.0):
        add_rect(pen, 110, Y_MID + dy - 22, 460, Y_MID + dy + 22)
        add_rect(pen, 666, Y_MID + dy - 22, 1016, Y_MID + dy + 22)
    return pen.glyph()


# 25. Warp Drive Starfield (0xEBA0..0xEBAF lit, 0xEBB0..0xEBB3 empty)
WARP_STARS = [
    (0.08, +420, 520, 40), (0.32, +195, 920, 54), (0.58, +360, 380, 34),
    (0.84, +100, 620, 44), (0.18, -110, 960, 56), (0.46, -340, 440, 36),
    (0.71, -220, 740, 48), (0.93, -430, 380, 34), (0.24,   +5, 1080, 62),
    (0.64,  -15, 680, 42),
]


def build_warp_glyph(phase_idx):
    pen = TTGlyphPen(None)
    period = 4.0 * ADV_W
    shift = (phase_idx / 16.0) * period
    for u0, dy, slen, hh in WARP_STARS:
        for rep in (-1, 0, 1, 2):
            hx = (rep + u0) * period - shift
            tx = hx - slen
            if hx <= 0.0 or tx >= ADV_W:
                continue
            cy = Y_MID + dy
            x_tail, x_head = max(0.0, tx), min(ADV_W, hx)
            if x_head - x_tail < 8.0:
                continue
            ht = max(10.0, hh * (0.20 + 0.80 * max(0.0, min(1.0, (x_tail - tx) / slen))))
            hh_e = max(10.0, hh * (0.20 + 0.80 * max(0.0, min(1.0, (x_head - tx) / slen))))
            add_cw_poly(pen, [(x_tail, cy + ht * 0.45), (x_head, cy + hh_e), (x_head, cy - hh_e), (x_tail, cy - ht * 0.45)])
            if 0.0 <= hx <= ADV_W:
                add_clipped_circle(pen, hx, cy, hh * 1.35, 0.0, ADV_W, steps=12)
    return pen.glyph()


def build_warp_empty(variant):
    pen = TTGlyphPen(None)
    presets = [
        [(230, +310, 64), (790, -180, 54)],
        [(460, -340, 60), (910, +140, 50)],
        [(180, -80,  56), (680, +370, 66)],
        [(390, +210, 52), (840, -290, 62)],
    ]
    for cx, dy, r in presets[variant % 4]:
        add_diamond_v2(pen, cx, Y_MID + dy, r, r)
    return pen.glyph()


# =========================================================================
# Vol.2 Badges (0xEBC0..0xEC4F) & TPS Meters (0xEC50..0xEC8F)
# =========================================================================
def _clip_shift(pen, pts, half_w, side):
    W2 = 2.0 * ADV_W
    x0 = 0.0 if side == 0 else ADV_W - 22.0
    x1 = ADV_W + 22.0 if side == 0 else W2
    sx = 0.0 if side == 0 else ADV_W
    shifted = [(x - sx, y) for x, y in pts]
    add_stroke_polyline(pen, shifted, half_w, x0 - sx, x1 - sx)


def _circle_2cell(pen, cx, cy, r, side, steps=18):
    W2 = 2.0 * ADV_W
    x0 = 0.0 if side == 0 else ADV_W - 22.0
    x1 = ADV_W + 22.0 if side == 0 else W2
    sx = 0.0 if side == 0 else ADV_W
    add_clipped_circle(pen, cx, cy, r, x0, x1, shift_x=sx, steps=steps)


# 26. Upright Mini DNA Badge (1-cell: 0xEBC0..0xEBCF)
def build_helix_badge(phase_idx):
    pen = TTGlyphPen(None)
    cx = ADV_W * 0.5
    phi = (phase_idx / 16.0) * (2.0 * math.pi)
    y0, y1 = Y_MID - 520.0, Y_MID + 520.0
    amp = 320.0
    pts_a, pts_b = [], []
    for i in range(29):
        t = i / 28.0
        y = y0 + (y1 - y0) * t
        th = phi + t * (2.0 * math.pi)
        pts_a.append((cx + amp * math.sin(th), y))
        pts_b.append((cx - amp * math.sin(th), y))
    add_stroke_polyline(pen, pts_a, 54.0, 0.0, ADV_W)
    add_stroke_polyline(pen, pts_b, 54.0, 0.0, ADV_W)
    for k in range(5):
        t = (k + 0.5) / 5.0
        y = y0 + (y1 - y0) * t
        th = phi + t * (2.0 * math.pi)
        s = math.sin(th)
        if abs(s) > 0.25:
            xa, xb = cx - amp * abs(s), cx + amp * abs(s)
            add_rect(pen, xa, y - 28, xb, y + 28)
    return pen.glyph()


# 27. Newton Prism Dispersion Badge (2-cell: Left 0xEBD0+f, Right 0xEBE0+f)
def build_prism_half(phase_idx, side):
    pen = TTGlyphPen(None)
    W2 = 2.0 * ADV_W
    cx, cy = W2 * 0.45, Y_MID - 40.0
    # Equilateral triangle prism
    apex = (cx, cy + 500.0)
    bl = (cx - 430.0, cy - 360.0)
    br = (cx + 430.0, cy - 360.0)
    _clip_shift(pen, [apex, br, bl, apex], 58.0, side)
    # Incoming white beam from left
    _clip_shift(pen, [(60.0, cy - 80.0), (cx - 190.0, cy + 75.0)], 56.0, side)
    # 3 refracted spectral rays fanning out to right with animated pulse sweep!
    pulse = (phase_idx / 16.0)
    rays = [
        ((cx + 150.0, cy + 120.0), (W2 - 60.0, cy + 360.0), 48.0),
        ((cx + 205.0, cy + 30.0),  (W2 - 60.0, cy + 50.0),  44.0),
        ((cx + 255.0, cy - 65.0),  (W2 - 60.0, cy - 260.0), 48.0),
    ]
    for idx, (p0, p1, sw) in enumerate(rays):
        _clip_shift(pen, [p0, p1], sw, side)
        # Moving photon bead along each refracted ray
        f = (pulse + idx * 0.33) % 1.0
        bx = p0[0] + (p1[0] - p0[0]) * f
        by = p0[1] + (p1[1] - p0[1]) * f
        _circle_2cell(pen, bx, by, 78.0, side, steps=14)
    return pen.glyph()


# 28. Lighthouse Pulsar Neutron Star (2-cell: Left 0xEBF0+f, Right 0xEC00+f)
def build_pulsar_half(phase_idx, side):
    pen = TTGlyphPen(None)
    W2 = 2.0 * ADV_W
    cx, cy = W2 * 0.5, Y_MID
    ang = (phase_idx / 16.0) * (2.0 * math.pi)
    # Neutron star core + outer magnetic ring
    _circle_2cell(pen, cx, cy, 175.0, side, steps=18)
    add_clipped_ellipse_ring(pen, cx, cy, 480.0, 220.0, ang + math.pi * 0.5, 36.0,
                             0.0 if side == 0 else ADV_W - 22.0,
                             ADV_W + 22.0 if side == 0 else W2,
                             shift_x=0.0 if side == 0 else ADV_W, steps=44)
    # Dual opposite relativistic lighthouse beams (conical wedge)
    for sgn in (+1.0, -1.0):
        a = ang if sgn > 0 else ang + math.pi
        for spread, sw in ((-0.13, 38.0), (0.0, 56.0), (+0.13, 38.0)):
            aa = a + spread
            p0 = (cx + 150.0 * math.cos(aa), cy + 150.0 * math.sin(aa))
            p1 = (cx + 840.0 * math.cos(aa), cy + 520.0 * math.sin(aa))
            _clip_shift(pen, [p0, p1], sw, side)
    return pen.glyph()


# 29. Double Chaos Pendulum (2-cell: Left 0xEC10+f, Right 0xEC20+f)
def build_pendulum_half(phase_idx, side):
    pen = TTGlyphPen(None)
    W2 = 2.0 * ADV_W
    px, py = W2 * 0.5, Y_MID + 490.0
    # Top mounting bar
    _clip_shift(pen, [(px - 440.0, py), (px + 440.0, py)], 44.0, side)
    t = (phase_idx / 16.0) * (2.0 * math.pi)
    th1 = 0.85 * math.sin(t)
    th2 = 1.45 * math.sin(t + 0.85) + 0.55 * math.sin(2.0 * t)
    l1, l2 = 470.0, 440.0
    x1, y1 = px + l1 * math.sin(th1), py - l1 * math.cos(th1)
    x2, y2 = x1 + l2 * math.sin(th2), y1 - l2 * math.cos(th2)
    # Faint motion trail behind lower bob
    trail = []
    for k in range(7):
        tt = ((phase_idx - k * 0.65) / 16.0) * (2.0 * math.pi)
        a1 = 0.85 * math.sin(tt)
        a2 = 1.45 * math.sin(tt + 0.85) + 0.55 * math.sin(2.0 * tt)
        tx = px + l1 * math.sin(a1) + l2 * math.sin(a2)
        ty = py - l1 * math.cos(a1) - l2 * math.cos(a2)
        trail.append((tx, ty))
    _clip_shift(pen, trail, 24.0, side)
    # Rods + bobs
    _clip_shift(pen, [(px, py), (x1, y1), (x2, y2)], 54.0, side)
    _circle_2cell(pen, px, py, 75.0, side, steps=14)
    _circle_2cell(pen, x1, y1, 105.0, side, steps=16)
    _circle_2cell(pen, x2, y2, 138.0, side, steps=16)
    return pen.glyph()


# 30. Magnetic Dipole Field Lines (1-cell: 0xEC30..0xEC3F)
def build_magnet_badge(phase_idx):
    pen = TTGlyphPen(None)
    cx, cy = ADV_W * 0.5, Y_MID
    # Central bar magnet (N/S vertical bar with hollow middle notch)
    add_rect(pen, cx - 105, cy - 230, cx + 105, cy + 230)
    add_rect(pen, cx - 105, cy - 26, cx + 105, cy + 26)
    # Pulsing expanding dipole field loops left & right
    p = phase_idx / 16.0
    for ring_i in range(2):
        f = (p + ring_i * 0.5) % 1.0
        rx = 160.0 + 340.0 * f
        ry = 220.0 + 330.0 * f
        sw = 44.0 * (1.0 - 0.35 * f)
        for sgn in (-1.0, +1.0):
            pts = []
            for j in range(21):
                a = -math.pi * 0.48 + math.pi * 0.96 * (j / 20.0)
                pts.append((cx + sgn * rx * math.cos(a), cy + ry * math.sin(a)))
            add_stroke_polyline(pen, pts, sw, 0.0, ADV_W)
    return pen.glyph()


# 31. 3D Rotating Octahedron Crystal (1-cell: 0xEC40..0xEC4F)
def build_crystal_badge(phase_idx):
    pen = TTGlyphPen(None)
    cx, cy = ADV_W * 0.5, Y_MID
    ang = (phase_idx / 16.0) * (math.pi / 2.0)  # 90 deg = full 4-fold symmetry loop
    top = (cx, cy + 520.0)
    bot = (cx, cy - 520.0)
    rx, ry = 430.0, 145.0
    eq = []
    for k in range(4):
        a = ang + k * (math.pi / 2.0)
        eq.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
    # Equatorial ring + edges to top and bottom apices
    for k in range(4):
        p0, p1 = eq[k], eq[(k + 1) % 4]
        add_stroke_polyline(pen, [p0, p1], 44.0, 0.0, ADV_W)
        add_stroke_polyline(pen, [top, p0], 46.0, 0.0, ADV_W)
        add_stroke_polyline(pen, [bot, p0], 46.0, 0.0, ADV_W)
    add_circle(pen, cx, cy, 78.0, steps=14)
    return pen.glyph()


# 32. TPS Meter: Oscilloscope Standing Wave (1-cell tile x4: 0xEC50..0xEC5F)
def build_osc_meter(phase_idx):
    pen = TTGlyphPen(None)
    phi = (phase_idx / 16.0) * (2.0 * math.pi)
    # Dual out-of-phase Lissajous/standing waves + thin center reticle
    add_rect(pen, 0, Y_MID - 16, ADV_W, Y_MID + 16)
    pts1, pts2 = [], []
    for i in range(29):
        t = i / 28.0
        x = t * ADV_W
        pts1.append((x, Y_MID + 460.0 * math.sin(phi + t * math.pi)))
        pts2.append((x, Y_MID + 280.0 * math.sin(2.0 * phi - t * math.pi)))
    add_stroke_polyline(pen, pts1, 52.0, 0.0, ADV_W)
    add_stroke_polyline(pen, pts2, 30.0, 0.0, ADV_W)
    return pen.glyph()


# 33. TPS Meter: Analog RPM Tachometer Gauge (2-cell: Left 0xEC60+lvl, Right 0xEC70+lvl)
def build_gauge_half(lvl, side):
    pen = TTGlyphPen(None)
    W2 = 2.0 * ADV_W
    cx, cy = W2 * 0.5, Y_MID - 240.0
    r_arc = 760.0
    # Semicircular dial arc (from 175 deg left to 5 deg right)
    arc = []
    for i in range(37):
        a = math.radians(175.0 - 170.0 * (i / 36.0))
        arc.append((cx + r_arc * math.cos(a), cy + r_arc * math.sin(a)))
    _clip_shift(pen, arc, 54.0, side)
    # 5 crisp dial tick marks along inside of arc
    for k in range(5):
        a = math.radians(170.0 - 40.0 * k)
        p0 = (cx + (r_arc - 140.0) * math.cos(a), cy + (r_arc - 140.0) * math.sin(a))
        p1 = (cx + (r_arc - 15.0) * math.cos(a), cy + (r_arc - 15.0) * math.sin(a))
        _clip_shift(pen, [p0, p1], 36.0, side)
    # Live RPM needle sweeping smoothly across lvl 0..15!
    na = math.radians(168.0 - 156.0 * (lvl / 15.0))
    tip = (cx + (r_arc - 110.0) * math.cos(na), cy + (r_arc - 110.0) * math.sin(na))
    _clip_shift(pen, [(cx, cy), tip], 60.0, side)
    _circle_2cell(pen, cx, cy, 130.0, side, steps=16)
    return pen.glyph()


# 34. TPS Meter: Matrix Binary LED Activity (1-cell tile x2: 0xEC80..0xEC8F)
def build_binary_meter(phase_idx):
    pen = TTGlyphPen(None)
    # 3x3 crisp rounded/square LED matrix cells pulsing with pseudo-random binary hash
    pad_x, pad_y = 120.0, 160.0
    cell_w = (ADV_W - 2 * pad_x) / 3.0
    cell_h = 980.0 / 3.0
    y_bot = Y_MID - 490.0
    for r in range(3):
        for c in range(3):
            # Deterministic lively bit pattern driven by phase_idx
            h = ((phase_idx * 7 + r * 5 + c * 11 + (phase_idx >> 1) * 3) % 13)
            lit = h < 6
            x0 = pad_x + c * cell_w + 32.0
            x1 = pad_x + (c + 1) * cell_w - 32.0
            yy0 = y_bot + r * cell_h + 32.0
            yy1 = y_bot + (r + 1) * cell_h - 32.0
            if lit:
                add_rect(pen, x0, yy0, x1, yy1)
            else:
                # Subtle hollow LED frame
                add_rect(pen, x0, yy0, x1, yy1)
                add_ccw_poly(pen, [(x0 + 38, yy0 + 38), (x0 + 38, yy1 - 38), (x1 - 38, yy1 - 38), (x1 - 38, yy0 + 38)])
    return pen.glyph()


def build_font(out_path):
    glyph_order = [".notdef", "space"]
    cmap = {0x20: "space"}
    glyf = {}
    hmtx = {}

    def add_glyph(cp, name, g):
        glyph_order.append(name)
        cmap[cp] = name
        glyf[name] = g
        g.recalcBounds(glyf)
        lsb = g.xMin if g.xMin is not None else 0
        hmtx[name] = (ADV_W, lsb)

    glyf[".notdef"] = TTGlyphPen(None).glyph()
    hmtx[".notdef"] = (ADV_W, 0)
    glyf["space"] = TTGlyphPen(None).glyph()
    hmtx["space"] = (ADV_W, 0)

    # 1. DNA Classic & Ghost
    for p in range(16):
        th = (p / 16.0) * (2.0 * math.pi)
        add_glyph(0xE900 + p, f"dna_classic_{p:02d}", build_dna_glyph(th, True))
        add_glyph(0xE920 + p, f"dna_ghost_{p:02d}", build_dna_glyph(th, False))

    # 2. ECG
    for p in range(16):
        add_glyph(0xE940 + p, f"ecg_{p:02d}", build_ecg_glyph(p))
    add_glyph(0xE950, "ecg_flat", build_ecg_flatline())

    # 3. Quantum Wavepacket
    for p in range(16):
        add_glyph(0xE960 + p, f"quantum_{p:02d}", build_quantum_glyph(p))
    add_glyph(0xE970, "quantum_flat", build_quantum_collapsed())

    # 4. Solenoid / Particle Accelerator
    for p in range(16):
        add_glyph(0xE980 + p, f"solenoid_on_{p:02d}", build_solenoid_glyph(p, True))
        add_glyph(0xE990 + p, f"solenoid_off_{p:02d}", build_solenoid_glyph(p, False))

    # 5. Vernier Scale
    for idx, kind in enumerate(("minor", "major", "needle", "empty")):
        add_glyph(0xE9A0 + idx, f"vernier_{kind}", build_vernier_glyph(kind))

    # 6. PCB Traces (powered 0xE9A8..0xE9AB, dim 0xE9AC..0xE9AF)
    for i in range(4):
        add_glyph(0xE9A8 + i, f"pcb_on_{i}", build_pcb_glyph(i, True))
        add_glyph(0xE9AC + i, f"pcb_off_{i}", build_pcb_glyph(i, False))

    # 7. Rutherford Atom (2-cell wide)
    for p in range(16):
        add_glyph(0xE9B0 + p, f"atom_l_{p:02d}", build_atom_half(p, 0))
        add_glyph(0xE9C0 + p, f"atom_r_{p:02d}", build_atom_half(p, 1))

    # 8. Black Hole / Accretion Planet (2-cell wide)
    for p in range(16):
        add_glyph(0xE9D0 + p, f"planet_l_{p:02d}", build_planet_half(p, 0))
        add_glyph(0xE9E0 + p, f"planet_r_{p:02d}", build_planet_half(p, 1))

    # 9. Benzene Ring (1-cell wide)
    for p in range(8):
        add_glyph(0xE9F0 + p, f"benzene_{p:02d}", build_benzene_glyph(p))

    # 10. Centrifuge / Gyro Rotor (1-cell wide)
    for p in range(16):
        add_glyph(0xEA00 + p, f"gyro_{p:02d}", build_gyro_glyph(p))

    # 11. FFT Spectrum Bars (1-cell wide)
    for p in range(16):
        add_glyph(0xEA10 + p, f"fft_{p:02d}", build_fft_glyph(p))

    # 12. Lab Radar Sweep (2-cell wide)
    for p in range(16):
        add_glyph(0xEA20 + p, f"radar_l_{p:02d}", build_radar_half(p, 0))
        add_glyph(0xEA30 + p, f"radar_r_{p:02d}", build_radar_half(p, 1))

    # 13. Pill Caps
    add_glyph(0xEA40, "pill_left", build_pill_cap("left"))
    add_glyph(0xEA41, "pill_right", build_pill_cap("right"))

    # 14. Newton's Cradle (2-cell wide)
    for p in range(16):
        add_glyph(0xEA50 + p, f"cradle_l_{p:02d}", build_cradle_half(p, 0))
        add_glyph(0xEA60 + p, f"cradle_r_{p:02d}", build_cradle_half(p, 1))

    # 15. Isotope / Radiation Trefoil (1-cell wide)
    for p in range(16):
        add_glyph(0xEA70 + p, f"isotope_{p:02d}", build_isotope_glyph(p))

    # --- Vol.2 Bars (0xEA80..0xEBB3) ---
    for p in range(16):
        add_glyph(0xEA80 + p, f"eye_{p:02d}", build_eye_glyph(p))
    add_glyph(0xEA90, "eye_empty", build_eye_empty())

    for p in range(16):
        add_glyph(0xEAA0 + p, f"fiber_{p:02d}", build_fiber_glyph(p))
    add_glyph(0xEAB0, "fiber_empty", build_fiber_empty())

    for p in range(16):
        add_glyph(0xEAC0 + p, f"tape_{p:02d}", build_tape_glyph(p))
    add_glyph(0xEAD0, "tape_empty", build_tape_empty())

    for p in range(16):
        add_glyph(0xEAE0 + p, f"polymer_on_{p:02d}", build_polymer_glyph(p, True))
        add_glyph(0xEAF0 + p, f"polymer_off_{p:02d}", build_polymer_glyph(p, False))

    for p in range(16):
        add_glyph(0xEB00 + p, f"axon_on_{p:02d}", build_axon_glyph(p, True))
        add_glyph(0xEB10 + p, f"axon_off_{p:02d}", build_axon_glyph(p, False))

    for tier, tag in enumerate(("low", "mid", "high")):
        for p in range(8):
            add_glyph(0xEB20 + tier * 8 + p, f"chirp_{tag}_{p:02d}", build_chirp_glyph(tier, p))
    add_glyph(0xEB38, "chirp_empty", build_chirp_empty())

    for p in range(16):
        add_glyph(0xEB40 + p, f"vortex_{p:02d}", build_vortex_glyph(p))
    add_glyph(0xEB50, "vortex_empty", build_vortex_empty())

    for p in range(16):
        add_glyph(0xEB60 + p, f"gear_{p:02d}", build_gear_glyph(p, True))
    add_glyph(0xEB70, "gear_empty", build_gear_glyph(0, False))

    for p in range(16):
        add_glyph(0xEB80 + p, f"feynman_{p:02d}", build_feynman_glyph(p))
    add_glyph(0xEB90, "feynman_tip", build_feynman_tip())
    add_glyph(0xEB91, "feynman_empty", build_feynman_empty())

    for p in range(16):
        add_glyph(0xEBA0 + p, f"warp_{p:02d}", build_warp_glyph(p))
    for v in range(4):
        add_glyph(0xEBB0 + v, f"warp_empty_{v}", build_warp_empty(v))

    # --- Vol.2 Badges (0xEBC0..0xEC4F) & TPS Meters (0xEC50..0xEC8F) ---
    for p in range(16):
        add_glyph(0xEBC0 + p, f"helix_{p:02d}", build_helix_badge(p))
        add_glyph(0xEBD0 + p, f"prism_l_{p:02d}", build_prism_half(p, 0))
        add_glyph(0xEBE0 + p, f"prism_r_{p:02d}", build_prism_half(p, 1))
        add_glyph(0xEBF0 + p, f"pulsar_l_{p:02d}", build_pulsar_half(p, 0))
        add_glyph(0xEC00 + p, f"pulsar_r_{p:02d}", build_pulsar_half(p, 1))
        add_glyph(0xEC10 + p, f"pendulum_l_{p:02d}", build_pendulum_half(p, 0))
        add_glyph(0xEC20 + p, f"pendulum_r_{p:02d}", build_pendulum_half(p, 1))
        add_glyph(0xEC30 + p, f"magnet_{p:02d}", build_magnet_badge(p))
        add_glyph(0xEC40 + p, f"crystal_{p:02d}", build_crystal_badge(p))
        add_glyph(0xEC50 + p, f"osc_{p:02d}", build_osc_meter(p))
        add_glyph(0xEC60 + p, f"gauge_l_{p:02d}", build_gauge_half(p, 0))
        add_glyph(0xEC70 + p, f"gauge_r_{p:02d}", build_gauge_half(p, 1))
        add_glyph(0xEC80 + p, f"binary_{p:02d}", build_binary_meter(p))

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=LINE_GAP)
    fb.setupNameTable({
        "familyName": "ScienceLabBar",
        "styleName": "Regular",
        "uniqueFontIdentifier": "ScienceLabBar-Regular-2.0",
        "fullName": "ScienceLabBar Regular",
        "version": "Version 2.000",
        "psName": "ScienceLabBar-Regular",
    })
    fb.setupOS2(
        sTypoAscender=ASCENT,
        sTypoDescender=DESCENT,
        sTypoLineGap=LINE_GAP,
        usWinAscent=1884,
        usWinDescent=514,
        sxHeight=1004,
        sCapHeight=1307,
        fsSelection=0x0040,
    )
    fb.setupPost(isFixedPitch=1)
    fb.setupHead(unitsPerEm=UPM)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    fb.save(out_path)
    print(f"Built {out_path} ({os.path.getsize(out_path)} bytes, {len(glyph_order)} glyphs)")


if __name__ == "__main__":
    out_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ScienceLabBar.ttf")
    build_font(out_file)
