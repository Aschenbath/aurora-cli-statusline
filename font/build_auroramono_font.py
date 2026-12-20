"""Build AuroraMono-Regular.ttf and AuroraMono-Bold.ttf:
JetBrains Mono (SIL OFL 1.1) pre-patched with all 1,430 Aurora dual-bank
science glyphs (Vector U+E900..U+EC8F + 8-BIT Pixel U+EC90..U+EF59).

Designed for macOS Terminal.app, Warp, and any terminal whose text engine
(e.g. Apple CoreText) does not auto-fallback to user fonts for Private Use
Area codepoints. Renamed to "AuroraMono" in full compliance with OFL-1.1
Reserved Font Name rules.
"""
from __future__ import annotations

import copy
import hashlib
import os
import pathlib
import tempfile
import urllib.request
from fontTools.ttLib import TTFont

FONT_DIR = pathlib.Path(__file__).resolve().parent
SCI_TTF = FONT_DIR / "ScienceLabBar.ttf"

# Pin upstream JetBrains Mono to an immutable release tag instead of floating /master/
JBM_TAG = "v2.304"
JBM_RAW_BASE = f"https://raw.githubusercontent.com/JetBrains/JetBrainsMono/{JBM_TAG}/fonts/ttf"
OFL_URL = f"https://raw.githubusercontent.com/JetBrains/JetBrainsMono/{JBM_TAG}/OFL.txt"

# Optional supply-chain SHA256 pins for downloaded upstream TTFs.
# Populate hex digests here (or pass AURORA_JBM_SHA256_REGULAR / AURORA_JBM_SHA256_BOLD)
# to enforce strict hash verification during rebuilds.
EXPECTED_SHA256 = {
    "JetBrainsMono-Regular.ttf": os.environ.get("AURORA_JBM_SHA256_REGULAR", "").strip().lower(),
    "JetBrainsMono-Bold.ttf": os.environ.get("AURORA_JBM_SHA256_BOLD", "").strip().lower(),
}

AURORA_VERSION = "2.200"
DOWNLOAD_TIMEOUT_SEC = 30
VALID_SFNT_MAGICS = (b"\x00\x01\x00\x00", b"OTTO", b"true")
SCI_ADV = 1126.0
SCI_Y_CENTER = 665.0
JB_ADV = 600.0
JB_Y_CENTER = 365.0
SCALE = JB_ADV / SCI_ADV


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_ttf_magic(path: pathlib.Path) -> None:
    with path.open("rb") as f:
        header = f.read(4)
    if header not in VALID_SFNT_MAGICS:
        raise ValueError(
            f"Invalid TrueType/OpenType magic in {path.name}: {header!r} "
            f"(expected one of {VALID_SFNT_MAGICS!r})"
        )


def verify_optional_sha256(path: pathlib.Path, filename: str) -> str:
    digest = sha256_file(path)
    expected = EXPECTED_SHA256.get(filename, "")
    if expected:
        if digest != expected:
            raise ValueError(
                f"SHA256 mismatch for {filename}: expected {expected}, got {digest}"
            )
        print(f"  [SHA256 OK] {filename}: {digest}")
    else:
        print(f"  [SHA256]    {filename}: {digest} (unpinned; set AURORA_JBM_SHA256_* to enforce)")
    return digest


def atomic_download(
    url: str,
    dst: pathlib.Path,
    *,
    expect_ttf: bool = False,
    sha256_name: str | None = None,
    timeout: int = DOWNLOAD_TIMEOUT_SEC,
) -> None:
    """Download URL with timeout to a sibling .tmp file, validate, then atomically replace dst."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dst.with_name(f"{dst.name}.{os.getpid()}.tmp")
    req = urllib.request.Request(
        url,
        headers={"User-Agent": f"AuroraMonoBuilder/{AURORA_VERSION}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp, tmp_path.open("wb") as out:
            while True:
                chunk = resp.read(65536)
                if not chunk:
                    break
                out.write(chunk)
        if tmp_path.stat().st_size == 0:
            raise ValueError(f"Downloaded empty file from {url}")
        if expect_ttf:
            verify_ttf_magic(tmp_path)
        if sha256_name:
            verify_optional_sha256(tmp_path, sha256_name)
        os.replace(tmp_path, dst)
    except Exception:
        try:
            if tmp_path.exists():
                tmp_path.unlink()
        except OSError:
            pass
        raise


def patch_variant(base_ttf: pathlib.Path, out_ttf: pathlib.Path, sci: TTFont, subfamily: str):
    tt = TTFont(str(base_ttf))
    try:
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
        unique_id = f"{AURORA_VERSION};AURO;{ps_name}"
        version_str = f"Version {AURORA_VERSION} (AuroraMono + JetBrains Mono OFL {JBM_TAG})"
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

        tt["head"].fontRevision = float(AURORA_VERSION)
        tt.save(str(out_ttf))
        return added, len(glyph_order)
    finally:
        tt.close()


def main():
    cache_dir = pathlib.Path(tempfile.gettempdir()) / f"aurora-jbm-cache-{JBM_TAG}"
    cache_dir.mkdir(parents=True, exist_ok=True)
    print(f"Building AuroraMono ({AURORA_VERSION}) from JetBrains Mono {JBM_TAG} + {SCI_TTF.name}")
    print(f"  [SOURCE]    {SCI_TTF.name}: sha256={sha256_file(SCI_TTF)}")

    ofl_dst = FONT_DIR / "OFL-JetBrainsMono.txt"
    if not ofl_dst.exists():
        print(f"  [DOWNLOAD]  {OFL_URL}")
        atomic_download(OFL_URL, ofl_dst, expect_ttf=False)

    sci = TTFont(str(SCI_TTF))
    try:
        for sub in ("Regular", "Bold"):
            filename = f"JetBrainsMono-{sub}.ttf"
            src = cache_dir / filename
            if not src.exists():
                url = f"{JBM_RAW_BASE}/{filename}"
                print(f"  [DOWNLOAD]  {url}")
                atomic_download(url, src, expect_ttf=True, sha256_name=filename)
            else:
                verify_ttf_magic(src)
                verify_optional_sha256(src, filename)

            dst = FONT_DIR / f"AuroraMono-{sub}.ttf"
            added, total = patch_variant(src, dst, sci, sub)
            # Verify saved font
            chk = TTFont(str(dst))
            try:
                cm = chk.getBestCmap()
                pua_cnt = sum(1 for c in cm if 0xE900 <= c <= 0xEF59)
                assert ord("A") in cm and 0xE900 in cm and 0xEC90 in cm and 0xEF59 in cm
                advs = {chk["hmtx"][cm[c]][0] for c in cm if 0xE900 <= c <= 0xEF59}
                assert advs == {600}, f"Unexpected PUA advances: {advs}"
                out_sha = sha256_file(dst)
                print(
                    f"  [BUILT OK]  {dst.name}: added={added}, pua_in_cmap={pua_cnt}, "
                    f"total_glyphs={total}, advs={sorted(advs)}, bytes={dst.stat().st_size}, sha256={out_sha[:16]}..."
                )
            finally:
                chk.close()
    finally:
        sci.close()


if __name__ == "__main__":
    main()
