#!/usr/bin/env bash
set -euo pipefail

# Aurora Science CLI Statusline v2.2 — macOS & Linux One-Click Installer
# Works BOTH inside a cloned repo AND standalone via curl | sh / bash (zero git required!):
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/i.sh | sh
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --pixel --preset retro
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --only claude,codex --palette glacier
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --doctor
#   curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/install.sh | bash -s -- --uninstall

VERSION="v2.2"
PAGES_BASE="https://aschenbath.github.io/aurora-cli-statusline"
RAW_BASE="https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main"

SCRIPT_PATH="${BASH_SOURCE[0]:-}"
REPO_ROOT=""
TMP_REPO=""
IS_REMOTE=0

cleanup() {
  if [[ -n "${TMP_REPO:-}" && -d "${TMP_REPO:-}" ]]; then
    rm -rf "$TMP_REPO"
  fi
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM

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
SET_PIXEL=0
PRESET=""
PALETTE=""
BAR_MODE=""
BAR=""
BADGE=""
BADGE_POS=""
TPS_METER=""
ONLY_TARGETS=""
NO_LOW_RED=0
SET_NO_LOW_RED=0
DOPPLER=0
SET_DOPPLER=0
PHASE_SHIFT=0
SET_PHASE_SHIFT=0
CYCLE=0
SET_CYCLE=0
PRESET_ONLY=0
KEEP_PREFS=0
WITH_AURORAMONO=0
DOCTOR=0
UNINSTALL=0
DRY_RUN=0
SKIP_CLAUDE=0
SKIP_CODEX=0
SKIP_AGY=0
SET_SKIP=0

VALID_BARS="pcb dna ecg quantum solenoid vernier eye fiber tape polymer axon chirp vortex gears feynman warp"
VALID_BADGES="off atom planet cradle radar benzene isotope helix prism pulsar pendulum magnet crystal"
VALID_BADGE_POS="mid left right footer"
VALID_TPS="off ecg fft gyro cradle osc gauge binary"
VALID_PALETTES="aurora borealis corona glacier sakura mono latte auto"
VALID_BAR_MODES="drain used"
VALID_PRESETS="lab cyber swiss bio retro morph zen"

in_word_list() {
  local needle="$1"
  local list="$2"
  local w
  for w in $list; do
    if [[ "$w" == "$needle" ]]; then
      return 0
    fi
  done
  return 1
}

sh_quote() {
  local s="$1"
  local esc
  esc="$(printf '%s' "$s" | sed "s/'/'\\\\''/g")"
  printf "'%s'" "$esc"
}

usage() {
  cat <<EOF
Aurora Science CLI Statusline ${VERSION} (macOS / Linux)

Options:
  --pixel                     Enable 8-BIT Pixel style
  --vector                    Explicitly switch back to Vector style
  --preset <name>             Curated kit: ${VALID_PRESETS}
  --palette <name>            Color palette: ${VALID_PALETTES}
  --bar-mode <mode>           Context bar direction: ${VALID_BAR_MODES}
  --bar <style>               Context bar: ${VALID_BARS}
  --badge <style>             Science badge: ${VALID_BADGES}
  --badge-pos <pos>           Badge position: ${VALID_BADGE_POS}
  --tps <style>               TPS meter: ${VALID_TPS}
  --only <list>               Only configure selected CLIs (comma-separated: claude,codex,agy)
  --no-low-red                Disable >=80% crimson/amber warning pulse
  --doppler                   Enable Doppler Redshift spectrum
  --phase-shift               Enable Physical Phase-Shift mode
  --cycle                     Enable auto-cycle bar on >=95% / compact / clear
  --preset-only               Only write prefs.json without reinstalling fonts/scripts
  --keep-prefs                Keep prefs.json when running --uninstall
  --with-auroramono           Also download/install AuroraMono on Linux (default on macOS)
  --doctor                    Run font & config health check with live glyph verification
  --uninstall                 Fully remove Aurora fonts, scripts, configs, and local CLI
  --dry-run                   Preview changes without writing files
  --skip-claude               Skip Claude Code setup (legacy flag; prefer --only)
  --skip-codex                Skip Codex CLI setup
  --skip-agy                  Skip agy CLI setup
  -h, --help                  Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --pixel) PIXEL=1; SET_PIXEL=1; shift ;;
    --vector) PIXEL=0; SET_PIXEL=1; shift ;;
    --preset)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --preset" >&2; exit 1; }
      PRESET="$2"
      in_word_list "$PRESET" "$VALID_PRESETS" || { echo "ERROR: invalid --preset '$PRESET' (valid: $VALID_PRESETS)" >&2; exit 1; }
      shift 2
      ;;
    --palette)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --palette" >&2; exit 1; }
      PALETTE="$(printf '%s' "$2" | tr '[:upper:]' '[:lower:]')"
      case "$PALETTE" in
        amber) PALETTE="corona" ;;
        nord)  PALETTE="glacier" ;;
      esac
      in_word_list "$PALETTE" "$VALID_PALETTES" || { echo "ERROR: invalid --palette '$2' (valid: $VALID_PALETTES)" >&2; exit 1; }
      shift 2
      ;;
    --bar-mode)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --bar-mode" >&2; exit 1; }
      BAR_MODE="$2"
      in_word_list "$BAR_MODE" "$VALID_BAR_MODES" || { echo "ERROR: invalid --bar-mode '$BAR_MODE' (valid: $VALID_BAR_MODES)" >&2; exit 1; }
      shift 2
      ;;
    --bar)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --bar" >&2; exit 1; }
      BAR="$2"
      in_word_list "$BAR" "$VALID_BARS" || { echo "ERROR: invalid --bar '$BAR' (valid: $VALID_BARS)" >&2; exit 1; }
      shift 2
      ;;
    --badge)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --badge" >&2; exit 1; }
      BADGE="$2"
      in_word_list "$BADGE" "$VALID_BADGES" || { echo "ERROR: invalid --badge '$BADGE' (valid: $VALID_BADGES)" >&2; exit 1; }
      shift 2
      ;;
    --badge-pos)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --badge-pos" >&2; exit 1; }
      BADGE_POS="$2"
      in_word_list "$BADGE_POS" "$VALID_BADGE_POS" || { echo "ERROR: invalid --badge-pos '$BADGE_POS' (valid: $VALID_BADGE_POS)" >&2; exit 1; }
      shift 2
      ;;
    --tps|--tps-meter)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --tps" >&2; exit 1; }
      TPS_METER="$2"
      in_word_list "$TPS_METER" "$VALID_TPS" || { echo "ERROR: invalid --tps '$TPS_METER' (valid: $VALID_TPS)" >&2; exit 1; }
      shift 2
      ;;
    --only)
      [[ $# -ge 2 ]] || { echo "ERROR: missing value for --only" >&2; exit 1; }
      ONLY_TARGETS="${ONLY_TARGETS:+${ONLY_TARGETS},}$2"
      shift 2
      ;;
    --no-low-red) NO_LOW_RED=1; SET_NO_LOW_RED=1; shift ;;
    --doppler) DOPPLER=1; SET_DOPPLER=1; shift ;;
    --phase-shift) PHASE_SHIFT=1; SET_PHASE_SHIFT=1; shift ;;
    --cycle) CYCLE=1; SET_CYCLE=1; shift ;;
    --preset-only) PRESET_ONLY=1; shift ;;
    --keep-prefs) KEEP_PREFS=1; shift ;;
    --with-auroramono) WITH_AURORAMONO=1; shift ;;
    --doctor) DOCTOR=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --skip-claude) SKIP_CLAUDE=1; SET_SKIP=1; shift ;;
    --skip-codex) SKIP_CODEX=1; SET_SKIP=1; shift ;;
    --skip-agy) SKIP_AGY=1; SET_SKIP=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERROR: Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

FONT_FILE="ScienceLabBar.ttf"
OS_TYPE="$(uname -s)"
if [[ "$OS_TYPE" == "Darwin" ]]; then
  FONT_DIR="$HOME/Library/Fonts"
  WITH_AURORAMONO=1
else
  FONT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/fonts"
fi

# Resolve Python: prefer user's PATH python3 first (skip macOS /usr/bin/python3 CLT stub), then Homebrew
resolve_python() {
  local path_py3 path_py cand
  path_py3="$(command -v python3 2>/dev/null || true)"
  path_py="$(command -v python 2>/dev/null || true)"
  for cand in "$path_py3" /opt/homebrew/bin/python3 /usr/local/bin/python3 "$path_py"; do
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

resolve_prefs_path() {
  local ov="${AURORA_PREFS_PATH:-}"
  if [[ -n "$ov" ]]; then
    if [[ "$ov" == "~" ]]; then
      ov="$HOME"
    elif [[ "$ov" == "~/"* ]]; then
      ov="${HOME}/${ov#\~/}"
    fi
    printf '%s' "$ov"
    return 0
  fi
  local cc_prefs="$HOME/.claude/plugins/local/aurora-statusline/prefs.json"
  local xdg_prefs="$HOME/.config/aurora-statusline/prefs.json"
  if [[ -f "$cc_prefs" ]]; then
    printf '%s' "$cc_prefs"
  elif [[ -f "$xdg_prefs" ]]; then
    printf '%s' "$xdg_prefs"
  elif [[ -d "$HOME/.claude" ]]; then
    printf '%s' "$cc_prefs"
  else
    printf '%s' "$xdg_prefs"
  fi
}

PREFS_PATH="$(resolve_prefs_path)"
AURORA_SHARE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/aurora-statusline"
AURORA_BIN_DIR="$HOME/.local/bin"

# Resolve target CLIs: --only > --skip-* > smart auto-detection
WANT_CLAUDE=1
WANT_CODEX=1
WANT_AGY=1
if [[ -n "$ONLY_TARGETS" ]]; then
  WANT_CLAUDE=0
  WANT_CODEX=0
  WANT_AGY=0
  IFS=',' read -r -a _only_arr <<< "$ONLY_TARGETS"
  for _t in "${_only_arr[@]}"; do
    _t="$(printf '%s' "$_t" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"
    [[ -n "$_t" ]] || continue
    case "$_t" in
      claude) WANT_CLAUDE=1 ;;
      codex)  WANT_CODEX=1 ;;
      agy)    WANT_AGY=1 ;;
      *) echo "ERROR: invalid --only target '$_t' (valid: claude, codex, agy)" >&2; exit 1 ;;
    esac
  done
elif [[ "$SET_SKIP" -eq 1 ]]; then
  WANT_CLAUDE=$((1 - SKIP_CLAUDE))
  WANT_CODEX=$((1 - SKIP_CODEX))
  WANT_AGY=$((1 - SKIP_AGY))
else
  _has_cc=0
  _has_cx=0
  _has_ag=0
  (command -v claude >/dev/null 2>&1 || [[ -d "$HOME/.claude" ]]) && _has_cc=1
  (command -v codex >/dev/null 2>&1  || [[ -d "$HOME/.codex" ]]) && _has_cx=1
  (command -v agy >/dev/null 2>&1    || [[ -d "$HOME/.gemini/antigravity-cli" ]]) && _has_ag=1
  if [[ "$_has_cc" -eq 0 && "$_has_cx" -eq 0 && "$_has_ag" -eq 0 ]]; then
    WANT_CLAUDE=1
    WANT_CODEX=0
    WANT_AGY=0
  else
    WANT_CLAUDE="$_has_cc"
    WANT_CODEX="$_has_cx"
    WANT_AGY="$_has_ag"
  fi
fi

# Verify TrueType / OpenType magic header (00010000, 4f54544f OTTO, 74727565 true)
verify_ttf_magic() {
  local f="$1"
  [[ -f "$f" ]] || return 1
  local hex=""
  if command -v od >/dev/null 2>&1; then
    hex="$(od -An -tx1 -N4 "$f" 2>/dev/null | tr -d ' \t\r\n' | tr '[:upper:]' '[:lower:]')"
  elif [[ -n "$PY_EXE" ]]; then
    hex="$("$PY_EXE" -c 'import sys; d=open(sys.argv[1],"rb").read(4); print(d.hex())' "$f" 2>/dev/null || true)"
  elif [[ -n "$NODE_EXE" ]]; then
    hex="$("$NODE_EXE" -e 'const fs=require("node:fs"); const b=Buffer.alloc(4); const fd=fs.openSync(process.argv[1],"r"); fs.readSync(fd,b,0,4,0); fs.closeSync(fd); console.log(b.toString("hex"));' "$f" 2>/dev/null || true)"
  else
    return 0
  fi
  case "$hex" in
    00010000|4f54544f|74727565) return 0 ;;
    *) return 1 ;;
  esac
}

verify_downloaded_asset() {
  local rel="$1"
  local f="$2"
  [[ -s "$f" ]] || return 1
  case "$rel" in
    *.ttf|*.TTF)
      verify_ttf_magic "$f"
      return $?
      ;;
    *.png|*.PNG)
      local phex=""
      if command -v od >/dev/null 2>&1; then
        phex="$(od -An -tx1 -N4 "$f" 2>/dev/null | tr -d ' \t\r\n' | tr '[:upper:]' '[:lower:]')"
      elif [[ -n "$PY_EXE" ]]; then
        phex="$("$PY_EXE" -c 'import sys; print(open(sys.argv[1],"rb").read(4).hex())' "$f" 2>/dev/null || true)"
      elif [[ -n "$NODE_EXE" ]]; then
        phex="$("$NODE_EXE" -e 'const fs=require("node:fs"); const b=Buffer.alloc(4); const fd=fs.openSync(process.argv[1],"r"); fs.readSync(fd,b,0,4,0); fs.closeSync(fd); console.log(b.toString("hex"));' "$f" 2>/dev/null || true)"
      else
        return 0
      fi
      [[ "$phex" == "89504e47" ]]
      return $?
      ;;
  esac
  # Reject HTML proxy/captive-portal pages for all non-binary assets
  if head -n 5 "$f" 2>/dev/null | grep -qiE '^[[:space:]]*(<!doctype|<html|<head|<body)'; then
    return 1
  fi
  case "$rel" in
    *.json|*.JSON)
      if [[ -n "$PY_EXE" ]]; then
        "$PY_EXE" -c 'import json, pathlib, sys; json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8-sig"))' "$f" >/dev/null 2>&1 || return 1
      elif [[ -n "$NODE_EXE" ]]; then
        "$NODE_EXE" -e 'const fs=require("node:fs"); JSON.parse(fs.readFileSync(process.argv[1],"utf8").replace(/^\uFEFF/,""));' "$f" >/dev/null 2>&1 || return 1
      fi
      ;;
  esac
  return 0
}

fetch_asset() {
  local rel="$1"
  local dst="$2"
  mkdir -p "$(dirname "$dst")"
  local tmp_dl="${dst}.$$.aurora.dl.tmp"
  local url
  for url in "${PAGES_BASE}/${rel}" "${RAW_BASE}/${rel}"; do
    rm -f "$tmp_dl"
    if curl -fsSL --retry 2 --connect-timeout 8 --max-time 25 "$url" -o "$tmp_dl" 2>/dev/null; then
      if ! verify_downloaded_asset "$rel" "$tmp_dl"; then
        echo "  [WARN] Downloaded file failed integrity/anti-HTML check: $url" >&2
        rm -f "$tmp_dl"
        continue
      fi
      mv -f "$tmp_dl" "$dst"
      return 0
    fi
    rm -f "$tmp_dl"
  done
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
    if [[ "$WITH_AURORAMONO" -eq 1 ]]; then
      echo "[Remote] DryRun: would download ScienceLabBar + AuroraMono + CLI runtime assets from $PAGES_BASE"
    else
      echo "[Remote] DryRun: would download ScienceLabBar + CLI runtime assets (lightweight Linux mode) from $PAGES_BASE"
    fi
    return 0
  fi
  local tmp_base="${TMPDIR:-/tmp}"
  tmp_base="${tmp_base%/}"
  TMP_REPO="$(mktemp -d "${tmp_base}/aurora-statusline.XXXXXX")"
  REPO_ROOT="$TMP_REPO"
  echo ""
  echo "[0/5] Downloading runtime assets from $PAGES_BASE ..."
  fetch_asset "font/ScienceLabBar.ttf" "$REPO_ROOT/font/ScienceLabBar.ttf"
  fetch_asset "cli/aurora.cjs" "$REPO_ROOT/cli/aurora.cjs"
  if [[ "$WITH_AURORAMONO" -eq 1 ]]; then
    fetch_asset "font/AuroraMono-Regular.ttf" "$REPO_ROOT/font/AuroraMono-Regular.ttf"
    fetch_asset "font/AuroraMono-Bold.ttf" "$REPO_ROOT/font/AuroraMono-Bold.ttf"
  fi
  if [[ "$WANT_CLAUDE" -eq 1 ]]; then
    fetch_asset "claude-code/statusline.py" "$REPO_ROOT/claude-code/statusline.py"
    fetch_asset "claude-code/aurora-statusline/.claude-plugin/plugin.json" "$REPO_ROOT/claude-code/aurora-statusline/.claude-plugin/plugin.json"
    fetch_asset "assets/logo.png" "$REPO_ROOT/claude-code/aurora-statusline/.claude-plugin/icon.png"
    fetch_asset "claude-code/aurora-statusline/hooks/hooks.json" "$REPO_ROOT/claude-code/aurora-statusline/hooks/hooks.json"
    fetch_asset "claude-code/aurora-statusline/hooks/register.tsx" "$REPO_ROOT/claude-code/aurora-statusline/hooks/register.tsx"
    mkdir -p "$REPO_ROOT/claude-code/aurora-statusline/fonts"
    cp -f "$REPO_ROOT/font/ScienceLabBar.ttf" "$REPO_ROOT/claude-code/aurora-statusline/fonts/ScienceLabBar.ttf"
  fi
  if [[ "$WANT_CODEX" -eq 1 ]]; then
    fetch_asset "codex-cli/statusline.py" "$REPO_ROOT/codex-cli/statusline.py"
  fi
  if [[ "$WANT_AGY" -eq 1 ]]; then
    fetch_asset "agy-cli/statusline.cjs" "$REPO_ROOT/agy-cli/statusline.cjs"
    fetch_asset "agy-cli/title.cjs" "$REPO_ROOT/agy-cli/title.cjs"
  fi
}

# Preset defaults (track preset-specified booleans separately so explicit CLI flags win, and unspecified booleans are never overwritten!)
PRESET_PIXEL=""
PRESET_LOW_RED=""
PRESET_DOPPLER=""
PRESET_PHASE=""
PRESET_CYCLE=""

apply_preset_defaults() {
  case "$PRESET" in
    "") ;;
    lab)   : "${BAR:=pcb}";     : "${BADGE:=atom}";    : "${BADGE_POS:=mid}"; : "${TPS_METER:=ecg}";    PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=0; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
    cyber) : "${BAR:=chirp}";   : "${BADGE:=pulsar}";  : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}";  PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=1; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
    swiss) : "${BAR:=gears}";   : "${BADGE:=crystal}"; : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}";  PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=0; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
    bio)   : "${BAR:=polymer}"; : "${BADGE:=helix}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=ecg}";    PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=0; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
    retro) : "${BAR:=tape}";    : "${BADGE:=radar}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=binary}"; PRESET_PIXEL=1; PRESET_LOW_RED=1; PRESET_DOPPLER=0; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
    morph) : "${BAR:=warp}";    : "${BADGE:=prism}";   : "${BADGE_POS:=mid}"; : "${TPS_METER:=gauge}";  PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=1; PRESET_PHASE=1; PRESET_CYCLE=0 ;;
    zen)   : "${BAR:=vernier}"; : "${BADGE:=off}";     : "${BADGE_POS:=mid}"; : "${TPS_METER:=off}";    PRESET_PIXEL=0; PRESET_LOW_RED=1; PRESET_DOPPLER=0; PRESET_PHASE=0; PRESET_CYCLE=0 ;;
  esac
}

apply_preset_defaults

HAS_PRESET=0
if [[ "$SET_PIXEL" -eq 1 || -n "$PRESET" || -n "$PALETTE" || -n "$BAR_MODE" || -n "$BAR" || -n "$BADGE" || -n "$BADGE_POS" || -n "$TPS_METER" || "$SET_NO_LOW_RED" -eq 1 || "$SET_DOPPLER" -eq 1 || "$SET_PHASE_SHIFT" -eq 1 || "$SET_CYCLE" -eq 1 ]]; then
  HAS_PRESET=1
fi

# Determine effective boolean overrides (empty string means: preserve existing prefs.json value)
EFF_PIXEL="$PRESET_PIXEL"
EFF_LOW_RED="$PRESET_LOW_RED"
EFF_DOPPLER="$PRESET_DOPPLER"
EFF_PHASE="$PRESET_PHASE"
EFF_CYCLE="$PRESET_CYCLE"
[[ "$SET_PIXEL" -eq 1 ]] && EFF_PIXEL="$PIXEL"
[[ "$SET_NO_LOW_RED" -eq 1 ]] && EFF_LOW_RED="$((1 - NO_LOW_RED))"
[[ "$SET_DOPPLER" -eq 1 ]] && EFF_DOPPLER="$DOPPLER"
[[ "$SET_PHASE_SHIFT" -eq 1 ]] && EFF_PHASE="$PHASE_SHIFT"
[[ "$SET_CYCLE" -eq 1 ]] && EFF_CYCLE="$CYCLE"

# Idempotent marked-block helper for Ghostty / Kitty config files (CRLF-safe + trailing blank-line dedup)
update_marked_block() {
  local cfg_path="$1"
  local action="$2" # "set" or "remove"
  local content_line="${3:-}"
  local start_mark="# >>> aurora-statusline >>>"
  local end_mark="# <<< aurora-statusline <<<"

  if [[ "$action" == "remove" && ! -f "$cfg_path" ]]; then
    return 0
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    if [[ "$action" == "remove" ]]; then
      echo "  [DryRun] Would remove Aurora block from $cfg_path"
    else
      echo "  [DryRun] Would update Aurora block ($content_line) in $cfg_path"
    fi
    return 0
  fi

  mkdir -p "$(dirname "$cfg_path")"
  local tmp_cfg="${cfg_path}.$$.aurora.tmp"
  if [[ -f "$cfg_path" ]]; then
    awk -v s="$start_mark" -v e="$end_mark" '
      {
        sub(/\r$/, "")
        if ($0 == s) { inblk=1; next }
        if ($0 == e) { inblk=0; next }
        if (inblk) next
        if ($0 ~ /^[[:space:]]*#[[:space:]]*Aurora Science CLI Statusline[[:space:]]*$/) next
        if ($0 ~ /^[[:space:]]*(font-codepoint-map[[:space:]]*=.*ScienceLabBar|symbol_map[[:space:]]+.*ScienceLabBar)[[:space:]]*$/) next
        lines[++n] = $0
      }
      END {
        while (n > 0 && lines[n] ~ /^[[:space:]]*$/) n--
        for (i = 1; i <= n; i++) print lines[i]
      }
    ' "$cfg_path" > "$tmp_cfg"
  else
    : > "$tmp_cfg"
  fi
  if [[ "$action" == "set" ]]; then
    if [[ -s "$tmp_cfg" ]]; then
      printf '\n' >> "$tmp_cfg"
    fi
    printf '%s\n%s\n%s\n' "$start_mark" "$content_line" "$end_mark" >> "$tmp_cfg"
  fi
  if [[ -f "$cfg_path" ]] && cmp -s "$cfg_path" "$tmp_cfg" 2>/dev/null; then
    rm -f "$tmp_cfg"
    return 0
  fi
  if [[ -f "$cfg_path" && ! -f "${cfg_path}.aurora.bak" ]]; then
    cp -f "$cfg_path" "${cfg_path}.aurora.bak"
  fi
  mv -f "$tmp_cfg" "$cfg_path"
}

write_prefs() {
  echo ""
  echo "[Preset] Applying science kit -> $PREFS_PATH"
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - "$PREFS_PATH" "$BAR" "$BADGE" "$BADGE_POS" "$TPS_METER" "$PALETTE" "$BAR_MODE" "$EFF_PIXEL" "$EFF_LOW_RED" "$EFF_DOPPLER" "$EFF_PHASE" "$EFF_CYCLE" "$DRY_RUN" <<'PY'
import json, os, pathlib, sys
prefs_path = pathlib.Path(sys.argv[1])
bar, badge, bpos, tps, palette, bar_mode = sys.argv[2:8]
epx, elr, edop, eph, ecyc = sys.argv[8:13]
dry_run = sys.argv[13] == "1"

prefs = {
    "bar": "pcb", "badge": "atom", "badgePos": "mid", "tpsMeter": "ecg",
    "pixel": False, "palette": "aurora", "barMode": "drain", "lowRed": True, "doppler": False,
    "phaseShift": False, "cycle": False, "telemetry": True, "taskbar": False, "saved": {},
}
if prefs_path.is_file():
    try:
        old = json.loads(prefs_path.read_text(encoding="utf-8-sig"))
        if isinstance(old, dict):
            for k, v in old.items():
                if v is not None:
                    prefs[k] = v
    except Exception:
        pass

if bar: prefs["bar"] = bar
if badge: prefs["badge"] = badge
if bpos: prefs["badgePos"] = bpos
if tps: prefs["tpsMeter"] = tps
if palette: prefs["palette"] = palette
if bar_mode: prefs["barMode"] = bar_mode
if epx != "": prefs["pixel"] = (epx == "1")
if elr != "": prefs["lowRed"] = (elr == "1")
if edop != "": prefs["doppler"] = (edop == "1")
if eph != "": prefs["phaseShift"] = (eph == "1")
if ecyc != "": prefs["cycle"] = (ecyc == "1")

style = "pixel" if prefs["pixel"] else "vector"
print(f"  style={style} · palette={prefs['palette']} · barMode={prefs['barMode']} · bar={prefs['bar']} · badge={prefs['badge']}/{prefs['badgePos']} · tps={prefs['tpsMeter']} · lowRed={prefs['lowRed']} · doppler={prefs['doppler']} · phase={prefs['phaseShift']} · cycle={prefs['cycle']}")
if not dry_run:
    prefs_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = prefs_path.with_name(f"{prefs_path.name}.{os.getpid()}.aurora.tmp")
    tmp.write_text(json.dumps(prefs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, prefs_path)
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" - "$PREFS_PATH" "$BAR" "$BADGE" "$BADGE_POS" "$TPS_METER" "$PALETTE" "$BAR_MODE" "$EFF_PIXEL" "$EFF_LOW_RED" "$EFF_DOPPLER" "$EFF_PHASE" "$EFF_CYCLE" "$DRY_RUN" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [prefsPath, bar, badge, bpos, tps, palette, barMode, epx, elr, edop, eph, ecyc, dry] = process.argv.slice(2);
const prefs = {
  bar: 'pcb', badge: 'atom', badgePos: 'mid', tpsMeter: 'ecg',
  pixel: false, palette: 'aurora', barMode: 'drain', lowRed: true, doppler: false,
  phaseShift: false, cycle: false, telemetry: true, taskbar: false, saved: {},
};
try {
  const old = JSON.parse(fs.readFileSync(prefsPath, 'utf8').replace(/^\uFEFF/, ''));
  if (old && typeof old === 'object' && !Array.isArray(old)) {
    for (const [k, v] of Object.entries(old)) {
      if (v !== null && v !== undefined) prefs[k] = v;
    }
  }
} catch {}
if (bar) prefs.bar = bar;
if (badge) prefs.badge = badge;
if (bpos) prefs.badgePos = bpos;
if (tps) prefs.tpsMeter = tps;
if (palette) prefs.palette = palette;
if (barMode) prefs.barMode = barMode;
if (epx !== '') prefs.pixel = epx === '1';
if (elr !== '') prefs.lowRed = elr === '1';
if (edop !== '') prefs.doppler = edop === '1';
if (eph !== '') prefs.phaseShift = eph === '1';
if (ecyc !== '') prefs.cycle = ecyc === '1';
console.log(`  style=${prefs.pixel ? 'pixel' : 'vector'} · palette=${prefs.palette} · barMode=${prefs.barMode} · bar=${prefs.bar} · badge=${prefs.badge}/${prefs.badgePos} · tps=${prefs.tpsMeter} · lowRed=${prefs.lowRed} · doppler=${prefs.doppler} · phase=${prefs.phaseShift} · cycle=${prefs.cycle}`);
if (dry !== '1') {
  fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
  const tmp = `${prefsPath}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, prefsPath);
}
JS
  else
    echo "  [!!] ERROR: neither python3 nor node found; cannot write $PREFS_PATH." >&2
    return 1
  fi
}

# Safe Codex TOML merger/remover (Python & Node: supports [[array_tables]], quoted headers, multiline statements, subtables, and no-op guard)
merge_codex_config() {
  local cfg_path="$1"
  local py_cmd="$2"
  local script_path="$3"
  local action="$4" # "merge" or "remove"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "  [DryRun] Would ${action} Aurora section in $cfg_path"
    return 0
  fi
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - "$cfg_path" "$py_cmd" "$script_path" "$action" <<'PY'
import json, os, pathlib, re, shutil, sys

cfg_path, py_cmd, script_path, action = sys.argv[1:5]
p = pathlib.Path(cfg_path)
raw = p.read_text(encoding="utf-8-sig") if p.is_file() else ""
eol = "\r\n" if "\r\n" in raw else "\n"
lines = raw.splitlines()

def parse_key_path(inner):
    parts, i, n = [], 0, len(inner)
    while i < n:
        while i < n and inner[i].isspace(): i += 1
        if i >= n: break
        buf = []
        if inner[i] == '"':
            i += 1
            while i < n:
                if inner[i] == '\\' and i + 1 < n:
                    buf.append(inner[i + 1]); i += 2
                elif inner[i] == '"':
                    i += 1; break
                else:
                    buf.append(inner[i]); i += 1
        elif inner[i] == "'":
            i += 1
            while i < n and inner[i] != "'":
                buf.append(inner[i]); i += 1
            if i < n and inner[i] == "'": i += 1
        else:
            while i < n and inner[i] != '.' and not inner[i].isspace():
                buf.append(inner[i]); i += 1
        parts.append("".join(buf))
        while i < n and inner[i].isspace(): i += 1
        if i < n and inner[i] == '.': i += 1
    return parts

def parse_header(line):
    t = line.strip()
    if not t.startswith("["): return None
    is_arr = t.startswith("[[")
    open_len = 2 if is_arr else 1
    i, n, inq, close_idx = open_len, len(t), None, -1
    while i < n:
        c = t[i]
        if inq == '"':
            if c == '\\' and i + 1 < n: i += 2; continue
            if c == '"': inq = None
            i += 1; continue
        if inq == "'":
            if c == "'": inq = None
            i += 1; continue
        if c in ('"', "'"): inq = c; i += 1; continue
        if c == '#': return None
        if is_arr and c == ']' and i + 1 < n and t[i + 1] == ']':
            close_idx = i; break
        if not is_arr and c == ']':
            close_idx = i; break
        i += 1
    if close_idx < open_len: return None
    rest = t[close_idx + open_len:].strip()
    if rest and not rest.startswith("#"): return None
    inner = t[open_len:close_idx].strip()
    parts = parse_key_path(inner)
    if not parts: return None
    return {"is_arr": is_arr, "parts": parts}

def update_state(line, st):
    i, n = 0, len(line)
    while i < n:
        if st["ml"] == '"""':
            if line[i] == '\\' and i + 1 < n: i += 2; continue
            if line[i:i+3] == '"""': st["ml"] = None; i += 3; continue
            i += 1; continue
        if st["ml"] == "'''":
            if line[i:i+3] == "'''": st["ml"] = None; i += 3; continue
            i += 1; continue
        c = line[i]
        if c == '#': break
        if line[i:i+3] == '"""': st["ml"] = '"""'; i += 3; continue
        if line[i:i+3] == "'''": st["ml"] = "'''"; i += 3; continue
        if c == '"':
            i += 1
            while i < n:
                if line[i] == '\\' and i + 1 < n: i += 2; continue
                if line[i] == '"': i += 1; break
                i += 1
            continue
        if c == "'":
            i += 1
            while i < n and line[i] != "'": i += 1
            if i < n and line[i] == "'": i += 1
            continue
        if c == '[': st["br"] += 1
        elif c == ']': st["br"] = max(0, st["br"] - 1)
        elif c == '{': st["bc"] += 1
        elif c == '}': st["bc"] = max(0, st["bc"] - 1)
        i += 1

def parse_sections(lines_in):
    secs = []
    cur = {"hdr": None, "start": 0, "end": len(lines_in)}
    st = {"ml": None, "br": 0, "bc": 0}
    for i, line in enumerate(lines_in):
        if st["ml"] is None and st["br"] == 0 and st["bc"] == 0:
            hdr = parse_header(line)
            if hdr is not None:
                cur["end"] = i
                secs.append(cur)
                cur = {"hdr": hdr, "start": i, "end": len(lines_in)}
                continue
        update_state(line, st)
    cur["end"] = len(lines_in)
    secs.append(cur)
    return secs

def is_tui(h): return h is not None and (not h["is_arr"]) and h["parts"] == ["tui"]
def is_mcp_exact(h): return h is not None and (not h["is_arr"]) and h["parts"] == ["mcp_servers", "aurora"]
def is_mcp_sub(h): return h is not None and len(h["parts"]) >= 2 and h["parts"][:2] == ["mcp_servers", "aurora"]

def stmt_key(line):
    m = re.match(r'''^\s*([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')\s*=''', line)
    if not m: return None
    parts = parse_key_path(m.group(1))
    return ".".join(parts) if parts else None

def split_stmts(body):
    blocks, cur, st = [], None, {"ml": None, "br": 0, "bc": 0}
    for line in body:
        if cur is None:
            tr = line.strip()
            if not tr or tr.startswith("#"):
                blocks.append({"key": None, "lines": [line]})
                continue
            cur = {"key": stmt_key(line), "lines": [line]}
            update_state(line, st)
            if st["ml"] is None and st["br"] == 0 and st["bc"] == 0:
                blocks.append(cur); cur = None
        else:
            cur["lines"].append(line)
            update_state(line, st)
            if st["ml"] is None and st["br"] == 0 and st["bc"] == 0:
                blocks.append(cur); cur = None
    if cur is not None: blocks.append(cur)
    return blocks

sections = parse_sections(lines)

if action == "remove":
    out = []
    for s in sections:
        if s["hdr"] is None:
            out.extend(lines[s["start"]:s["end"]])
        elif is_mcp_sub(s["hdr"]):
            continue
        elif is_tui(s["hdr"]):
            out.append(lines[s["start"]])
            for blk in split_stmts(lines[s["start"] + 1:s["end"]]):
                if blk["key"] == "status_line_provider" and re.search(r'aurora', "\n".join(blk["lines"]), re.I):
                    continue
                out.extend(blk["lines"])
        else:
            out.extend(lines[s["start"]:s["end"]])
    while out and not out[-1].strip():
        out.pop()
    new_text = (eol.join(out) + eol) if out else ""
else:
    q = lambda s: f"'{s}'" if "'" not in s else json.dumps(s)
    provider_line = 'status_line_provider = { server = "aurora", tool = "statusline" }'
    default_tui = [
        provider_line,
        'status_line = ["model", "reasoning", "provider"]',
        'status_line_use_colors = true',
        'terminal_title = ["spinner", "project", "thread"]',
    ]
    mcp_block = [
        '[mcp_servers.aurora]',
        f"command = {q(py_cmd or 'python3')}",
        f"args = ['-I', '-B', '-u', {q(script_path)}]",
    ]
    tui_secs = [s for s in sections if is_tui(s["hdr"])]
    extra_blocks = []
    for s in tui_secs[1:]:
        for blk in split_stmts(lines[s["start"] + 1:s["end"]]):
            if blk["key"] is not None:
                extra_blocks.append(blk)

    out = []
    seen_tui = False
    seen_mcp = False
    for s in sections:
        if s["hdr"] is None:
            out.extend(lines[s["start"]:s["end"]])
        elif is_mcp_exact(s["hdr"]):
            if not seen_mcp:
                seen_mcp = True
                out.extend(mcp_block)
                out.append("")
        elif is_tui(s["hdr"]):
            if seen_tui:
                continue
            seen_tui = True
            body_blocks = split_stmts(lines[s["start"] + 1:s["end"]])
            existing_keys = {b["key"] for b in body_blocks if b["key"]}
            for ex in extra_blocks:
                if ex["key"] and ex["key"] not in existing_keys:
                    body_blocks.append(ex)
                    existing_keys.add(ex["key"])
            final_blocks = []
            replaced = False
            for blk in body_blocks:
                if blk["key"] == "status_line_provider":
                    if not replaced:
                        final_blocks.append({"key": "status_line_provider", "lines": [provider_line]})
                        replaced = True
                    continue
                final_blocks.append(blk)
            if not replaced:
                final_blocks.insert(0, {"key": "status_line_provider", "lines": [provider_line]})
            if not any(b["key"] == "status_line_use_colors" for b in final_blocks):
                final_blocks.append({"key": "status_line_use_colors", "lines": ['status_line_use_colors = true']})
            out.append('[tui]')
            for blk in final_blocks:
                out.extend(blk["lines"])
        else:
            out.extend(lines[s["start"]:s["end"]])

    while out and not out[-1].strip():
        out.pop()
    if not seen_tui:
        if out: out.append("")
        out.append('[tui]')
        out.extend(default_tui)
    if not seen_mcp:
        if out: out.append("")
        out.extend(mcp_block)
    new_text = eol.join(out) + eol

if new_text != raw:
    if p.is_file() and not pathlib.Path(cfg_path + ".aurora.bak").exists():
        shutil.copy2(p, cfg_path + ".aurora.bak")
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(new_text)
    os.replace(tmp, p)
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" - "$cfg_path" "$py_cmd" "$script_path" "$action" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [cfgPath, pyCmd, scriptPath, action] = process.argv.slice(2);
const raw = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, '') : '';
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw ? raw.split(/\r?\n/) : [];

function parseKeyPath(inner) {
  const parts = [];
  let i = 0;
  const n = inner.length;
  while (i < n) {
    while (i < n && /\s/.test(inner[i])) i += 1;
    if (i >= n) break;
    let seg = '';
    if (inner[i] === '"') {
      i += 1;
      while (i < n) {
        if (inner[i] === '\\' && i + 1 < n) { seg += inner[i + 1]; i += 2; }
        else if (inner[i] === '"') { i += 1; break; }
        else { seg += inner[i]; i += 1; }
      }
    } else if (inner[i] === "'") {
      i += 1;
      while (i < n && inner[i] !== "'") { seg += inner[i]; i += 1; }
      if (i < n && inner[i] === "'") i += 1;
    } else {
      while (i < n && inner[i] !== '.' && !/\s/.test(inner[i])) { seg += inner[i]; i += 1; }
    }
    parts.push(seg);
    while (i < n && /\s/.test(inner[i])) i += 1;
    if (i < n && inner[i] === '.') i += 1;
  }
  return parts;
}

function parseHeader(line) {
  const t = line.trim();
  if (!t.startsWith('[')) return null;
  const isArr = t.startsWith('[[');
  const openLen = isArr ? 2 : 1;
  let i = openLen, inQ = null, closeIdx = -1;
  for (; i < t.length; i += 1) {
    const c = t[i];
    if (inQ === '"') { if (c === '\\' && i + 1 < t.length) { i += 1; continue; } if (c === '"') inQ = null; continue; }
    if (inQ === "'") { if (c === "'") inQ = null; continue; }
    if (c === '"' || c === "'") { inQ = c; continue; }
    if (c === '#') return null;
    if (isArr && c === ']' && t[i + 1] === ']') { closeIdx = i; break; }
    if (!isArr && c === ']') { closeIdx = i; break; }
  }
  if (closeIdx < openLen) return null;
  const rest = t.slice(closeIdx + openLen).trim();
  if (rest && !rest.startsWith('#')) return null;
  const parts = parseKeyPath(t.slice(openLen, closeIdx).trim());
  return parts.length ? { isArr, parts } : null;
}

function updateState(line, st) {
  for (let i = 0; i < line.length; i += 1) {
    if (st.ml === '"""') {
      if (line[i] === '\\' && i + 1 < line.length) { i += 1; continue; }
      if (line.slice(i, i + 3) === '"""') { st.ml = null; i += 2; continue; }
      continue;
    }
    if (st.ml === "'''") {
      if (line.slice(i, i + 3) === "'''") { st.ml = null; i += 2; continue; }
      continue;
    }
    const c = line[i];
    if (c === '#') break;
    if (line.slice(i, i + 3) === '"""') { st.ml = '"""'; i += 2; continue; }
    if (line.slice(i, i + 3) === "'''") { st.ml = "'''"; i += 2; continue; }
    if (c === '"') {
      i += 1;
      while (i < line.length) {
        if (line[i] === '\\' && i + 1 < line.length) { i += 2; continue; }
        if (line[i] === '"') break;
        i += 1;
      }
      continue;
    }
    if (c === "'") { i += 1; while (i < line.length && line[i] !== "'") i += 1; continue; }
    if (c === '[') st.br += 1;
    else if (c === ']') st.br = Math.max(0, st.br - 1);
    else if (c === '{') st.bc += 1;
    else if (c === '}') st.bc = Math.max(0, st.bc - 1);
  }
}

function parseSections(ls) {
  const secs = [];
  let cur = { hdr: null, start: 0, end: ls.length };
  const st = { ml: null, br: 0, bc: 0 };
  for (let i = 0; i < ls.length; i += 1) {
    if (st.ml === null && st.br === 0 && st.bc === 0) {
      const hdr = parseHeader(ls[i]);
      if (hdr) { cur.end = i; secs.push(cur); cur = { hdr, start: i, end: ls.length }; continue; }
    }
    updateState(ls[i], st);
  }
  cur.end = ls.length;
  secs.push(cur);
  return secs;
}

const isTui = (h) => Boolean(h && !h.isArr && h.parts.length === 1 && h.parts[0] === 'tui');
const isMcpExact = (h) => Boolean(h && !h.isArr && h.parts.length === 2 && h.parts[0] === 'mcp_servers' && h.parts[1] === 'aurora');
const isMcpSub = (h) => Boolean(h && h.parts.length >= 2 && h.parts[0] === 'mcp_servers' && h.parts[1] === 'aurora');

function stmtKey(line) {
  const m = line.match(/^\s*([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')\s*=/);
  if (!m) return null;
  const parts = parseKeyPath(m[1]);
  return parts.length ? parts.join('.') : null;
}

function splitStmts(body) {
  const blocks = [];
  let cur = null;
  const st = { ml: null, br: 0, bc: 0 };
  for (const line of body) {
    if (!cur) {
      const tr = line.trim();
      if (!tr || tr.startsWith('#')) { blocks.push({ key: null, lines: [line] }); continue; }
      cur = { key: stmtKey(line), lines: [line] };
      updateState(line, st);
      if (st.ml === null && st.br === 0 && st.bc === 0) { blocks.push(cur); cur = null; }
    } else {
      cur.lines.push(line);
      updateState(line, st);
      if (st.ml === null && st.br === 0 && st.bc === 0) { blocks.push(cur); cur = null; }
    }
  }
  if (cur) blocks.push(cur);
  return blocks;
}

const sections = parseSections(lines);
let newText = '';
if (action === 'remove') {
  const out = [];
  for (const s of sections) {
    if (s.hdr === null) { for (let i = s.start; i < s.end; i += 1) out.push(lines[i]); }
    else if (isMcpSub(s.hdr)) { continue; }
    else if (isTui(s.hdr)) {
      out.push(lines[s.start]);
      for (const blk of splitStmts(lines.slice(s.start + 1, s.end))) {
        if (blk.key === 'status_line_provider' && /aurora/i.test(blk.lines.join('\n'))) continue;
        out.push(...blk.lines);
      }
    } else {
      for (let i = s.start; i < s.end; i += 1) out.push(lines[i]);
    }
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  newText = out.length ? out.join(eol) + eol : '';
} else {
  const q = (s) => (!s.includes("'") ? `'${s}'` : JSON.stringify(s));
  const providerLine = 'status_line_provider = { server = "aurora", tool = "statusline" }';
  const defaultTui = [
    providerLine,
    'status_line = ["model", "reasoning", "provider"]',
    'status_line_use_colors = true',
    'terminal_title = ["spinner", "project", "thread"]',
  ];
  const mcpBlock = [
    '[mcp_servers.aurora]',
    `command = ${q(pyCmd || 'python3')}`,
    `args = ['-I', '-B', '-u', ${q(scriptPath)}]`,
  ];
  const tuiSecs = sections.filter((s) => isTui(s.hdr));
  const extraBlocks = [];
  for (let t = 1; t < tuiSecs.length; t += 1) {
    for (const blk of splitStmts(lines.slice(tuiSecs[t].start + 1, tuiSecs[t].end))) {
      if (blk.key) extraBlocks.push(blk);
    }
  }
  const out = [];
  let seenTui = false, seenMcp = false;
  for (const s of sections) {
    if (s.hdr === null) { for (let i = s.start; i < s.end; i += 1) out.push(lines[i]); }
    else if (isMcpExact(s.hdr)) { if (!seenMcp) { seenMcp = true; out.push(...mcpBlock, ''); } }
    else if (isTui(s.hdr)) {
      if (seenTui) continue;
      seenTui = true;
      const bodyBlocks = splitStmts(lines.slice(s.start + 1, s.end));
      const existingKeys = new Set(bodyBlocks.map((b) => b.key).filter(Boolean));
      for (const ex of extraBlocks) {
        if (ex.key && !existingKeys.has(ex.key)) { bodyBlocks.push(ex); existingKeys.add(ex.key); }
      }
      const finalBlocks = [];
      let replaced = false;
      for (const blk of bodyBlocks) {
        if (blk.key === 'status_line_provider') {
          if (!replaced) { finalBlocks.push({ key: 'status_line_provider', lines: [providerLine] }); replaced = true; }
          continue;
        }
        finalBlocks.push(blk);
      }
      if (!replaced) finalBlocks.unshift({ key: 'status_line_provider', lines: [providerLine] });
      if (!finalBlocks.some((b) => b.key === 'status_line_use_colors')) {
        finalBlocks.push({ key: 'status_line_use_colors', lines: ['status_line_use_colors = true'] });
      }
      out.push('[tui]');
      for (const blk of finalBlocks) out.push(...blk.lines);
    } else {
      for (let i = s.start; i < s.end; i += 1) out.push(lines[i]);
    }
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  if (!seenTui) { if (out.length) out.push(''); out.push('[tui]', ...defaultTui); }
  if (!seenMcp) { if (out.length) out.push(''); out.push(...mcpBlock); }
  newText = out.join(eol) + eol;
}

if (newText !== raw) {
  if (fs.existsSync(cfgPath) && !fs.existsSync(cfgPath + '.aurora.bak')) {
    fs.copyFileSync(cfgPath, cfgPath + '.aurora.bak');
  }
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const tmp = `${cfgPath}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, newText, 'utf8');
  fs.renameSync(tmp, cfgPath);
}
JS
  else
    echo "  [!!] ERROR: neither python3 nor node found; cannot update $cfg_path." >&2
    return 1
  fi
}

# ---------------------------------------------------------------------------
# Doctor mode
# ---------------------------------------------------------------------------
if [[ "$DOCTOR" -eq 1 ]]; then
  CLI_CAND=""
  if [[ -n "$REPO_ROOT" && -f "$REPO_ROOT/cli/aurora.cjs" ]]; then
    CLI_CAND="$REPO_ROOT/cli/aurora.cjs"
  elif [[ -f "$AURORA_SHARE_DIR/aurora.cjs" ]]; then
    CLI_CAND="$AURORA_SHARE_DIR/aurora.cjs"
  fi
  if [[ -n "$NODE_EXE" && -n "$CLI_CAND" ]]; then
    "$NODE_EXE" "$CLI_CAND" doctor
    exit 0
  fi

  echo "=== Aurora Science CLI Statusline ${VERSION} · Doctor ($OS_TYPE) ==="
  for fn in ScienceLabBar AuroraMono-Regular AuroraMono-Bold SciencePixelBar; do
    if [[ -f "$FONT_DIR/${fn}.ttf" ]]; then
      if verify_ttf_magic "$FONT_DIR/${fn}.ttf"; then
        echo "  [OK] Font installed: $FONT_DIR/${fn}.ttf"
      else
        echo "  [!!] Font corrupted (bad TTF magic): $FONT_DIR/${fn}.ttf"
      fi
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
  fi
  if [[ -f "$PREFS_PATH" ]]; then
    echo "  [OK] Shared prefs.json: $PREFS_PATH"
  else
    echo "  [--] prefs.json not created yet ($PREFS_PATH)"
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

# ---------------------------------------------------------------------------
# Full Uninstall mode (with complete --dry-run preview & safe AppleScript)
# ---------------------------------------------------------------------------
if [[ "$UNINSTALL" -eq 1 ]]; then
  echo "=== Aurora Science CLI Statusline ${VERSION} Uninstaller ($OS_TYPE) ==="
  [[ "$DRY_RUN" -eq 1 ]] && echo "[DryRun] Preview only, no files modified"

  # 1. Remove Aurora fonts
  for fn in ScienceLabBar SciencePixelBar AuroraMono DNAHelixBar; do
    for p in "$FONT_DIR"/${fn}*.ttf; do
      if [[ -f "$p" ]]; then
        echo "  Removing font: $p"
        [[ "$DRY_RUN" -eq 0 ]] && rm -f "$p"
      fi
    done
  done
  if [[ "$OS_TYPE" != "Darwin" && "$DRY_RUN" -eq 0 ]] && command -v fc-cache >/dev/null 2>&1; then
    fc-cache -f "$FONT_DIR" || true
  fi

  # 2. Restore macOS Terminal.app font safely (supports new $AURORA_SHARE_DIR path and legacy ~/.claude path)
  TERM_FONT_BAK=""
  if [[ -f "$AURORA_SHARE_DIR/macos-terminal-font.bak" ]]; then
    TERM_FONT_BAK="$AURORA_SHARE_DIR/macos-terminal-font.bak"
  elif [[ -f "$HOME/.claude/plugins/local/aurora-statusline/macos-terminal-font.bak" ]]; then
    TERM_FONT_BAK="$HOME/.claude/plugins/local/aurora-statusline/macos-terminal-font.bak"
  fi
  if [[ "$OS_TYPE" == "Darwin" && -n "$TERM_FONT_BAK" && -f "$TERM_FONT_BAK" ]]; then
    ORIG_FONT="$(cat "$TERM_FONT_BAK" 2>/dev/null || true)"
    if [[ -n "$ORIG_FONT" ]]; then
      echo "  Restoring macOS Terminal.app font -> $ORIG_FONT"
      if [[ "$DRY_RUN" -eq 0 ]]; then
        osascript - "$ORIG_FONT" <<'OSA' >/dev/null 2>&1 || true
on run argv
  set origFont to item 1 of argv
  tell application "Terminal"
    set font name of default settings to origFont
    set font name of startup settings to origFont
    try
      set font name of current settings of front window to origFont
    end try
  end tell
end run
OSA
        rm -f "$TERM_FONT_BAK"
      fi
    fi
  fi

  # 3. Remove Ghostty / Kitty Aurora blocks cleanly
  for gcfg in "$HOME/Library/Application Support/com.mitchellh.ghostty/config" "${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config"; do
    if [[ -f "$gcfg" ]] && grep -Eq "ScienceLabBar|aurora-statusline" "$gcfg" 2>/dev/null; then
      echo "  Cleaning Ghostty config: $gcfg"
      update_marked_block "$gcfg" "remove"
    fi
  done
  KCFG="${XDG_CONFIG_HOME:-$HOME/.config}/kitty/kitty.conf"
  if [[ -f "$KCFG" ]] && grep -Eq "ScienceLabBar|aurora-statusline" "$KCFG" 2>/dev/null; then
    echo "  Cleaning Kitty config: $KCFG"
    update_marked_block "$KCFG" "remove"
  fi

  # 4. Clean Claude Code plugin, script, settings.json
  CC_DIR="$HOME/.claude"
  CC_PLUGIN_DIR="$CC_DIR/plugins/local/aurora-statusline"
  if [[ -f "$CC_DIR/settings.json" ]]; then
    echo "  Cleaning Claude Code settings: $CC_DIR/settings.json"
    if [[ "$DRY_RUN" -eq 0 ]]; then
      if [[ -n "$PY_EXE" ]]; then
        "$PY_EXE" - "$CC_DIR/settings.json" "$CC_DIR/statusline.py" <<'PY'
import json, os, pathlib, re, shutil, sys
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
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
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]':
                i += 1; continue
            out.append(c); i += 1
        else:
            out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

p = pathlib.Path(sys.argv[1])
script_path = sys.argv[2]
try:
    data = loads_jsonc(p.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        sys.exit(0)
except Exception as e:
    print(f"  [WARN] Skipping unreadable Claude settings ({p}): {e}", file=sys.stderr)
    sys.exit(0)

changed = False
env = data.get("env")
if isinstance(env, dict) and "CLAUDE_CODE_PLUGIN_DIRS" in env:
    cur = str(env["CLAUDE_CODE_PLUGIN_DIRS"])
    parts = [x for x in cur.split(":") if x and "aurora-statusline" not in x]
    if ":".join(parts) != cur:
        if parts: env["CLAUDE_CODE_PLUGIN_DIRS"] = ":".join(parts)
        else: env.pop("CLAUDE_CODE_PLUGIN_DIRS", None)
        changed = True
sl = data.get("statusLine")
if isinstance(sl, dict):
    cmd = str(sl.get("command", ""))
    if (script_path and script_path in cmd) or re.search(r'(?:^|[/\s\'"])\.claude/statusline\.py(?:$|[\s\'"])|aurora-statusline', cmd, re.I):
        data.pop("statusLine", None)
        changed = True
if changed:
    if not pathlib.Path(str(p) + ".aurora.bak").exists(): shutil.copy2(p, str(p) + ".aurora.bak")
    tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)
PY
      elif [[ -n "$NODE_EXE" ]]; then
        "$NODE_EXE" - "$CC_DIR/settings.json" "$CC_DIR/statusline.py" <<'JS'
const fs = require('node:fs');
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const t = out.trim();
  return t ? JSON.parse(t) : {};
}
const [p, scriptPath] = process.argv.slice(2);
let data;
try {
  data = parseJsonC(fs.readFileSync(p, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) process.exit(0);
} catch (err) {
  console.error(`  [WARN] Skipping unreadable Claude settings (${p}): ${err.message}`);
  process.exit(0);
}
let changed = false;
if (data.env && typeof data.env === 'object' && !Array.isArray(data.env) && 'CLAUDE_CODE_PLUGIN_DIRS' in data.env) {
  const cur = String(data.env.CLAUDE_CODE_PLUGIN_DIRS || '');
  const parts = cur.split(':').filter((x) => x && !x.includes('aurora-statusline'));
  if (parts.join(':') !== cur) {
    if (parts.length) data.env.CLAUDE_CODE_PLUGIN_DIRS = parts.join(':');
    else delete data.env.CLAUDE_CODE_PLUGIN_DIRS;
    changed = true;
  }
}
if (data.statusLine && typeof data.statusLine === 'object') {
  const cmd = String(data.statusLine.command || '');
  if ((scriptPath && cmd.includes(scriptPath)) || /(?:^|[/\s'"])\.claude\/statusline\.py(?:$|[\s'"])|aurora-statusline/i.test(cmd)) {
    delete data.statusLine;
    changed = true;
  }
}
if (changed) {
  if (!fs.existsSync(p + '.aurora.bak')) fs.copyFileSync(p, p + '.aurora.bak');
  const tmp = `${p}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, p);
}
JS
      fi
    fi
  fi
  if [[ -f "$CC_DIR/statusline.py" ]]; then
    echo "  Removing $CC_DIR/statusline.py"
    [[ "$DRY_RUN" -eq 0 ]] && rm -f "$CC_DIR/statusline.py"
  fi
  if [[ -d "$CC_PLUGIN_DIR" ]]; then
    if [[ "$KEEP_PREFS" -eq 1 && -f "$CC_PLUGIN_DIR/prefs.json" ]]; then
      echo "  Cleaning $CC_PLUGIN_DIR (--keep-prefs: keeping prefs.json)"
      if [[ "$DRY_RUN" -eq 0 ]]; then
        find "$CC_PLUGIN_DIR" -mindepth 1 -maxdepth 1 ! -name 'prefs.json' -exec rm -rf {} +
      fi
    else
      echo "  Removing $CC_PLUGIN_DIR"
      [[ "$DRY_RUN" -eq 0 ]] && rm -rf "$CC_PLUGIN_DIR"
    fi
  fi

  # 5. Clean Codex CLI
  if [[ -f "$HOME/.codex/aurora-statusline.py" ]]; then
    echo "  Removing $HOME/.codex/aurora-statusline.py"
    [[ "$DRY_RUN" -eq 0 ]] && rm -f "$HOME/.codex/aurora-statusline.py"
  fi
  if [[ -f "$HOME/.codex/config.toml" ]]; then
    echo "  Cleaning Codex config: $HOME/.codex/config.toml"
    merge_codex_config "$HOME/.codex/config.toml" "" "" "remove" || true
  fi

  # 6. Clean agy CLI (full JSONC state machine + try/catch + tightened regex)
  AGY_DIR="$HOME/.gemini/antigravity-cli"
  for f in statusline.cjs title.cjs; do
    if [[ -f "$AGY_DIR/$f" ]]; then
      echo "  Removing $AGY_DIR/$f"
      [[ "$DRY_RUN" -eq 0 ]] && rm -f "$AGY_DIR/$f"
    fi
  done
  if [[ -f "$AGY_DIR/settings.json" ]]; then
    echo "  Cleaning agy settings: $AGY_DIR/settings.json"
    if [[ "$DRY_RUN" -eq 0 ]]; then
      if [[ -n "$PY_EXE" ]]; then
        "$PY_EXE" - "$AGY_DIR/settings.json" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'PY'
import json, os, pathlib, re, shutil, sys
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
    out, i, n, ins, esc = [], 0, len(s), False, False
    while i < n:
        c = s[i]
        if ins:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': ins = False
            i += 1
        elif c == '"': ins = True; out.append(c); i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            i += 2
            while i < n and s[i] != '\n': i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'): i += 1
            i += 2
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]': i += 1; continue
            out.append(c); i += 1
        else: out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

p = pathlib.Path(sys.argv[1])
st_script, ti_script = sys.argv[2], sys.argv[3]
try:
    data = loads_jsonc(p.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        sys.exit(0)
except Exception as e:
    print(f"  [WARN] Skipping unreadable agy settings ({p}): {e}", file=sys.stderr)
    sys.exit(0)

changed = False
for k, sp, fn in (("statusLine", st_script, "statusline.cjs"), ("title", ti_script, "title.cjs")):
    v = data.get(k)
    if isinstance(v, dict):
        cmd = str(v.get("command", ""))
        if (sp and sp in cmd) or re.search(rf'(?:^|[/\s\'"])antigravity-cli/{re.escape(fn)}(?:$|[\s\'"])|aurora-statusline', cmd, re.I):
            data.pop(k, None)
            changed = True
if changed:
    if not pathlib.Path(str(p) + ".aurora.bak").exists(): shutil.copy2(p, str(p) + ".aurora.bak")
    tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)
PY
      elif [[ -n "$NODE_EXE" ]]; then
        "$NODE_EXE" - "$AGY_DIR/settings.json" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'JS'
const fs = require('node:fs');
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const t = out.trim();
  return t ? JSON.parse(t) : {};
}
const [p, stScript, tiScript] = process.argv.slice(2);
let data;
try {
  data = parseJsonC(fs.readFileSync(p, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) process.exit(0);
} catch (err) {
  console.error(`  [WARN] Skipping unreadable agy settings (${p}): ${err.message}`);
  process.exit(0);
}
let changed = false;
for (const [k, sp, fn] of [['statusLine', stScript, 'statusline.cjs'], ['title', tiScript, 'title.cjs']]) {
  if (data[k] && typeof data[k] === 'object') {
    const cmd = String(data[k].command || '');
    const re = new RegExp(`(?:^|[/\\s'"])antigravity-cli/${fn.replace('.', '\\.')}(?:$|[\\s'"])|aurora-statusline`, 'i');
    if ((sp && cmd.includes(sp)) || re.test(cmd)) {
      delete data[k];
      changed = true;
    }
  }
}
if (changed) {
  if (!fs.existsSync(p + '.aurora.bak')) fs.copyFileSync(p, p + '.aurora.bak');
  const tmp = `${p}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, p);
}
JS
      fi
    fi
  fi

  # 6b. Clean VS Code / VS Code Insiders / Cursor / Windsurf terminal.integrated.fontFamily (Python + Node)
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - "$OS_TYPE" "$DRY_RUN" <<'PY'
import json, os, pathlib, re, shutil, sys
os_type, dry_run = sys.argv[1], sys.argv[2] == "1"
home = pathlib.Path.home()
base = home / "Library" / "Application Support" if os_type == "Darwin" else pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or (home / ".config"))
editors = [
    ("VS Code", base / "Code" / "User" / "settings.json"),
    ("VS Code Insiders", base / "Code - Insiders" / "User" / "settings.json"),
    ("Cursor", base / "Cursor" / "User" / "settings.json"),
    ("Windsurf", base / "Windsurf" / "User" / "settings.json"),
]
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
    out, i, n, ins, esc = [], 0, len(s), False, False
    while i < n:
        c = s[i]
        if ins:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': ins = False
            i += 1
        elif c == '"': ins = True; out.append(c); i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            i += 2
            while i < n and s[i] != '\n': i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'): i += 1
            i += 2
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]': i += 1; continue
            out.append(c); i += 1
        else: out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

for name, p in editors:
    if not p.is_file(): continue
    try:
        data = loads_jsonc(p.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict): continue
    except Exception as e:
        print(f"  [WARN] Skipping unreadable {name} settings ({p}): {e}", file=sys.stderr)
        continue
    ff = str(data.get("terminal.integrated.fontFamily", "") or "")
    if not re.search(r"Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?", ff, re.I): continue
    print(f"  Cleaning {name} terminal.integrated.fontFamily: {p}")
    if dry_run: continue
    bak = pathlib.Path(str(p) + ".aurora.bak")
    if not bak.exists(): shutil.copy2(p, bak)
    parts = [x.strip() for x in ff.split(",") if x.strip() and not re.match(r"^['\"]?(Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?)['\"]?$", x.strip(), re.I)]
    is_auto = ff.strip() in ("'AuroraMono', 'Menlo', 'ScienceLabBar'", "monospace, 'ScienceLabBar'")
    if not parts or is_auto:
        data.pop("terminal.integrated.fontFamily", None)
    else:
        data["terminal.integrated.fontFamily"] = ", ".join(parts)
    tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" - "$OS_TYPE" "$DRY_RUN" <<'JS'
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const [osType, dryStr] = process.argv.slice(2);
const dryRun = dryStr === '1';
const home = process.env.HOME || os.homedir();
const base = osType === 'Darwin'
  ? path.join(home, 'Library', 'Application Support')
  : (process.env.XDG_CONFIG_HOME || path.join(home, '.config'));
const editors = [
  ['VS Code', path.join(base, 'Code', 'User', 'settings.json')],
  ['VS Code Insiders', path.join(base, 'Code - Insiders', 'User', 'settings.json')],
  ['Cursor', path.join(base, 'Cursor', 'User', 'settings.json')],
  ['Windsurf', path.join(base, 'Windsurf', 'User', 'settings.json')],
];
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const t = out.trim();
  return t ? JSON.parse(t) : {};
}
for (const [name, p] of editors) {
  if (!fs.existsSync(p)) continue;
  let data;
  try {
    data = parseJsonC(fs.readFileSync(p, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) continue;
  } catch (err) {
    console.error(`  [WARN] Skipping unreadable ${name} settings (${p}): ${err.message}`);
    continue;
  }
  const ff = String(data['terminal.integrated.fontFamily'] || '');
  if (!/Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?/i.test(ff)) continue;
  console.log(`  Cleaning ${name} terminal.integrated.fontFamily: ${p}`);
  if (dryRun) continue;
  if (!fs.existsSync(p + '.aurora.bak')) fs.copyFileSync(p, p + '.aurora.bak');
  const parts = ff.split(',').map((x) => x.trim()).filter((x) => x && !/^['"]?(Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?)['"]?$/i.test(x));
  const isAuto = ff.trim() === "'AuroraMono', 'Menlo', 'ScienceLabBar'" || ff.trim() === "monospace, 'ScienceLabBar'";
  if (parts.length === 0 || isAuto) delete data['terminal.integrated.fontFamily'];
  else data['terminal.integrated.fontFamily'] = parts.join(', ');
  const tmp = `${p}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, p);
}
JS
  fi

  # 7. Clean local aurora CLI & standalone prefs
  if [[ -f "$AURORA_BIN_DIR/aurora" ]]; then
    echo "  Removing $AURORA_BIN_DIR/aurora"
    [[ "$DRY_RUN" -eq 0 ]] && rm -f "$AURORA_BIN_DIR/aurora"
  fi
  if [[ -d "$AURORA_SHARE_DIR" ]]; then
    echo "  Removing $AURORA_SHARE_DIR"
    [[ "$DRY_RUN" -eq 0 ]] && rm -rf "$AURORA_SHARE_DIR"
  fi
  if [[ "$KEEP_PREFS" -eq 0 && -f "$HOME/.config/aurora-statusline/prefs.json" ]]; then
    echo "  Removing $HOME/.config/aurora-statusline/prefs.json"
    [[ "$DRY_RUN" -eq 0 ]] && rm -f "$HOME/.config/aurora-statusline/prefs.json"
  fi

  echo "Done. Aurora Science CLI Statusline has been uninstalled."
  exit 0
fi

# ---------------------------------------------------------------------------
# Preset-only mode
# ---------------------------------------------------------------------------
if [[ "$PRESET_ONLY" -eq 1 ]]; then
  echo "=== Aurora Science CLI Statusline ${VERSION} · Quick Preset ==="
  [[ "$DRY_RUN" -eq 1 ]] && echo "[DryRun] Preview only, no files modified"
  write_prefs
  echo "Saved! Run /reload-plugins in Claude Code (Codex / agy reload automatically)."
  exit 0
fi

# ---------------------------------------------------------------------------
# Install mode
# ---------------------------------------------------------------------------
SELECTED_CLIS=""
[[ "$WANT_CLAUDE" -eq 1 ]] && SELECTED_CLIS="${SELECTED_CLIS} claude"
[[ "$WANT_CODEX" -eq 1 ]]  && SELECTED_CLIS="${SELECTED_CLIS} codex"
[[ "$WANT_AGY" -eq 1 ]]    && SELECTED_CLIS="${SELECTED_CLIS} agy"

echo "=== Aurora Science CLI Statusline ${VERSION} Installer ($OS_TYPE) ==="
echo "Targets:${SELECTED_CLIS} (enable others anytime via: aurora on claude|codex|agy)"
if [[ "$WITH_AURORAMONO" -eq 1 ]]; then
  echo "Fonts: ScienceLabBar + AuroraMono -> $FONT_DIR"
else
  echo "Fonts: ScienceLabBar -> $FONT_DIR (pass --with-auroramono for AuroraMono)"
fi
[[ "$DRY_RUN" -eq 1 ]] && echo "[DryRun] Preview only, no files modified"

prepare_remote_repo

# 1. Install fonts
echo ""
echo "[1/5] Installing fonts -> $FONT_DIR"
if [[ "$DRY_RUN" -eq 0 ]]; then
  if ! verify_ttf_magic "$REPO_ROOT/font/$FONT_FILE"; then
    echo "ERROR: Invalid or corrupted font file: $REPO_ROOT/font/$FONT_FILE" >&2
    exit 1
  fi
  mkdir -p "$FONT_DIR"
  cp -f "$REPO_ROOT/font/$FONT_FILE" "$FONT_DIR/$FONT_FILE"
  if [[ "$WITH_AURORAMONO" -eq 1 ]]; then
    for am in AuroraMono-Regular.ttf AuroraMono-Bold.ttf; do
      if [[ -f "$REPO_ROOT/font/$am" ]] && verify_ttf_magic "$REPO_ROOT/font/$am"; then
        cp -f "$REPO_ROOT/font/$am" "$FONT_DIR/$am"
      fi
    done
  fi
  if [[ "$OS_TYPE" != "Darwin" ]] && command -v fc-cache >/dev/null 2>&1; then
    fc-cache -f "$FONT_DIR" || true
  fi
fi

MAC_TERM_SWITCHED=0
GHOSTTY_OR_KITTY_PATCHED=0
EDITORS_PATCHED=0

configure_terminal_fonts() {
  # Auto-patch Ghostty (both macOS Application Support and XDG ~/.config paths!) with idempotent marked block
  local g_patched=0
  local g_paths=()
  [[ -f "$HOME/Library/Application Support/com.mitchellh.ghostty/config" ]] && g_paths+=("$HOME/Library/Application Support/com.mitchellh.ghostty/config")
  [[ -f "${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config" ]] && g_paths+=("${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config")
  if [[ "${#g_paths[@]}" -eq 0 && "${TERM_PROGRAM:-}" == "ghostty" ]]; then
    g_paths+=("${XDG_CONFIG_HOME:-$HOME/.config}/ghostty/config")
  fi
  if [[ "${#g_paths[@]}" -gt 0 ]]; then
    local gcfg
    for gcfg in "${g_paths[@]}"; do
      echo "  [Terminal] Updating Ghostty U+E900-U+EF59 fallback -> $gcfg"
      update_marked_block "$gcfg" "set" "font-codepoint-map = U+E900-U+EF59=ScienceLabBar"
      g_patched=1
    done
    [[ "$g_patched" -eq 1 ]] && GHOSTTY_OR_KITTY_PATCHED=1
  fi

  # Auto-patch Kitty with idempotent marked block (upgrades legacy U+E900-U+EC8F cleanly)
  local kitty_cfg="${XDG_CONFIG_HOME:-$HOME/.config}/kitty/kitty.conf"
  if [[ -f "$kitty_cfg" || "${TERM_PROGRAM:-}" == "kitty" || -n "${KITTY_WINDOW_ID:-}" ]]; then
    echo "  [Terminal] Updating Kitty U+E900-U+EF59 symbol_map -> $kitty_cfg"
    update_marked_block "$kitty_cfg" "set" "symbol_map U+E900-U+EF59 ScienceLabBar"
    GHOSTTY_OR_KITTY_PATCHED=1
  fi

  # Auto-switch macOS Terminal.app profile font to AuroraMono-Regular (with Automation permission probe)
  if [[ "$OS_TYPE" == "Darwin" && "${TERM_PROGRAM:-}" == "Apple_Terminal" ]]; then
    echo "  [Terminal] Detected macOS Terminal.app -> switching font to AuroraMono-Regular"
    if [[ "$DRY_RUN" -eq 0 ]] && command -v osascript >/dev/null 2>&1; then
      local cur_font
      if ! cur_font="$(osascript -e 'tell application "Terminal" to get font name of default settings' 2>/dev/null)"; then
        echo "  [!] macOS Automation 权限未授予 Terminal.app，已跳过自动切字体（请手动在偏好设置中选 AuroraMono）。"
        return 0
      fi
      local bak="$AURORA_SHARE_DIR/macos-terminal-font.bak"
      if [[ ! -f "$bak" && -n "$cur_font" && "$cur_font" != AuroraMono* ]]; then
        mkdir -p "$(dirname "$bak")"
        printf '%s\n' "$cur_font" > "$bak"
      fi
      local cur_after
      for _ in 1 2 3 4; do
        osascript \
          -e 'tell application "Terminal"' \
          -e '  set font name of default settings to "AuroraMono-Regular"' \
          -e '  set font name of startup settings to "AuroraMono-Regular"' \
          -e '  try' \
          -e '    set font name of current settings of front window to "AuroraMono-Regular"' \
          -e '  end try' \
          -e 'end tell' >/dev/null 2>&1 || true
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

  # Auto-configure VS Code / VS Code Insiders / Cursor / Windsurf integrated terminal font (Python + Node)
  local ed_flag_file=""
  if [[ "$DRY_RUN" -eq 0 ]]; then
    ed_flag_file="${TMPDIR:-/tmp}/aurora-ed-patched.$$.tmp"
    rm -f "$ed_flag_file"
  fi
  if [[ -n "$PY_EXE" ]]; then
    "$PY_EXE" - "$OS_TYPE" "$DRY_RUN" "$WITH_AURORAMONO" "$ed_flag_file" <<'PY'
import json, os, pathlib, re, shutil, sys
os_type, dry_run, with_am, flag_file = sys.argv[1], sys.argv[2] == "1", sys.argv[3] == "1", sys.argv[4]
home = pathlib.Path.home()
base = home / "Library" / "Application Support" if os_type == "Darwin" else pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or (home / ".config"))
default_ff = "'AuroraMono', 'Menlo', 'ScienceLabBar'" if (os_type == "Darwin" or with_am) else "monospace, 'ScienceLabBar'"
editors = [
    ("VS Code", base / "Code" / "User"),
    ("VS Code Insiders", base / "Code - Insiders" / "User"),
    ("Cursor", base / "Cursor" / "User"),
    ("Windsurf", base / "Windsurf" / "User"),
]
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
    out, i, n, ins, esc = [], 0, len(s), False, False
    while i < n:
        c = s[i]
        if ins:
            out.append(c)
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': ins = False
            i += 1
        elif c == '"': ins = True; out.append(c); i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            i += 2
            while i < n and s[i] != '\n': i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'): i += 1
            i += 2
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]': i += 1; continue
            out.append(c); i += 1
        else: out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

def merge_font_list(cur, default_str):
    parts = [x.strip() for x in cur.split(",") if x.strip() and not re.match(r"^['\"]?(Science(Lab|Pixel)Bar|DNAHelixBar)['\"]?$", x.strip(), re.I)]
    if not parts:
        return default_str
    nf_idx = -1
    for idx, p_item in enumerate(parts):
        unq = p_item.strip().strip("'\"")
        if re.search(r"(nerd\s*font|\bNFM?\b|\bNFP\b)", unq, re.I):
            nf_idx = idx
            break
    if nf_idx >= 0:
        parts.insert(nf_idx, "'ScienceLabBar'")
    else:
        parts.append("'ScienceLabBar'")
    return ", ".join(parts)

patched_any = False
for name, user_dir in editors:
    p = user_dir / "settings.json"
    if not p.is_file() and not user_dir.is_dir(): continue
    try:
        data = loads_jsonc(p.read_text(encoding="utf-8-sig")) if p.is_file() else {}
        if not isinstance(data, dict): continue
    except Exception as e:
        print(f"  [WARN] Skipping unreadable {name} settings ({p}): {e}", file=sys.stderr)
        continue
    ff = str(data.get("terminal.integrated.fontFamily", "") or "").strip()
    if re.search(r"AuroraMono", ff, re.I): continue
    new_ff = merge_font_list(ff, default_ff)
    if ff == new_ff: continue
    print(f"  [{name}] terminal.integrated.fontFamily -> {new_ff}")
    if dry_run: continue
    if p.is_file():
        bak = pathlib.Path(str(p) + ".aurora.bak")
        if not bak.exists(): shutil.copy2(p, bak)
    data["terminal.integrated.fontFamily"] = new_ff
    tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)
    patched_any = True

if patched_any and flag_file:
    pathlib.Path(flag_file).write_text("1", encoding="utf-8")
PY
  elif [[ -n "$NODE_EXE" ]]; then
    "$NODE_EXE" - "$OS_TYPE" "$DRY_RUN" "$WITH_AURORAMONO" "$ed_flag_file" <<'JS'
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const [osType, dryStr, withAmStr, flagFile] = process.argv.slice(2);
const dryRun = dryStr === '1';
const withAm = withAmStr === '1';
const home = process.env.HOME || os.homedir();
const base = osType === 'Darwin'
  ? path.join(home, 'Library', 'Application Support')
  : (process.env.XDG_CONFIG_HOME || path.join(home, '.config'));
const defaultFf = (osType === 'Darwin' || withAm)
  ? "'AuroraMono', 'Menlo', 'ScienceLabBar'"
  : "monospace, 'ScienceLabBar'";
const editors = [
  ['VS Code', path.join(base, 'Code', 'User')],
  ['VS Code Insiders', path.join(base, 'Code - Insiders', 'User')],
  ['Cursor', path.join(base, 'Cursor', 'User')],
  ['Windsurf', path.join(base, 'Windsurf', 'User')],
];
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const t = out.trim();
  return t ? JSON.parse(t) : {};
}
function mergeFontList(cur, defStr) {
  const parts = cur.split(',').map((x) => x.trim()).filter((x) => x && !/^['"]?(Science(Lab|Pixel)Bar|DNAHelixBar)['"]?$/i.test(x));
  if (parts.length === 0) return defStr;
  const nfIdx = parts.findIndex((p) => /(nerd\s*font|\bNFM?\b|\bNFP\b)/i.test(p.replace(/^['"]|['"]$/g, '')));
  if (nfIdx >= 0) parts.splice(nfIdx, 0, "'ScienceLabBar'");
  else parts.push("'ScienceLabBar'");
  return parts.join(', ');
}
let patchedAny = false;
for (const [name, userDir] of editors) {
  const p = path.join(userDir, 'settings.json');
  if (!fs.existsSync(p) && !fs.existsSync(userDir)) continue;
  let data;
  try {
    data = fs.existsSync(p) ? parseJsonC(fs.readFileSync(p, 'utf8')) : {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) continue;
  } catch (err) {
    console.error(`  [WARN] Skipping unreadable ${name} settings (${p}): ${err.message}`);
    continue;
  }
  const ff = String(data['terminal.integrated.fontFamily'] || '').trim();
  if (/AuroraMono/i.test(ff)) continue;
  const newFf = mergeFontList(ff, defaultFf);
  if (ff === newFf) continue;
  console.log(`  [${name}] terminal.integrated.fontFamily -> ${newFf}`);
  if (dryRun) continue;
  if (fs.existsSync(p) && !fs.existsSync(p + '.aurora.bak')) fs.copyFileSync(p, p + '.aurora.bak');
  data['terminal.integrated.fontFamily'] = newFf;
  const tmp = `${p}.${process.pid}.aurora.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, p);
  patchedAny = true;
}
if (patchedAny && flagFile) fs.writeFileSync(flagFile, '1', 'utf8');
JS
  fi
  if [[ -n "$ed_flag_file" && -f "$ed_flag_file" ]]; then
    EDITORS_PATCHED=1
    rm -f "$ed_flag_file"
  fi
}

configure_terminal_fonts

# 2. Claude Code (strict whitelist copy + state-machine JSONC + atomic write)
if [[ "$WANT_CLAUDE" -eq 1 ]]; then
  CC_DIR="$HOME/.claude"
  CC_PLUGIN_DIR="$CC_DIR/plugins/local/aurora-statusline"
  echo ""
  echo "[2/5] Installing Claude Code statusline & aurora-statusline plugin -> $CC_PLUGIN_DIR"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$CC_PLUGIN_DIR"
    cp -f "$REPO_ROOT/claude-code/statusline.py" "$CC_DIR/statusline.py"
    chmod +x "$CC_DIR/statusline.py" 2>/dev/null || true

    for rel in \
      ".claude-plugin/plugin.json" \
      ".claude-plugin/icon.png" \
      "hooks/hooks.json" \
      "hooks/register.tsx" \
      "fonts/ScienceLabBar.ttf"; do
      if [[ -f "$REPO_ROOT/claude-code/aurora-statusline/$rel" ]]; then
        mkdir -p "$CC_PLUGIN_DIR/$(dirname "$rel")"
        cp -f "$REPO_ROOT/claude-code/aurora-statusline/$rel" "$CC_PLUGIN_DIR/$rel"
      fi
    done

    if [[ -n "$PY_EXE" ]]; then
      "$PY_EXE" - "$CC_DIR/settings.json" "$CC_PLUGIN_DIR" "$PY_EXE" "$CC_DIR/statusline.py" <<'PY'
import json, os, pathlib, shlex, shutil, sys
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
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
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]':
                i += 1; continue
            out.append(c); i += 1
        else:
            out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

settings_path, plugin_dir, py_exe, script_path = sys.argv[1:5]
p = pathlib.Path(settings_path)
try:
    data = loads_jsonc(p.read_text(encoding="utf-8-sig")) if p.is_file() else {}
    if not isinstance(data, dict):
        data = {}
except Exception as e:
    print(f"  [WARN] Failed to parse {p}: {e}", file=sys.stderr)
    sys.exit(0)
if p.is_file() and not pathlib.Path(settings_path + ".aurora.bak").exists():
    shutil.copy2(p, settings_path + ".aurora.bak")
env = data.get("env")
if not isinstance(env, dict):
    env = {}
    data["env"] = env
cur = str(env.get("CLAUDE_CODE_PLUGIN_DIRS") or "")
parts = [x.rstrip("/") for x in cur.split(":") if x.strip()]
norm_target = plugin_dir.rstrip("/")
if norm_target not in parts:
    parts.append(norm_target)
env["CLAUDE_CODE_PLUGIN_DIRS"] = ":".join(parts)
data["statusLine"] = {"type": "command", "command": f"{shlex.quote(py_exe)} -B -X utf8 {shlex.quote(script_path)}"}
p.parent.mkdir(parents=True, exist_ok=True)
tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
os.replace(tmp, p)
PY
    elif [[ -n "$NODE_EXE" ]]; then
      "$NODE_EXE" - "$CC_DIR/settings.json" "$CC_PLUGIN_DIR" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const clean = out.trim();
  return clean ? JSON.parse(clean) : {};
}
const [settingsPath, pluginDir] = process.argv.slice(2);
let data = {};
try {
  if (fs.existsSync(settingsPath)) {
    const parsed = parseJsonC(fs.readFileSync(settingsPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
  }
} catch (err) {
  console.error(`  [WARN] Failed to parse ${settingsPath}: ${err.message}`);
  process.exit(0);
}
if (fs.existsSync(settingsPath) && !fs.existsSync(settingsPath + '.aurora.bak')) {
  fs.copyFileSync(settingsPath, settingsPath + '.aurora.bak');
}
if (!data.env || typeof data.env !== 'object' || Array.isArray(data.env)) data.env = {};
const normTarget = pluginDir.replace(/\/+$/, '');
const parts = String(data.env.CLAUDE_CODE_PLUGIN_DIRS || '').split(':').map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean);
if (!parts.includes(normTarget)) parts.push(normTarget);
data.env.CLAUDE_CODE_PLUGIN_DIRS = parts.join(':');
fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
const tmp = `${settingsPath}.${process.pid}.aurora.tmp`;
fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
fs.renameSync(tmp, settingsPath);
JS
      echo "  [Note] python3 not found; configured plugin dir only. Install python3 for statusLine fallback."
    else
      echo "  [!!] ERROR: neither python3 nor node found — cannot update $CC_DIR/settings.json!" >&2
    fi
  fi
fi

# 3. Codex CLI (auto-merge ~/.codex/config.toml safely)
if [[ "$WANT_CODEX" -eq 1 ]]; then
  CODEX_DIR="$HOME/.codex"
  echo ""
  echo "[3/5] Installing & merging Codex CLI statusline -> $CODEX_DIR/config.toml"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$CODEX_DIR"
    cp -f "$REPO_ROOT/codex-cli/statusline.py" "$CODEX_DIR/aurora-statusline.py"
  fi
  if [[ -z "$PY_EXE" && "$DRY_RUN" -eq 0 ]]; then
    echo "  [WARN] python3 (>=3.7) not found; skipping Codex [mcp_servers.aurora] config merge (install python3 then run: aurora on codex)." >&2
  else
    merge_codex_config "$CODEX_DIR/config.toml" "${PY_EXE:-python3}" "$CODEX_DIR/aurora-statusline.py" "merge"
  fi
fi

# 4. Antigravity CLI (agy) — unified JSONC state machine + --no-warnings + atomic write
if [[ "$WANT_AGY" -eq 1 ]]; then
  AGY_DIR="$HOME/.gemini/antigravity-cli"
  echo ""
  echo "[4/5] Installing agy CLI statusline & title -> $AGY_DIR"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$AGY_DIR"
    cp -f "$REPO_ROOT/agy-cli/statusline.cjs" "$AGY_DIR/statusline.cjs"
    cp -f "$REPO_ROOT/agy-cli/title.cjs" "$AGY_DIR/title.cjs"
    if [[ -n "$PY_EXE" ]]; then
      "$PY_EXE" - "$AGY_DIR/settings.json" "${NODE_EXE:-node}" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'PY'
import json, os, pathlib, shlex, shutil, sys
def loads_jsonc(s):
    s = s.lstrip("\ufeff")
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
        elif c == ',':
            j = i + 1
            while j < n:
                ch = s[j]
                if ch in ' \t\r\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '/':
                    j += 2
                    while j < n and s[j] != '\n': j += 1
                elif ch == '/' and j + 1 < n and s[j + 1] == '*':
                    j += 2
                    while j + 1 < n and not (s[j] == '*' and s[j + 1] == '/'): j += 1
                    j += 2
                else: break
            if j < n and s[j] in '}]':
                i += 1; continue
            out.append(c); i += 1
        else:
            out.append(c); i += 1
    clean = ''.join(out).strip()
    return json.loads(clean) if clean else {}

settings_path, node_exe, status_js, title_js = sys.argv[1:5]
p = pathlib.Path(settings_path)
try:
    data = loads_jsonc(p.read_text(encoding="utf-8-sig")) if p.is_file() else {}
    if not isinstance(data, dict):
        data = {}
except Exception as e:
    print(f"  [WARN] Failed to parse {p}: {e}", file=sys.stderr)
    sys.exit(0)
if p.is_file() and not pathlib.Path(settings_path + ".aurora.bak").exists():
    shutil.copy2(p, settings_path + ".aurora.bak")
data["statusLine"] = {"type": "command", "command": f"{shlex.quote(node_exe)} --no-warnings {shlex.quote(status_js)}", "enabled": True}
data["title"] = {"type": "command", "command": f"{shlex.quote(node_exe)} --no-warnings {shlex.quote(title_js)}", "enabled": True}
p.parent.mkdir(parents=True, exist_ok=True)
tmp = p.with_name(f"{p.name}.{os.getpid()}.aurora.tmp")
tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
os.replace(tmp, p)
PY
    elif [[ -n "$NODE_EXE" ]]; then
      "$NODE_EXE" - "$AGY_DIR/settings.json" "$NODE_EXE" "$AGY_DIR/statusline.cjs" "$AGY_DIR/title.cjs" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
function parseJsonC(raw) {
  const s = raw.replace(/^\uFEFF/, '');
  let out = '', ins = false, esc = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (ins) { out += c; if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') ins = false; }
    else if (c === '"') { ins = true; out += c; }
    else if (c === '/' && s[i + 1] === '/') { i += 2; while (i < s.length && s[i] !== '\n') i += 1; i -= 1; }
    else if (c === '/' && s[i + 1] === '*') { i += 2; while (i + 1 < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1; i += 1; }
    else if (c === ',') {
      let j = i + 1;
      while (j < s.length) {
        if (/\s/.test(s[j])) j += 1;
        else if (s[j] === '/' && s[j + 1] === '/') { j += 2; while (j < s.length && s[j] !== '\n') j += 1; }
        else if (s[j] === '/' && s[j + 1] === '*') { j += 2; while (j + 1 < s.length && !(s[j] === '*' && s[j + 1] === '/')) j += 1; j += 2; }
        else break;
      }
      if (j < s.length && (s[j] === '}' || s[j] === ']')) continue;
      out += c;
    } else out += c;
  }
  const clean = out.trim();
  return clean ? JSON.parse(clean) : {};
}
const shQuote = (s) => (/[^A-Za-z0-9_./:@%+=,-]/.test(s) ? `'${s.replace(/'/g, "'\\''")}'` : (s || "''"));
const [settingsPath, nodeExe, statusJs, titleJs] = process.argv.slice(2);
let data = {};
try {
  if (fs.existsSync(settingsPath)) {
    const parsed = parseJsonC(fs.readFileSync(settingsPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
  }
} catch (err) {
  console.error(`  [WARN] Failed to parse ${settingsPath}: ${err.message}`);
  process.exit(0);
}
if (fs.existsSync(settingsPath) && !fs.existsSync(settingsPath + '.aurora.bak')) {
  fs.copyFileSync(settingsPath, settingsPath + '.aurora.bak');
}
data.statusLine = { type: 'command', command: `${shQuote(nodeExe)} --no-warnings ${shQuote(statusJs)}`, enabled: true };
data.title = { type: 'command', command: `${shQuote(nodeExe)} --no-warnings ${shQuote(titleJs)}`, enabled: true };
fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
const tmp = `${settingsPath}.${process.pid}.aurora.tmp`;
fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
fs.renameSync(tmp, settingsPath);
JS
    else
      echo "  [!!] ERROR: neither python3 nor node found — cannot configure $AGY_DIR/settings.json!" >&2
    fi
  fi
fi

# 5. Install local `aurora` CLI into ~/.local/share/aurora-statusline + ~/.local/bin/aurora
if [[ "$DRY_RUN" -eq 1 || -f "$REPO_ROOT/cli/aurora.cjs" ]]; then
  echo ""
  echo "[5/5] Installing local aurora CLI -> $AURORA_BIN_DIR/aurora"
  if [[ "$DRY_RUN" -eq 0 ]]; then
    mkdir -p "$AURORA_SHARE_DIR" "$AURORA_BIN_DIR"
    cp -f "$REPO_ROOT/cli/aurora.cjs" "$AURORA_SHARE_DIR/aurora.cjs"
    chmod +x "$AURORA_SHARE_DIR/aurora.cjs" 2>/dev/null || true
    local_node="${NODE_EXE:-node}"
    q_node="$(sh_quote "$local_node")"
    q_cli="$(sh_quote "${AURORA_SHARE_DIR}/aurora.cjs")"
    cat > "$AURORA_BIN_DIR/aurora" <<EOF
#!/bin/sh
exec ${q_node} ${q_cli} "\$@"
EOF
    chmod +x "$AURORA_BIN_DIR/aurora"
    case ":${PATH}:" in
      *":${AURORA_BIN_DIR}:"*) ;;
      *) echo "  [Note] Add ~/.local/bin to your PATH: export PATH=\"\$HOME/.local/bin:\$PATH\"" ;;
    esac
  fi
fi

if [[ "$HAS_PRESET" -eq 1 ]]; then
  write_prefs
fi

echo ""
echo "=== Installation Complete (${VERSION}) ==="
if [[ "$OS_TYPE" == "Darwin" && "${TERM_PROGRAM:-}" == "Apple_Terminal" ]]; then
  if [[ "$MAC_TERM_SWITCHED" -eq 1 ]]; then
    echo "  [OK] macOS Terminal.app 已自动切为 AuroraMono 字体！"
  else
    echo "  [!] macOS Terminal.app 请按 Cmd+, -> 描述文件 -> 文本 -> 字体选 AuroraMono。"
  fi
elif [[ "${TERM_PROGRAM:-}" == "iTerm.app" ]]; then
  echo "  [!] 检测到 iTerm2：Settings -> Profiles -> Text -> Font 选 AuroraMono（或 Non-ASCII 选 ScienceLabBar）。"
elif [[ "${TERM_PROGRAM:-}" == "WarpTerminal" ]]; then
  echo "  [!] 检测到 Warp：Settings -> Appearance -> Text -> Terminal font 选 AuroraMono。"
elif [[ "${TERM_PROGRAM:-}" == "vscode" ]]; then
  if [[ "$EDITORS_PATCHED" -eq 1 ]]; then
    if [[ "$OS_TYPE" == "Darwin" ]]; then
      echo "  [OK] 已自动配置 VS Code / Cursor 的 terminal.integrated.fontFamily（'AuroraMono', 'Menlo', 'ScienceLabBar'），请完全退出所有编辑器窗口（Cmd+Q）再重开！"
    else
      echo "  [OK] 已自动配置 VS Code / Cursor 的 terminal.integrated.fontFamily（monospace, 'ScienceLabBar'），请完全退出所有编辑器窗口再重开！"
    fi
  else
    echo "  [!] 检测到 VS Code / Cursor 终端，未发现需修改的编辑器 settings.json（如仍见 □ 请运行 aurora doctor --fix）。"
  fi
elif [[ "$GHOSTTY_OR_KITTY_PATCHED" -eq 1 ]]; then
  echo "  [OK] 已自动写入 Ghostty/Kitty 私有区回退映射 (U+E900-U+EF59 -> ScienceLabBar)！"
else
  if [[ "$WITH_AURORAMONO" -eq 1 ]]; then
    echo "  已安装 ScienceLabBar（支持回退字体）与 AuroraMono。"
  else
    echo "  已安装 ScienceLabBar（支持回退字体）。"
  fi
fi
echo "  自检命令：aurora doctor（或 curl -fsSL ${PAGES_BASE}/i.sh | sh -s -- --doctor）"
