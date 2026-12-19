import math
import os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 2048
ADV_W = 1126  # Exact Consolas monospace advance width
ASCENT = 1521
DESCENT = -527
LINE_GAP = 350

COLS = 10
ROWS = 11
PX = ADV_W / COLS  # 112.6 exact 1:1 square pixel size!
Y_BASE = 665.0 - (ROWS * PX) / 2.0  # 45.7 .. 1284.3 (centered right on Consolas cap height)
CELL_DTHETA = math.pi / 2.0


def add_rect_cw(pen, x0, y0, x1, y1):
    pen.moveTo((round(x0), round(y0)))
    pen.lineTo((round(x0), round(y1)))
    pen.lineTo((round(x1), round(y1)))
    pen.lineTo((round(x1), round(y0)))
    pen.closePath()


def grid_to_glyph(grid, col_start=0, col_count=COLS):
    """Convert 2D boolean grid [ROWS][W] (row 0 = top) to crisp square-pixel TTF glyph."""
    pen = TTGlyphPen(None)
    for r in range(ROWS):
        y_top = Y_BASE + (ROWS - r) * PX
        y_bot = y_top - PX
        c = 0
        while c < col_count:
            if grid[r][col_start + c]:
                c0 = c
                while c < col_count and grid[r][col_start + c]:
                    c += 1
                add_rect_cw(pen, c0 * PX, y_bot, c * PX, y_top)
            else:
                c += 1
    return pen.glyph()


def empty_grid(w=COLS, h=ROWS):
    return [[False] * w for _ in range(h)]


def set_px(g, x, y, val=True):
    h = len(g)
    w = len(g[0])
    ix, iy = round(x), round(y)
    if 0 <= ix < w and 0 <= iy < h:
        g[iy][ix] = val


def draw_line_px(g, x0, y0, x1, y1, val=True):
    """Crisp Bresenham pixel line."""
    ix0, iy0, ix1, iy1 = round(x0), round(y0), round(x1), round(y1)
    dx = abs(ix1 - ix0)
    dy = abs(iy1 - iy0)
    sx = 1 if ix0 < ix1 else -1
    sy = 1 if iy0 < iy1 else -1
    err = dx - dy
    while True:
        set_px(g, ix0, iy0, val)
        if ix0 == ix1 and iy0 == iy1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            ix0 += sx
        if e2 < dx:
            err += dx
            iy0 += sy


def draw_disk_px(g, cx, cy, r, val=True):
    h = len(g)
    w = len(g[0])
    for y in range(h):
        for x in range(w):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                g[y][x] = val


# =========================================================================
# 1. PIXEL DNA DOUBLE HELIX (0xE900..0xE90F lit, 0xE920..0xE92F ghost)
# =========================================================================
def build_pixel_dna(phase_idx, with_rungs=True):
    g = empty_grid()
    theta0 = (phase_idx / 16.0) * (2.0 * math.pi)
    mid = (ROWS - 1) / 2.0  # 5.0
    amp = 4.1  # sweeps rows 1..9

    # Draw base-pair rungs first (3 per half-twist)
    if with_rungs:
        theta1 = theta0 + CELL_DTHETA
        for k in range(math.floor(theta0 / math.pi) - 1, math.ceil(theta1 / math.pi) + 2):
            for frac in (0.28, 0.50, 0.72):
                tr = (k + frac) * math.pi
                cx = ((tr - theta0) / CELL_DTHETA) * COLS
                ix = round(cx)
                if 0 <= ix < COLS:
                    ya = round(mid - amp * math.sin(tr))
                    yb = round(mid + amp * math.sin(tr))
                    lo, hi = min(ya, yb), max(ya, yb)
                    if hi - lo >= 3:
                        for ry in range(lo + 1, hi):
                            set_px(g, ix, ry, True)

    # Draw back strand then front strand with 1px crossover break
    for c in range(COLS):
        th = theta0 + ((c + 0.5) / COLS) * CELL_DTHETA
        s = math.sin(th)
        cs = math.cos(th)
        ya = round(mid - amp * s)
        yb = round(mid + amp * s)
        # Back strand skips right at crossing so front strand visually passes OVER
        if abs(s) >= 0.25:
            set_px(g, c, ya, True)
            set_px(g, c, yb, True)
        else:
            # Front strand only at crossing
            front_y = ya if cs >= 0 else yb
            set_px(g, c, front_y, True)
        # Slight 2px thickness on front strand at peak for lit DNA
        if with_rungs and abs(cs) > 0.45:
            if cs > 0:
                set_px(g, c, ya + (1 if ya < mid else -1), True)
            else:
                set_px(g, c, yb + (1 if yb < mid else -1), True)
    return grid_to_glyph(g)


# =========================================================================
# 2. PIXEL ECG MONITOR (0xE940..0xE94F) + FLATLINE (0xE950)
# =========================================================================
def ecg_row(u):
    u = u % 1.0
    base = 6.5
    if 0.14 <= u <= 0.26:
        t = (u - 0.14) / 0.12
        return base - 1.5 * math.sin(math.pi * t)
    if 0.33 <= u < 0.38:
        t = (u - 0.33) / 0.05
        return base + 1.5 * t
    if 0.38 <= u < 0.43:
        t = (u - 0.38) / 0.05
        return (base + 1.5) - 7.3 * t
    if 0.43 <= u < 0.49:
        t = (u - 0.43) / 0.06
        return (base - 5.8) + 8.6 * t
    if 0.49 <= u < 0.54:
        t = (u - 0.49) / 0.05
        return (base + 2.8) - 2.8 * t
    if 0.62 <= u <= 0.80:
        t = (u - 0.62) / 0.18
        return base - 2.1 * math.sin(math.pi * t)
    return base


def build_pixel_ecg(phase_idx):
    g = empty_grid()
    u0 = phase_idx / 16.0
    prev_y = round(ecg_row(u0 - 0.25 / COLS))
    for c in range(COLS):
        y = round(ecg_row(u0 + ((c + 0.5) / COLS) * 0.25))
        lo, hi = min(prev_y, y), max(prev_y, y)
        for ry in range(lo, hi + 1):
            set_px(g, c, ry, True)
        prev_y = y
    return grid_to_glyph(g)


def build_pixel_ecg_flat():
    g = empty_grid()
    for c in (1, 2, 3, 6, 7, 8):
        set_px(g, c, 6, True)
    return grid_to_glyph(g)


# =========================================================================
# 3. PIXEL QUANTUM WAVEPACKET (0xE960..0xE96F) + COLLAPSED (0xE970)
# =========================================================================
def build_pixel_quantum(phase_idx):
    g = empty_grid()
    theta0 = (phase_idx / 16.0) * (2.0 * math.pi)
    mid = 5.0
    amp = 4.4
    prev_y = None
    for c in range(COLS):
        th = theta0 + ((c + 0.5) / COLS) * CELL_DTHETA
        env = abs(math.sin(th))
        y_car = round(mid - amp * math.sin(th) * math.cos(3.5 * th))
        if prev_y is not None:
            for ry in range(min(prev_y, y_car), max(prev_y, y_car) + 1):
                set_px(g, c, ry, True)
        else:
            set_px(g, c, y_car, True)
        prev_y = y_car
        # Dotted pixel envelope on alternating columns
        if c % 2 == 0 and env > 0.22:
            set_px(g, c, round(mid - amp * env), True)
            set_px(g, c, round(mid + amp * env), True)
    return grid_to_glyph(g)


def build_pixel_quantum_flat():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 5, True)
    set_px(g, 4, 4, True)
    set_px(g, 5, 4, True)
    set_px(g, 4, 6, True)
    set_px(g, 5, 6, True)
    return grid_to_glyph(g)


# =========================================================================
# 4. PIXEL SOLENOID PARTICLE ACCELERATOR (0xE980..0xE98F lit, 0xE990..0xE99F dim)
# =========================================================================
def build_pixel_solenoid(phase_idx, powered=True):
    g = empty_grid()
    shift = (phase_idx / 16.0) * COLS
    cy = 5.0
    rx = 2.4
    ry = 4.2

    for k in range(-1, 3):
        cx = k * COLS + shift
        for i in range(44):
            t = 2.0 * math.pi * i / 44
            lx = rx * math.cos(t)
            ly = ry * math.sin(t)
            px = cx + lx * 0.96 - ly * 0.24
            py = cy + lx * 0.24 + ly * 0.96
            # Punch gap behind beam on back half of loop
            if powered and math.cos(t) < 0 and abs(py - cy) < 1.6:
                continue
            set_px(g, px, py, True)

    if powered:
        for c in range(COLS):
            set_px(g, c, 5, True)
        pulse_x = ((phase_idx * 2) / 16.0) * COLS
        for off in (-COLS, 0.0, COLS):
            draw_disk_px(g, pulse_x + off, 5.0, 1.35, True)

    return grid_to_glyph(g)


# =========================================================================
# 5. PIXEL LAB VERNIER SCALE (0xE9A0..0xE9A3)
# =========================================================================
def build_pixel_vernier(kind):
    g = empty_grid()
    # Bottom rail at row 9
    for c in range(COLS):
        set_px(g, c, 9, True)
    if kind == "minor":
        for c in (1, 3, 5, 7, 9):
            h = 4 if c == 5 else 2
            for r in range(9 - h, 9):
                set_px(g, c, r, True)
    elif kind == "major":
        for c in (1, 3, 5, 7, 9):
            h = 7 if c == 1 else (4 if c == 5 else 2)
            for r in range(9 - h, 9):
                set_px(g, c, r, True)
            if c == 1:
                for r in range(9 - h, 9):
                    set_px(g, c + 1, r, True)
    elif kind == "needle":
        # Crisp pixel arrow/diamond pointer
        for r in range(3, 9):
            set_px(g, 4, r, True)
            set_px(g, 5, r, True)
        for c in (3, 4, 5, 6):
            set_px(g, c, 3, True)
        for c in (4, 5):
            set_px(g, c, 2, True)
        set_px(g, 4, 1, True)
        set_px(g, 5, 1, True)
    else:  # empty
        for c in (1, 5, 9):
            set_px(g, c, 8, True)
    return grid_to_glyph(g)


# =========================================================================
# 6. PIXEL PCB CIRCUIT BOARD (0xE9A8..0xE9AB lit, 0xE9AC..0xE9AF dim)
# =========================================================================
def build_pixel_pcb(variant, powered=True):
    g = empty_grid()
    v = variant % 4
    hi, mid, lo = 2, 5, 8
    if v == 0:
        draw_line_px(g, 0, hi, 9, hi)
        draw_line_px(g, 0, lo, 3, lo)
        draw_line_px(g, 3, lo, 6, mid)
        draw_line_px(g, 6, mid, 9, mid)
        if powered:
            # 3x3 hollow square pixel solder pad!
            for r in range(hi - 1, hi + 2):
                for c in range(4, 7):
                    set_px(g, c, r, True)
            set_px(g, 5, hi, False)
    elif v == 1:
        draw_line_px(g, 0, hi, 3, hi)
        draw_line_px(g, 3, hi, 6, mid)
        draw_line_px(g, 6, mid, 9, mid)
        draw_line_px(g, 0, mid, 3, mid)
        draw_line_px(g, 3, mid, 6, lo)
        draw_line_px(g, 6, lo, 9, lo)
        if powered:
            draw_disk_px(g, 8, lo, 1.1, True)
    elif v == 2:
        draw_line_px(g, 0, mid, 3, mid)
        draw_line_px(g, 3, mid, 6, hi)
        draw_line_px(g, 6, hi, 9, hi)
        draw_line_px(g, 0, lo, 9, lo)
        if powered:
            for r in range(lo - 1, lo + 2):
                for c in range(2, 5):
                    set_px(g, c, r, True)
            set_px(g, 3, lo, False)
    else:
        draw_line_px(g, 0, hi, 9, hi)
        draw_line_px(g, 0, lo, 9, lo)
        draw_line_px(g, 2, hi, 5, mid)
        draw_line_px(g, 5, mid, 8, lo)
        if powered:
            draw_disk_px(g, 5, mid, 1.15, True)
    return grid_to_glyph(g)


# =========================================================================
# 7. PIXEL RUTHERFORD ATOM (2-cell 20x11: Left 0xE9B0+f, Right 0xE9C0+f)
# =========================================================================
def build_pixel_atom(phase_idx):
    W2 = COLS * 2  # 20
    g = empty_grid(W2, ROWS)
    cx, cy = 9.5, 5.0
    # 3 classic tilted pixel orbits
    rx, ry = 8.4, 3.0
    angles = (0.0, math.pi / 3.0, -math.pi / 3.0)
    offsets = (0.0, 2.0 * math.pi / 3.0, 4.0 * math.pi / 3.0)
    phi = (phase_idx / 16.0) * (2.0 * math.pi)

    for ang, off in zip(angles, offsets):
        ca, sa = math.cos(ang), math.sin(ang)
        for i in range(64):
            t = 2.0 * math.pi * i / 64
            lx, ly = rx * math.cos(t), ry * math.sin(t)
            set_px(g, cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, True)
        # Orbiting 2x2 chunky pixel electron!
        et = phi + off
        lx, ly = rx * math.cos(et), ry * math.sin(et)
        ex = cx + lx * ca - ly * sa
        ey = cy + lx * sa + ly * ca
        draw_disk_px(g, ex, ey, 1.15, True)

    # Central solid pixel nucleus
    draw_disk_px(g, cx, cy, 1.45, True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


# =========================================================================
# 8. PIXEL BLACK HOLE / ACCRETION RING (2-cell 20x11: 0xE9D0+f, 0xE9E0+f)
# =========================================================================
def build_pixel_planet(phase_idx):
    W2 = COLS * 2
    g = empty_grid(W2, ROWS)
    cx, cy = 9.5, 5.0
    ang = -0.32
    ca, sa = math.cos(ang), math.sin(ang)
    rx, ry = 8.8, 2.5
    core_r = 3.4

    # Back ring (clipped behind core)
    for i in range(64):
        t = 2.0 * math.pi * i / 64
        if math.sin(t) > 0:
            continue
        lx, ly = rx * math.cos(t), ry * math.sin(t)
        px, py = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
        if math.hypot(px - cx, py - cy) >= core_r + 0.8:
            set_px(g, px, py, True)

    # Event horizon hollow pixel ring + singularity dot
    for i in range(48):
        t = 2.0 * math.pi * i / 48
        set_px(g, cx + core_r * math.cos(t), cy + core_r * math.sin(t), True)
    draw_disk_px(g, cx, cy, 1.0, True)

    # Front ring
    for i in range(64):
        t = 2.0 * math.pi * i / 64
        if math.sin(t) < 0:
            continue
        lx, ly = rx * math.cos(t), ry * math.sin(t)
        set_px(g, cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, True)

    # Orbiting pixel photon knot
    et = (phase_idx / 16.0) * (2.0 * math.pi)
    lx, ly = rx * math.cos(et), ry * math.sin(et)
    ex, ey = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
    if math.sin(et) >= 0 or math.hypot(ex - cx, ey - cy) >= core_r + 0.4:
        draw_disk_px(g, ex, ey, 1.15, True)

    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


# =========================================================================
# 9. PIXEL BENZENE RING (1-cell 10x11: 0xE9F0..0xE9F7)
# =========================================================================
def build_pixel_benzene(phase_idx):
    g = empty_grid()
    cx, cy = 4.5, 5.0
    r_out = 4.3
    rot = (phase_idx / 8.0) * (math.pi / 3.0)
    verts = [(cx + r_out * math.cos(rot + i * math.pi / 3.0), cy + r_out * math.sin(rot + i * math.pi / 3.0)) for i in range(6)]
    for i in range(6):
        draw_line_px(g, verts[i][0], verts[i][1], verts[(i + 1) % 6][0], verts[(i + 1) % 6][1])
    r_in = 2.5
    for i in (0, 2, 4):
        a0 = rot + i * math.pi / 3.0 + 0.2
        a1 = rot + (i + 1) * math.pi / 3.0 - 0.2
        draw_line_px(g, cx + r_in * math.cos(a0), cy + r_in * math.sin(a0), cx + r_in * math.cos(a1), cy + r_in * math.sin(a1))
    return grid_to_glyph(g)


# =========================================================================
# 10. PIXEL CENTRIFUGE GYRO (1-cell 10x11: 0xEA00..0xEA0F)
# =========================================================================
def build_pixel_gyro(phase_idx):
    g = empty_grid()
    cx, cy = 4.5, 5.0
    for i in range(36):
        t = 2.0 * math.pi * i / 36
        set_px(g, cx + 4.3 * math.cos(t), cy + 4.3 * math.sin(t), True)
    draw_disk_px(g, cx, cy, 1.1, True)
    base_ang = (phase_idx / 16.0) * (2.0 * math.pi)
    for b in range(3):
        a = base_ang + b * (2.0 * math.pi / 3.0)
        draw_line_px(g, cx, cy, cx + 3.4 * math.cos(a), cy + 3.4 * math.sin(a))
    return grid_to_glyph(g)


# =========================================================================
# 11. PIXEL FFT SPECTRUM (1-cell 10x11: 0xEA10..0xEA1F, segmented pixel LEDs!)
# =========================================================================
def build_pixel_fft(level_idx):
    g = empty_grid()
    pairs = [
        (1, 1), (2, 1), (1, 3), (3, 2),
        (2, 4), (4, 3), (3, 5), (5, 4),
        (4, 6), (6, 5), (5, 7), (7, 6),
        (6, 8), (8, 6), (7, 8), (8, 8),
    ]
    hl, hr = pairs[level_idx % 16]
    # Left col: cols 1..3; Right col: cols 6..8; segmented with 1px horizontal dark gap every 2 rows!
    for col_range, h_val in (((1, 2, 3), hl), ((6, 7, 8), hr)):
        for lv in range(h_val):
            ry = 9 - lv
            if lv % 2 == 1 and lv < h_val - 1:
                continue  # chunky retro LED bar segmentation!
            for cx in col_range:
                set_px(g, cx, ry, True)
        # Floating pixel peak cap
        cap_y = max(0, 9 - h_val - 1)
        if h_val < 8:
            for cx in col_range:
                set_px(g, cx, cap_y, True)
    return grid_to_glyph(g)


# =========================================================================
# 12. PIXEL LAB RADAR (2-cell 20x11: 0xEA20+f, 0xEA30+f)
# =========================================================================
def build_pixel_radar(phase_idx):
    W2 = COLS * 2
    g = empty_grid(W2, ROWS)
    cx, cy = 9.5, 5.0
    for r in (4.8, 2.5):
        for i in range(48):
            t = 2.0 * math.pi * i / 48
            set_px(g, cx + r * math.cos(t), cy + r * math.sin(t), True)
    # Crosshair
    for c in range(5, 15):
        if c % 2 == 0:
            set_px(g, c, 5, True)
    for ry in range(1, 10):
        if ry % 2 == 0:
            set_px(g, 9, ry, True)
    ang = (phase_idx / 16.0) * (2.0 * math.pi)
    draw_line_px(g, cx, cy, cx + 4.4 * math.cos(ang), cy + 4.4 * math.sin(ang))
    # Target pixel blip
    draw_disk_px(g, cx + 3.0, cy - 2.0, 0.9, True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


# =========================================================================
# 13. PIXEL NEWTON'S CRADLE (2-cell 20x11: 0xEA50+f, 0xEA60+f)
# =========================================================================
def build_pixel_cradle(phase_idx):
    W2 = COLS * 2
    g = empty_grid(W2, ROWS)
    # Top rail at row 1
    for c in range(3, 17):
        set_px(g, c, 1, True)
    anchors = (5.5, 8.2, 10.8, 13.5)
    s = math.sin((phase_idx / 16.0) * (2.0 * math.pi))
    angs = (min(0.0, s) * 0.62, 0.0, 0.0, max(0.0, s) * 0.62)
    slen = 6.8
    for ax, ang in zip(anchors, angs):
        bx = ax + slen * math.sin(ang)
        by = 1.0 + slen * math.cos(ang)
        draw_line_px(g, ax, 1, bx, by)
        draw_disk_px(g, bx, by, 1.15, True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


# =========================================================================
# 14. PIXEL ISOTOPE RADIATION TREFOIL (1-cell 10x11: 0xEA70..0xEA7F)
# =========================================================================
def build_pixel_isotope(phase_idx):
    g = empty_grid()
    cx, cy = 4.5, 5.0
    rot = (phase_idx / 16.0) * (2.0 * math.pi)
    for y in range(ROWS):
        for x in range(COLS):
            dx, dy = x - cx, y - cy
            dist = math.hypot(dx, dy)
            if dist <= 1.15:
                g[y][x] = True
            elif 2.0 <= dist <= 4.6:
                a = (math.atan2(dy, dx) - rot) % (2.0 * math.pi)
                sector = a % (2.0 * math.pi / 3.0)
                if sector < math.pi / 3.0:
                    g[y][x] = True
    return grid_to_glyph(g)


# =========================================================================
# Vol.2 Pixel Bars (0xEA80..0xEBB3)
# =========================================================================
def build_px_eye(phase_idx):
    g = empty_grid()
    period = 2.0 * COLS
    shift = (phase_idx / 16.0) * period
    for c in range(COLS):
        u = ((c + 0.5 + shift) % period) / period
        v = math.tanh(2.2 * math.sin(2.0 * math.pi * u)) / math.tanh(2.2)
        set_px(g, c, round(5.0 - 3.5 * v), True)
        set_px(g, c, round(5.0 + 3.5 * v), True)
        if abs(v) > 0.88:
            set_px(g, c, 5, True)
        if c % 2 == 0:
            set_px(g, c, 0, True)
            set_px(g, c, 10, True)
    return grid_to_glyph(g)


def build_px_eye_empty():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 8, True)
    set_px(g, 5, 7, True)
    return grid_to_glyph(g)


def build_px_fiber(phase_idx):
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 0, True)
        set_px(g, c, 10, True)
    period = 2.0 * COLS
    shift = (phase_idx / 16.0) * period
    for c in range(COLS):
        u = ((c + 0.5 + shift) % period) / period
        tri = 4.0 * u - 1.0 if u < 0.5 else 3.0 - 4.0 * u
        y = round(5.0 - 3.6 * tri)
        set_px(g, c, y, True)
        if abs(tri) > 0.85:
            set_px(g, c, max(1, min(9, y + (1 if y <= 2 else -1))), True)
    return grid_to_glyph(g)


def build_px_fiber_empty():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 0, True)
        set_px(g, c, 10, True)
    for c in (2, 3, 6, 7):
        set_px(g, c, 5, True)
    return grid_to_glyph(g)


TAPE_TOP_PX = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1]
TAPE_BOT_PX = [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0]


def build_px_tape(phase_idx):
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 0, True)
        set_px(g, c, 10, True)
    period = 4.0 * COLS
    shift = (phase_idx / 16.0) * period
    col_step = period / 16.0
    for k in range(-2, 20):
        ix = round(k * col_step - shift)
        if -2 <= ix <= COLS + 1:
            bi = k % 16
            set_px(g, ix, 5, True)
            if TAPE_TOP_PX[bi]:
                for ox in (0, 1):
                    set_px(g, ix + ox, 2, True)
                    set_px(g, ix + ox, 3, True)
            if TAPE_BOT_PX[bi]:
                for ox in (0, 1):
                    set_px(g, ix + ox, 7, True)
                    set_px(g, ix + ox, 8, True)
    return grid_to_glyph(g)


def build_px_tape_empty():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 0, True)
        set_px(g, c, 10, True)
    set_px(g, 2, 5, True)
    set_px(g, 7, 5, True)
    return grid_to_glyph(g)


def build_px_polymer(phase_idx, lit=True):
    W_ALL = 4 * COLS
    big = empty_grid(W_ALL, ROWS)
    hex_v = [(14, 5), (12, 1), (8, 1), (6, 5), (8, 9), (12, 9)]
    for i in range(6):
        draw_line_px(big, hex_v[i][0], hex_v[i][1], hex_v[(i + 1) % 6][0], hex_v[(i + 1) % 6][1], True)
    if lit:
        for px, py in ((10, 5), (9, 3), (11, 3), (9, 7), (11, 7)):
            set_px(big, px, py, True)
    z_pts = [(14, 5), (20, 2), (27, 8), (34, 2), (40, 5), (46, 5)]
    for i in range(len(z_pts) - 1):
        ax, ay = z_pts[i]
        bx, by = z_pts[i + 1]
        steps = max(abs(bx - ax), abs(by - ay), 1)
        for s in range(steps + 1):
            set_px(big, round(ax + (bx - ax) * (s / steps)) % W_ALL, round(ay + (by - ay) * (s / steps)), True)
    if lit:
        for px, py in ((22, 6), (23, 7), (24, 8), (30, 4), (31, 3), (32, 2)):
            set_px(big, px, py, True)
    shift = round((phase_idx / 16.0) * W_ALL)
    g = empty_grid()
    for r in range(ROWS):
        for c in range(COLS):
            g[r][c] = big[r][(c + shift) % W_ALL]
    return grid_to_glyph(g)


def build_px_axon(phase_idx, lit=True):
    W_ALL = 2 * COLS
    big = empty_grid(W_ALL, ROWS)
    for x in range(W_ALL):
        set_px(big, x, 5, True)
    for x in range(4, 16):
        set_px(big, x, 2, True)
        set_px(big, x, 8, True)
    for y in range(3, 8):
        set_px(big, 3, y, True)
        set_px(big, 16, y, True)
    if lit:
        set_px(big, 9, 3, True)
        set_px(big, 10, 3, True)
        for dy in range(-4, 5):
            set_px(big, 0, 5 + dy, True)
        for dy in range(-2, 3):
            set_px(big, 1, 5 + dy, True)
            set_px(big, W_ALL - 1, 5 + dy, True)
    shift = round((phase_idx / 16.0) * W_ALL)
    g = empty_grid()
    for r in range(ROWS):
        for c in range(COLS):
            g[r][c] = big[r][(c + shift) % W_ALL]
    return grid_to_glyph(g)


def build_px_chirp(tier, phase8):
    g = empty_grid()
    cycles = (0.25, 0.50, 1.00)[tier]
    amp = (2.2, 3.4, 4.5)[tier]
    theta0 = (phase8 / 8.0) * (2.0 * math.pi)
    dtheta = cycles * (2.0 * math.pi)
    prev_y = None
    for c in range(COLS):
        y = round(5.0 - amp * math.sin(theta0 + ((c + 0.5) / COLS) * dtheta))
        if prev_y is not None:
            for ry in range(min(prev_y, y), max(prev_y, y) + 1):
                set_px(g, c, ry, True)
        else:
            set_px(g, c, y, True)
        prev_y = y
    if tier == 2:
        set_px(g, 2, 0, True)
        set_px(g, 7, 10, True)
    return grid_to_glyph(g)


def build_px_chirp_empty():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 5, True)
    set_px(g, 5, 4, True)
    set_px(g, 5, 6, True)
    return grid_to_glyph(g)


def build_px_vortex(phase_idx):
    W_ALL = 2 * COLS
    big = empty_grid(W_ALL, ROWS)
    for x in range(W_ALL):
        set_px(big, x, round(5.0 - 1.2 * math.sin(2.0 * math.pi * (x / W_ALL))), True)
    upper_curl = [(3, 3), (3, 2), (4, 1), (5, 1), (6, 1), (7, 2), (7, 3), (6, 4), (5, 4), (5, 2)]
    lower_curl = [(13, 7), (13, 8), (14, 9), (15, 9), (16, 9), (17, 8), (17, 7), (16, 6), (15, 6), (15, 8)]
    for px, py in upper_curl + lower_curl:
        set_px(big, px % W_ALL, py, True)
    shift = round((phase_idx / 16.0) * W_ALL)
    g = empty_grid()
    for r in range(ROWS):
        for c in range(COLS):
            g[r][c] = big[r][(c + shift) % W_ALL]
    return grid_to_glyph(g)


def build_px_vortex_empty():
    g = empty_grid()
    for c in range(COLS):
        set_px(g, c, 2, True)
        set_px(g, c, 5, True)
        set_px(g, c, 8, True)
    return grid_to_glyph(g)


def build_px_gear(phase_idx, lit=True):
    g = empty_grid()
    cx, cy = 4.5, 5.0
    phi = (phase_idx / 16.0) * ((2.0 * math.pi) / 8.0)
    for y in range(ROWS):
        for x in range(COLS):
            dx, dy = x - cx, cy - y
            r = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            r_out = 3.55 + (1.35 if (0.5 + 0.5 * math.cos(8.0 * (ang - phi))) > 0.55 else 0.0)
            if lit:
                spoke = abs(math.cos(2.0 * (ang - phi))) > 0.86
                if (2.4 <= r <= r_out) or (1.1 <= r < 2.4 and spoke):
                    g[y][x] = True
            elif 2.9 <= r <= r_out:
                g[y][x] = True
    return grid_to_glyph(g)


def build_px_feynman(phase_idx):
    W_ALL = 4 * COLS
    big = empty_grid(W_ALL, ROWS)
    for x in range(W_ALL):
        set_px(big, x, 1, True)
        set_px(big, x, 9, True)
    for (ax, ay, bx, by) in ((5, 9, 15, 1), (25, 1, 35, 9)):
        for i in range(27):
            t = i / 26.0
            wiggle = 1.25 * math.sin(6.0 * math.pi * t)
            set_px(big, round(ax + (bx - ax) * t + wiggle) % W_ALL, round(ay + (by - ay) * t + wiggle * 0.45), True)
        for vx, vy in ((ax, ay), (bx, by)):
            for ox in (0, 1):
                for oy in (0, -1 if vy > 5 else 1):
                    set_px(big, (vx + ox) % W_ALL, vy + oy, True)
    for ax, ay in ((20, 1), (0, 9)):
        set_px(big, (ax - 1) % W_ALL, max(0, ay - 1), True)
        set_px(big, (ax - 1) % W_ALL, min(ROWS - 1, ay + 1), True)
    shift = round((phase_idx / 16.0) * W_ALL)
    g = empty_grid()
    for r in range(ROWS):
        for c in range(COLS):
            g[r][c] = big[r][(c + shift) % W_ALL]
    return grid_to_glyph(g)


def build_px_feynman_tip():
    g = empty_grid()
    draw_line_px(g, 0, 1, 4, 5, True)
    draw_line_px(g, 0, 9, 4, 5, True)
    for dx, dy in ((0,0),(-1,0),(1,0),(0,-1),(0,1),(-2,-2),(2,-2),(-2,2),(2,2),(0,-3),(0,3),(3,0)):
        set_px(g, 5 + dx, 5 + dy, True)
    return grid_to_glyph(g)


def build_px_feynman_empty():
    g = empty_grid()
    for c in (1, 2, 3, 6, 7, 8):
        set_px(g, c, 3, True)
        set_px(g, c, 7, True)
    return grid_to_glyph(g)


PX_STARS_V2 = [(3,1,4),(14,3,7),(26,1,3),(35,4,5),(9,6,8),(21,8,4),(31,7,6),(38,9,3),(11,5,9),(28,5,5)]


def build_px_warp(phase_idx):
    W_ALL = 4 * COLS
    big = empty_grid(W_ALL, ROWS)
    for x0, row, slen in PX_STARS_V2:
        for k in range(slen):
            set_px(big, (x0 - k) % W_ALL, row, True)
    shift = round((phase_idx / 16.0) * W_ALL)
    g = empty_grid()
    for r in range(ROWS):
        for c in range(COLS):
            g[r][c] = big[r][(c + shift) % W_ALL]
    return grid_to_glyph(g)


def build_px_warp_empty(variant):
    g = empty_grid()
    presets = [[(2,2),(7,7)], [(4,8),(8,3)], [(1,5),(6,1)], [(3,3),(8,8)]]
    for x, y in presets[variant % 4]:
        set_px(g, x, y, True)
    return grid_to_glyph(g)


# =========================================================================
# Vol.2 Pixel Badges (0xEBC0..0xEC4F) & TPS Meters (0xEC50..0xEC8F)
# =========================================================================
def build_px_helix(phase_idx):
    g = empty_grid()
    phi = (phase_idx / 16.0) * (2.0 * math.pi)
    for r in range(ROWS):
        th = phi + (r / (ROWS - 1)) * (2.0 * math.pi)
        xa = round(4.5 + 3.0 * math.sin(th))
        xb = round(4.5 - 3.0 * math.sin(th))
        set_px(g, xa, r, True)
        set_px(g, xb, r, True)
        if r % 2 == 1 and abs(xa - xb) >= 3:
            for c in range(min(xa, xb) + 1, max(xa, xb)):
                set_px(g, c, r, True)
    return grid_to_glyph(g)


def build_px_prism(phase_idx):
    g = empty_grid(2 * COLS, ROWS)
    # Triangle prism centered around x=9
    draw_line_px(g, 9, 1, 5, 9, True)
    draw_line_px(g, 9, 1, 13, 9, True)
    draw_line_px(g, 5, 9, 13, 9, True)
    # Incoming beam
    draw_line_px(g, 0, 6, 7, 5, True)
    # 3 refracted rays with moving photon dot
    rays = [(11, 4, 19, 1), (12, 5, 19, 5), (12, 6, 19, 9)]
    p = phase_idx / 16.0
    for idx, (x0, y0, x1, y1) in enumerate(rays):
        draw_line_px(g, x0, y0, x1, y1, True)
        f = (p + idx * 0.33) % 1.0
        bx, by = round(x0 + (x1 - x0) * f), round(y0 + (y1 - y0) * f)
        set_px(g, bx, max(0, by - 1), True)
        set_px(g, bx, min(ROWS - 1, by + 1), True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


def build_px_pulsar(phase_idx):
    g = empty_grid(2 * COLS, ROWS)
    cx, cy = 9.5, 5.0
    ang = (phase_idx / 16.0) * (2.0 * math.pi)
    draw_disk_px(g, cx, cy, 1.8, True)
    for sgn in (+1.0, -1.0):
        a = ang if sgn > 0 else ang + math.pi
        draw_line_px(g, cx, cy, cx + 8.5 * math.cos(a), cy - 4.8 * math.sin(a), True)
        draw_line_px(g, cx + 3.0 * math.cos(a + 0.18), cy - 2.0 * math.sin(a + 0.18),
                     cx + 8.0 * math.cos(a + 0.14), cy - 4.5 * math.sin(a + 0.14), True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


def build_px_pendulum(phase_idx):
    g = empty_grid(2 * COLS, ROWS)
    px, py = 9.5, 0.5
    for c in range(6, 14):
        set_px(g, c, 0, True)
    t = (phase_idx / 16.0) * (2.0 * math.pi)
    th1 = 0.85 * math.sin(t)
    th2 = 1.45 * math.sin(t + 0.85) + 0.55 * math.sin(2.0 * t)
    x1, y1 = px + 4.2 * math.sin(th1), py + 4.2 * math.cos(th1)
    x2, y2 = x1 + 4.2 * math.sin(th2), y1 + 4.2 * math.cos(th2)
    draw_line_px(g, px, py, x1, y1, True)
    draw_line_px(g, x1, y1, x2, y2, True)
    draw_disk_px(g, x1, y1, 1.1, True)
    draw_disk_px(g, x2, y2, 1.5, True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


def build_px_magnet(phase_idx):
    g = empty_grid()
    for y in range(3, 8):
        set_px(g, 4, y, True)
        set_px(g, 5, y, True)
    f = (phase_idx % 8) / 7.0
    rx = 1.8 + 2.7 * f
    ry = 2.0 + 2.8 * f
    for j in range(13):
        a = -math.pi * 0.45 + math.pi * 0.90 * (j / 12.0)
        set_px(g, 4.5 + rx * math.cos(a), 5.0 - ry * math.sin(a), True)
        set_px(g, 4.5 - rx * math.cos(a), 5.0 - ry * math.sin(a), True)
    return grid_to_glyph(g)


def build_px_crystal(phase_idx):
    g = empty_grid()
    cx, cy = 4.5, 5.0
    ang = (phase_idx / 16.0) * (math.pi / 2.0)
    top, bot = (cx, 0), (cx, 10)
    eq = [(cx + 4.0 * math.cos(ang + k * math.pi / 2.0), cy + 1.4 * math.sin(ang + k * math.pi / 2.0)) for k in range(4)]
    for k in range(4):
        draw_line_px(g, eq[k][0], eq[k][1], eq[(k + 1) % 4][0], eq[(k + 1) % 4][1], True)
        draw_line_px(g, top[0], top[1], eq[k][0], eq[k][1], True)
        draw_line_px(g, bot[0], bot[1], eq[k][0], eq[k][1], True)
    return grid_to_glyph(g)


def build_px_osc(phase_idx):
    g = empty_grid()
    phi = (phase_idx / 16.0) * (2.0 * math.pi)
    for c in range(COLS):
        t = (c + 0.5) / COLS
        set_px(g, c, round(5.0 - 4.0 * math.sin(phi + t * math.pi)), True)
        if c % 2 == 0:
            set_px(g, c, round(5.0 - 2.3 * math.sin(2.0 * phi - t * math.pi)), True)
    return grid_to_glyph(g)


def build_px_gauge(lvl):
    g = empty_grid(2 * COLS, ROWS)
    cx, cy = 9.5, 8.5
    for i in range(25):
        a = math.radians(175.0 - 170.0 * (i / 24.0))
        set_px(g, cx + 7.5 * math.cos(a), cy - 7.5 * math.sin(a), True)
    na = math.radians(168.0 - 156.0 * (lvl / 15.0))
    draw_line_px(g, cx, cy, cx + 6.2 * math.cos(na), cy - 6.2 * math.sin(na), True)
    draw_disk_px(g, cx, cy, 1.4, True)
    return grid_to_glyph(g, 0, COLS), grid_to_glyph(g, COLS, COLS)


def build_px_binary(phase_idx):
    g = empty_grid()
    for r in range(3):
        for c in range(3):
            h = ((phase_idx * 7 + r * 5 + c * 11 + (phase_idx >> 1) * 3) % 13)
            if h < 6:
                for ox in (0, 1):
                    for oy in (0, 1):
                        set_px(g, 1 + c * 3 + ox, 1 + r * 3 + oy, True)
    return grid_to_glyph(g)


def build_font(out_path):
    glyph_order = [".notdef", "space"]
    cmap = {0x20: "space"}
    glyf = {}
    hmtx = {}

    def add_g(cp, name, g):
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

    for p in range(16):
        add_g(0xE900 + p, f"px_dna_on_{p:02d}", build_pixel_dna(p, True))
        add_g(0xE920 + p, f"px_dna_off_{p:02d}", build_pixel_dna(p, False))
        add_g(0xE940 + p, f"px_ecg_{p:02d}", build_pixel_ecg(p))
        add_g(0xE960 + p, f"px_quantum_{p:02d}", build_pixel_quantum(p))
        add_g(0xE980 + p, f"px_solenoid_on_{p:02d}", build_pixel_solenoid(p, True))
        add_g(0xE990 + p, f"px_solenoid_off_{p:02d}", build_pixel_solenoid(p, False))

        al, ar = build_pixel_atom(p)
        add_g(0xE9B0 + p, f"px_atom_l_{p:02d}", al)
        add_g(0xE9C0 + p, f"px_atom_r_{p:02d}", ar)

        pl, pr = build_pixel_planet(p)
        add_g(0xE9D0 + p, f"px_planet_l_{p:02d}", pl)
        add_g(0xE9E0 + p, f"px_planet_r_{p:02d}", pr)

        add_g(0xEA00 + p, f"px_gyro_{p:02d}", build_pixel_gyro(p))
        add_g(0xEA10 + p, f"px_fft_{p:02d}", build_pixel_fft(p))

        rl, rr = build_pixel_radar(p)
        add_g(0xEA20 + p, f"px_radar_l_{p:02d}", rl)
        add_g(0xEA30 + p, f"px_radar_r_{p:02d}", rr)

        cl, cr = build_pixel_cradle(p)
        add_g(0xEA50 + p, f"px_cradle_l_{p:02d}", cl)
        add_g(0xEA60 + p, f"px_cradle_r_{p:02d}", cr)

        add_g(0xEA70 + p, f"px_isotope_{p:02d}", build_pixel_isotope(p))

    add_g(0xE950, "px_ecg_flat", build_pixel_ecg_flat())
    add_g(0xE970, "px_quantum_flat", build_pixel_quantum_flat())

    for idx, kind in enumerate(("minor", "major", "needle", "empty")):
        add_g(0xE9A0 + idx, f"px_vernier_{kind}", build_pixel_vernier(kind))

    for i in range(4):
        add_g(0xE9A8 + i, f"px_pcb_on_{i}", build_pixel_pcb(i, True))
        add_g(0xE9AC + i, f"px_pcb_off_{i}", build_pixel_pcb(i, False))

    for p in range(8):
        add_g(0xE9F0 + p, f"px_benzene_{p:02d}", build_pixel_benzene(p))

    # --- Vol.2 Pixel Bars (0xEA80..0xEBB3) ---
    for p in range(16):
        add_g(0xEA80 + p, f"px_eye_{p:02d}", build_px_eye(p))
    add_g(0xEA90, "px_eye_empty", build_px_eye_empty())

    for p in range(16):
        add_g(0xEAA0 + p, f"px_fiber_{p:02d}", build_px_fiber(p))
    add_g(0xEAB0, "px_fiber_empty", build_px_fiber_empty())

    for p in range(16):
        add_g(0xEAC0 + p, f"px_tape_{p:02d}", build_px_tape(p))
    add_g(0xEAD0, "px_tape_empty", build_px_tape_empty())

    for p in range(16):
        add_g(0xEAE0 + p, f"px_polymer_on_{p:02d}", build_px_polymer(p, True))
        add_g(0xEAF0 + p, f"px_polymer_off_{p:02d}", build_px_polymer(p, False))

    for p in range(16):
        add_g(0xEB00 + p, f"px_axon_on_{p:02d}", build_px_axon(p, True))
        add_g(0xEB10 + p, f"px_axon_off_{p:02d}", build_px_axon(p, False))

    for tier, tag in enumerate(("low", "mid", "high")):
        for p in range(8):
            add_g(0xEB20 + tier * 8 + p, f"px_chirp_{tag}_{p:02d}", build_px_chirp(tier, p))
    add_g(0xEB38, "px_chirp_empty", build_px_chirp_empty())

    for p in range(16):
        add_g(0xEB40 + p, f"px_vortex_{p:02d}", build_px_vortex(p))
    add_g(0xEB50, "px_vortex_empty", build_px_vortex_empty())

    for p in range(16):
        add_g(0xEB60 + p, f"px_gear_{p:02d}", build_px_gear(p, True))
    add_g(0xEB70, "px_gear_empty", build_px_gear(0, False))

    for p in range(16):
        add_g(0xEB80 + p, f"px_feynman_{p:02d}", build_px_feynman(p))
    add_g(0xEB90, "px_feynman_tip", build_px_feynman_tip())
    add_g(0xEB91, "px_feynman_empty", build_px_feynman_empty())

    for p in range(16):
        add_g(0xEBA0 + p, f"px_warp_{p:02d}", build_px_warp(p))
    for v in range(4):
        add_g(0xEBB0 + v, f"px_warp_empty_{v}", build_px_warp_empty(v))

    # --- Vol.2 Pixel Badges (0xEBC0..0xEC4F) & TPS Meters (0xEC50..0xEC8F) ---
    for p in range(16):
        add_g(0xEBC0 + p, f"px_helix_{p:02d}", build_px_helix(p))
        prl, prr = build_px_prism(p)
        add_g(0xEBD0 + p, f"px_prism_l_{p:02d}", prl)
        add_g(0xEBE0 + p, f"px_prism_r_{p:02d}", prr)
        pul, pur = build_px_pulsar(p)
        add_g(0xEBF0 + p, f"px_pulsar_l_{p:02d}", pul)
        add_g(0xEC00 + p, f"px_pulsar_r_{p:02d}", pur)
        pnl, pnr = build_px_pendulum(p)
        add_g(0xEC10 + p, f"px_pendulum_l_{p:02d}", pnl)
        add_g(0xEC20 + p, f"px_pendulum_r_{p:02d}", pnr)
        add_g(0xEC30 + p, f"px_magnet_{p:02d}", build_px_magnet(p))
        add_g(0xEC40 + p, f"px_crystal_{p:02d}", build_px_crystal(p))
        add_g(0xEC50 + p, f"px_osc_{p:02d}", build_px_osc(p))
        gl, gr = build_px_gauge(p)
        add_g(0xEC60 + p, f"px_gauge_l_{p:02d}", gl)
        add_g(0xEC70 + p, f"px_gauge_r_{p:02d}", gr)
        add_g(0xEC80 + p, f"px_binary_{p:02d}", build_px_binary(p))

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=LINE_GAP)
    fb.setupNameTable({
        "familyName": "SciencePixelBar",
        "styleName": "Regular",
        "uniqueFontIdentifier": "SciencePixelBar-Regular-2.0",
        "fullName": "SciencePixelBar Regular",
        "version": "Version 2.000",
        "psName": "SciencePixelBar-Regular",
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
    out_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "SciencePixelBar.ttf")
    build_font(out_file)
