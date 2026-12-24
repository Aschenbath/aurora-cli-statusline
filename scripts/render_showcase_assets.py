#!/usr/bin/env python3
"""Render ultra-crisp 2x Retina (1720px) lossless Animated WebP showcase assets.

Loads the real repo fonts (`font/ScienceLabBar.ttf`, `font/AuroraMono-Regular.ttf`,
`font/AuroraMono-Bold.ttf`) in headless Chromium via Playwright at device_scale_factor=2,
renders all 11 README showcases with high-contrast dark obsidian backdrops and large
close-up glyphs, and encodes 24-bit Animated WebP files into `assets/*.webp`.

Usage:
    python scripts/render_showcase_assets.py              # render all 11 assets
    python scripts/render_showcase_assets.py hero palettes # render selected keys
"""

from __future__ import annotations

import functools
import http.server
import io
import os
import pathlib
import socketserver
import sys
import threading
import time
from typing import Any

from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS_DIR = REPO_ROOT / "assets"

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]


def find_browser_executable() -> str | None:
    for path in CHROME_CANDIDATES:
        if os.path.isfile(path):
            return path
    return None


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        pass


def start_static_server(root: pathlib.Path) -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(_QuietHandler, directory=str(root))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


# Shared HTML harness embedding exact PUA codepoints and 7-palette contract from spec/theme-manifest.json
SHOWCASE_HTML = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: "ScienceLabBar";
    src: url("/font/ScienceLabBar.ttf") format("truetype");
    font-weight: normal;
    font-style: normal;
  }
  @font-face {
    font-family: "AuroraMono";
    src: url("/font/AuroraMono-Regular.ttf") format("truetype");
    font-weight: 400;
    font-style: normal;
  }
  @font-face {
    font-family: "AuroraMono";
    src: url("/font/AuroraMono-Bold.ttf") format("truetype");
    font-weight: 700;
    font-style: normal;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  html, body {
    background: #090c14;
    color: #edf2ff;
    font-family: "AuroraMono", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
    overflow: hidden;
  }

  .canvas {
    width: 860px;
    padding: 16px;
    background:
      radial-gradient(ellipse 68% 58% at 14% 0%, rgba(148, 226, 213, 0.14), transparent 65%),
      radial-gradient(ellipse 60% 54% at 88% 4%, rgba(203, 166, 247, 0.13), transparent 64%),
      radial-gradient(ellipse 58% 50% at 50% 100%, rgba(137, 180, 250, 0.10), transparent 68%),
      #0a0d16;
  }

  .window {
    background: #111522;
    border: 1px solid rgba(186, 204, 245, 0.18);
    border-radius: 14px;
    overflow: hidden;
    box-shadow:
      0 14px 36px rgba(0, 0, 0, 0.55),
      inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }

  .titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 16px;
    background: linear-gradient(180deg, #181d2f 0%, #131726 100%);
    border-bottom: 1px solid rgba(186, 204, 245, 0.12);
  }

  .tb-left {
    display: flex;
    align-items: center;
    gap: 11px;
  }

  .dots {
    display: flex;
    gap: 7px;
  }
  .dot { width: 11px; height: 11px; border-radius: 50%; }
  .dot.r { background: #f38ba8; }
  .dot.y { background: #f9e2af; }
  .dot.g { background: #a6e3a1; }

  .tb-title {
    font-size: 13.5px;
    font-weight: 700;
    color: #e6ecff;
    letter-spacing: 0.01em;
  }

  .tb-pill {
    font-family: "AuroraMono", monospace;
    font-size: 12px;
    font-weight: 700;
    color: #94e2d5;
    background: rgba(148, 226, 213, 0.10);
    border: 1px solid rgba(148, 226, 213, 0.30);
    border-radius: 999px;
    padding: 3px 11px;
  }

  .tb-pill.purple {
    color: #e0a8f8;
    background: rgba(224, 168, 248, 0.10);
    border-color: rgba(224, 168, 248, 0.30);
  }

  .tb-pill.peach {
    color: #fab387;
    background: rgba(250, 179, 135, 0.11);
    border-color: rgba(250, 179, 135, 0.34);
  }

  .sci {
    font-family: "ScienceLabBar", "AuroraMono", monospace;
    font-variant-ligatures: none;
    letter-spacing: 0;
    display: inline-block;
    line-height: 1;
    vertical-align: -0.06em;
  }

  .mono {
    font-family: "AuroraMono", "Segoe UI", "Microsoft YaHei UI", monospace;
  }

  .sans {
    font-family: "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  }

  /* Provider mini icons (crisp inline SVG) */
  .prov-icon {
    display: inline-flex;
    align-items: center;
    vertical-align: -0.14em;
    margin-right: 4px;
  }

  /* ── 1. HERO ── */
  .hero-body {
    padding: 18px 20px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .hero-main-panel {
    background: linear-gradient(180deg, #161b2c 0%, #121625 100%);
    border: 1px solid rgba(148, 226, 213, 0.24);
    border-radius: 12px;
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 13px;
    box-shadow: inset 0 0 0 1px rgba(255,255,255,0.03);
  }

  .sl-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    white-space: nowrap;
  }

  .sl-left, .sl-right {
    display: flex;
    align-items: center;
    gap: 9px;
  }

  .hero-row1 { font-size: 20px; }
  .hero-row2 { font-size: 20px; }
  .hero-bar  { font-size: 23px; }
  .hero-badge { font-size: 22px; }
  .hero-tps  { font-size: 21px; }

  .hero-highlights {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .hl-card {
    background: #141929;
    border: 1px solid rgba(186, 204, 245, 0.14);
    border-radius: 10px;
    padding: 10px 13px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .hl-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 700;
  }

  .hl-tag {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 999px;
    font-family: "AuroraMono", monospace;
    font-weight: 700;
  }

  .hl-bar {
    font-size: 19px;
    line-height: 1.1;
  }

  .hero-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 2px;
    font-size: 12.5px;
    color: #a6b0cf;
  }

  .kbd {
    display: inline-block;
    font-family: "AuroraMono", monospace;
    font-size: 11.5px;
    font-weight: 700;
    color: #94e2d5;
    background: rgba(148, 226, 213, 0.11);
    border: 1px solid rgba(148, 226, 213, 0.28);
    border-radius: 5px;
    padding: 1px 6px;
    margin: 0 2px;
  }

  /* ── 2. TUI /bar STUDIO ── */
  .tui-body {
    padding: 14px 18px 15px;
    display: flex;
    flex-direction: column;
    gap: 11px;
  }

  .tui-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .tui-tabs {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: nowrap;
    font-size: 12.5px;
  }

  .tui-tab {
    padding: 4px 10px;
    border-radius: 7px;
    color: #9ba5c4;
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(186,204,245,0.10);
    font-weight: 600;
  }

  .tui-tab.active {
    color: #0b0e17;
    background: #94e2d5;
    border-color: #94e2d5;
    font-weight: 700;
  }

  .tui-banner {
    font-size: 12.5px;
    color: #fab387;
    background: rgba(250, 179, 135, 0.09);
    border: 1px solid rgba(250, 179, 135, 0.25);
    border-radius: 8px;
    padding: 6px 12px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .tui-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px 14px;
    padding: 4px 0;
  }

  .tui-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 11px;
    border-radius: 8px;
    background: rgba(255,255,255,0.02);
    border: 1px solid rgba(186,204,245,0.07);
    font-size: 13.5px;
  }

  .tui-item.sel {
    background: rgba(148, 226, 213, 0.12);
    border-color: rgba(148, 226, 213, 0.45);
    box-shadow: 0 0 0 1px rgba(148, 226, 213, 0.16);
  }

  .tui-item-left {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .tui-idx {
    font-family: "AuroraMono", monospace;
    font-size: 12px;
    color: #7f89aa;
    width: 22px;
  }
  .tui-item.sel .tui-idx { color: #94e2d5; font-weight: 700; }

  .tui-name {
    font-weight: 700;
    color: #dce4fb;
    font-size: 13.5px;
  }
  .tui-item.sel .tui-name { color: #ffffff; }

  .tui-slug {
    font-family: "AuroraMono", monospace;
    font-size: 11.5px;
    color: #828cae;
  }

  .tui-mini-bar {
    font-size: 16.5px;
    flex-shrink: 0;
  }

  .tui-live-box {
    background: #151a2b;
    border: 1px solid rgba(137, 180, 250, 0.25);
    border-radius: 10px;
    padding: 13px 16px;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .tui-live-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: #9ba5c4;
  }

  .tui-help {
    font-size: 12px;
    color: #8e98b8;
    display: flex;
    justify-content: space-between;
    border-top: 1px solid rgba(186,204,245,0.10);
    padding-top: 9px;
  }

  /* ── 3. PALETTES (6 dark + 1 light latte) ── */
  .pal-list {
    padding: 14px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .pal-card {
    border-radius: 10px;
    padding: 10px 14px;
    border: 1px solid rgba(186,204,245,0.14);
    border-left-width: 4px;
    background: #151a2a;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .pal-card.light {
    background: #eff1f5;
    border-color: rgba(76, 79, 105, 0.22);
    color: #303446;
  }

  .pal-card.active-ring {
    box-shadow: 0 0 0 1.5px rgba(148, 226, 213, 0.55);
  }

  .pal-row1 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 14.5px;
  }

  .pal-row2 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 15px;
  }

  .swatches {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .swatch {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.25);
  }
  .pal-card.light .swatch { border-color: rgba(0,0,0,0.16); }

  /* ── 4. VECTOR VS PIXEL ── */
  .vvp-body {
    padding: 16px 18px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .vvp-cols-head {
    display: grid;
    grid-template-columns: 164px 1fr 1fr;
    gap: 12px;
    align-items: center;
    padding: 0 2px;
  }

  .vvp-col-badge {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
  }

  .vvp-col-badge.vec {
    background: rgba(148, 226, 213, 0.11);
    border: 1px solid rgba(148, 226, 213, 0.34);
    color: #94e2d5;
  }

  .vvp-col-badge.pix {
    background: rgba(250, 179, 135, 0.12);
    border: 1px solid rgba(250, 179, 135, 0.36);
    color: #fab387;
  }

  .vvp-row {
    display: grid;
    grid-template-columns: 164px 1fr 1fr;
    gap: 12px;
    align-items: center;
    background: #141929;
    border: 1px solid rgba(186,204,245,0.12);
    border-radius: 10px;
    padding: 11px 12px;
  }

  .vvp-cell {
    background: #0e121f;
    border: 1px solid rgba(186,204,245,0.09);
    border-radius: 8px;
    padding: 9px 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 25px;
    line-height: 1;
  }

  /* ── 5. THREE CLI SYNC ── */
  .sync-body {
    padding: 15px 18px 17px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .sync-hub {
    background: linear-gradient(90deg, rgba(148,226,213,0.12), rgba(137,180,250,0.12), rgba(224,168,248,0.12));
    border: 1px solid rgba(148,226,213,0.30);
    border-radius: 10px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
  }

  .cli-card {
    background: #141929;
    border: 1px solid rgba(186,204,245,0.14);
    border-radius: 11px;
    overflow: hidden;
  }

  .cli-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 14px;
    background: #191f33;
    border-bottom: 1px solid rgba(186,204,245,0.10);
    font-size: 12.5px;
    font-weight: 700;
  }

  .cli-card-body {
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 17px;
  }

  /* ── 6. BAR GALLERIES (Vol.1 & Vol.2) ── */
  .gal-body {
    padding: 14px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 11px;
  }

  .gal-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .bar-card {
    background: #141929;
    border: 1px solid rgba(186,204,245,0.14);
    border-radius: 11px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bar-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .bar-card-title {
    font-size: 14.5px;
    font-weight: 700;
    color: #edf2ff;
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .bar-cmd {
    font-family: "AuroraMono", monospace;
    font-size: 11.5px;
    font-weight: 700;
    color: #94e2d5;
    background: rgba(148,226,213,0.10);
    border: 1px solid rgba(148,226,213,0.26);
    padding: 2px 8px;
    border-radius: 6px;
  }

  .bar-stage {
    background: #0d111d;
    border: 1px solid rgba(186,204,245,0.09);
    border-radius: 8px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .bar-glyphs {
    font-size: 22px;
    line-height: 1;
  }

  .bar-pct {
    font-family: "AuroraMono", monospace;
    font-size: 13.5px;
    font-weight: 700;
    color: #f9d295;
    white-space: nowrap;
  }

  .bar-desc {
    font-size: 12px;
    color: #9aa4c2;
    line-height: 1.35;
  }

  /* ── 7. BADGES & TPS METERS ── */
  .bm-section-title {
    font-size: 13px;
    font-weight: 700;
    color: #94e2d5;
    letter-spacing: 0.02em;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2px 2px 0;
  }

  .badge-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .meter-grid-4 {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .meter-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .bm-card {
    background: #141929;
    border: 1px solid rgba(186,204,245,0.14);
    border-radius: 10px;
    padding: 11px 13px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bm-preview-pair {
    display: flex;
    align-items: center;
    justify-content: space-around;
    background: #0d111d;
    border: 1px solid rgba(186,204,245,0.09);
    border-radius: 8px;
    padding: 10px 8px;
  }

  .bm-glyph-slot {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }

  .bm-glyph {
    font-size: 29px;
    line-height: 1;
  }

  .bm-mode-lbl {
    font-size: 10.5px;
    color: #7d87a8;
    font-family: "AuroraMono", monospace;
    font-weight: 700;
  }

  .bm-sep {
    width: 1px;
    height: 36px;
    background: rgba(186,204,245,0.14);
  }
</style>
</head>
<body>
<div class="canvas" id="root"></div>
<script>
const PIXEL_RANGE_TABLE = [
  [0xE900, 0xE90F, 0xEC90], [0xE920, 0xE92F, 0xECA0], [0xE940, 0xE950, 0xECB0],
  [0xE960, 0xE970, 0xECC1], [0xE980, 0xE99F, 0xECD2], [0xE9A0, 0xE9A3, 0xECF2],
  [0xE9A8, 0xE9AF, 0xECF6], [0xE9B0, 0xE9CF, 0xECFE], [0xE9D0, 0xE9EF, 0xED1E],
  [0xE9F0, 0xE9F7, 0xED3E], [0xEA00, 0xEA0F, 0xED46], [0xEA10, 0xEA1F, 0xED56],
  [0xEA20, 0xEA3F, 0xED66], [0xEA50, 0xEA6F, 0xED86], [0xEA70, 0xEA7F, 0xEDA6],
  [0xEA80, 0xEA90, 0xEDB6], [0xEAA0, 0xEAB0, 0xEDC7], [0xEAC0, 0xEAD0, 0xEDD8],
  [0xEAE0, 0xEAFF, 0xEDE9], [0xEB00, 0xEB1F, 0xEE09], [0xEB20, 0xEB38, 0xEE29],
  [0xEB40, 0xEB50, 0xEE42], [0xEB60, 0xEB70, 0xEE53], [0xEB80, 0xEB91, 0xEE64],
  [0xEBA0, 0xEBB3, 0xEE76], [0xEBC0, 0xEBCF, 0xEE8A], [0xEBD0, 0xEBEF, 0xEE9A],
  [0xEBF0, 0xEC0F, 0xEEBA], [0xEC10, 0xEC2F, 0xEEDA], [0xEC30, 0xEC3F, 0xEEFA],
  [0xEC40, 0xEC4F, 0xEF0A], [0xEC50, 0xEC5F, 0xEF1A], [0xEC60, 0xEC7F, 0xEF2A],
  [0xEC80, 0xEC8F, 0xEF4A],
];

function toPixelCp(cp) {
  let lo = 0, hi = PIXEL_RANGE_TABLE.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const r = PIXEL_RANGE_TABLE[mid];
    if (cp < r[0]) hi = mid - 1;
    else if (cp > r[1]) lo = mid + 1;
    else return r[2] + (cp - r[0]);
  }
  return cp;
}

function glyphStr(pixel, ...cps) {
  return String.fromCodePoint(...(pixel ? cps.map(toPixelCp) : cps));
}

const PALETTES = {
  aurora: {
    id: "aurora", name: "极光暮夜", theme: "dark", accent: "#94e2d5",
    stops: [[148,226,213], [137,180,250], [224,168,248], [243,139,168]],
    danger: [[243,139,168], [250,179,135], [243,139,168], [220,90,126]],
    ecg: [[148,226,213], [166,227,161], [148,226,213], [137,180,250]],
    dim: [88,96,124], tip: [248,251,255],
    text: { model: "#f4f7ff", effort: "#f5c2e7", ctx: "#94e2d5", tokens: "#89b4fa", pctOk: "#f9d295", cache: "#a6e3a1", tps: "#94e2d5", avg: "#f9e2af", provider: "#c5cde8", muted: "#9aa4c4" },
  },
  borealis: {
    id: "borealis", name: "翡翠北极光", theme: "dark", accent: "#6ef2c8",
    stops: [[168,249,162], [110,242,200], [116,215,255], [147,180,255]],
    danger: [[243,139,168], [250,179,135], [243,139,168], [220,90,126]],
    ecg: [[168,249,162], [110,242,200], [116,215,255], [168,249,162]],
    dim: [76,98,108], tip: [242,255,248],
    text: { model: "#ecfaf5", effort: "#a8f9a2", ctx: "#6ef2c8", tokens: "#74d7ff", pctOk: "#e8f6b0", cache: "#a8f9a2", tps: "#6ef2c8", avg: "#e8f6b0", provider: "#b8d6d0", muted: "#88a8a6" },
  },
  corona: {
    id: "corona", name: "磁暴红极光", theme: "dark", accent: "#ff9bb3",
    stops: [[255,216,158], [255,155,179], [247,120,186], [198,149,255]],
    danger: [[255,118,138], [255,178,128], [255,118,138], [230,88,116]],
    ecg: [[255,216,158], [255,172,188], [247,120,186], [198,149,255]],
    dim: [98,86,118], tip: [255,246,244],
    text: { model: "#f5f0ee", effort: "#f778ba", ctx: "#ffd89e", tokens: "#ff9bb3", pctOk: "#ffe2a8", cache: "#b8ebc6", tps: "#ffd89e", avg: "#ffe2a8", provider: "#d0c2dc", muted: "#a69ab8" },
  },
  glacier: {
    id: "glacier", name: "极夜冰川", theme: "dark", accent: "#82c8ff",
    stops: [[142,240,232], [130,200,255], [165,180,252], [196,181,253]],
    danger: [[243,139,168], [250,179,135], [243,139,168], [215,92,128]],
    ecg: [[142,240,232], [166,235,218], [130,200,255], [165,180,252]],
    dim: [82,96,124], tip: [242,248,255],
    text: { model: "#eef4ff", effort: "#c4b5fd", ctx: "#8ef0e8", tokens: "#82c8ff", pctOk: "#f8e4b0", cache: "#a6ebd0", tps: "#8ef0e8", avg: "#f8e4b0", provider: "#c0d0e8", muted: "#8ea0be" },
  },
  sakura: {
    id: "sakura", name: "夜樱星云", theme: "dark", accent: "#ff92c2",
    stops: [[255,196,221], [255,146,194], [212,165,255], [154,200,255]],
    danger: [[255,118,148], [255,174,158], [255,118,148], [225,84,122]],
    ecg: [[255,196,221], [212,165,255], [154,200,255], [255,146,194]],
    dim: [98,86,118], tip: [255,244,252],
    text: { model: "#f8f0f8", effort: "#ff92c2", ctx: "#ffc4dd", tokens: "#9ac8ff", pctOk: "#fce2b8", cache: "#b8eed0", tps: "#ffc4dd", avg: "#fce2b8", provider: "#d2c0e0", muted: "#a494bc" },
  },
  mono: {
    id: "mono", name: "月光银盐", theme: "dark", accent: "#d6e2f2",
    stops: [[244,247,255], [200,211,232], [154,168,196], [220,232,245]],
    danger: [[243,139,168], [250,179,135], [243,139,168], [215,85,120]],
    ecg: [[244,247,255], [206,224,232], [244,247,255], [186,198,220]],
    dim: [84,92,112], tip: [255,255,255],
    text: { model: "#f4f7ff", effort: "#e4d6f0", ctx: "#d6e2f2", tokens: "#c0d0e8", pctOk: "#eae2cc", cache: "#a6e3a1", tps: "#d6e2f2", avg: "#eae2cc", provider: "#c6cee2", muted: "#8c96ae" },
  },
  latte: {
    id: "latte", name: "白昼浅底", theme: "light", accent: "#1e66f5",
    stops: [[4,165,229], [30,102,245], [136,57,239], [210,15,57]],
    danger: [[210,15,57], [223,142,29], [210,15,57], [190,18,60]],
    ecg: [[23,146,153], [64,160,43], [23,146,153], [30,102,245]],
    dim: [154,158,176], tip: [30,32,48],
    text: { model: "#2c3044", effort: "#8839ef", ctx: "#179299", tokens: "#1e66f5", pctOk: "#b86d0b", cache: "#358a24", tps: "#179299", avg: "#b86d0b", provider: "#4c4f69", muted: "#6c6f85" },
  },
};

const BARS = [
  { id: "pcb",      num: "01", name: "PCB 示波电路板",    desc: "45° 印刷电路走线 + 焊盘过孔光脉冲，消耗段暗铜断路",           vol: 1, pct: 34 },
  { id: "dna",      num: "02", name: "DNA 双螺旋",        desc: "3 碱基对立体旋转双链，消耗后退成暗影空壳双链",                vol: 1, pct: 38 },
  { id: "ecg",      num: "03", name: "心电监护仪 ECG",     desc: "真实 P-QRS-T 窦性心律流动，耗尽拉直成虚线基线",               vol: 1, pct: 32 },
  { id: "quantum",  num: "04", name: "量子干涉波包",       desc: "薛定谔包络驻波高频振荡，消耗坍缩成本征基线",                  vol: 1, pct: 36 },
  { id: "solenoid", num: "05", name: "粒子对撞电磁线圈",   desc: "斜绕螺线管包裹高能粒子束飞驰，消耗段断电暗灰",                vol: 1, pct: 40 },
  { id: "vernier",  num: "06", name: "实验室游标刻度尺",   desc: "精密三级动刻度 + 菱形游标指针，极简胶片风格",                 vol: 1, pct: 35 },
  { id: "eye",      num: "07", name: "高速差分眼图",       desc: "SerDes 交叉菱形眼图 + 时钟刻度，消耗拉低 0V 基线",            vol: 2, pct: 34 },
  { id: "fiber",    num: "08", name: "光纤全反射波导",     desc: "纤壁 45° 锯齿全反射光束 + 撞壁光斑，消耗变空纤芯",            vol: 2, pct: 38 },
  { id: "tape",     num: "09", name: "图灵穿孔纸带",       desc: "阿波罗计算机双轨穿孔带 + 中轴导孔滚过，像素风绝杀",           vol: 2, pct: 30 },
  { id: "polymer",  num: "10", name: "共轭苯环碳链",       desc: "六元苯环串联锯齿共轭双键碳骨架（生化双绝）",                  vol: 2, pct: 36 },
  { id: "axon",     num: "11", name: "神经元髓鞘传导",     desc: "胶囊髓鞘 + 郎飞结动作电位电光跳跃，消耗回静息态",             vol: 2, pct: 42 },
  { id: "chirp",    num: "12", name: "LIGO 引力波啁啾",    desc: "左疏右密三级变频啁啾波，逼近消耗高频震颤",                    vol: 2, pct: 35 },
  { id: "vortex",   num: "13", name: "卡门涡街",           desc: "上下交错反向旋转涡旋沿尾流漂移，消耗归于层流",                vol: 2, pct: 38 },
  { id: "gears",    num: "14", name: "透明咬合齿轮链",     desc: "奇偶格正反转严丝合缝真实啮合，消耗停摆为空齿廓",              vol: 2, pct: 32 },
  { id: "feynman",  num: "15", name: "费曼粒子传播子",     desc: "费米子世界线 + 波浪光子交换 + 碰撞星芒顶角",                  vol: 2, pct: 36 },
  { id: "warp",     num: "16", name: "曲速星轨",           desc: "多层长短光速星轨彗尾飞驰，消耗退回静谧深空星点",              vol: 2, pct: 40 },
];

const BADGES = [
  { id: "atom",     name: "卢瑟福原子核",   desc: "3 椭圆轨道 + 电子公转",  cells: 2, col: "#94e2d5", vol: 1 },
  { id: "planet",   name: "黑洞吸积盘",     desc: "Gargantua 吸积环公转",   cells: 2, col: "#e0a8f8", vol: 1 },
  { id: "cradle",   name: "牛顿摆",         desc: "4 颗钢球动量守恒碰撞",   cells: 2, col: "#f9e2af", vol: 1 },
  { id: "radar",    name: "实验室圆盘雷达", desc: "双距环 + 旋转扫描回波",  cells: 2, col: "#a6e3a1", vol: 1 },
  { id: "benzene",  name: "苯环共轭 π 键",  desc: "六元苯环双键共振",       cells: 1, col: "#fab387", vol: 1 },
  { id: "isotope",  name: "同位素核能三叶", desc: "核能三叶高速自转",       cells: 1, col: "#f38ba8", vol: 1 },
  { id: "helix",    name: "竖版迷你 DNA",   desc: "竖立双螺旋基因挂件",     cells: 1, col: "#a6e3a1", vol: 2 },
  { id: "prism",    name: "牛顿三棱镜色散", desc: "白光折射为三束光谱",     cells: 2, col: "#e0a8f8", vol: 2 },
  { id: "pulsar",   name: "灯塔脉冲星",     desc: "中子星双极光束扫射",     cells: 2, col: "#f38ba8", vol: 2 },
  { id: "pendulum", name: "混沌双摆",       desc: "双连杆摆球非周期甩动",   cells: 2, col: "#f9e2af", vol: 2 },
  { id: "magnet",   name: "磁场双极子",     desc: "条形磁芯 + 扩散磁感线",  cells: 1, col: "#fab387", vol: 2 },
  { id: "crystal",  name: "3D 旋转晶格",    desc: "正八面体晶胞 3D 自转",   cells: 1, col: "#89b4fa", vol: 2 },
];

const TPS_METERS = [
  { id: "ecg",    name: "迷你心电示波器", desc: "4 格心电，TPS 越高心率越快", tps: 86, col: "#94e2d5", vol: 1 },
  { id: "fft",    name: "8 通道科研频谱", desc: "4 格双列细柱随吐字起伏",     tps: 78, col: "#89b4fa", vol: 1 },
  { id: "gyro",   name: "离心机转子",     desc: "1 格紧凑高速旋转涡轮",       tps: 92, col: "#a6e3a1", vol: 1 },
  { id: "cradle", name: "牛顿摆节拍器",   desc: "2 格摆动节拍随吐字加速",     tps: 68, col: "#f9e2af", vol: 1 },
  { id: "osc",    name: "李萨如示波驻波", desc: "4 格双频相干正弦驻波",       tps: 84, col: "#e0a8f8", vol: 2 },
  { id: "gauge",  name: "模拟指针转速表", desc: "2 格半圆表盘随 TPS 甩针",    tps: 96, col: "#fab387", vol: 2 },
  { id: "binary", name: "矩阵 LED 流水灯",desc: "2 格 3×3 二进制点阵跳动",    tps: 74, col: "#94e2d5", vol: 2 },
];

function lerp(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}
function grad(stops, pos) {
  const n = stops.length;
  const w = ((pos % 1) + 1) % 1;
  const s = w * n;
  const i = Math.floor(s) % n;
  return lerp(stops[i], stops[(i + 1) % n], s - Math.floor(s));
}
function rgb(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

function renderBar(kind, width, usedPct, phaseVal, opts = {}) {
  const pal = PALETTES[opts.palette || "aurora"];
  const pixel = !!opts.pixel;
  const lowRed = opts.lowRed !== false;
  const barMode = opts.barMode || "drain";
  const clamped = Math.max(0, Math.min(100, usedPct));
  const fillPct = barMode === "used" ? clamped : (100 - clamped);
  let filled = Math.round((fillPct / 100) * width);
  if (fillPct > 0 && filled === 0) filled = 1;
  if (fillPct < 100 && filled === width && width > 1) filled = width - 1;

  const isCritical = lowRed && clamped >= 80;
  const stops = isCritical ? pal.danger : (kind === "ecg" ? pal.ecg : pal.stops);
  const step = ((Math.floor(phaseVal) % 16) + 16) % 16;
  const pulse = 0.35 + 0.35 * Math.sin(phaseVal * 0.55);
  const breath = isCritical ? (0.76 + 0.24 * Math.sin(phaseVal * 0.7)) : 1.0;
  let chirpPh = ((-step % 8) + 8) % 8;

  let html = '<span class="sci">';
  for (let i = 0; i < width; i++) {
    const t = width <= 1 ? 0 : i / (width - 1);
    const lit = i < filled;
    const isTip = i === filled - 1 && filled < width;
    let cp = 0x2500;

    if (kind === "dna") cp = (lit ? 0xE900 : 0xE920) + (((i * 4 - step) % 16) + 16) % 16;
    else if (kind === "ecg") cp = lit ? (0xE940 + (((i * 4 + step) % 16) + 16) % 16) : 0xE950;
    else if (kind === "quantum") cp = lit ? (0xE960 + (((i * 4 - step) % 16) + 16) % 16) : 0xE970;
    else if (kind === "solenoid") cp = (lit ? 0xE980 : 0xE990) + (((-step) % 16) + 16) % 16;
    else if (kind === "vernier") cp = isTip ? 0xE9A2 : (lit ? (i % 4 === 0 ? 0xE9A1 : 0xE9A0) : 0xE9A3);
    else if (kind === "pcb") cp = (lit ? 0xE9A8 : 0xE9AC) + (((i - Math.floor(step / 4)) % 4) + 4) % 4;
    else if (kind === "eye") cp = lit ? (0xEA80 + (((i * 8 - step) % 16) + 16) % 16) : 0xEA90;
    else if (kind === "fiber") cp = lit ? (0xEAA0 + (((i * 8 - step) % 16) + 16) % 16) : 0xEAB0;
    else if (kind === "tape") cp = lit ? (0xEAC0 + (((i * 4 - step) % 16) + 16) % 16) : 0xEAD0;
    else if (kind === "polymer") cp = (lit ? 0xEAE0 : 0xEAF0) + (((i * 4 - step) % 16) + 16) % 16;
    else if (kind === "axon") cp = (lit ? 0xEB00 : 0xEB10) + (((i * 8 - step) % 16) + 16) % 16;
    else if (kind === "chirp") {
      if (lit) {
        const frac = filled <= 1 ? 1 : i / (filled - 1);
        const tier = isCritical ? 2 : (frac < 0.36 ? 0 : (frac < 0.72 ? 1 : 2));
        cp = 0xEB20 + tier * 8 + (chirpPh % 8);
        chirpPh = (chirpPh + (tier === 0 ? 2 : (tier === 1 ? 4 : 8))) % 8;
      } else cp = 0xEB38;
    }
    else if (kind === "vortex") cp = lit ? (0xEB40 + (((i * 8 - step) % 16) + 16) % 16) : 0xEB50;
    else if (kind === "gears") cp = lit ? (0xEB60 + (i % 2 === 0 ? (((-step) % 16) + 16) % 16 : (((step + 8) % 16) + 16) % 16)) : 0xEB70;
    else if (kind === "feynman") cp = isTip ? 0xEB90 : (lit ? (0xEB80 + (((i * 4 - step) % 16) + 16) % 16) : 0xEB91);
    else if (kind === "warp") cp = lit ? (0xEBA0 + (((i * 4 - step) % 16) + 16) % 16) : (0xEBB0 + (i % 4));

    const ch = glyphStr(pixel, cp);
    if (lit) {
      let c = grad(stops, t * 0.85 - phaseVal * 0.025);
      if (kind === "pcb" || kind === "axon" || kind === "fiber" || kind === "feynman") {
        const wave = Math.pow(0.5 + 0.5 * Math.sin(i * 0.65 - phaseVal * 0.6), 5);
        c = lerp(c, pal.tip, wave * 0.5);
      }
      if (isCritical) c = [Math.round(c[0] * breath), Math.round(c[1] * breath), Math.round(c[2] * breath)];
      if (isTip) c = lerp(c, pal.tip, (kind === "vernier" || kind === "feynman") ? 0.78 : pulse);
      html += `<span style="color:${rgb(c)}">${ch}</span>`;
    } else {
      html += `<span style="color:${rgb(pal.dim)}">${ch}</span>`;
    }
  }
  html += "</span>";
  return html;
}

function renderBadge(id, phaseVal, colorHex, pixel = false) {
  const f16 = ((Math.floor(phaseVal) % 16) + 16) % 16;
  const f8 = ((Math.floor(phaseVal * 0.5) % 8) + 8) % 8;
  let str = "";
  if (id === "atom") str = glyphStr(pixel, 0xE9B0 + f16, 0xE9C0 + f16);
  else if (id === "planet") str = glyphStr(pixel, 0xE9D0 + f16, 0xE9E0 + f16);
  else if (id === "cradle") str = glyphStr(pixel, 0xEA50 + f16, 0xEA60 + f16);
  else if (id === "radar") str = glyphStr(pixel, 0xEA20 + f16, 0xEA30 + f16);
  else if (id === "benzene") str = glyphStr(pixel, 0xE9F0 + f8);
  else if (id === "isotope") str = glyphStr(pixel, 0xEA70 + f16);
  else if (id === "helix") str = glyphStr(pixel, 0xEBC0 + f16);
  else if (id === "prism") str = glyphStr(pixel, 0xEBD0 + f16, 0xEBE0 + f16);
  else if (id === "pulsar") str = glyphStr(pixel, 0xEBF0 + f16, 0xEC00 + f16);
  else if (id === "pendulum") str = glyphStr(pixel, 0xEC10 + f16, 0xEC20 + f16);
  else if (id === "magnet") str = glyphStr(pixel, 0xEC30 + f16);
  else if (id === "crystal") str = glyphStr(pixel, 0xEC40 + f16);
  return `<span class="sci" style="color:${colorHex}">${str}</span>`;
}

function renderTps(id, tpsVal, phaseVal, colorHex, pixel = false) {
  const f16 = ((Math.floor(phaseVal) % 16) + 16) % 16;
  if (id === "ecg") {
    let s = "";
    for (let i = 0; i < 4; i++) s += glyphStr(pixel, 0xE940 + (((i * 4 + f16) % 16) + 16) % 16);
    return `<span class="sci" style="color:${colorHex}">${s}</span>`;
  }
  if (id === "fft") {
    let s = "";
    const norm = Math.min(1, tpsVal / 90);
    for (let i = 0; i < 4; i++) {
      const osc = 0.5 + 0.5 * Math.sin(phaseVal * 0.75 + i * 1.45);
      const lvl = Math.min(15, Math.max(1, Math.round((0.18 + 0.82 * norm * osc) * 15)));
      s += glyphStr(pixel, 0xEA10 + lvl);
    }
    return `<span class="sci" style="color:${colorHex}">${s}</span>`;
  }
  if (id === "gyro") return `<span class="sci" style="color:${colorHex}">${glyphStr(pixel, 0xEA00 + f16)}</span>`;
  if (id === "cradle") return `<span class="sci" style="color:${colorHex}">${glyphStr(pixel, 0xEA50 + f16, 0xEA60 + f16)}</span>`;
  if (id === "osc") {
    let s = "";
    for (let i = 0; i < 4; i++) s += glyphStr(pixel, 0xEC50 + (((i * 4 + f16) % 16) + 16) % 16);
    return `<span class="sci" style="color:${colorHex}">${s}</span>`;
  }
  if (id === "gauge") {
    const dyn = Math.max(18, Math.min(118, tpsVal + Math.round(20 * Math.sin(phaseVal * 0.4))));
    const lvl = Math.min(15, Math.max(1, Math.round((dyn / 120) * 15)));
    return `<span class="sci" style="color:${colorHex}">${glyphStr(pixel, 0xEC60 + lvl, 0xEC70 + lvl)}</span>`;
  }
  if (id === "binary") {
    const f2 = (f16 + 7) % 16;
    return `<span class="sci" style="color:${colorHex}">${glyphStr(pixel, 0xEC80 + f16, 0xEC80 + f2)}</span>`;
  }
  return "";
}

function providerSvg(kind, size = 15) {
  if (kind === "anthropic") {
    return `<span class="prov-icon"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="M12 2.5V21.5M4.2 7L19.8 17M19.8 7L4.2 17" stroke="#94e2d5" stroke-width="2.4" stroke-linecap="round"/></svg></span>`;
  }
  if (kind === "openai") {
    return `<span class="prov-icon"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" stroke="#a6e3a1" stroke-width="2.1"/><path d="M12 4.5v15M5.5 8.2l13 7.6M18.5 8.2l-13 7.6" stroke="#a6e3a1" stroke-width="1.6"/></svg></span>`;
  }
  return `<span class="prov-icon"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="M12 2.8L14.9 9.1L21.2 12L14.9 14.9L12 21.2L9.1 14.9L2.8 12L9.1 9.1Z" fill="#89b4fa"/></svg></span>`;
}

function renderStatusLines(cfg, frame, fontSize = 18, barSize = 20) {
  const pal = PALETTES[cfg.palette || "aurora"];
  const t = pal.text;
  const barHtml = renderBar(cfg.bar, cfg.barWidth || 16, cfg.pct, frame, { palette: cfg.palette, pixel: cfg.pixel, barMode: cfg.barMode });
  const badgeHtml = renderBadge(cfg.badge || "atom", frame, cfg.badgeColor || pal.accent, !!cfg.pixel);
  const tpsHtml = renderTps(cfg.tpsMeter || "ecg", cfg.tps || 82, frame, t.tps, !!cfg.pixel);
  return `
    <div class="sl-row" style="font-size:${fontSize}px;">
      <div class="sl-left">
        <span style="color:${t.model};font-weight:700;">${cfg.model}</span>
        <span style="color:${t.effort};font-weight:700;">${cfg.effort || "xhigh"}</span>
        <span style="font-size:${barSize}px;">${badgeHtml}</span>
        <span style="color:${t.provider};">${providerSvg(cfg.providerIcon, Math.round(fontSize * 0.84))}${cfg.provider}</span>
      </div>
      <div class="sl-right">
        <span style="color:${t.tokens};font-weight:700;">${cfg.tokens}</span>
        <span style="color:${t.muted};font-size:${Math.round(fontSize * 0.85)}px;">tokens</span>
      </div>
    </div>
    <div class="sl-row" style="font-size:${fontSize}px;">
      <div class="sl-left">
        <span style="color:${t.ctx};font-weight:700;">${cfg.ctxLabel || "1M Context"}</span>
        <span style="font-size:${barSize}px;">${barHtml}</span>
        <span style="color:${cfg.pct >= 80 ? "#f38ba8" : t.pctOk};font-weight:700;">${cfg.pct}%</span>
        <span style="color:${t.muted};">·</span>
        <span style="color:${t.cache};font-weight:700;">cache ${cfg.cache || 94}%</span>
      </div>
      <div class="sl-right">
        <span style="font-size:${barSize}px;">${tpsHtml}</span>
        <span style="color:${t.tps};font-weight:700;">${cfg.tps} tps</span>
        <span style="color:${t.muted};font-size:${Math.round(fontSize * 0.85)}px;">avg</span>
        <span style="color:${t.avg};font-weight:700;">${cfg.avg}</span>
      </div>
    </div>
  `;
}

window.renderScene = function(scene, frame) {
  const root = document.getElementById("root");

  if (scene === "hero") {
    const heroBars = [
      { id: "pcb", label: "PCB 示波电路板", badge: "atom", tpsM: "ecg", pct: 35, tps: 82 },
      { id: "gears", label: "透明咬合齿轮链", badge: "crystal", tpsM: "gauge", pct: 35, tps: 88 },
    ];
    const active = heroBars[Math.floor(frame / 12) % heroBars.length];
    const mainLines = renderStatusLines({
      model: "Fable 5.2", effort: "xhigh", provider: "Anthropic", providerIcon: "anthropic",
      tokens: "51.52M", ctxLabel: "1M Context", pct: active.pct, cache: 94,
      tps: active.tps + (frame % 3), avg: 42,
      bar: active.id, barWidth: 16, badge: active.badge, tpsMeter: active.tpsM, palette: "aurora", pixel: false,
    }, frame, 18.5, 22);

    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">Claude Code · Aurora Science Statusline v2.2</span>
          </div>
          <span class="tb-pill">16 Bars · 12 Badges · 7 TPS · 7 Palettes</span>
        </div>
        <div class="hero-body">
          <div class="hero-main-panel">
            ${mainLines}
          </div>
          <div class="hero-highlights">
            <div class="hl-card">
              <div class="hl-head">
                <span style="color:#94e2d5;">矢量科学原版 · DNA</span>
                <span class="hl-tag" style="color:#94e2d5;background:rgba(148,226,213,0.12);">VECTOR</span>
              </div>
              <div class="hl-bar">${renderBar("dna", 14, 34, frame, { palette: "aurora", pixel: false })}</div>
            </div>
            <div class="hl-card">
              <div class="hl-head">
                <span style="color:#fab387;">8-BIT 复古像素 · 纸带</span>
                <span class="hl-tag" style="color:#fab387;background:rgba(250,179,135,0.14);">8-BIT</span>
              </div>
              <div class="hl-bar">${renderBar("tape", 14, 32, frame, { palette: "borealis", pixel: true })}</div>
            </div>
            <div class="hl-card">
              <div class="hl-head">
                <span style="color:#f38ba8;">≥80% 残血呼吸 · 引力波</span>
                <span class="hl-tag" style="color:#f38ba8;background:rgba(243,139,168,0.15);">86%</span>
              </div>
              <div class="hl-bar">${renderBar("chirp", 14, 86, frame, { palette: "aurora", pixel: false, lowRed: true })}</div>
            </div>
          </div>
          <div class="hero-footer">
            <span><span class="kbd">/bar</span> 实时预览展板 · <span class="kbd">/bar color</span> 7套极光色板 · <span class="kbd">/bar context</span> 满血/已用</span>
            <span><span class="kbd">v</span> 零重启切像素 · <span class="kbd">d</span> 一键演示</span>
          </div>
        </div>
      </div>`;
    return;
  }

  if (scene === "tui") {
    const leftBars = BARS.slice(0, 6);
    const rightBars = BARS.slice(8, 14);
    const selIdx = Math.floor(frame / 4) % 6;
    const selBar = leftBars[selIdx];
    const demoPct = [24, 38, 52, 68, 84, 35][selIdx];
    const demoTps = [64, 78, 92, 85, 58, 82][selIdx];

    const renderRow = (b, isSel) => `
      <div class="tui-item ${isSel ? "sel" : ""}">
        <div class="tui-item-left">
          <span class="tui-idx">${isSel ? "▶" : b.num}</span>
          <span class="tui-name">${b.name}</span>
          <span class="tui-slug">${b.id}</span>
        </div>
        <span class="tui-mini-bar">${renderBar(b.id, 9, isSel ? demoPct : b.pct, frame, { palette: "aurora" })}</span>
      </div>`;

    const liveLines = renderStatusLines({
      model: "Fable 5.2", effort: "xhigh", provider: "Anthropic", providerIcon: "anthropic",
      tokens: "51.40M", ctxLabel: "1M Context", pct: demoPct, cache: 94,
      tps: demoTps, avg: 54,
      bar: selBar.id, barWidth: 16, badge: "atom", tpsMeter: "ecg", palette: "aurora",
    }, frame, 16.5, 19);

    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">Claude Code · /bar Interactive Live-Preview Studio</span>
          </div>
          <span class="tb-pill">V:${selBar.id}/atom-m/ecg/r@aurora</span>
        </div>
        <div class="tui-body">
          <div class="tui-header">
            <div class="tui-tabs">
              <span class="tui-tab active">进度条 16</span>
              <span class="tui-tab">配色 8</span>
              <span class="tui-tab">Context 6</span>
              <span class="tui-tab">套装 7</span>
              <span class="tui-tab">挂件 12</span>
              <span class="tui-tab">TPS 仪 7</span>
              <span class="tui-tab">位置与开关</span>
            </div>
          </div>
          <div class="tui-banner">
            <span>● 实时演示中 — 上下键切换立即热预览，零 Token 消耗，Enter 同步三端</span>
            <span class="mono" style="font-weight:700;">[矢量原版]</span>
          </div>
          <div class="tui-grid">
            ${leftBars.map((b, idx) => renderRow(b, idx === selIdx) + renderRow(rightBars[idx], false)).join("")}
          </div>
          <div class="tui-live-box">
            <div class="tui-live-label">
              <span><b style="color:#94e2d5;">实时状态栏预览</b> · 当前选中 <b style="color:#ffffff;">${selBar.name}</b> (<code class="mono">/bar ${selBar.id}</code>)</span>
              <span class="mono" style="color:#a6e3a1;">${demoPct}% · ${demoTps} tps</span>
            </div>
            ${liveLines}
          </div>
          <div class="tui-help">
            <span>↑↓ 浏览预览 · ←/→/Tab 换页 · v 切像素 · f 满血/已用 · c 切色板 · 1-7 套装</span>
            <span>Enter 保存同步 · Esc 取消</span>
          </div>
        </div>
      </div>`;
    return;
  }

  if (scene === "palettes") {
    const rows = [
      { id: "aurora",   model: "Fable 5.2", prov: "Anthropic", icon: "anthropic", bar: "pcb",     badge: "atom",    tpsM: "ecg",    pct: 34, tps: 78 },
      { id: "borealis", model: "astra-6.3", prov: "OpenAI",    icon: "openai",    bar: "dna",     badge: "radar",   tpsM: "fft",    pct: 42, tps: 84 },
      { id: "corona",   model: "carbon",    prov: "Google",    icon: "google",    bar: "chirp",   badge: "pulsar",  tpsM: "gauge",  pct: 58, tps: 88 },
      { id: "glacier",  model: "Fable 5.2", prov: "Anthropic", icon: "anthropic", bar: "fiber",   badge: "crystal", tpsM: "osc",    pct: 28, tps: 92 },
      { id: "sakura",   model: "astra-6.3", prov: "OpenAI",    icon: "openai",    bar: "polymer", badge: "planet",  tpsM: "ecg",    pct: 48, tps: 76 },
      { id: "mono",     model: "carbon",    prov: "Google",    icon: "google",    bar: "vernier", badge: "cradle",  tpsM: "binary", pct: 36, tps: 81 },
      { id: "latte",    model: "Fable 5.2", prov: "Anthropic", icon: "anthropic", bar: "gears",   badge: "atom",    tpsM: "gauge",  pct: 32, tps: 86 },
    ];
    const activeIdx = Math.floor(frame / 3) % rows.length;
    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">7 套极光光谱色板 · 6 暗底清透极光 + 1 浅底白昼护眼（+ auto 明暗自适应）</span>
          </div>
          <span class="tb-pill">/bar color · 按 c 切换</span>
        </div>
        <div class="pal-list">
          ${rows.map((r, idx) => {
            const pal = PALETTES[r.id];
            const t = pal.text;
            const isLight = pal.theme === "light";
            const sw = pal.stops.map(c => `<span class="swatch" style="background:${rgb(c)}"></span>`).join("");
            return `
              <div class="pal-card ${isLight ? "light" : ""} ${idx === activeIdx ? "active-ring" : ""}" style="border-left-color:${pal.accent};">
                <div class="pal-row1">
                  <div class="sl-left" style="gap:10px;">
                    <span class="mono" style="font-weight:700;color:${pal.accent};min-width:72px;">${pal.id}</span>
                    <span style="font-weight:700;color:${t.model};min-width:86px;">${pal.name}</span>
                    <span class="swatches">${sw}</span>
                  </div>
                  <div class="sl-right" style="gap:9px;">
                    <span style="font-weight:700;color:${t.model};">${r.model}</span>
                    <span style="font-weight:700;color:${t.effort};">xhigh</span>
                    <span style="font-size:17px;">${renderBadge(r.badge, frame, pal.accent, false)}</span>
                    <span style="color:${t.provider};font-size:13.5px;">${providerSvg(r.icon, 13)}${r.prov}</span>
                  </div>
                </div>
                <div class="pal-row2">
                  <div class="sl-left" style="gap:10px;">
                    <span style="color:${t.ctx};font-weight:700;font-size:14px;">1M Context</span>
                    <span style="font-size:18.5px;">${renderBar(r.bar, 16, r.pct, frame, { palette: r.id })}</span>
                    <span style="color:${t.pctOk};font-weight:700;font-size:14px;">${r.pct}%</span>
                    <span style="color:${t.cache};font-weight:700;font-size:13.5px;">· cache 94%</span>
                  </div>
                  <div class="sl-right" style="gap:8px;">
                    <span style="font-size:17.5px;">${renderTps(r.tpsM, r.tps, frame, t.tps, false)}</span>
                    <span style="color:${t.tps};font-weight:700;font-size:14px;">${r.tps} tps</span>
                  </div>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    return;
  }

  if (scene === "vvp") {
    const items = [
      { kind: "bar", id: "pcb",   name: "PCB 示波电路板", sub: "/bar pcb",   pct: 34, pal: "aurora" },
      { kind: "bar", id: "dna",   name: "DNA 双螺旋",     sub: "/bar dna",   pct: 36, pal: "borealis" },
      { kind: "bar", id: "gears", name: "透明咬合齿轮链", sub: "/bar gears", pct: 32, pal: "glacier" },
      { kind: "bar", id: "tape",  name: "图灵穿孔纸带",   sub: "/bar tape",  pct: 30, pal: "corona" },
      { kind: "mix",              name: "挂件 + TPS 仪",  sub: "atom · pulsar · gauge" },
    ];
    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">单文件双字库零重启热切 · 矢量科学原版 ↔ 8-BIT 复古像素</span>
          </div>
          <span class="tb-pill peach">ScienceLabBar.ttf · 1,430 Glyphs</span>
        </div>
        <div class="vvp-body">
          <div class="vvp-cols-head">
            <span style="font-size:12.5px;color:#8e98b8;font-weight:700;">2× Retina 局部特写</span>
            <div class="vvp-col-badge vec"><span>✦ 矢量科学原版</span><span class="mono" style="font-size:11.5px;opacity:0.9;">/bar vector</span></div>
            <div class="vvp-col-badge pix"><span>👾 8-BIT 像素版</span><span class="mono" style="font-size:11.5px;opacity:0.9;">/bar pixel</span></div>
          </div>
          ${items.map(it => {
            if (it.kind === "bar") {
              return `
                <div class="vvp-row">
                  <div>
                    <div style="font-size:14.5px;font-weight:700;color:#edf2ff;">${it.name}</div>
                    <div class="mono" style="font-size:11.5px;color:#8c96b8;margin-top:3px;">${it.sub}</div>
                  </div>
                  <div class="vvp-cell">${renderBar(it.id, 13, it.pct, frame, { palette: it.pal, pixel: false })}</div>
                  <div class="vvp-cell">${renderBar(it.id, 13, it.pct, frame, { palette: it.pal, pixel: true })}</div>
                </div>`;
            }
            return `
              <div class="vvp-row">
                <div>
                  <div style="font-size:14.5px;font-weight:700;color:#edf2ff;">${it.name}</div>
                  <div class="mono" style="font-size:11px;color:#8c96b8;margin-top:3px;">${it.sub}</div>
                </div>
                <div class="vvp-cell" style="gap:18px;font-size:27px;">
                  ${renderBadge("atom", frame, "#94e2d5", false)}
                  ${renderBadge("pulsar", frame, "#f38ba8", false)}
                  ${renderTps("gauge", 88, frame, "#fab387", false)}
                  ${renderTps("binary", 76, frame, "#89b4fa", false)}
                </div>
                <div class="vvp-cell" style="gap:18px;font-size:27px;">
                  ${renderBadge("atom", frame, "#94e2d5", true)}
                  ${renderBadge("pulsar", frame, "#f38ba8", true)}
                  ${renderTps("gauge", 88, frame, "#fab387", true)}
                  ${renderTps("binary", 76, frame, "#89b4fa", true)}
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    return;
  }

  if (scene === "sync") {
    const syncBar = frame < 8 ? "gears" : "pcb";
    const syncRecipe = frame < 8 ? "V:gears/atom-m/ecg/r@aurora" : "V:pcb/atom-m/ecg/r@aurora";
    const clis = [
      { title: "Claude Code", tag: "claude-code/statusline.py", tagCol: "#94e2d5", model: "Fable 5.2", effort: "xhigh", provider: "Anthropic", icon: "anthropic", tokens: "51.52M", pct: 35, cache: 94, tps: 84, avg: 46 },
      { title: "Codex CLI", tag: "codex-cli/statusline.py", tagCol: "#a6e3a1", model: "astra-6.3", effort: "xhigh", provider: "OpenAI", icon: "openai", tokens: "18.40M", pct: 42, cache: 91, tps: 76, avg: 41 },
      { title: "Antigravity CLI (agy)", tag: "agy-cli/statusline.cjs", tagCol: "#89b4fa", model: "carbon", effort: "xhigh", provider: "Google", icon: "google", tokens: "24.85M", pct: 29, cache: 96, tps: 91, avg: 52 },
    ];
    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">Claude Code · Codex CLI · agy CLI 三端统一极光状态栏实时联动</span>
          </div>
          <span class="tb-pill purple">1 份配置 · 三端秒切</span>
        </div>
        <div class="sync-body">
          <div class="sync-hub">
            <span><b style="color:#94e2d5;">共享配置真源</b> <code class="mono" style="color:#dce4ff;">prefs.json</code> + 短命令 <code class="mono" style="color:#f9e2af;">aurora ${syncBar}</code></span>
            <span class="mono" style="color:#e0a8f8;font-weight:700;">配方码 ${syncRecipe}</span>
          </div>
          ${clis.map(c => `
            <div class="cli-card">
              <div class="cli-card-head">
                <span style="color:${c.tagCol};">● ${c.title}</span>
                <span class="mono" style="font-size:11.5px;color:#8c96b8;">${c.tag}</span>
              </div>
              <div class="cli-card-body">
                ${renderStatusLines({
                  model: c.model, effort: c.effort, provider: c.provider, providerIcon: c.icon,
                  tokens: c.tokens, ctxLabel: "1M Context", pct: c.pct, cache: c.cache,
                  tps: c.tps, avg: c.avg, bar: syncBar, barWidth: 16, badge: "atom", tpsMeter: "ecg", palette: "aurora",
                }, frame, 16.5, 19.5)}
              </div>
            </div>`).join("")}
        </div>
      </div>`;
    return;
  }

  if (scene.startsWith("bars-")) {
    const [, volStr, modeStr] = scene.split("-");
    const vol = Number(volStr);
    const pixel = modeStr === "pixel";
    const list = BARS.filter(b => b.vol === vol);
    const title = vol === 1
      ? `Vol.1 经典科学进度条（6 款）· ${pixel ? "8-BIT 像素版" : "矢量科学原版"}`
      : `Vol.2 新增科学进度条（10 款）· ${pixel ? "8-BIT 像素版" : "矢量科学原版"}`;
    const pill = pixel ? "8-BIT Pixel · U+EC90..EF59" : "Vector Science · U+E900..EC8F";

    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">${title}</span>
          </div>
          <span class="tb-pill ${pixel ? "peach" : ""}">${pill}</span>
        </div>
        <div class="gal-body">
          <div class="gal-grid">
            ${list.map(b => `
              <div class="bar-card">
                <div class="bar-card-top">
                  <span class="bar-card-title"><span class="mono" style="color:${pixel ? "#fab387" : "#94e2d5"};font-size:13px;">${b.num}</span>${b.name}</span>
                  <span class="bar-cmd">/bar ${b.id}</span>
                </div>
                <div class="bar-stage">
                  <span class="bar-glyphs">${renderBar(b.id, 13, b.pct, frame, { palette: "aurora", pixel })}</span>
                  <span class="bar-pct">${b.pct}%</span>
                </div>
                <div class="bar-desc">${b.desc}</div>
              </div>`).join("")}
          </div>
        </div>
      </div>`;
    return;
  }

  if (scene === "bm-1" || scene === "bm-2") {
    const vol = scene === "bm-1" ? 1 : 2;
    const bList = BADGES.filter(b => b.vol === vol);
    const mList = TPS_METERS.filter(m => m.vol === vol);
    const title = vol === 1
      ? "Vol.1 旋转科学挂件（6 款）+ 实时 TPS 仪表（4 款）· 矢量 & 8-BIT 同屏特写"
      : "Vol.2 新增旋转科学挂件（6 款）+ 实时 TPS 仪表（3 款）· 矢量 & 8-BIT 同屏特写";

    root.innerHTML = `
      <div class="window">
        <div class="titlebar">
          <div class="tb-left">
            <div class="dots"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
            <span class="tb-title">${title}</span>
          </div>
          <span class="tb-pill">Vector ↔ 8-BIT</span>
        </div>
        <div class="gal-body">
          <div class="bm-section-title">
            <span>✦ 旋转科学挂件（支持 mid / left / right / footer）</span>
            <span class="mono" style="font-size:11.5px;color:#8e98b8;">/bar badge &lt;name&gt;</span>
          </div>
          <div class="badge-grid">
            ${bList.map(b => `
              <div class="bm-card">
                <div class="bar-card-top">
                  <span style="font-size:13.5px;font-weight:700;color:#edf2ff;">${b.name}</span>
                  <span class="bar-cmd">${b.id}</span>
                </div>
                <div class="bm-preview-pair">
                  <div class="bm-glyph-slot">
                    <span class="bm-glyph">${renderBadge(b.id, frame, b.col, false)}</span>
                    <span class="bm-mode-lbl">VECTOR</span>
                  </div>
                  <div class="bm-sep"></div>
                  <div class="bm-glyph-slot">
                    <span class="bm-glyph">${renderBadge(b.id, frame, b.col, true)}</span>
                    <span class="bm-mode-lbl" style="color:#fab387;">8-BIT</span>
                  </div>
                </div>
                <div class="bar-desc">${b.desc}（${b.cells} 格）</div>
              </div>`).join("")}
          </div>
          <div class="bm-section-title" style="margin-top:4px;color:#89b4fa;">
            <span>⚡ 实时 TPS 吐字仪表（随输出速率动态加速）</span>
            <span class="mono" style="font-size:11.5px;color:#8e98b8;">/bar tps &lt;name&gt;</span>
          </div>
          <div class="${vol === 1 ? "meter-grid-4" : "meter-grid-3"}">
            ${mList.map(m => `
              <div class="bm-card">
                <div class="bar-card-top">
                  <span style="font-size:13.5px;font-weight:700;color:#edf2ff;">${m.name}</span>
                  <span class="bar-cmd">/bar tps ${m.id}</span>
                </div>
                <div class="bm-preview-pair">
                  <div class="bm-glyph-slot">
                    <span class="bm-glyph" style="font-size:25px;">${renderTps(m.id, m.tps, frame, m.col, false)}</span>
                    <span class="bm-mode-lbl">VECTOR</span>
                  </div>
                  <div class="bm-sep"></div>
                  <div class="bm-glyph-slot">
                    <span class="bm-glyph" style="font-size:25px;">${renderTps(m.id, m.tps, frame, m.col, true)}</span>
                    <span class="bm-mode-lbl" style="color:#fab387;">8-BIT</span>
                  </div>
                </div>
                <div class="bar-desc">${m.desc} · <b class="mono" style="color:${m.col};">${m.tps} tps</b></div>
              </div>`).join("")}
          </div>
        </div>
      </div>`;
    return;
  }
};
</script>
</body>
</html>
"""

SCENES: list[dict[str, Any]] = [
    {"key": "hero",       "scene": "hero",         "out": "hero-statusline.webp",    "frames": 24, "duration": 100},
    {"key": "tui",        "scene": "tui",          "out": "bar-studio-tui.webp",     "frames": 24, "duration": 120},
    {"key": "palettes",   "scene": "palettes",     "out": "aurora-palettes.webp",    "frames": 21, "duration": 120},
    {"key": "vvp",        "scene": "vvp",          "out": "vector-vs-pixel.webp",    "frames": 16, "duration": 100},
    {"key": "sync",       "scene": "sync",         "out": "three-cli-sync.webp",     "frames": 16, "duration": 115},
    {"key": "vol1-vec",   "scene": "bars-1-vec",   "out": "studio-bars-vector.webp", "frames": 16, "duration": 100},
    {"key": "vol1-pix",   "scene": "bars-1-pixel", "out": "studio-bars-pixel.webp",  "frames": 16, "duration": 100},
    {"key": "vol2-vec",   "scene": "bars-2-vec",   "out": "vol2-bars-vector.webp",   "frames": 16, "duration": 100},
    {"key": "vol2-pix",   "scene": "bars-2-pixel", "out": "vol2-bars-pixel.webp",    "frames": 16, "duration": 100},
    {"key": "bm1",        "scene": "bm-1",         "out": "badges-meters.webp",      "frames": 16, "duration": 100},
    {"key": "bm2",        "scene": "bm-2",         "out": "vol2-badges-meters.webp", "frames": 16, "duration": 100},
]


def main() -> int:
    selected = set(sys.argv[1:])
    targets = [s for s in SCENES if not selected or s["key"] in selected]
    if not targets:
        print(f"No matching scenes for {sorted(selected)}. Valid keys: {[s['key'] for s in SCENES]}")
        return 1

    # Write temporary harness HTML inside repo root? No—serve it via custom handler without touching repo tree.
    class _HarnessHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            pass

        def do_GET(self) -> None:
            if self.path == "/__harness.html":
                data = SHOWCASE_HTML.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            super().do_GET()

    handler = functools.partial(_HarnessHandler, directory=str(REPO_ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    exe = find_browser_executable()
    t0 = time.time()
    try:
        with sync_playwright() as p:
            launch_kwargs: dict[str, Any] = {"headless": True}
            if exe:
                launch_kwargs["executable_path"] = exe
            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                viewport={"width": 860, "height": 1200},
                device_scale_factor=2,
            )
            page = context.new_page()
            page.goto(f"http://127.0.0.1:{port}/__harness.html", wait_until="networkidle")
            fonts_ok = page.evaluate(
                """async () => {
                    await document.fonts.ready;
                    await document.fonts.load('20px ScienceLabBar');
                    await document.fonts.load('18px AuroraMono');
                    await document.fonts.load('700 18px AuroraMono');
                    return {
                        sci: document.fonts.check('20px ScienceLabBar'),
                        mono: document.fonts.check('18px AuroraMono'),
                        count: document.fonts.size
                    };
                }"""
            )
            print(f"Fonts loaded: {fonts_ok}")
            if not fonts_ok.get("sci"):
                raise RuntimeError("ScienceLabBar.ttf failed to load in Chromium")

            root = page.locator("#root")
            for spec in targets:
                st = time.time()
                frames: list[Image.Image] = []
                # Pre-render frame 0 to measure exact content height
                page.evaluate("([sc, f]) => window.renderScene(sc, f)", [spec["scene"], 0])
                box = root.bounding_box()
                if not box:
                    raise RuntimeError(f"Empty bounding box for scene {spec['scene']}")
                h = int(round(box["height"]))
                page.set_viewport_size({"width": 860, "height": max(h + 2, 200)})

                for f in range(spec["frames"]):
                    page.evaluate("([sc, fr]) => window.renderScene(sc, fr)", [spec["scene"], f])
                    png_bytes = root.screenshot(type="png")
                    im = Image.open(io.BytesIO(png_bytes)).convert("RGB")
                    frames.append(im)

                out_path = ASSETS_DIR / spec["out"]
                frames[0].save(
                    out_path,
                    format="WEBP",
                    save_all=True,
                    append_images=frames[1:],
                    duration=spec["duration"],
                    loop=0,
                    lossless=True,
                    quality=80,
                    method=4,
                    minimize_size=True,
                )
                sz_kb = out_path.stat().st_size / 1024
                w_px, h_px = frames[0].size
                print(
                    f"  [OK] {spec['out']:26s} {w_px:4d}x{h_px:<4d} "
                    f"frames={len(frames):2d} size={sz_kb:6.1f} KB ({time.time() - st:.1f}s)"
                )

            browser.close()
    finally:
        httpd.shutdown()

    print(f"\nAll {len(targets)} Retina 2x lossless WebP assets rendered in {time.time() - t0:.1f}s.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
