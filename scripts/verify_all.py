#!/usr/bin/env python3
"""Repository-wide contract, font, encoding, and syntax verifier for Aurora Science CLI Statusline.

Pure Python standard library (zero external dependencies -- parses TrueType cmap/hmtx/head/hhea/maxp
directly with `struct`). Designed to run locally and in GitHub Actions CI.
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import pathlib
import py_compile
import re
import struct
import sys
import tempfile
from typing import Any

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST_PATH = REPO_ROOT / "spec" / "theme-manifest.json"
MERGE_SCRIPT_PATH = REPO_ROOT / "font" / "merge_dual_font.py"


def parse_cp(val: Any) -> int:
    if isinstance(val, int):
        return val
    if isinstance(val, str):
        return int(val, 0)
    raise ValueError(f"Unsupported codepoint value: {val!r}")


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_ttf_tables(path: pathlib.Path) -> dict[str, Any]:
    """Parse TrueType head, hhea, maxp, hmtx, and cmap (format 4 & 12) using stdlib struct."""
    data = path.read_bytes()
    if len(data) < 12:
        raise ValueError(f"TTF file too small: {path}")

    sfnt_version, num_tables = struct.unpack_from(">IH", data, 0)
    if sfnt_version not in (0x00010000, 0x4F54544F, 0x74727565):
        raise ValueError(f"Unrecognized SFNT header 0x{sfnt_version:08X} in {path}")

    tables: dict[str, tuple[int, int]] = {}
    for i in range(num_tables):
        tag_bytes, _checksum, offset, length = struct.unpack_from(">4sIII", data, 12 + i * 16)
        tag = tag_bytes.decode("latin1")
        tables[tag] = (offset, length)

    for req in ("head", "hhea", "maxp", "hmtx", "cmap"):
        if req not in tables:
            raise ValueError(f"Missing required TrueType table '{req}' in {path}")

    head_off, _ = tables["head"]
    units_per_em = struct.unpack_from(">H", data, head_off + 18)[0]

    hhea_off, _ = tables["hhea"]
    num_hmetrics = struct.unpack_from(">H", data, hhea_off + 34)[0]

    maxp_off, _ = tables["maxp"]
    num_glyphs = struct.unpack_from(">H", data, maxp_off + 4)[0]

    hmtx_off, _ = tables["hmtx"]
    advances: list[int] = []
    for i in range(num_hmetrics):
        adv, _lsb = struct.unpack_from(">Hh", data, hmtx_off + i * 4)
        advances.append(adv)
    if not advances:
        raise ValueError(f"Empty hmtx table in {path}")
    last_adv = advances[-1]
    while len(advances) < num_glyphs:
        advances.append(last_adv)

    cmap_off, _ = tables["cmap"]
    _version, num_subtables = struct.unpack_from(">HH", data, cmap_off)
    cmap: dict[int, int] = {}
    cmap_subtables: list[dict[str, Any]] = []

    for i in range(num_subtables):
        pid, eid, sub_rel = struct.unpack_from(">HHI", data, cmap_off + 4 + i * 8)
        sub_off = cmap_off + sub_rel
        fmt = struct.unpack_from(">H", data, sub_off)[0]
        is_unicode_bmp = (pid == 3 and eid == 1) or pid == 0
        is_unicode_full = (pid == 3 and eid == 10) or pid == 0
        sub_map: dict[int, int] = {}

        if fmt == 4 and is_unicode_bmp:
            seg_count_x2 = struct.unpack_from(">H", data, sub_off + 6)[0]
            seg_count = seg_count_x2 // 2
            end_codes = struct.unpack_from(f">{seg_count}H", data, sub_off + 14)
            start_codes = struct.unpack_from(f">{seg_count}H", data, sub_off + 16 + seg_count_x2)
            id_deltas = struct.unpack_from(f">{seg_count}h", data, sub_off + 16 + seg_count_x2 * 2)
            id_ro_pos = sub_off + 16 + seg_count_x2 * 3
            id_ros = struct.unpack_from(f">{seg_count}H", data, id_ro_pos)

            for s in range(seg_count):
                sc = start_codes[s]
                ec = end_codes[s]
                delta = id_deltas[s]
                ro = id_ros[s]
                if sc == 0xFFFF and ec == 0xFFFF:
                    continue
                for cp in range(sc, ec + 1):
                    if ro == 0:
                        gid = (cp + delta) & 0xFFFF
                    else:
                        addr = id_ro_pos + s * 2 + ro + (cp - sc) * 2
                        gid = struct.unpack_from(">H", data, addr)[0]
                        if gid != 0:
                            gid = (gid + delta) & 0xFFFF
                    if gid != 0:
                        sub_map[cp] = gid
                        cmap[cp] = gid
            cmap_subtables.append({"pid": pid, "eid": eid, "fmt": fmt, "cmap": sub_map})
        elif fmt == 12 and is_unicode_full:
            num_groups = struct.unpack_from(">I", data, sub_off + 12)[0]
            for g in range(num_groups):
                sc, ec, start_gid = struct.unpack_from(">III", data, sub_off + 16 + g * 12)
                for cp in range(sc, ec + 1):
                    gid = start_gid + (cp - sc)
                    if gid != 0:
                        sub_map[cp] = gid
                        cmap[cp] = gid
            cmap_subtables.append({"pid": pid, "eid": eid, "fmt": fmt, "cmap": sub_map})

    return {
        "units_per_em": units_per_em,
        "num_glyphs": num_glyphs,
        "cmap": cmap,
        "cmap_subtables": cmap_subtables,
        "advances": advances,
    }


def extract_merge_ranges() -> list[tuple[int, int]]:
    """Extract RANGES from font/merge_dual_font.py via AST without importing fontTools."""
    tree = ast.parse(MERGE_SCRIPT_PATH.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == "RANGES":
                    raw = ast.literal_eval(node.value)
                    return [(int(lo), int(hi)) for lo, hi in raw]
    raise RuntimeError("Could not find RANGES in font/merge_dual_font.py")


def extract_html_script(text: str) -> str:
    """Extract concatenated <script>...</script> bodies so CSS/HTML prose never causes false matches."""
    blocks = re.findall(r"<script\b[^>]*>(.*?)</script>", text, flags=re.I | re.S)
    return "\n".join(blocks) if blocks else text


def extract_shell_declared_words(text: str) -> set[str]:
    """Extract exact whitespace-separated words from VALID_*=\"...\" assignments in shell scripts."""
    words: set[str] = set()
    for m in re.finditer(r'^\s*VALID_[A-Z0-9_]+="([^"\n]*)"', text, flags=re.M):
        words.update(m.group(1).split())
    return words


def has_exact_quoted_token(text: str, token: str) -> bool:
    """Match an exact quoted string literal ('token' or \"token\") with matching quotes and no extra text."""
    esc = re.escape(token)
    pattern = rf"""(?<![A-Za-z0-9_])(['"]){esc}\1(?![A-Za-z0-9_])"""
    return re.search(pattern, text) is not None


def has_declared_token(
    text: str,
    token: str,
    *,
    allow_object_key: bool = False,
    shell_words: set[str] | None = None,
) -> bool:
    """Match a declared contract token precisely without arbitrary substring false positives."""
    if shell_words is not None:
        if token in shell_words:
            return True
        if has_exact_quoted_token(text, token):
            return True
        esc = re.escape(token)
        # Match shell case branch patterns such as `drain|used)`
        if re.search(rf"""(?:^|[\s|(]){esc}(?=[|)])""", text, flags=re.M):
            return True
        return False

    if has_exact_quoted_token(text, token):
        return True
    if allow_object_key:
        esc = re.escape(token)
        if re.search(rf"""(?:^|[\s{{,]){esc}\s*:(?!=)""", text, flags=re.M):
            return True
    return False


def has_rgb_in_text(text: str, rgb: list[int] | tuple[int, int, int]) -> bool:
    """Match RGB triple as [r, g, b], (r, g, b), or #rrggbb (case-insensitive)."""
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    tuple_pat = rf"""[\(\[]\s*{r}\s*,\s*{g}\s*,\s*{b}\s*[\)\]]"""
    if re.search(tuple_pat, text):
        return True
    hex_str = f"#{r:02x}{g:02x}{b:02x}"
    return hex_str in text.lower()


def extract_palette_blocks(text: str) -> dict[str, str]:
    """Slice per-palette declaration blocks for all 7 aurora spectrum palettes from a renderer file."""
    # Locate the PALETTES / COLOR_THEMES declaration start so we don't slice unrelated occurrences
    anchor = re.search(r"""(?:const\s+)?(?:PALETTES|COLOR_THEMES)\b[^\n=]*=\s*\{""", text)
    search_start = anchor.start() if anchor else 0
    region = text[search_start:]

    key_pat = re.compile(
        r"""(?:^|\n)[ \t]*(?:(['"])(aurora|borealis|corona|glacier|sakura|mono|latte)\1|(aurora|borealis|corona|glacier|sakura|mono|latte))[ \t]*:(?!=)"""
    )
    matches: list[tuple[int, str]] = []
    seen: set[str] = set()
    for m in key_pat.finditer(region):
        pid = m.group(2) or m.group(3)
        if pid and pid not in seen:
            seen.add(pid)
            matches.append((m.start(), pid))

    matches.sort(key=lambda x: x[0])
    blocks: dict[str, str] = {}
    for idx, (pos, pid) in enumerate(matches):
        end = matches[idx + 1][0] if idx + 1 < len(matches) else min(len(region), pos + 2600)
        chunk = region[pos:end]
        # Handle `aurora: PALETTE,` in register.tsx by resolving `const PALETTE: ThemePalette = { ... }`
        if pid == "aurora" and re.search(r"""aurora\s*:\s*PALETTE\b""", chunk[:80]):
            pal_def = re.search(r"""const\s+PALETTE\b[^=]*=\s*\{""", text[:search_start])
            if pal_def:
                chunk = text[pal_def.start():search_start] + "\n" + chunk
        blocks[pid] = chunk
    return blocks


class Verifier:
    def __init__(self, strict: bool = True) -> None:
        self.strict = strict
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.infos: list[str] = []

    def ok(self, msg: str) -> None:
        print(f"  [OK]   {msg}")

    def info(self, msg: str) -> None:
        self.infos.append(msg)
        print(f"  [INFO] {msg}")

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)
        print(f"  [WARN] {msg}")

    def fail(self, msg: str) -> None:
        self.errors.append(msg)
        print(f"  [FAIL] {msg}")

    def check_manifest(self) -> dict[str, Any] | None:
        print("\n[1/7] Checking spec/theme-manifest.json")
        if not MANIFEST_PATH.exists():
            self.fail(f"Missing manifest: {MANIFEST_PATH}")
            return None

        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception as exc:
            self.fail(f"Invalid JSON in spec/theme-manifest.json: {exc}")
            return None

        if manifest.get("version") != "2.2.0":
            self.fail(f"Manifest version expected '2.2.0', got {manifest.get('version')!r}")
        else:
            self.ok("Manifest version = 2.2.0")

        bars = [b["id"] for b in manifest.get("bars", [])]
        badges = [b["id"] for b in manifest.get("badges", [])]
        badge_pos = [p["id"] for p in manifest.get("badgePos", [])]
        tps_meters = [m["id"] for m in manifest.get("tpsMeters", [])]
        presets = [p["id"] for p in manifest.get("presets", [])]
        palettes = [p["id"] for p in manifest.get("palettes", [])]
        bar_modes = manifest.get("barModes", [])

        expected_counts = [
            ("bars", bars, 16),
            ("badges", badges, 13),
            ("badgePos", badge_pos, 4),
            ("tpsMeters", tps_meters, 8),
            ("presets", presets, 7),
            ("palettes", palettes, 7),
            ("barModes", bar_modes, 2),
        ]
        for label, items, exp in expected_counts:
            if len(items) != exp or len(set(items)) != exp:
                self.fail(f"Manifest '{label}' expected {exp} unique IDs, got {len(items)} ({items})")
            else:
                self.ok(f"Manifest '{label}': {exp} unique IDs")

        if set(bar_modes) != {"drain", "used"}:
            self.fail(f"Manifest 'barModes' expected ['drain', 'used'], got {bar_modes!r}")
        defaults = manifest.get("defaults", {})
        if defaults.get("barMode") != "drain":
            self.fail(f"Manifest 'defaults.barMode' expected 'drain', got {defaults.get('barMode')!r}")
        else:
            self.ok("Manifest defaults.barMode = 'drain'")

        recipe = manifest.get("recipe", {})
        rflags = recipe.get("flags", {})
        expected_flags = {"r", "d", "p", "c", "u"}
        if not expected_flags.issubset(set(rflags.keys())):
            self.fail(f"Manifest recipe.flags missing {sorted(expected_flags - set(rflags.keys()))}")
        else:
            self.ok(f"Manifest recipe.flags covers {sorted(expected_flags)}")

        if not manifest.get("paletteAutoSupported"):
            self.fail("Manifest paletteAutoSupported must be true")

        aliases = manifest.get("paletteAliases", {})
        if aliases.get("amber") != "corona" or aliases.get("nord") != "glacier":
            self.fail(f"Manifest paletteAliases must map amber->corona and nord->glacier, got {aliases!r}")
        else:
            self.ok("Manifest paletteAliases: amber->corona, nord->glacier")

        # Validate palettes RGB structures
        for pal in manifest.get("palettes", []):
            pid = pal.get("id", "<unknown>")
            if pal.get("theme") not in ("dark", "light"):
                self.fail(f"Palette '{pid}' has invalid theme: {pal.get('theme')!r}")
            for key in ("stops", "danger", "ecg"):
                arr = pal.get(key, [])
                if len(arr) != 4 or any(len(c) != 3 or any(not (0 <= v <= 255) for v in c) for c in arr):
                    self.fail(f"Palette '{pid}.{key}' must have 4 valid RGB triples")
            for key in ("dim", "tip"):
                c = pal.get(key, [])
                if len(c) != 3 or any(not (0 <= v <= 255) for v in c):
                    self.fail(f"Palette '{pid}.{key}' must be a valid RGB triple")
            if pid == "latte" and pal.get("dim") != [134, 138, 156]:
                self.fail(f"Palette 'latte.dim' expected [134, 138, 156], got {pal.get('dim')!r}")

        # Validate presets reference valid IDs
        bar_set, badge_set, pos_set, tps_set, pal_set = (
            set(bars), set(badges), set(badge_pos), set(tps_meters), set(palettes)
        )
        for preset in manifest.get("presets", []):
            prid = preset.get("id", "<unknown>")
            if preset.get("bar") not in bar_set:
                self.fail(f"Preset '{prid}' references unknown bar {preset.get('bar')!r}")
            if preset.get("badge") not in badge_set:
                self.fail(f"Preset '{prid}' references unknown badge {preset.get('badge')!r}")
            if preset.get("badgePos") not in pos_set:
                self.fail(f"Preset '{prid}' references unknown badgePos {preset.get('badgePos')!r}")
            if preset.get("tpsMeter") not in tps_set:
                self.fail(f"Preset '{prid}' references unknown tpsMeter {preset.get('tpsMeter')!r}")
            if preset.get("palette") not in pal_set:
                self.fail(f"Preset '{prid}' references unknown palette {preset.get('palette')!r}")

        # Validate pixelRangeTable against font/merge_dual_font.py
        fonts_meta = manifest.get("fonts", {})
        raw_table = fonts_meta.get("pixelRangeTable", [])
        if len(raw_table) != 34:
            self.fail(f"fonts.pixelRangeTable expected 34 segments, got {len(raw_table)}")
            return manifest

        parsed_table = [(parse_cp(lo), parse_cp(hi), parse_cp(dst)) for lo, hi, dst in raw_table]
        expected_dst = 0xEC90
        total_pairs = 0
        for lo, hi, dst in parsed_table:
            if lo > hi:
                self.fail(f"Invalid range [{hex(lo)}, {hex(hi)}] in pixelRangeTable")
            if dst != expected_dst:
                self.fail(
                    f"Non-contiguous dstBase in pixelRangeTable for [{hex(lo)}, {hex(hi)}]: "
                    f"expected {hex(expected_dst)}, got {hex(dst)}"
                )
            span = hi - lo + 1
            total_pairs += span
            expected_dst += span

        if total_pairs != 714 or expected_dst - 1 != 0xEF59:
            self.fail(
                f"pixelRangeTable expected 714 pairs ending at 0xEF59, got {total_pairs} ending at {hex(expected_dst - 1)}"
            )
        else:
            self.ok("fonts.pixelRangeTable: 34 contiguous segments, 714 pairs (U+EC90..U+EF59)")

        if MERGE_SCRIPT_PATH.exists():
            merge_ranges = extract_merge_ranges()
            manifest_ranges = [(lo, hi) for lo, hi, _ in parsed_table]
            if merge_ranges != manifest_ranges:
                self.fail("spec/theme-manifest.json pixelRangeTable differs from font/merge_dual_font.py RANGES")
            else:
                self.ok("pixelRangeTable matches font/merge_dual_font.py RANGES 100%")

        return manifest

    def check_font_sync(self, manifest: dict[str, Any]) -> None:
        print("\n[2/7] Checking ScienceLabBar.ttf mirror SHA256")
        fonts_meta = manifest.get("fonts", {})
        primary = REPO_ROOT / fonts_meta.get("primary", "font/ScienceLabBar.ttf")
        mirror = REPO_ROOT / fonts_meta.get("claudeMirror", "claude-code/aurora-statusline/fonts/ScienceLabBar.ttf")

        if not primary.exists():
            self.fail(f"Missing primary font: {primary}")
            return
        if not mirror.exists():
            self.fail(f"Missing Claude plugin mirror font: {mirror}")
            return

        h1 = sha256_file(primary)
        h2 = sha256_file(mirror)
        if h1 != h2:
            self.fail(f"SHA256 mismatch between {primary.relative_to(REPO_ROOT)} ({h1}) and {mirror.relative_to(REPO_ROOT)} ({h2})")
        else:
            self.ok(f"ScienceLabBar.ttf SHA256 identical across font/ and claude-code/: {h1[:16]}...")

    def check_fonts_cmap_and_metrics(self, manifest: dict[str, Any]) -> None:
        print("\n[3/7] Checking dual-bank TTF cmap subtables & advanceWidth (pure-stdlib binary parser)")
        fonts_meta = manifest.get("fonts", {})
        parsed_table = [
            (parse_cp(lo), parse_cp(hi), parse_cp(dst))
            for lo, hi, dst in fonts_meta.get("pixelRangeTable", [])
        ]
        expected_advs = fonts_meta.get("expectedAdvanceWidths", {})
        overlap_ranges = [
            (parse_cp(lo), parse_cp(hi))
            for lo, hi in fonts_meta.get("knownNerdFontCodiconsOverlap", [["0xEA60", "0xEC1E"]])
        ]

        # Build full expected codepoint lists
        vec_cps: list[int] = []
        pix_cps: list[int] = []
        for lo, hi, dst in parsed_table:
            for src in range(lo, hi + 1):
                vec_cps.append(src)
                pix_cps.append(dst + (src - lo))
        all_required = vec_cps + pix_cps

        font_paths = [
            REPO_ROOT / fonts_meta.get("primary", "font/ScienceLabBar.ttf"),
            *[REPO_ROOT / p for p in fonts_meta.get("patched", ["font/AuroraMono-Regular.ttf", "font/AuroraMono-Bold.ttf"])],
        ]

        overlap_reported = False
        for fpath in font_paths:
            rel = fpath.relative_to(REPO_ROOT)
            if not fpath.exists():
                self.fail(f"Missing font binary: {rel}")
                continue

            try:
                info = parse_ttf_tables(fpath)
            except Exception as exc:
                self.fail(f"Failed to parse TTF {rel}: {exc}")
                continue

            subtables = info["cmap_subtables"]
            advances = info["advances"]
            upem = info["units_per_em"]
            if upem <= 0:
                self.fail(f"{rel}: invalid unitsPerEm={upem}")

            win_subs = [st for st in subtables if st["pid"] == 3 and st["eid"] == 1]
            uni_subs = [st for st in subtables if st["pid"] == 0]
            checked_subs = win_subs + uni_subs

            if not win_subs:
                self.fail(f"{rel}: missing Windows Unicode BMP cmap subtable (pid=3, eid=1)")
                continue

            exp_adv = expected_advs.get(fpath.name)
            sub_ok = True
            observed_advs: set[int] = set()
            verified_tags: list[str] = []

            for st in checked_subs:
                tag = f"(pid={st['pid']},eid={st['eid']},fmt={st['fmt']})"
                scmap = st["cmap"]
                missing = [cp for cp in all_required if cp not in scmap]
                bad_adv: list[tuple[int, int]] = []
                for cp in all_required:
                    gid = scmap.get(cp)
                    if gid is None:
                        continue
                    if gid <= 0 or gid >= len(advances):
                        bad_adv.append((cp, -1))
                        continue
                    adv = advances[gid]
                    observed_advs.add(adv)
                    if adv <= 0 or (exp_adv is not None and adv != exp_adv):
                        bad_adv.append((cp, adv))

                if missing:
                    sample = ", ".join(hex(c) for c in missing[:6])
                    self.fail(f"{rel} {tag}: missing {len(missing)}/{len(all_required)} required PUA codepoints (e.g. {sample})")
                    sub_ok = False
                elif bad_adv:
                    sample = ", ".join(f"{hex(c)}={a}" for c, a in bad_adv[:6])
                    self.fail(f"{rel} {tag}: {len(bad_adv)} invalid advanceWidth entries (expected {exp_adv}; e.g. {sample})")
                    sub_ok = False
                else:
                    verified_tags.append(tag)

            if sub_ok:
                self.ok(
                    f"{rel}: {len(vec_cps)} vector + {len(pix_cps)} pixel = {len(all_required)} codepoints verified "
                    f"across {len(verified_tags)} subtable(s) [{', '.join(verified_tags)}] "
                    f"(upem={upem}, advanceWidth={sorted(observed_advs)})"
                )

            if not overlap_reported:
                overlap_cps = [
                    cp for cp in vec_cps
                    if any(olo <= cp <= ohi for olo, ohi in overlap_ranges)
                ]
                ranges_str = ", ".join(f"U+{olo:04X}..U+{ohi:04X}" for olo, ohi in overlap_ranges)
                self.info(
                    f"Nerd Font v3 Codicons overlap notice ({ranges_str}): "
                    f"{len(overlap_cps)}/{len(vec_cps)} vector PUA glyphs share this range "
                    f"(informational only -- mitigated via AuroraMono or font fallback ordering)"
                )
                overlap_reported = True

    def check_cross_file_declarations(self, manifest: dict[str, Any]) -> None:
        print("\n[4/7] Checking cross-file contract declarations")
        bars = [b["id"] for b in manifest["bars"]]
        badges = [b["id"] for b in manifest["badges"]]
        badge_pos = [p["id"] for p in manifest["badgePos"]]
        tps_meters = [m["id"] for m in manifest["tpsMeters"]]
        presets = [p["id"] for p in manifest["presets"]]
        palettes = [p["id"] for p in manifest["palettes"]]
        palettes_with_auto = [*palettes, "auto"] if manifest.get("paletteAutoSupported") else palettes
        bar_modes = list(manifest.get("barModes", ["drain", "used"]))

        # Tuple: (rel_path, groups, mode)
        # mode: "html" (script-only), "shell" (VALID_* lists + quotes), "code" (exact quoted literals; obj keys for presets/palettes)
        full_groups: list[tuple[str, list[str], bool]] = [
            ("bars", bars, False),
            ("badges", badges, False),
            ("badgePos", badge_pos, False),
            ("tpsMeters", tps_meters, False),
            ("presets", presets, True),
            ("palettes+auto", palettes_with_auto, True),
            ("barModes", bar_modes, False),
        ]

        targets: list[tuple[str, list[tuple[str, list[str], bool]], str]] = [
            ("studio/index.html", full_groups, "html"),
            ("claude-code/aurora-statusline/hooks/register.tsx", full_groups, "code"),
            ("claude-code/statusline.py", [
                ("palettes+auto", palettes_with_auto, False),
                ("barModes", bar_modes, False),
            ], "code"),
            ("codex-cli/statusline.py", full_groups, "code"),
            ("agy-cli/statusline.cjs", full_groups, "code"),
            ("cli/aurora.cjs", full_groups, "code"),
            ("install.ps1", [
                ("bars", bars, False),
                ("badges", badges, False),
                ("badgePos", badge_pos, False),
                ("tpsMeters", tps_meters, False),
                ("presets", presets, False),
                ("palettes+auto", palettes_with_auto, False),
                ("barModes", bar_modes, False),
            ], "code"),
            ("install.sh", [
                ("bars", bars, False),
                ("badges", badges, False),
                ("badgePos", badge_pos, False),
                ("tpsMeters", tps_meters, False),
                ("presets", presets, False),
                ("palettes+auto", palettes_with_auto, False),
                ("barModes", bar_modes, False),
            ], "shell"),
        ]

        for rel_path, groups, mode in targets:
            fpath = REPO_ROOT / rel_path
            if not fpath.exists():
                msg = f"{rel_path}: file not present yet (pending parallel deliverable)"
                if self.strict:
                    self.fail(msg)
                else:
                    self.warn(msg)
                continue

            raw_text = fpath.read_text(encoding="utf-8-sig")
            if "\ufffd" in raw_text:
                self.fail(f"{rel_path}: contains U+FFFD replacement character (mojibake)")

            scan_text = extract_html_script(raw_text) if mode == "html" else raw_text
            shell_words = extract_shell_declared_words(scan_text) if mode == "shell" else None

            missing_by_group: list[str] = []
            for gname, tokens, allow_obj_key in groups:
                missing = []
                for t in tokens:
                    # "auto" must always appear as an explicit quoted/word token, never a bare object key
                    ok = has_declared_token(
                        scan_text,
                        t,
                        allow_object_key=(allow_obj_key and t != "auto"),
                        shell_words=shell_words,
                    )
                    if not ok:
                        missing.append(t)
                if missing:
                    missing_by_group.append(f"{gname} missing {missing}")

            if missing_by_group:
                self.fail(f"{rel_path}: " + "; ".join(missing_by_group))
            else:
                checked_labels = "/".join(f"{len(tokens)} {gname}" for gname, tokens, _ in groups)
                self.ok(f"{rel_path}: all {checked_labels} declared")

    def check_palette_rgb_sync(self, manifest: dict[str, Any]) -> None:
        print("\n[5/7] Spot-checking 7-palette key RGBs across all renderers")
        pal_by_id = {p["id"]: p for p in manifest.get("palettes", [])}
        # Key signature RGBs per palette (covers all 7 aurora spectrum palettes & critical guardrails)
        checks: list[tuple[str, str, list[int]]] = [
            ("aurora",   "stops[0]",  pal_by_id["aurora"]["stops"][0]),
            ("aurora",   "danger[0]", pal_by_id["aurora"]["danger"][0]),
            ("borealis", "stops[0]",  pal_by_id["borealis"]["stops"][0]),
            ("borealis", "stops[1]",  pal_by_id["borealis"]["stops"][1]),
            ("borealis", "danger[0]", pal_by_id["borealis"]["danger"][0]),
            ("corona",   "stops[0]",  pal_by_id["corona"]["stops"][0]),
            ("corona",   "stops[2]",  pal_by_id["corona"]["stops"][2]),
            ("corona",   "danger[0]", pal_by_id["corona"]["danger"][0]),
            ("glacier",  "stops[0]",  pal_by_id["glacier"]["stops"][0]),
            ("glacier",  "stops[3]",  pal_by_id["glacier"]["stops"][3]),
            ("glacier",  "danger[0]", pal_by_id["glacier"]["danger"][0]),
            ("sakura",   "stops[0]",  pal_by_id["sakura"]["stops"][0]),
            ("sakura",   "stops[1]",  pal_by_id["sakura"]["stops"][1]),
            ("sakura",   "danger[0]", pal_by_id["sakura"]["danger"][0]),
            ("mono",     "stops[0]",  pal_by_id["mono"]["stops"][0]),
            ("mono",     "danger[0]", pal_by_id["mono"]["danger"][0]),
            ("mono",     "danger[3]", pal_by_id["mono"]["danger"][3]),
            ("latte",    "stops[1]",  pal_by_id["latte"]["stops"][1]),
            ("latte",    "danger[0]", pal_by_id["latte"]["danger"][0]),
            ("latte",    "dim",       pal_by_id["latte"]["dim"]),
        ]

        renderers = [
            ("studio/index.html", True),
            ("claude-code/aurora-statusline/hooks/register.tsx", False),
            ("claude-code/statusline.py", False),
            ("codex-cli/statusline.py", False),
            ("agy-cli/statusline.cjs", False),
            ("cli/aurora.cjs", False),
        ]

        for rel_path, is_html in renderers:
            fpath = REPO_ROOT / rel_path
            if not fpath.exists():
                msg = f"{rel_path}: file not present for palette RGB check"
                if self.strict:
                    self.fail(msg)
                else:
                    self.warn(msg)
                continue

            raw_text = fpath.read_text(encoding="utf-8-sig")
            scan_text = extract_html_script(raw_text) if is_html else raw_text
            blocks = extract_palette_blocks(scan_text)

            mismatches: list[str] = []
            for pid, field, rgb_val in checks:
                blk = blocks.get(pid)
                if not blk:
                    mismatches.append(f"missing '{pid}' palette block")
                elif not has_rgb_in_text(blk, rgb_val):
                    mismatches.append(f"{pid}.{field} expected {rgb_val}")

            if mismatches:
                self.fail(f"{rel_path}: palette RGB drift -- " + "; ".join(mismatches))
            else:
                self.ok(f"{rel_path}: all {len(checks)} key palette RGB checkpoints matched")

    def check_encoding_and_eol(self) -> None:
        print("\n[6/7] Checking installer encoding & line-ending guardrails")

        # 1. install.ps1 -> UTF-8 with BOM
        ps1 = REPO_ROOT / "install.ps1"
        if not ps1.exists():
            self.fail("Missing install.ps1")
        else:
            raw = ps1.read_bytes()
            if not raw.startswith(b"\xef\xbb\xbf"):
                self.fail("install.ps1 must start with UTF-8 BOM (0xEF 0xBB 0xBF) for Windows PowerShell 5.1")
            else:
                try:
                    decoded = raw[3:].decode("utf-8")
                    if "\ufffd" in decoded:
                        self.fail("install.ps1 contains U+FFFD replacement character")
                    else:
                        self.ok("install.ps1: valid UTF-8 with BOM")
                except UnicodeDecodeError as exc:
                    self.fail(f"install.ps1 invalid UTF-8: {exc}")

        # 2. i.ps1 -> Pure ASCII
        ips1 = REPO_ROOT / "i.ps1"
        if not ips1.exists():
            msg = "i.ps1: file not present yet (pending parallel deliverable)"
            if self.strict:
                self.fail(msg)
            else:
                self.warn(msg)
        else:
            raw = ips1.read_bytes()
            non_ascii = [(idx, b) for idx, b in enumerate(raw) if b >= 128]
            if non_ascii:
                self.fail(f"i.ps1 must be pure ASCII (found {len(non_ascii)} non-ASCII bytes, first at offset {non_ascii[0][0]}: 0x{non_ascii[0][1]:02X})")
            else:
                self.ok(f"i.ps1: pure ASCII ({len(raw)} bytes)")

        # 3. install.sh and i.sh -> LF only
        for sh_name in ("install.sh", "i.sh"):
            sh_path = REPO_ROOT / sh_name
            if not sh_path.exists():
                msg = f"{sh_name}: file not present yet (pending parallel deliverable)"
                if self.strict:
                    self.fail(msg)
                else:
                    self.warn(msg)
                continue
            raw = sh_path.read_bytes()
            if raw.startswith(b"\xef\xbb\xbf"):
                self.fail(f"{sh_name} must not have UTF-8 BOM")
            elif b"\r" in raw:
                self.fail(f"{sh_name} must use LF line endings only (found CR bytes)")
            else:
                try:
                    decoded = raw.decode("utf-8")
                    if "\ufffd" in decoded:
                        self.fail(f"{sh_name} contains U+FFFD replacement character")
                    else:
                        self.ok(f"{sh_name}: UTF-8 without BOM, LF only")
                except UnicodeDecodeError as exc:
                    self.fail(f"{sh_name} invalid UTF-8: {exc}")

    def check_py_compile(self) -> None:
        print("\n[7/7] Running py_compile syntax check on all Python files")
        skip_dirs = {".git", "__pycache__", ".venv", "venv", "node_modules"}
        py_files: list[pathlib.Path] = []
        for root, dirs, files in os.walk(REPO_ROOT):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for fn in sorted(files):
                if fn.endswith(".py"):
                    py_files.append(pathlib.Path(root) / fn)

        if not py_files:
            self.warn("No .py files found to compile")
            return

        failed = 0
        with tempfile.TemporaryDirectory(prefix="aurora-pycompile-") as tmpdir:
            for idx, py_file in enumerate(py_files):
                rel = py_file.relative_to(REPO_ROOT)
                cfile = os.path.join(tmpdir, f"m_{idx}.pyc")
                try:
                    py_compile.compile(str(py_file), cfile=cfile, doraise=True)
                except py_compile.PyCompileError as exc:
                    failed += 1
                    self.fail(f"py_compile failed for {rel}: {exc}")

        if failed == 0:
            self.ok(f"py_compile passed for all {len(py_files)} Python files")


def configure_console_streams() -> None:
    """Safely configure stdout/stderr to UTF-8 with replacement so CP437/GBK consoles never crash."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def main() -> int:
    configure_console_streams()
    parser = argparse.ArgumentParser(description="Verify Aurora Science CLI Statusline repository integrity.")
    parser.add_argument(
        "--allow-pending",
        action="store_true",
        help="Downgrade missing parallel-deliverable files (cli/aurora.cjs, i.ps1, i.sh) from FAIL to WARN.",
    )
    args = parser.parse_args()

    print(f"Aurora Science CLI Statusline Verifier -- repo: {REPO_ROOT}")
    v = Verifier(strict=not args.allow_pending)
    manifest = v.check_manifest()
    if manifest is not None:
        v.check_font_sync(manifest)
        v.check_fonts_cmap_and_metrics(manifest)
        v.check_cross_file_declarations(manifest)
        v.check_palette_rgb_sync(manifest)
    v.check_encoding_and_eol()
    v.check_py_compile()

    print("\n" + "=" * 68)
    print(f"Summary: {len(v.errors)} error(s), {len(v.warnings)} warning(s), {len(v.infos)} info notice(s)")
    if v.errors:
        print("Result: FAILED")
        return 1
    print("Result: PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
