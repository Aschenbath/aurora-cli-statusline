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

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT, lineGap=LINE_GAP)
    fb.setupNameTable({
        "familyName": "SciencePixelBar",
        "styleName": "Regular",
        "uniqueFontIdentifier": "SciencePixelBar-Regular-1.0",
        "fullName": "SciencePixelBar Regular",
        "version": "Version 1.000",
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
