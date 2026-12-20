#!/bin/sh
set -eu

PAGES_URL="https://aschenbath.github.io/aurora-cli-statusline/install.sh"
RAW_URL="https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main/install.sh"

TMP_FILE="$(mktemp "${TMPDIR:-/tmp}/aurora-install.XXXXXX")"
cleanup() {
  rm -f "$TMP_FILE"
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM

download() {
  url="$1"
  dst="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --connect-timeout 8 --max-time 15 "$url" -o "$dst" 2>/dev/null
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 15 -O "$dst" "$url" 2>/dev/null
  else
    echo "ERROR: curl or wget is required." >&2
    return 1
  fi
}

is_valid_install_sh() {
  f="$1"
  [ -s "$f" ] || return 1
  first_line="$(head -n 1 "$f" 2>/dev/null || true)"
  case "$first_line" in
    "#!/usr/bin/env bash"*) ;;
    *) return 1 ;;
  esac
  if head -n 5 "$f" 2>/dev/null | grep -qiE '^[[:space:]]*(<!doctype|<html)'; then
    return 1
  fi
  return 0
}

if ! download "$PAGES_URL" "$TMP_FILE" || ! is_valid_install_sh "$TMP_FILE"; then
  rm -f "$TMP_FILE"
  if ! download "$RAW_URL" "$TMP_FILE" || ! is_valid_install_sh "$TMP_FILE"; then
    echo "ERROR: Failed to download a valid install.sh from GitHub Pages and raw.githubusercontent.com." >&2
    exit 1
  fi
fi

if ! command -v bash >/dev/null 2>&1; then
  echo "ERROR: bash is required to run install.sh." >&2
  exit 1
fi

bash "$TMP_FILE" "$@"
