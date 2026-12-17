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

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=LINE_GAP)
    fb.setupNameTable({
        "familyName": "ScienceLabBar",
        "styleName": "Regular",
        "uniqueFontIdentifier": "ScienceLabBar-Regular-1.0",
        "fullName": "ScienceLabBar Regular",
        "version": "Version 1.000",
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
