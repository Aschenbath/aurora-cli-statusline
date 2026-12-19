#!/usr/bin/env bash
set -euo pipefail

# Aurora Science CLI Statusline v2.1 — macOS & Linux One-Click Installer
# Works BOTH inside a cloned repo AND standalone via curl | bash (zero git required!):
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --pixel --preset retro
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --bar chirp --badge planet --badge-pos mid --tps osc
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --doctor
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --uninstall

PAGES_BASE="https://aschenbath.github.io/aurora-cli-statusline"
RAW_BASE="https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main"

SCRIPT_PATH="${BASH_SOURCE[0]:-}"
REPO_ROOT=""
TMP_REPO=""
IS_REMOTE=0
if [[ -n "$SCRIPT_PATH" && -f "$SCRIPT_PATH" ]]; then
  CANDIDATE="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
  if [[ -f "$CANDIDATE/font/ScienceLabBar.ttf" && -f "$CANDIDATE/claude-code/aurora-statusline/hooks/register.tsx" ]]; then
    REPO_ROOT="$CANDIDATE"
  fi
fi
if [[ -z "$REPO_ROOT" ]]; then
  IS_REMOTE=1
fi

PIXEL=0
PRESET=""
BAR=""
BADGE=""
BADGE_POS=""
TPS_METER=""
NO_LOW_RED=0
DOPPLER=0
PHASE_SHIFT=0
CYCLE=0
PRESET_ONLY=0
DOCTOR=0
UNINSTALL=0
DRY_RUN=0
SKIP_CLAUDE=0
SKIP_CODEX=0
SKIP_AGY=0

usage() {
  cat <<'EOF'
Aurora Science CLI Statusline v2.1 (macOS / Linux)

Options:
  --pixel                     Enable 8-BIT Pixel style by default (unified dual-bank ScienceLabBar.ttf supports live /bar pixel <-> vector)
  --preset <name>             Curated kit: lab | cyber | swiss | bio | retro | morph | zen
  --bar <style>               Context bar (pcb|dna|ecg|quantum|solenoid|vernier|eye|fiber|tape|polymer|axon|chirp|vortex|gears|feynman|warp)
  --badge <style>             Science badge (atom|planet|cradle|radar|benzene|isotope|helix|prism|pulsar|pendulum|magnet|crystal|off)
  --badge-pos <pos>           Badge position (mid|left|right|footer)
  --tps <style>               TPS meter (ecg|fft|gyro|cradle|osc|gauge|binary|off)
  --no-low-red                Disable >=80% crimson/amber warning pulse
  --doppler                   Enable Doppler Redshift spectrum
  --phase-shift               Enable Physical Phase-Shift mode
  --cycle                     Enable auto-cycle bar on >=95% / compact / clear
  --preset-only               Only write prefs.json without reinstalling fonts/scripts
  --doctor                    Run font & config health check with live glyph verification
  --uninstall                 Remove installed Aurora fonts
  --dry-run                   Preview changes without writing files
  --skip-claude               Skip Claude Code setup
  --skip-codex                Skip Codex CLI setup
  --skip-agy                  Skip agy CLI setup
  -h, --help                  Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --pixel) PIXEL=1; shift ;;
    --preset) PRESET="${2:?missing value for --preset}"; shift 2 ;;
    --bar) BAR="${2:?missing value for --bar}"; shift 2 ;;
    --badge) BADGE="${2:?missing value for --badge}"; shift 2 ;;
    --badge-pos) BADGE_POS="${2:?missing value for --badge-pos}"; shift 2 ;;
    --tps|--tps-meter) TPS_METER="${2:?missing value for --tps}"; shift 2 ;;
    --no-low-red) NO_LOW_RED=1; shift ;;
    --doppler) DOPPLER=1; shift ;;
    --phase-shift) PHASE_SHIFT=1; shift ;;
    --cycle) CYCLE=1; shift ;;
    --preset-only) PRESET_ONLY=1; shift ;;
    --doctor) DOCTOR=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --skip-claude) SKIP_CLAUDE=1; shift ;;
    --skip-codex) SKIP_CODEX=1; shift ;;
    --skip-agy) SKIP_AGY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

# Unified dual-bank font contains BOTH Vector (U+E900..U+EC8F) and 8-BIT Pixel (U+EC90..U+EF59)
FONT_NAME="ScienceLabBar"
FONT_FILE="ScienceLabBar.ttf"

OS_TYPE="$(uname -s)"
if [[ "$OS_TYPE" == "Darwin" ]]; then
  FONT_DIR="$HOME/Library/Fonts"
else
  FONT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/fonts"
fi

resolve_python() {
  local cand
  for cand in /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3 2>/dev/null || true)" "$(command -v python 2>/dev/null || true)"; do
    [[ -n "$cand" && -x "$cand" ]] || continue
    if [[ "$OS_TYPE" == "Darwin" && "$cand" == "/usr/bin/python3" ]]; then
      xcode-select -p >/dev/null 2>&1 || continue
    fi
    if "$cand" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 7) else 1)' >/dev/null 2>&1; then
      printf '%s' "$cand"
      return 0
    fi
  done
  return 0
}

PY_EXE="$(resolve_python)"
NODE_EXE="$(command -v node 2>/dev/null || true)"
PREFS_PATH="$HOME/.claude/plugins/local/aurora-statusline/prefs.json"

fetch_asset() {
  local rel="$1"
  local dst="$2"
  mkdir -p "$(dirname "$dst")"
  if curl -fsSL --retry 2 --connect-timeout 8 --max-time 25 "${PAGES_BASE}/${rel}" -o "$dst" 2>/dev/null; then
    return 0
  fi
  if curl -fsSL --retry 2 --connect-timeout 8 --max-time 25 "${RAW_BASE}/${rel}" -o "$dst"; then
    return 0
  fi
  echo "ERROR: Failed to download ${rel} from ${PAGES_BASE} and ${RAW_BASE}" >&2
  return 1
}

prepare_remote_repo() {
  if [[ "$IS_REMOTE" -eq 0 ]]; then
    return 0
  fi
  if ! command -v curl >/dev/null 2>&1; then
    echo "ERROR: curl is required for remote install (or git clone the repo and run ./install.sh)." >&2
    exit 1
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    REPO_ROOT="(remote:${PAGES_BASE})"
    echo "[Remote] DryRun: would download ~1.7 MB runtime assets (incl. AuroraMono for macOS) from $PAGES_BASE"
    return 0
  fi
  local tmp_base="${TMPDIR:-/tmp}"
  tmp_base="${tmp_base%/}"
  TMP_REPO="$(mktemp -d "${tmp_base}/aurora-statusline.XXXXXX")"
  trap '[[ -n "${TMP_REPO:-}" ]] && rm -rf "$TMP_REPO"' EXIT
  REPO_ROOT="$TMP_REPO"
  echo ""
  echo "[0/4] Downloading runtime assets (~1.7 MB) from $PAGES_BASE ..."
  fetch_asset "font/ScienceLabBar.ttf" "$REPO_ROOT/font/ScienceLabBar.ttf"
  fetch_asset "font/AuroraMono-Regular.ttf" "$REPO_ROOT/font/AuroraMono-Regular.ttf"
  fetch_asset "font/AuroraMono-Bold.ttf" "$REPO_ROOT/font/AuroraMono-Bold.ttf"
  if [[ "$SKIP_CLAUDE" -eq 0 ]]; then
    fetch_asset "claude-code/statusline.py" "$REPO_ROOT/claude-code/statusline.py"
    fetch_asset "claude-code/aurora-statusline/.claude-plugin/plugin.json" "$REPO_ROOT/claude-code/aurora-statusline/.claude-plugin/plugin.json"
    fetch_asset "assets/logo.png" "$REPO_ROOT/claude-code/aurora-statusline/.claude-plugin/icon.png"
    fetch_asset "claude-code/aurora-statusline/hooks/hooks.json" "$REPO_ROOT/claude-code/aurora-statusline/hooks/hooks.json"
    fetch_asset "claude-code/aurora-statusline/hooks/register.tsx" "$REPO_ROOT/claude-code/aurora-statusline/hooks/register.tsx"
    mkdir -p "$REPO_ROOT/claude-code/aurora-statusline/fonts"
    cp -f "$REPO_ROOT/font/ScienceLabBar.ttf" "$REPO_ROOT/claude-code/aurora-statusline/fonts/ScienceLabBar.ttf"
  fi
  if [[ "$SKIP_CODEX" -eq 0 ]]; then
    fetch_asset "codex-cli/statusline.py" "$REPO_ROOT/codex-cli/statusline.py"
  fi
  if [[ "$SKIP_AGY" -eq 0 ]]; then
    fetch_asset "agy-cli/statusline.cjs" "$REPO_ROOT/agy-cli/statusline.cjs"
    fetch_asset "agy-cli/title.cjs" "$REPO_ROOT/agy-cli/title.cjs"
  fi
}

apply_preset_defaults() {
  case "$PRESET" in
    "") ;;
    lab)   : "${BAR:=pcb}";     : "${BADGE:=atom}";    : "${BADGE_POS:=mid}"; : "${TPS_METER:=ecg}" ;;
    cyber) : "${BAR:=chirp}";   : "${BADGE:=pulsar}";  : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}"; DOPPLER=1 ;;
    swiss) : "${BAR:=gears}";   : "${BADGE:=crystal}"; : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}" ;;
    bio)   : "${BAR:=polymer}"; : "${BADGE:=helix}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=ecg}" ;;
    retro) : "${BAR:=tape}";    : "${BADGE:=radar}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=binary}"; PIXEL=1 ;;
    morph) : "${BAR:=warp}";    : "${BADGE:=prism}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}"; DOPPLER=1; PHASE_SHIFT=1 ;;
    zen)   : "${BAR:=vernier}"; : "${BADGE:=off}";     : "${BADGE_POS:=mid}"; : "${TPS_METER:=off}" ;;
    *) echo "Unknown preset: $PRESET (valid: lab|cyber|swiss|bio|retro|morph|zen)" >&2; exit 1 ;;
  esac
}

apply_preset_defaults

HAS_PRESET=0
if [[ "$PIXEL" -eq 1 || -n "$PRESET" || -n "$BAR" || -n "$BADGE" || -n "$BADGE_POS" || -n "$TPS_METER" || "$NO_LOW_RED" -eq 1 || "$DOPPLER" -eq 1 || "$PHASE_SHIFT" -eq 1 || "$CYCLE" -eq 1 ]]; then
  HAS_PRESET=1
fi

write_prefs() {
  echo ""
  echo "[Preset] Applying science kit -> $PREFS_PATH"
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - "$PREFS_PATH" "$BAR" "$BADGE" "$BADGE_POS" "$TPS_METER" "$PIXEL" "$NO_LOW_RED" "$DOPPLER" "$PHASE_SHIFT" "$CYCLE" "$DRY_RUN" <<'PY'
import json, pathlib, sys
prefs_path = pathlib.Path(sys.argv[1])
bar, badge, bpos, tps = sys.argv[2:6]
pixel, no_low_red, doppler, phase_shift, cycle, dry_run = [x == "1" for x in sys.argv[6:12]]

prefs = {
    "bar": "pcb", "badge": "atom", "badgePos": "mid", "tpsMeter": "ecg",
    "pixel": False, "lowRed": True, "cycle": False, "doppler": False, "phaseShift": False,
}
if prefs_path.is_file():
    try:
        old = json.loads(prefs_path.read_text(encoding="utf-8-sig"))
        if isinstance(old, dict):
            for k in prefs:
                if k in old:
                    prefs[k] = old[k]
    except Exception:
        pass
if bar: prefs["bar"] = bar
if badge: prefs["badge"] = badge
if bpos: prefs["badgePos"] = bpos
if tps: prefs["tpsMeter"] = tps
prefs["pixel"] = pixel
prefs["lowRed"] = not no_low_red
prefs["doppler"] = doppler
prefs["phaseShift"] = phase_shift
prefs["cycle"] = cycle

style = "pixel" if prefs["pixel"] else "vector"
print(f"  style={style} · bar={prefs['bar']} · badge={prefs['badge']}/{prefs['badgePos']} · tps={prefs['tpsMeter']} · lowRed={prefs['lowRed']} · doppler={prefs['doppler']} · phase={prefs['phaseShift']} · cycle={prefs['cycle']}")
if not dry_run:
    prefs_path.parent.mkdir(parents=True, exist_ok=True)
    prefs_path.write_text(json.dumps(prefs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" - "$PREFS_PATH" "$BAR" "$BADGE" "$BADGE_POS" "$TPS_METER" "$PIXEL" "$NO_LOW_RED" "$DOPPLER" "$PHASE_SHIFT" "$CYCLE" "$DRY_RUN" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [prefsPath, bar, badge, bpos, tps, px, nlr, dop, ph, cyc, dry] = process.argv.slice(2);
const prefs = { bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg', pixel: false, lowRed: true, cycle: false, doppler: false, phaseShift: false };
try {
  const old = JSON.parse(fs.readFileSync(prefsPath, 'utf8').replace(/^\uFEFF/, ''));
  if (old && typeof old === 'object') for (const k of Object.keys(prefs)) if (k in old) prefs[k] = old[k];
} catch {}
if (bar) prefs.bar = bar;
if (badge) prefs.badge = badge;
if (bpos) prefs.badgePos = bpos;
if (tps) prefs.tpsMeter = tps;
prefs.pixel = px === '1';
prefs.lowRed = nlr !== '1';
prefs.doppler = dop === '1';
prefs.phaseShift = ph === '1';
prefs.cycle = cyc === '1';
console.log(`  style=${prefs.pixel ? 'pixel' : 'vector'} · bar=${prefs.bar} · badge=${prefs.badge}/${prefs.badgePos} · tps=${prefs.tpsMeter} · lowRed=${prefs.lowRed} · doppler=${prefs.doppler} · phase=${prefs.phaseShift} · cycle=${prefs.cycle}`);
if (dry !== '1') {
  fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
  fs.writeFileSync(prefsPath, JSON.stringify(prefs, null, 2) + '\n', 'utf8');
}
JS
  else
    echo "Warning: neither python3 nor node found; skipping prefs.json write." >&2
  fi
}

if [[ "$DOCTOR" -eq 1 ]]; then
  echo "=== Aurora Science CLI Statusline · Doctor ($OS_TYPE) ==="
  for fn in ScienceLabBar AuroraMono-Regular AuroraMono-Bold SciencePixelBar; do
    if [[ -f "$FONT_DIR/${fn}.ttf" ]]; then
      echo "  [OK] Font installed: $FONT_DIR/${fn}.ttf"
    fi
  done
  if [[ ! -f "$FONT_DIR/ScienceLabBar.ttf" && ! -f "$FONT_DIR/AuroraMono-Regular.ttf" ]]; then
    echo "  [!!] No Aurora font found in $FONT_DIR — run install.sh first"
  fi
  echo "  [--] Detected terminal: TERM_PROGRAM=${TERM_PROGRAM:-unknown}"
  if [[ -f "$HOME/.claude/settings.json" ]]; then
    if grep -q "aurora-statusline" "$HOME/.claude/settings.json"; then
      echo "  [OK] Claude Code plugin configured in ~/.claude/settings.json"
    else
      echo "  [!!] ~/.claude/settings.json does not reference aurora-statusline"
    fi
  else
    echo "  [--] ~/.claude/settings.json not found"
  fi
  if [[ -f "$PREFS_PATH" ]]; then
    echo "  [OK] Shared prefs.json: $PREFS_PATH"
  else
    echo "  [--] prefs.json not created yet (defaults will be used)"
  fi
  if [[ -f "$HOME/.codex/aurora-statusline.py" ]]; then
    echo "  [OK] Codex CLI script: ~/.codex/aurora-statusline.py"
  fi
  if [[ -f "$HOME/.gemini/antigravity-cli/statusline.cjs" ]]; then
    echo "  [OK] agy CLI script: ~/.gemini/antigravity-cli/statusline.cjs"
  fi
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - <<'PY'
dna = "".join(chr(0xE900 + i) for i in (0, 4, 8, 12))
gear = "".join(chr(0xEB60 + i) for i in (0, 8, 0, 8))
atom = chr(0xE9B0) + chr(0xE9C0)
prism = chr(0xEBD0) + chr(0xEBE0)
gauge = chr(0xEC6A) + chr(0xEC7A)
pdna = "".join(chr(0xEC90 + i) for i in (0, 4, 8, 12))
pgear = "".join(chr(0xEE53 + i) for i in (0, 8, 0, 8))
patom = chr(0xECFE) + chr(0xED0E)
pprism = chr(0xEE9A) + chr(0xEEAA)
pgauge = chr(0xEF34) + chr(0xEF44)
print(f"\n  Vector glyph check: DNA {dna}  Gears {gear}  Atom {atom}  Prism {prism}  Gauge {gauge}")
print(f"  8-BIT  glyph check: DNA {pdna}  Gears {pgear}  Atom {patom}  Prism {pprism}  Gauge {pgauge}")
print("  If both rows show crisp icons (not boxes), dual-bank /bar pixel <-> vector hot-switching is ready!")
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" -e 'const s=(...c)=>String.fromCodePoint(...c); console.log(`\n  Vector glyph check: DNA ${s(0xE900,0xE904,0xE908,0xE90C)}  Gears ${s(0xEB60,0xEB68,0xEB60,0xEB68)}  Atom ${s(0xE9B0,0xE9C0)}  Prism ${s(0xEBD0,0xEBE0)}  Gauge ${s(0xEC6A,0xEC7A)}`); console.log(`  8-BIT  glyph check: DNA ${s(0xEC90,0xEC94,0xEC98,0xEC9C)}  Gears ${s(0xEE53,0xEE5B,0xEE53,0xEE5B)}  Atom ${s(0xECFE,0xED0E)}  Prism ${s(0xEE9A,0xEEAA)}  Gauge ${s(0xEF34,0xEF44)}`);'
  fi
  exit 0
fi

if [[ "$UNINSTALL" -eq 1 ]]; then
  echo "=== Aurora Science CLI Statusline Uninstaller ($OS_TYPE) ==="
  for fn in ScienceLabBar SciencePixelBar AuroraMono DNAHelixBar; do
    for p in "$FONT_DIR"/${fn}*.ttf; do
      if [[ -f "$p" ]]; then
        echo "  Removing $p"
        [[ "$DRY_RUN" -eq 0 ]] && rm -f "$p"
      fi
    done
  done
  TERM_FONT_BAK="$HOME/.claude/plugins/local/aurora-statusline/macos-terminal-font.bak"
  if [[ "$OS_TYPE" == "Darwin" && -f "$TERM_FONT_BAK" && "$DRY_RUN" -eq 0 ]]; then
    ORIG_FONT="$(cat "$TERM_FONT_BAK" 2>/dev/null || true)"
    if [[ -n "$ORIG_FONT" ]]; then
      echo "  Restoring macOS Terminal.app font -> $ORIG_FONT"
      osascript \
        -e 'tell application "Terminal"' \
        -e "  set font name of default settings to \"$ORIG_FONT\"" \
        -e "  set font name of startup settings to \"$ORIG_FONT\"" \
        -e '  try' \
        -e "    set font name of current settings of front window to \"$ORIG_FONT\"" \
        -e '  end try' \
        -e 'end tell' >/dev/null 2>&1 || true
      rm -f "$TERM_FONT_BAK"
    fi
  fi
  if [[ "$OS_TYPE" != "Darwin" && "$DRY_RUN" -eq 0 ]] && command -v fc-cache >/dev/null 2>&1; then
    fc-cache -f "$FONT_DIR" || true
  fi
  echo "Done. Remove ScienceLabBar/AuroraMono from your terminal's font settings if desired."
  exit 0
fi

if [[ "$PRESET_ONLY" -eq 1 ]]; then
  echo "=== Aurora Science CLI Statusline · Quick Preset ==="
  [[ "$DRY_RUN" -eq 1 ]] && echo "[DryRun] Preview only, no files modified"
  write_prefs
  echo "Saved! Run /reload-plugins in Claude Code (Codex / agy reload automatically)."
  exit 0
fi

echo "=== Aurora Science CLI Statusline Installer ($OS_TYPE) ==="
echo "Fonts: ScienceLabBar + AuroraMono -> $FONT_DIR"
[[ "$DRY_RUN" -eq 1 ]] && echo "[DryRun] Preview only, no files modified"

prepare_remote_repo

# 1. Install fonts (ScienceLabBar fallback + AuroraMono patched Regular/Bold for macOS Terminal.app / Warp)
echo ""
echo "[1/4] Installing fonts (ScienceLabBar + AuroraMono Regular/Bold) -> $FONT_DIR"
if [[ "$DRY_RUN" -eq 0 ]]; then
  mkdir -p "$FONT_DIR"
  cp -f "$REPO_ROOT/font/$FONT_FILE" "$FONT_DIR/$FONT_FILE"
  for am in AuroraMono-Regular.ttf AuroraMono-Bold.ttf; do
    if [[ -f "$REPO_ROOT/font/$am" ]]; then
      cp -f "$REPO_ROOT/font/$am" "$FONT_DIR/$am"
    fi
  done
  if [[ "$OS_TYPE" != "Darwin" ]] && command -v fc-cache >/dev/null 2>&1; then
    fc-cache -f "$FONT_DIR" || true
  fi
fi

MAC_TERM_SWITCHED=0
GHOSTTY_OR_KITTY_PATCHED=0

configure_terminal_fonts() {
  # Auto-patch Ghostty config if present or running in Ghostty
  local ghostty_cfg=""
  if [[ -f "$HOME/Library/Application Support/com.mitchellh.ghostty/config" ]]; then
    ghostty_cfg="$HOME/Library/Application Support/com.mitchellh.ghostty/config"
  elif [[ -f "${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config" ]]; then
    ghostty_cfg="${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config"
  elif [[ "${TERM_PROGRAM:-}" == "ghostty" ]]; then
    ghostty_cfg="${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config"
  fi
  if [[ -n "$ghostty_cfg" ]]; then
    if [[ -f "$ghostty_cfg" ]] && grep -q "ScienceLabBar" "$ghostty_cfg" 2>/dev/null; then
      echo "  [Terminal] Ghostty already configured: $ghostty_cfg"
      GHOSTTY_OR_KITTY_PATCHED=1
    else
      echo "  [Terminal] Adding U+E900-U+EF59 fallback to Ghostty -> $ghostty_cfg"
      if [[ "$DRY_RUN" -eq 0 ]]; then
        mkdir -p "$(dirname "$ghostty_cfg")"
        [[ -f "$ghostty_cfg" && ! -f "${ghostty_cfg}.aurora.bak" ]] && cp -f "$ghostty_cfg" "${ghostty_cfg}.aurora.bak"
        printf '\n# Aurora Science CLI Statusline\nfont-codepoint-map = U+E900-U+EF59=ScienceLabBar\n' >> "$ghostty_cfg"
      fi
      GHOSTTY_OR_KITTY_PATCHED=1
    fi
  fi

  # Auto-patch Kitty config if present or running in Kitty
  local kitty_cfg="${XDG_CONFIG_HOME:-$HOME/.config}/kitty/kitty.conf"
  if [[ -f "$kitty_cfg" || "${TERM_PROGRAM:-}" == "kitty" ]]; then
    if [[ -f "$kitty_cfg" ]] && grep -q "ScienceLabBar" "$kitty_cfg" 2>/dev/null; then
      echo "  [Terminal] Kitty already configured: $kitty_cfg"
      GHOSTTY_OR_KITTY_PATCHED=1
    else
      echo "  [Terminal] Adding U+E900-U+EF59 symbol_map to Kitty -> $kitty_cfg"
      if [[ "$DRY_RUN" -eq 0 ]]; then
        mkdir -p "$(dirname "$kitty_cfg")"
        [[ -f "$kitty_cfg" && ! -f "${kitty_cfg}.aurora.bak" ]] && cp -f "$kitty_cfg" "${kitty_cfg}.aurora.bak"
        printf '\n# Aurora Science CLI Statusline\nsymbol_map U+E900-U+EF59 ScienceLabBar\n' >> "$kitty_cfg"
      fi
      GHOSTTY_OR_KITTY_PATCHED=1
    fi
  fi

  # Auto-switch macOS Terminal.app profile font to AuroraMono-Regular (CoreText does not auto-fallback PUA!)
  if [[ "$OS_TYPE" == "Darwin" && "${TERM_PROGRAM:-}" == "Apple_Terminal" ]]; then
    echo "  [Terminal] Detected macOS Terminal.app -> switching font to AuroraMono-Regular"
    if [[ "$DRY_RUN" -eq 0 ]] && command -v osascript >/dev/null 2>&1; then
      local bak="$HOME/.claude/plugins/local/aurora-statusline/macos-terminal-font.bak"
      if [[ ! -f "$bak" ]]; then
        local cur_font
        cur_font="$(osascript -e 'tell application "Terminal" to get font name of default settings' 2>/dev/null || true)"
        if [[ -n "$cur_font" && "$cur_font" != AuroraMono* ]]; then
          mkdir -p "$(dirname "$bak")"
          printf '%s\n' "$cur_font" > "$bak"
        fi
      fi
      # Retry up to 4 times (1s interval) while macOS fontd indexes the newly copied AuroraMono-*.ttf
      for _try in 1 2 3 4; do
        osascript \
          -e 'tell application "Terminal"' \
          -e '  set font name of default settings to "AuroraMono-Regular"' \
          -e '  set font name of startup settings to "AuroraMono-Regular"' \
          -e '  try' \
          -e '    set font name of current settings of front window to "AuroraMono-Regular"' \
          -e '  end try' \
          -e 'end tell' >/dev/null 2>&1 || true
        local cur_after
        cur_after="$(osascript \
          -e 'tell application "Terminal"' \
          -e '  try' \
          -e '    get font name of current settings of front window' \
          -e '  on error' \
          -e '    get font name of default settings' \
          -e '  end try' \
          -e 'end tell' 2>/dev/null || true)"
        if [[ "$cur_after" == "AuroraMono-Regular" ]]; then
          MAC_TERM_SWITCHED=1
          break
        fi
        sleep 1
      done
      if [[ "$MAC_TERM_SWITCHED" -eq 1 ]]; then
        echo "  [OK] macOS Terminal.app switched live to AuroraMono-Regular!"
      fi
    fi
  fi
}

configure_terminal_fonts

# 2. Claude Code
if [[ "$SKIP_CLAUDE" -eq 0 ]]; then
  CC_DIR="$HOME/.claude"
  CC_PLUGIN_DIR="$CC_DIR/plugins/local/aurora-statusline"
  echo ""
  echo "[2/4] Installing Claude Code statusline & aurora-statusline plugin -> $CC_PLUGIN_DIR"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$CC_PLUGIN_DIR"
    cp -f "$REPO_ROOT/claude-code/statusline.py" "$CC_DIR/statusline.py"
    chmod +x "$CC_DIR/statusline.py" 2>/dev/null || true
    cp -Rf "$REPO_ROOT/claude-code/aurora-statusline/." "$CC_PLUGIN_DIR/"
    if [[ -n "$PY_EXE" ]]; then
      "$PY_EXE" - "$CC_DIR/settings.json" "$CC_PLUGIN_DIR" "$PY_EXE" "$CC_DIR/statusline.py" <<'PY'
import json, pathlib, re, shutil, sys
def loads_jsonc(s):
    out, i, n, ins, esc = [], 0, len(s), False, False
    while i < n:
        c = s[i]
        if ins:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': ins = False
            i += 1
        elif c == '"':
            ins = True; out.append(c); i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            i += 2
            while i < n and s[i] != '\n': i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'): i += 1
            i += 2
        else:
            out.append(c); i += 1
    clean = re.sub(r',(\s*[\]}])', r'\1', ''.join(out))
    return json.loads(clean) if clean.strip() else {}
settings_path, plugin_dir, py_exe, script_path = sys.argv[1:5]
p = pathlib.Path(settings_path)
if p.is_file() and not pathlib.Path(settings_path + ".aurora.bak").exists():
    shutil.copy2(p, settings_path + ".aurora.bak")
data = loads_jsonc(p.read_text(encoding="utf-8-sig")) if p.is_file() else {}
env = data.setdefault("env", {})
cur = str(env.get("CLAUDE_CODE_PLUGIN_DIRS", ""))
parts = [x for x in cur.split(":") if x] if cur else []
if plugin_dir not in parts:
    parts.append(plugin_dir)
env["CLAUDE_CODE_PLUGIN_DIRS"] = ":".join(parts)
q = lambda s: f'"{s}"' if " " in s else s
data["statusLine"] = {"type": "command", "command": f"{q(py_exe)} -B -X utf8 {q(script_path)}"}
p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY
    elif [[ -n "$NODE_EXE" ]]; then
      "$NODE_EXE" - "$CC_DIR/settings.json" "$CC_PLUGIN_DIR" <<'JS'
const fs = require('node:fs');
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i++; i--; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i++; }
    else out += c;
  }
  const clean = out.replace(/,(\s*[\]}])/g, '$1').trim();
  return clean ? JSON.parse(clean) : {};
}
const [settingsPath, pluginDir] = process.argv.slice(2);
if (fs.existsSync(settingsPath) && !fs.existsSync(settingsPath + '.aurora.bak')) {
  fs.copyFileSync(settingsPath, settingsPath + '.aurora.bak');
}
const data = fs.existsSync(settingsPath) ? parseJsonC(fs.readFileSync(settingsPath, 'utf8')) : {};
data.env = data.env || {};
const parts = String(data.env.CLAUDE_CODE_PLUGIN_DIRS || '').split(':').filter(Boolean);
if (!parts.includes(pluginDir)) parts.push(pluginDir);
data.env.CLAUDE_CODE_PLUGIN_DIRS = parts.join(':');
fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
JS
      echo "  [Note] python3 not found; configured plugin dir only. Install python3 (e.g. brew install python) if you need statusLine fallback."
    fi
  fi
fi

# 3. Codex CLI
if [[ "$SKIP_CODEX" -eq 0 ]]; then
  CODEX_DIR="$HOME/.codex"
  echo ""
  echo "[3/4] Installing Codex CLI statusline MCP script -> $CODEX_DIR/aurora-statusline.py"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$CODEX_DIR"
    cp -f "$REPO_ROOT/codex-cli/statusline.py" "$CODEX_DIR/aurora-statusline.py"
  fi
  if [[ -f "$CODEX_DIR/config.toml" ]] && grep -q '\[mcp_servers\.aurora\]' "$CODEX_DIR/config.toml"; then
    echo "  ~/.codex/config.toml already has [mcp_servers.aurora], kept intact."
  else
    echo "  Add to $CODEX_DIR/config.toml:"
    cat <<EOF
[tui]
status_line_provider = { server = "aurora", tool = "statusline" }
status_line = ["model", "reasoning", "provider"]
status_line_use_colors = true
terminal_title = ["spinner", "project", "thread"]

[mcp_servers.aurora]
command = '${PY_EXE:-python3}'
args = ['-I', '-B', '-u', '$CODEX_DIR/aurora-statusline.py']
EOF
  fi
fi

# 4. Antigravity CLI (agy)
if [[ "$SKIP_AGY" -eq 0 ]]; then
  AGY_DIR="$HOME/.gemini/antigravity-cli"
  echo ""
  echo "[4/4] Installing agy CLI statusline & title -> $AGY_DIR"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$AGY_DIR"
    cp -f "$REPO_ROOT/agy-cli/statusline.cjs" "$AGY_DIR/statusline.cjs"
    cp -f "$REPO_ROOT/agy-cli/title.cjs" "$AGY_DIR/title.cjs"
    if [[ -n "$PY_EXE" ]]; then
      "$PY_EXE" - "$AGY_DIR/settings.json" "${NODE_EXE:-node}" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'PY'
import json, pathlib, re, shutil, sys
def loads_jsonc(s):
    out, i, n, ins, esc = [], 0, len(s), False, False
    while i < n:
        c = s[i]
        if ins:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': ins = False
            i += 1
        elif c == '"':
            ins = True; out.append(c); i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            i += 2
            while i < n and s[i] != '\n': i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'): i += 1
            i += 2
        else:
            out.append(c); i += 1
    clean = re.sub(r',(\s*[\]}])', r'\1', ''.join(out))
    return json.loads(clean) if clean.strip() else {}
settings_path, node_exe, status_js, title_js = sys.argv[1:5]
p = pathlib.Path(settings_path)
if p.is_file() and not pathlib.Path(settings_path + ".aurora.bak").exists():
    shutil.copy2(p, settings_path + ".aurora.bak")
data = loads_jsonc(p.read_text(encoding="utf-8-sig")) if p.is_file() else {}
q = lambda s: f'"{s}"' if " " in s else s
data["statusLine"] = {"type": "command", "command": f"{q(node_exe)} {q(status_js)}", "enabled": True}
data["title"] = {"type": "command", "command": f"{q(node_exe)} {q(title_js)}", "enabled": True}
p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY
    elif [[ -n "$NODE_EXE" ]]; then
      "$NODE_EXE" - "$AGY_DIR/settings.json" "$NODE_EXE" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'JS'
const fs = require('node:fs');
const [settingsPath, nodeExe, statusJs, titleJs] = process.argv.slice(2);
if (fs.existsSync(settingsPath) && !fs.existsSync(settingsPath + '.aurora.bak')) {
  fs.copyFileSync(settingsPath, settingsPath + '.aurora.bak');
}
const data = fs.existsSync(settingsPath) ? JSON.parse(fs.readFileSync(settingsPath, 'utf8').replace(/^\uFEFF/, '')) : {};
const q = (s) => (s.includes(' ') ? `"${s}"` : s);
data.statusLine = { type: 'command', command: `${q(nodeExe)} ${q(statusJs)}`, enabled: true };
data.title = { type: 'command', command: `${q(nodeExe)} ${q(titleJs)}`, enabled: true };
fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
JS
    fi
  fi
fi

if [[ "$HAS_PRESET" -eq 1 ]]; then
  write_prefs
fi

echo ""
echo "=== Installation Complete ==="
if [[ "$OS_TYPE" == "Darwin" && "${TERM_PROGRAM:-}" == "Apple_Terminal" ]]; then
  if [[ "$MAC_TERM_SWITCHED" -eq 1 ]]; then
    echo "  [OK] macOS Terminal.app 已自动切为 AuroraMono 字体（无需手动改字体）！"
    echo "       直接输入 claude（已开会话执行 /reload-plugins），输入 /bar 可实时试戴（按 v 切 8-BIT 像素）。"
  else
    echo "  [!] macOS Terminal.app 字体索引尚未刷新（否则会看到 [?] 问号方框）："
    echo "      方法 A（3 秒）：按 Cmd+, -> 描述文件 -> 文本 -> 字体点「更改」-> 选 AuroraMono。"
    echo "      方法 B：按 Cmd+Q 彻底退出并重开终端后，粘贴运行："
    echo "        osascript -e 'tell application \"Terminal\"' -e 'set font name of default settings to \"AuroraMono-Regular\"' -e 'set font name of startup settings to \"AuroraMono-Regular\"' -e 'set font name of current settings of front window to \"AuroraMono-Regular\"' -e 'end tell'"
  fi
elif [[ "${TERM_PROGRAM:-}" == "iTerm.app" ]]; then
  echo "  [!] 检测到 iTerm2（必做 1 步，否则会看到 [?]）："
  echo "      Settings -> Profiles -> Text -> Font 选 AuroraMono（或勾选 Use a different font for non-ASCII text 选 ScienceLabBar）。"
elif [[ "${TERM_PROGRAM:-}" == "WarpTerminal" ]]; then
  echo "  [!] 检测到 Warp（必做 1 步，否则会看到 [?]）："
  echo "      Settings -> Appearance -> Text -> Terminal font -> 选 AuroraMono。"
elif [[ "${TERM_PROGRAM:-}" == "vscode" ]]; then
  echo "  [!] 检测到 VS Code / Cursor（必做 1 步，否则会看到 [?]）："
  echo "      设置 terminal.integrated.fontFamily 为: 'AuroraMono', 'Menlo', 'ScienceLabBar'"
elif [[ "$GHOSTTY_OR_KITTY_PATCHED" -eq 1 ]]; then
  echo "  [OK] 已自动写入 Ghostty/Kitty 私有区回退映射 (U+E900-U+EF59 -> ScienceLabBar)！"
  echo "       重载配置或重开终端后启动 claude，输入 /bar 即可实时试戴（按 v 切 8-BIT 像素）。"
else
  echo "  已安装 ScienceLabBar（纯回退）+ AuroraMono（完整等宽 + 全部 1,430 矢量/像素字形）："
  echo "  - Terminal.app / Warp / iTerm2：将终端字体设为 AuroraMono（iTerm2 也可 Non-ASCII 选 ScienceLabBar）"
  echo "  - WezTerm：config.font = wezterm.font_with_fallback({ 'JetBrains Mono', 'ScienceLabBar' })"
  echo "  - Ghostty：font-codepoint-map = U+E900-U+EF59=ScienceLabBar"
  echo "  - Kitty：  symbol_map U+E900-U+EF59 ScienceLabBar"
fi
echo "  自检命令：curl -fsSL ${PAGES_BASE}/install.sh | bash -s -- --doctor"
