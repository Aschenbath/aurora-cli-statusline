"""Build AuroraMono-Regular.ttf and AuroraMono-Bold.ttf:
JetBrains Mono (SIL OFL 1.1) pre-patched with all 1,430 Aurora dual-bank
science glyphs (Vector U+E900..U+EC8F + 8-BIT Pixel U+EC90..U+EF59).

Designed for macOS Terminal.app, Warp, and any terminal whose text engine
(e.g. Apple CoreText) does not auto-fallback to user fonts for Private Use
Area codepoints. Renamed to "AuroraMono" in full compliance with OFL-1.1
Reserved Font Name rules.
"""
import copy
import pathlib
import tempfile
import urllib.request
from fontTools.ttLib import TTFont

FONT_DIR = pathlib.Path(__file__).resolve().parent
SCI_TTF = FONT_DIR / "ScienceLabBar.ttf"
JBM_RAW_BASE = "https://raw.githubusercontent.com/JetBrains/JetBrainsMono/master/fonts/ttf"
OFL_URL = "https://raw.githubusercontent.com/JetBrains/JetBrainsMono/master/OFL.txt"

SCI_ADV = 1126.0
SCI_Y_CENTER = 665.0
JB_ADV = 600.0
JB_Y_CENTER = 365.0
SCALE = JB_ADV / SCI_ADV


def patch_variant(base_ttf: pathlib.Path, out_ttf: pathlib.Path, sci: TTFont, subfamily: str):
    tt = TTFont(str(base_ttf))
    sci_cmap = sci.getBestCmap()
    sci_glyf = sci["glyf"]

    glyf = tt["glyf"]
    hmtx = tt["hmtx"]
    glyph_order = list(tt.getGlyphOrder())
    order_set = set(glyph_order)
    uni_cmaps = [t for t in tt["cmap"].tables if t.isUnicode()]

    # Verify zero overlap in U+E900..U+EF59
    existing = tt.getBestCmap()
    overlap = [cp for cp in existing if 0xE900 <= cp <= 0xEF59]
    assert not overlap, f"Unexpected overlap: {overlap[:5]}"

    added = 0
    for cp in sorted(sci_cmap):
        if not (0xE900 <= cp <= 0xEF59):
            continue
        src_gn = sci_cmap[cp]
        dst_gn = f"au_{cp:04X}"
        g = copy.deepcopy(sci_glyf[src_gn])
        if g.numberOfContours > 0:
            coords = g.coordinates
            for idx in range(len(coords)):
                x, y = coords[idx]
                nx = int(round(x * SCALE))
                ny = int(round((y - SCI_Y_CENTER) * SCALE + JB_Y_CENTER))
                coords[idx] = (nx, ny)
            g.recalcBounds(glyf)
            lsb = int(g.xMin)
        else:
            lsb = 0
        glyf[dst_gn] = g
        hmtx[dst_gn] = (int(JB_ADV), lsb)
        if dst_gn not in order_set:
            glyph_order.append(dst_gn)
            order_set.add(dst_gn)
        for tbl in uni_cmaps:
            tbl.cmap[cp] = dst_gn
        added += 1

    tt.setGlyphOrder(glyph_order)
    tt["maxp"].numGlyphs = len(glyph_order)

    # Mark BMP Private Use Area bit (bit 57 -> ulUnicodeRange2 bit 25)
    tt["OS/2"].ulUnicodeRange2 |= (1 << 25)

    # Rename font family cleanly to "AuroraMono" (OFL-1.1 compliant; preserves copyright & OFL license)
    ps_name = f"AuroraMono-{subfamily}"
    full_name = f"AuroraMono {subfamily}" if subfamily != "Regular" else "AuroraMono"
    unique_id = f"2.100;AURO;{ps_name}"
    version_str = "Version 2.100 (AuroraMono + JetBrains Mono OFL 2.305)"
    replacements = {
        1: "AuroraMono",
        2: subfamily,
        3: unique_id,
        4: full_name,
        5: version_str,
        6: ps_name,
        16: "AuroraMono",
        17: subfamily,
    }
    name_tbl = tt["name"]
    # Remove JetBrains trademark record (id=7) on renamed derivative; keep id=0 copyright & id=13/14 OFL
    name_tbl.names = [n for n in name_tbl.names if n.nameID != 7]
    for nid, val in replacements.items():
        # Update all existing platforms/languages for this nameID, or set Win + Mac English
        matched = False
        for rec in name_tbl.names:
            if rec.nameID == nid:
                rec.string = val
                matched = True
        if not matched:
            name_tbl.setName(val, nid, 3, 1, 0x409)
            name_tbl.setName(val, nid, 1, 0, 0)

    tt["head"].fontRevision = 2.100
    tt.save(str(out_ttf))
    tt.close()
    return added, len(glyph_order)


def main():
    cache_dir = pathlib.Path(tempfile.gettempdir()) / "aurora-jbm-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    ofl_dst = FONT_DIR / "OFL-JetBrainsMono.txt"
    if not ofl_dst.exists():
        urllib.request.urlretrieve(OFL_URL, ofl_dst)

    sci = TTFont(str(SCI_TTF))
    try:
        for sub in ("Regular", "Bold"):
            src = cache_dir / f"JetBrainsMono-{sub}.ttf"
            if not src.exists():
                urllib.request.urlretrieve(f"{JBM_RAW_BASE}/JetBrainsMono-{sub}.ttf", src)
            dst = FONT_DIR / f"AuroraMono-{sub}.ttf"
            added, total = patch_variant(src, dst, sci, sub)
            # Verify saved font
            chk = TTFont(str(dst))
            cm = chk.getBestCmap()
            pua_cnt = sum(1 for c in cm if 0xE900 <= c <= 0xEF59)
            assert ord("A") in cm and 0xE900 in cm and 0xEC90 in cm and 0xEF59 in cm
            advs = {chk["hmtx"][cm[c]][0] for c in cm if 0xE900 <= c <= 0xEF59}
            assert advs == {600}, f"Unexpected PUA advances: {advs}"
            print(f"BUILT {dst.name}: added={added}, pua_in_cmap={pua_cnt}, total_glyphs={total}, advs={advs}, bytes={dst.stat().st_size}")
            chk.close()
    finally:
        sci.close()


if __name__ == "__main__":
    main()
