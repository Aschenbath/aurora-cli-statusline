"""Merge 8-BIT Pixel glyphs (from SciencePixelBar.ttf) into ScienceLabBar.ttf
under BMP PUA U+EC90..U+EF59 so Claude Code / Codex / agy can hot-switch
between Vector (U+E900..U+EC8F) and 8-BIT Pixel (U+EC90..U+EF59) live via
`/bar pixel` and `/bar vector` with ZERO terminal restart!
"""
import copy
import pathlib
from fontTools.ttLib import TTFont

FONT_DIR = pathlib.Path(__file__).resolve().parent
VEC_TTF = FONT_DIR / "ScienceLabBar.ttf"
PIX_TTF = FONT_DIR / "SciencePixelBar.ttf"
CC_FONT_DST = FONT_DIR.parent / "claude-code" / "aurora-statusline" / "fonts" / "ScienceLabBar.ttf"

# Exact contiguous BMP PUA ranges (U+E900..U+EC8F -> U+EC90..U+EF59, 714 glyphs, zero Nerd Font overlap)
RANGES = [
    (0xE900, 0xE90F), (0xE920, 0xE92F), (0xE940, 0xE950), (0xE960, 0xE970),
    (0xE980, 0xE99F), (0xE9A0, 0xE9A3), (0xE9A8, 0xE9AF), (0xE9B0, 0xE9CF),
    (0xE9D0, 0xE9EF), (0xE9F0, 0xE9F7), (0xEA00, 0xEA0F), (0xEA10, 0xEA1F),
    (0xEA20, 0xEA3F), (0xEA50, 0xEA6F), (0xEA70, 0xEA7F), (0xEA80, 0xEA90),
    (0xEAA0, 0xEAB0), (0xEAC0, 0xEAD0), (0xEAE0, 0xEAFF), (0xEB00, 0xEB1F),
    (0xEB20, 0xEB38), (0xEB40, 0xEB50), (0xEB60, 0xEB70), (0xEB80, 0xEB91),
    (0xEBA0, 0xEBB3), (0xEBC0, 0xEBCF), (0xEBD0, 0xEBEF), (0xEBF0, 0xEC0F),
    (0xEC10, 0xEC2F), (0xEC30, 0xEC3F), (0xEC40, 0xEC4F), (0xEC50, 0xEC5F),
    (0xEC60, 0xEC7F), (0xEC80, 0xEC8F),
]


def build_mapping():
    mapping = []
    dst = 0xEC90
    for lo, hi in RANGES:
        mapping.append((lo, hi, dst))
        dst += (hi - lo + 1)
    assert dst - 1 == 0xEF59, f"Unexpected end codepoint: {hex(dst - 1)}"
    return mapping


def merge_into(target_ttf: pathlib.Path, source_pix_ttf: pathlib.Path):
    tt = TTFont(str(target_ttf))
    pix = TTFont(str(source_pix_ttf))

    pix_cmap = pix.getBestCmap()
    pix_glyf = pix["glyf"]
    pix_hmtx = pix["hmtx"]

    glyf = tt["glyf"]
    hmtx = tt["hmtx"]
    glyph_order = list(tt.getGlyphOrder())
    order_set = set(glyph_order)

    # Ensure all BMP cmap subtables are updated cleanly
    bmp_tables = [t for t in tt["cmap"].tables if t.isUnicode()]
    mapping = build_mapping()
    added = 0

    for lo, hi, dst_base in mapping:
        for src_cp in range(lo, hi + 1):
            dst_cp = dst_base + (src_cp - lo)
            assert src_cp in pix_cmap, f"Missing {hex(src_cp)} in {source_pix_ttf.name}"
            src_gn = pix_cmap[src_cp]
            dst_gn = f"px_{dst_cp:04X}"

            # Copy glyph outline and horizontal metrics
            glyf[dst_gn] = copy.deepcopy(pix_glyf[src_gn])
            hmtx[dst_gn] = pix_hmtx[src_gn]
            if dst_gn not in order_set:
                glyph_order.append(dst_gn)
                order_set.add(dst_gn)

            for tbl in bmp_tables:
                tbl.cmap[dst_cp] = dst_gn
            added += 1

    tt.setGlyphOrder(glyph_order)
    tt["maxp"].numGlyphs = len(glyph_order)
    # Bump font revision slightly so OS/DirectWrite recognizes new table cleanly
    tt["head"].fontRevision = 2.100
    tt.save(str(target_ttf))
    tt.close()
    pix.close()
    return added, len(glyph_order)


def main():
    mapping = build_mapping()
    print("PIXEL_RANGE_TABLE (lo, hi, dstBase):")
    for lo, hi, dst in mapping:
        print(f"  [0x{lo:04x}, 0x{hi:04x}, 0x{dst:04x}],")

    n_vec, tot_vec = merge_into(VEC_TTF, PIX_TTF)
    n_pix, tot_pix = merge_into(PIX_TTF, PIX_TTF)
    CC_FONT_DST.write_bytes(VEC_TTF.read_bytes())

    # Verify both fonts completely
    for p in (VEC_TTF, PIX_TTF, CC_FONT_DST):
        tt = TTFont(str(p))
        cmap = tt.getBestCmap()
        hmtx = tt["hmtx"]
        glyf = tt["glyf"]
        miss = 0
        empty = 0
        advs = set()
        for lo, hi, dst_base in mapping:
            for src_cp in range(lo, hi + 1):
                for cp in (src_cp, dst_base + (src_cp - lo)):
                    if cp not in cmap:
                        miss += 1
                    else:
                        gn = cmap[cp]
                        advs.add(hmtx[gn][0])
                        if glyf[gn].numberOfContours == 0:
                            empty += 1
        print(f"VERIFY {p.name}: total_glyphs={len(tt.getGlyphOrder())}, miss={miss}, empty={empty}, advs={sorted(advs)}, bytes={p.stat().st_size}")
        assert miss == 0 and empty == 0 and advs == {1126}, f"Verification failed for {p}"
        tt.close()


if __name__ == "__main__":
    main()
