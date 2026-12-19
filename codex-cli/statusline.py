"""Aurora: two-line Codex footer with usage metrics.
Python stdlib, local stdio only.

Row one shows `<model> <effort> • <provider>` (effort placed right after the model
name; thread title is shown in the terminal title via `[tui] terminal_title`). The
right column keeps a 2-column right margin so metrics do not hug the terminal edge.
The thread ID is used internally for metrics, but is not displayed. Restart the
stdio process after editing this file.
"""

import ctypes
import json
import math
import os
import re
import sqlite3
import subprocess
import sys
import time
try:
    import tomllib
except ImportError:
    tomllib = None
import unicodedata
from contextlib import closing
from datetime import datetime
from functools import lru_cache
from pathlib import Path


HOME = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex')
SWITCH = Path.home() / '.cc-switch'
URI = 'ui://aurora/footer'
TOOL = {
    'name': 'statusline', 'title': 'Aurora',
    'description': 'Display the local Codex terminal footer.',
    'inputSchema': {'type': 'object', 'properties': {}},
    'annotations': {'readOnlyHint': True},
    '_meta': {'openai/ui': {'entrypoints': [{'type': 'statusline', 'resourceUri': URI}]}},
}
RESOURCE = {'uri': URI, 'name': 'Aurora', 'mimeType': 'application/json'}

MIN_LIVE_ELAPSED_SEC = 0.25
LIVE_FRESH_SEC = 2.5
UUID = re.compile(r'[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}', re.I | re.ASCII)
MODEL_SUFFIX = re.compile(r'(-cc-format|-preview|-thinking|-latest)$', re.I)

# Match only event headers. No transcript text, tool arguments or results are decoded.
TOKEN_USAGE_RECORD = re.compile(rb'^\{\s*"timestamp"\s*:\s*"([^"]+)"[^{}]{0,120}"type"\s*:\s*"token_usage_record"')
EVENT = re.compile(
    rb'^\{\s*"timestamp"\s*:\s*"([^"]+)"[^{}]{0,120}"type"\s*:\s*"(event_msg|response_item)"\s*,\s*"payload"\s*:\s*\{\s*"type"\s*:\s*"'
    rb'(task_started|task_complete|turn_aborted|token_count|user_message|'
    rb'function_call|function_call_output|custom_tool_call|custom_tool_call_output|item_completed)"'
)
USER_MESSAGE_ITEM = re.compile(rb'"item"\s*:\s*\{\s*"type"\s*:\s*"UserMessage"')


def lookup(path, sql, args):
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=0.05)) as db:
        row = db.execute(sql, args).fetchone()
        return row[0] if row else None


@lru_cache(maxsize=32)
def switch_label(thread_id):
    # The stdio process may outlive one window. Pin a display name per viewed thread.
    try:
        provider = json.loads((SWITCH / 'settings.json').read_text('utf-8-sig'))['currentProviderCodex']
        return lookup(SWITCH / 'cc-switch.db',
                      'SELECT name FROM providers WHERE app_type=? AND id=?', ('codex', provider))
    except (OSError, sqlite3.Error, KeyError, TypeError, ValueError):
        return None


def windows_argv(command_line):
    """Parse the launching process's arguments without evaluating shell text."""
    shell = ctypes.WinDLL('shell32', use_last_error=True)
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    shell.CommandLineToArgvW.argtypes = [ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_int)]
    shell.CommandLineToArgvW.restype = ctypes.POINTER(ctypes.c_wchar_p)
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    count = ctypes.c_int()
    argv = shell.CommandLineToArgvW(command_line, ctypes.byref(count))
    if not argv:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return [argv[i] for i in range(count.value)]
    finally:
        kernel.LocalFree(argv)


def catalog_override(argv):
    catalog = None
    args = iter(argv[1:])
    for arg in args:
        if arg == '--':
            break
        if arg in ('-c', '--config'):
            setting = next(args, '')
        elif arg.startswith('--config='):
            setting = arg[len('--config='):]
        elif arg.startswith('-c') and arg != '-c':
            setting = arg[2:]
        else:
            continue
        key, separator, raw = setting.partition('=')
        if not separator or key.strip() != 'model_catalog_json':
            continue
        if tomllib is not None:
            try:
                value = tomllib.loads('value = ' + raw)['value']
            except (ValueError, KeyError):
                value = raw.strip()
        else:
            value = raw.strip()
        if isinstance(value, str) and value:
            catalog = Path(value).expanduser()
    return catalog


@lru_cache(maxsize=1)
def launch_catalog():
    """Read only this MCP host's catalog override, once per stdio process."""
    if os.name != 'nt':
        return None
    script = (
        '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); '
        f'$footerParent = Get-CimInstance Win32_Process -Filter "ProcessId={os.getppid()}"; '
        'if ($footerParent.Name -eq "codex.exe") { '
        '$footerParent.CommandLine | ConvertTo-Json -Compress }'
    )
    try:
        result = subprocess.run(
            ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', script],
            capture_output=True, text=True, encoding='utf-8', timeout=2,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        if result.returncode or not result.stdout.strip():
            return None
        return catalog_override(windows_argv(json.loads(result.stdout)))
    except (OSError, ValueError, TypeError, subprocess.TimeoutExpired):
        return None


@lru_cache(maxsize=8)
def configured_catalog(profile, mtime):
    config = tomllib.loads((HOME / 'config.toml').read_text('utf-8-sig'))
    profile = profile or config.get('profile')
    selected = (config.get('profiles') or {}).get(profile) or {}
    value = selected.get('model_catalog_json', config.get('model_catalog_json'))
    if isinstance(value, str) and value:
        # Config-file paths are relative to the file that declares them.
        return HOME / Path(value).expanduser()


@lru_cache(maxsize=16)
def catalog_window(model_id, path, mtime):
    data = json.loads(path.read_text('utf-8-sig'))
    for entry in data['models']:
        if isinstance(entry, dict) and entry.get('slug') == model_id:
            window = int(entry['context_window'])
            percent = int(entry.get('effective_context_window_percent', 95))
            if window > 0 and 0 < percent <= 100:
                return window * percent // 100


def initial_window(model_id, profile=None):
    try:
        path = launch_catalog()
        if path is None:
            config = HOME / 'config.toml'
            if config.is_file():
                path = configured_catalog(profile, config.stat().st_mtime_ns)
        if path is None:
            path = HOME / 'cc-switch-model-catalog.json'
        # Match the full model ID in the selected catalog. Prefix stripping or
        # falling back to another catalog can silently show a different capacity.
        return catalog_window(model_id, path, path.stat().st_mtime_ns)
    except (OSError, ValueError, KeyError, AttributeError, TypeError, OverflowError):
        return None


def session_file(thread_id):
    if not UUID.fullmatch(thread_id):
        return None
    name = lookup(HOME / 'state_5.sqlite', 'SELECT rollout_path FROM threads WHERE id=?', (thread_id,))
    if name:
        path = Path(name).resolve()
        if path.name.endswith(f'-{thread_id}.jsonl') and path.is_relative_to((HOME / 'sessions').resolve()):
            return path


def parse_iso_ts(raw_bytes):
    return datetime.fromisoformat(raw_bytes.decode('ascii').replace('Z', '+00:00')).timestamp()


def live_stream_tokens(thread_id, since, now):
    """Estimate cumulative output tokens streamed so far for an open message.

    Mirrors Claude Code's estimateTokens (CJK/non-ASCII=0.75, ASCII=0.26) using
    pure integer length/blob aggregates in SQLite so no message text leaves the DB.
    Fails closed when multiple windows/threads are ambiguous or logs are not fresh.
    """
    path = HOME / 'logs_2.sqlite'
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=0.01)) as db:
        marker = db.execute('''
            SELECT ts + ts_nanos/1e9, instr(feedback_log_body, 'item_type="message"'),
                   instr(feedback_log_body, 'output_item_done')
            FROM logs WHERE thread_id=? AND ts BETWEEN ? AND ?
              AND ts + ts_nanos/1e9 <= ?
              AND target='codex_core::stream_events_utils' AND level='DEBUG'
            ORDER BY ts DESC, ts_nanos DESC, id DESC LIMIT 1
        ''', (thread_id, int(max(since - 1, now - 600)), int(now), now)).fetchone()
        if not marker or not marker[1] or marker[2]:
            return None
        msg_start = marker[0]
        if msg_start < since - 0.05 or now - msg_start < 0.1:
            return None
        # Fail closed if another thread opened a message at nearly the same instant.
        if db.execute('''
            SELECT 1 FROM logs WHERE ts BETWEEN ? AND ? AND ts + ts_nanos/1e9 BETWEEN ? AND ?
              AND target='codex_core::stream_events_utils' AND level='DEBUG' AND thread_id<>?
              AND instr(feedback_log_body, 'item_type="message"')
              AND instr(feedback_log_body, 'output_item_done') = 0
            LIMIT 1
        ''', (int(msg_start - 0.15), int(msg_start + 0.15), msg_start - 0.15, msg_start + 0.15, thread_id)).fetchone():
            return None
        anchor_lo = msg_start - 0.05
        anchor_hi = min(now, msg_start + 1.5)
        clients = db.execute('''
            SELECT process_uuid, min(ts + ts_nanos/1e9)
            FROM logs WHERE ts BETWEEN ? AND ? AND ts + ts_nanos/1e9 BETWEEN ? AND ?
              AND thread_id IS NULL AND target='codex_tui::markdown_stream'
              AND feedback_log_body GLOB 'push_delta: "*"'
            GROUP BY process_uuid LIMIT 2
        ''', (int(anchor_lo), int(anchor_hi), anchor_lo, anchor_hi)).fetchall()
        if len(clients) != 1 or not clients[0][0]:
            return None
        proc = clients[0][0]
        # Only aggregate counts, lengths, and timestamps leave SQLite.
        agg = db.execute('''
            SELECT max(ts + ts_nanos/1e9), count(*),
                   sum(CASE WHEN length(feedback_log_body) > 14 THEN length(feedback_log_body) - 14 ELSE 0 END),
                   sum(CASE WHEN length(CAST(feedback_log_body AS BLOB)) > 14
                            THEN length(CAST(feedback_log_body AS BLOB)) - 14 ELSE 0 END)
            FROM logs WHERE ts BETWEEN ? AND ? AND ts + ts_nanos/1e9 BETWEEN ? AND ?
              AND thread_id IS NULL AND target='codex_tui::markdown_stream'
              AND process_uuid=? AND feedback_log_body GLOB 'push_delta: "*"'
        ''', (int(anchor_lo), int(now), anchor_lo, now, proc)).fetchone()
        if not agg or not agg[0] or not agg[1]:
            return None
        last_ts, _chunks, nchars, nbytes = agg
        if now - last_ts > LIVE_FRESH_SEC:
            return None
        nchars = float(nchars or 0)
        nbytes = float(nbytes or 0)
        non_ascii = max(0.0, min(nchars, (nbytes - nchars) / 2.0))
        ascii_chars = max(0.0, nchars - non_ascii)
        return ascii_chars * 0.26 + non_ascii * 0.75


class Rates:
    def __init__(self):
        self.path = None
        self.offset = 0
        self.retry = 0.0

        self.req_start = None
        self.tool_call_at = None
        self.after_tool_at = None
        self.had_tool_call = False

        self.settled_out_total = None
        self.last_tps = None
        self.session_out = 0
        self.session_dur = 0.0
        self.rollout_thread_usage = None  # (inputs, outputs, cached)
        self.rollout_last_total = None

        self.calibration = 1.0
        self.live_est_raw = 0.0

        self.active_since = None
        self.native_out_seen = None
        self.native_jump_at = 0.0
        self.pending_tps = None
        self.pending_out = 0
        self.pending_dur = 0.0
        self.pending_out_total = 0

    def _clear_pending(self):
        self.pending_tps = None
        self.pending_out = 0
        self.pending_dur = 0.0
        self.pending_out_total = 0

    def _settle(self, at, total_out, req_out, thread_usage=None, last_total=None, from_tur=False):
        if total_out is None or total_out == self.settled_out_total:
            return
        if self.settled_out_total is not None and total_out < self.settled_out_total:
            self.session_out = 0
            self.session_dur = 0.0
            self.last_tps = None
            self._clear_pending()
        self.settled_out_total = total_out
        if thread_usage is not None:
            self.rollout_thread_usage = thread_usage
        if last_total is not None:
            self.rollout_last_total = last_total
        end_at = at if from_tur else (self.tool_call_at or at)
        if self.req_start is not None and req_out and req_out > 0:
            dur = end_at - self.req_start
            if dur > 0.05:
                if not self.had_tool_call and self.live_est_raw >= 12 and req_out >= 12:
                    ratio = max(0.4, min(2.5, req_out / self.live_est_raw))
                    self.calibration = self.calibration * 0.65 + ratio * 0.35
                self.last_tps = req_out / dur
                self.session_out += req_out
                self.session_dur += dur
        if total_out >= self.pending_out_total:
            self._clear_pending()
        self.req_start = max(at, self.after_tool_at) if (not from_tur and self.after_tool_at) else at
        self.tool_call_at = None
        self.after_tool_at = None
        self.live_est_raw = 0.0
        self.had_tool_call = False

    def event(self, line):
        tur = TOKEN_USAGE_RECORD.match(line)
        if tur:
            at = parse_iso_ts(tur[1])
            payload = json.loads(line).get('payload') or {}
            usage = payload.get('usage') or {}
            thread_u = payload.get('thread_token_usage') or {}
            total_out = thread_u.get('output_tokens')
            req_out = usage.get('output_tokens')
            tt_in = thread_u.get('input_tokens')
            tt_cached = thread_u.get('cached_input_tokens')
            thread_usage = (tt_in, total_out, tt_cached) if (tt_in is not None and total_out is not None) else None
            last_total = usage.get('total_tokens')
            if last_total is None and usage.get('input_tokens') is not None and req_out is not None:
                last_total = usage['input_tokens'] + req_out
            self._settle(at, total_out, req_out, thread_usage=thread_usage, last_total=last_total, from_tur=True)
            return

        event = EVENT.match(line)
        if not event:
            return
        kind = event[3]
        if kind == b'item_completed' and not USER_MESSAGE_ITEM.search(line[:400]):
            return
        at = parse_iso_ts(event[1])
        if kind in (b'task_started', b'user_message', b'item_completed'):
            self.req_start = at
            self.tool_call_at = None
            self.after_tool_at = None
            self.live_est_raw = 0.0
            self.had_tool_call = False
        elif kind in (b'task_complete', b'turn_aborted'):
            self.req_start = None
            self.tool_call_at = None
            self.after_tool_at = None
            self.live_est_raw = 0.0
            self.had_tool_call = False
        elif kind in (b'function_call', b'custom_tool_call'):
            self.tool_call_at = at
            self.had_tool_call = True
        elif kind in (b'function_call_output', b'custom_tool_call_output'):
            if self.tool_call_at is None:
                # token_usage_record already settled the prior response; tools finished -> next request starts.
                self.req_start = at
                self.live_est_raw = 0.0
                self.had_tool_call = False
            else:
                # Fallback for rollouts without token_usage_record: preserve req_start until token_count settles.
                self.after_tool_at = at
        elif kind == b'token_count':
            info = json.loads(line)['payload'].get('info') or {}
            total_u = info.get('total_token_usage') or {}
            last_u = info.get('last_token_usage') or {}
            total_out = total_u.get('output_tokens')
            req_out = last_u.get('output_tokens')
            tt_in = total_u.get('input_tokens')
            tt_cached = total_u.get('cached_input_tokens')
            thread_usage = (tt_in, total_out, tt_cached) if (tt_in is not None and total_out is not None) else None
            last_total = last_u.get('total_tokens')
            if last_total is None and last_u.get('input_tokens') is not None and req_out is not None:
                last_total = last_u['input_tokens'] + req_out
            self._settle(at, total_out, req_out, thread_usage=thread_usage, last_total=last_total, from_tur=False)

    def read(self, thread_id):
        mono = time.monotonic()
        if mono >= self.retry:
            try:
                if self.path is None:
                    self.path = session_file(thread_id)
                    if self.path is None:
                        self.retry = mono + 0.3
                if self.path is not None:
                    size = self.path.stat().st_size
                    if size < self.offset:
                        self.__init__()
                        return
                    if size > self.offset:
                        self.advance(size)
            except (OSError, sqlite3.Error, ValueError):
                self.path, self.retry = None, mono + 0.5

    def advance(self, size):
        # Follow only appended records, bounding memory and work per refresh on long resumes.
        stop = min(size, self.offset + 16 * 1024 * 1024)
        with self.path.open('rb') as stream:
            stream.seek(self.offset)
            while self.offset < stop:
                line = stream.readline(65536)
                tail = line
                while tail and not tail.endswith(b'\n'):
                    tail = stream.readline(65536)
                if not tail:
                    break  # A record is still being written.
                self.offset = stream.tell()
                try:
                    self.event(line)
                except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
                    continue

    def snapshot(self, thread_id, agent_state, native_outputs=None):
        """Return (display_last_tps, display_avg_tps, streaming_est_tokens).

        Follows Claude Code's exact state machine:
        - Fresh session with no output yet -> (None, None, 0) -> renders "ready"
        - Actively streaming live tokens   -> (live_tps, avg or None, est) -> "{tps} tps  avg {avg|--}"
        - Settled / idle / waiting / tools -> (settled_tps, avg, 0) -> holds "{tps} tps  avg {avg}"
        Never emits elapsed-second placeholders or "~" prefixes.
        """
        self.read(thread_id)
        now = time.time()
        active = agent_state in ('thinking', 'working', 'waiting')
        if active and self.active_since is None:
            self.active_since = now
        elif not active:
            self.active_since = None
            self.live_est_raw = 0.0

        # Zero-delay settlement when Codex native output_tokens updates before rollout is flushed.
        if native_outputs is not None:
            if self.native_out_seen is None:
                # Never treat initial historical output_tokens of a resumed thread as fresh tokens.
                self.native_out_seen = native_outputs
            elif native_outputs < self.native_out_seen:
                self.native_out_seen = native_outputs
                self._clear_pending()
            elif native_outputs > self.native_out_seen:
                baseline = max(self.native_out_seen, self.settled_out_total or 0, self.pending_out_total)
                if native_outputs > baseline:
                    start_ts = self.req_start or self.active_since
                    if start_ts is not None:
                        since_jump = max(start_ts, self.native_jump_at)
                        dur = max(MIN_LIVE_ELAPSED_SEC, now - since_jump)
                        delta = native_outputs - baseline
                        self.pending_tps = delta / dur
                        self.pending_out += delta
                        self.pending_dur += dur
                        self.pending_out_total = native_outputs
                        self.native_jump_at = now
                self.native_out_seen = native_outputs

        live_tps = None
        streaming_est = 0
        if active and agent_state != 'waiting' and self.tool_call_at is None:
            since = self.req_start or self.active_since
            if since is not None:
                try:
                    raw_est = live_stream_tokens(thread_id, since, now)
                except (OSError, sqlite3.Error, ValueError):
                    raw_est = None
                if raw_est is not None:
                    self.live_est_raw = max(self.live_est_raw, raw_est)
                    est = raw_est * self.calibration
                    if est >= 1.0:
                        elapsed = max(MIN_LIVE_ELAPSED_SEC, now - since)
                        live_tps = est / elapsed
                        streaming_est = round(est)

        tot_out = self.session_out + self.pending_out
        tot_dur = self.session_dur + self.pending_dur
        avg_tps = (tot_out / tot_dur) if tot_dur > 0 and tot_out > 0 else None

        if live_tps is not None:
            return live_tps, avg_tps, streaming_est
        if self.pending_tps is not None:
            return self.pending_tps, avg_tps, 0
        return self.last_tps, avg_tps, 0


@lru_cache(maxsize=8)
def speeds(thread_id):
    return Rates()


def width(value):
    return sum(0 if unicodedata.combining(c) else 2 if unicodedata.east_asian_width(c) in 'WF' else 1
               for c in value)


def fit(value, limit):
    if limit < 1:
        return ''
    if width(value) <= limit:
        return value
    value = value[:limit - 1]
    while width(value) >= limit:
        value = value[:-1]
    return value.rstrip() + '…'


def label(value):
    return ' '.join(''.join(c if c.isprintable() else ' ' for c in value[:150]).split())


def fmt_tokens(n):
    if n is None:
        return '--'
    try:
        value = float(n)
    except (TypeError, ValueError):
        return '--'
    if not math.isfinite(value) or value < 0:
        return '--'
    if value >= 1_000_000:
        scaled = value / 1_000_000
        return f'{int(scaled)}M' if scaled.is_integer() else f'{scaled:.2f}M'
    if value >= 1_000:
        scaled = value / 1_000
        return f'{int(scaled)}K' if scaled.is_integer() else f'{scaled:.1f}K'
    return str(int(value))


def fmt_tps(value):
    if value is None or not math.isfinite(value) or value <= 0:
        return None
    return f'{round(value)}' if value >= 10 else f'{value:.1f}'


# Exact Claude Code Aurora 7-color pastel palette
MODEL, MODEL_MUTED, SUB, TAG, EFFORT = '#e4eafc', '#98a0bc', '#acb4d0', '#7e86a0', '#f8b2e0'
TEAL, BLUE, GREEN, ORANGE = '#94e2d5', '#89b4fa', '#a6e3a1', '#fab387'
GOLD, YELLOW, CORAL, DIM, RULE = '#f9d295', '#f9e2af', '#f38ba8', '#888fa8', '#545a72'
BAR_EMPTY, ECG_IDLE, BAR_TIP = '#4c526a', '#5c637e', '#fff2fc'
STOPS = (TEAL, BLUE, '#e0a8f8', CORAL)
ECG_STOPS = (TEAL, GREEN, TEAL, BLUE)
DANGER_STOPS = (CORAL, ORANGE, CORAL, '#dc5a7e')

PREFS_PATH = Path.home() / '.claude' / 'plugins' / 'local' / 'aurora-statusline' / 'prefs.json'
_PREFS_CACHE = {'mtime': None, 'data': None}
_DEFAULT_PREFS = {'bar': 'pcb', 'badge': 'atom', 'badgePos': 'mid', 'tpsMeter': 'ecg', 'pixel': False, 'lowRed': True, 'cycle': False, 'doppler': False, 'phaseShift': False}
_BAR_ORDER = ('pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier', 'eye', 'fiber', 'tape', 'polymer', 'axon', 'chirp', 'vortex', 'gears', 'feynman', 'warp')
_BADGE_SET = ('atom', 'planet', 'cradle', 'radar', 'benzene', 'isotope', 'helix', 'prism', 'pulsar', 'pendulum', 'magnet', 'crystal', 'off')
_TPS_SET = ('ecg', 'fft', 'gyro', 'cradle', 'osc', 'gauge', 'binary', 'off')
_PIXEL_RANGES = (
    (0xE900, 0xE90F, 0xEC90), (0xE920, 0xE92F, 0xECA0), (0xE940, 0xE950, 0xECB0),
    (0xE960, 0xE970, 0xECC1), (0xE980, 0xE99F, 0xECD2), (0xE9A0, 0xE9A3, 0xECF2),
    (0xE9A8, 0xE9AF, 0xECF6), (0xE9B0, 0xE9CF, 0xECFE), (0xE9D0, 0xE9EF, 0xED1E),
    (0xE9F0, 0xE9F7, 0xED3E), (0xEA00, 0xEA0F, 0xED46), (0xEA10, 0xEA1F, 0xED56),
    (0xEA20, 0xEA3F, 0xED66), (0xEA50, 0xEA6F, 0xED86), (0xEA70, 0xEA7F, 0xEDA6),
    (0xEA80, 0xEA90, 0xEDB6), (0xEAA0, 0xEAB0, 0xEDC7), (0xEAC0, 0xEAD0, 0xEDD8),
    (0xEAE0, 0xEAFF, 0xEDE9), (0xEB00, 0xEB1F, 0xEE09), (0xEB20, 0xEB38, 0xEE29),
    (0xEB40, 0xEB50, 0xEE42), (0xEB60, 0xEB70, 0xEE53), (0xEB80, 0xEB91, 0xEE64),
    (0xEBA0, 0xEBB3, 0xEE76), (0xEBC0, 0xEBCF, 0xEE8A), (0xEBD0, 0xEBEF, 0xEE9A),
    (0xEBF0, 0xEC0F, 0xEEBA), (0xEC10, 0xEC2F, 0xEEDA), (0xEC30, 0xEC3F, 0xEEFA),
    (0xEC40, 0xEC4F, 0xEF0A), (0xEC50, 0xEC5F, 0xEF1A), (0xEC60, 0xEC7F, 0xEF2A),
    (0xEC80, 0xEC8F, 0xEF4A),
)


def px_chr(cp, pixel=False):
    if not pixel:
        return chr(cp)
    lo, hi = 0, len(_PIXEL_RANGES) - 1
    while lo <= hi:
        mid = (lo + hi) >> 1
        a, b, dst = _PIXEL_RANGES[mid]
        if cp < a:
            hi = mid - 1
        elif cp > b:
            lo = mid + 1
        else:
            return chr(dst + (cp - a))
    return chr(cp)
_CYCLE_TRIGGER_PCT = 95
_CYCLE_RESET_PCT = 80
_CYCLE_STATE = {}


def load_science_prefs():
    try:
        st = PREFS_PATH.stat()
        mtime = st.st_mtime_ns
        if _PREFS_CACHE['mtime'] == mtime and _PREFS_CACHE['data'] is not None:
            return _PREFS_CACHE['data']
        raw = json.loads(PREFS_PATH.read_text(encoding='utf-8-sig'))
        prefs = dict(_DEFAULT_PREFS)
        if isinstance(raw, dict):
            if raw.get('bar') in _BAR_ORDER:
                prefs['bar'] = raw['bar']
            if raw.get('badge') in _BADGE_SET:
                prefs['badge'] = raw['badge']
            if raw.get('badgePos') in ('mid', 'left', 'right', 'footer'):
                prefs['badgePos'] = raw['badgePos']
            if raw.get('tpsMeter') in _TPS_SET:
                prefs['tpsMeter'] = raw['tpsMeter']
            if isinstance(raw.get('pixel'), bool):
                prefs['pixel'] = raw['pixel']
            if isinstance(raw.get('lowRed'), bool):
                prefs['lowRed'] = raw['lowRed']
            if isinstance(raw.get('cycle'), bool):
                prefs['cycle'] = raw['cycle']
            if isinstance(raw.get('doppler'), bool):
                prefs['doppler'] = raw['doppler']
            if isinstance(raw.get('phaseShift'), bool):
                prefs['phaseShift'] = raw['phaseShift']
        _PREFS_CACHE['mtime'] = mtime
        _PREFS_CACHE['data'] = prefs
        return prefs
    except OSError:
        return _DEFAULT_PREFS
    except Exception:
        return _DEFAULT_PREFS


def save_science_prefs(prefs):
    try:
        PREFS_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = PREFS_PATH.with_name(f'{PREFS_PATH.name}.{os.getpid()}.tmp')
        tmp.write_text(json.dumps(prefs, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(tmp, PREFS_PATH)
        _PREFS_CACHE['mtime'] = PREFS_PATH.stat().st_mtime_ns
        _PREFS_CACHE['data'] = dict(prefs)
    except OSError:
        pass


def maybe_cycle_bar(prefs, tid, pct):
    if not prefs.get('cycle') or pct is None:
        return prefs
    key = tid or '__default__'
    armed = _CYCLE_STATE.get(key, True)
    if pct >= _CYCLE_TRIGGER_PCT and armed:
        _CYCLE_STATE[key] = False
        idx = _BAR_ORDER.index(prefs['bar'])
        updated = dict(prefs)
        updated['bar'] = _BAR_ORDER[(idx + 1) % len(_BAR_ORDER)]
        save_science_prefs(updated)
        return updated
    if pct <= _CYCLE_RESET_PCT:
        _CYCLE_STATE[key] = True
    return prefs


def scale_hex(hex_color, factor):
    r, g, b = bytes.fromhex(hex_color[1:])
    return f'#{min(255, max(0, round(r * factor))):02x}{min(255, max(0, round(g * factor))):02x}{min(255, max(0, round(b * factor))):02x}'


def badge_color(style):
    return {
        'planet': EFFORT,
        'prism': EFFORT,
        'cradle': YELLOW,
        'pendulum': YELLOW,
        'radar': GREEN,
        'helix': GREEN,
        'benzene': ORANGE,
        'magnet': ORANGE,
        'isotope': CORAL,
        'pulsar': CORAL,
        'crystal': BLUE,
    }.get(style, TEAL)


def build_badge_glyph(style, phase, pixel=False):
    if style == 'off':
        return ''
    f16 = int(phase * 5.2) % 16
    f8 = int(phase * 3.1) % 8
    if style == 'atom':
        return px_chr(0xE9B0 + f16, pixel) + px_chr(0xE9C0 + f16, pixel)
    if style == 'planet':
        return px_chr(0xE9D0 + f16, pixel) + px_chr(0xE9E0 + f16, pixel)
    if style == 'cradle':
        return px_chr(0xEA50 + f16, pixel) + px_chr(0xEA60 + f16, pixel)
    if style == 'radar':
        return px_chr(0xEA20 + f16, pixel) + px_chr(0xEA30 + f16, pixel)
    if style == 'benzene':
        return px_chr(0xE9F0 + f8, pixel)
    if style == 'helix':
        return px_chr(0xEBC0 + f16, pixel)
    if style == 'prism':
        return px_chr(0xEBD0 + f16, pixel) + px_chr(0xEBE0 + f16, pixel)
    if style == 'pulsar':
        return px_chr(0xEBF0 + f16, pixel) + px_chr(0xEC00 + f16, pixel)
    if style == 'pendulum':
        return px_chr(0xEC10 + f16, pixel) + px_chr(0xEC20 + f16, pixel)
    if style == 'magnet':
        return px_chr(0xEC30 + f16, pixel)
    if style == 'crystal':
        return px_chr(0xEC40 + f16, pixel)
    return px_chr(0xEA70 + f16, pixel)


def build_tps_meter_node(style, active, tps_val, phase, active_color, pixel=False):
    if style == 'off':
        return None
    speed = 0.35 + min(1.45, ((tps_val or 20) / 120.0) * 1.45) if active else 0.0
    f16 = int(phase * (4.0 + speed * 4.5)) % 16
    if style == 'ecg':
        if not active:
            return text(px_chr(0xE950, pixel) * 4, ECG_IDLE)
        s = ''.join(px_chr(0xE940 + ((i * 4 + f16) % 16), pixel) for i in range(4))
        return text(s, active_color)
    if style == 'fft':
        if not active:
            return text(px_chr(0xEA10, pixel) * 4, ECG_IDLE)
        norm = min(1.0, max(0.15, (tps_val or 20) / 90.0))
        s = ''.join(
            px_chr(0xEA10 + min(15, max(1, round((0.18 + 0.82 * norm * (0.5 + 0.5 * math.sin(phase * 5.2 + i * 1.45))) * 15))), pixel)
            for i in range(4)
        )
        return text(s, active_color)
    if style == 'gyro':
        return text(px_chr(0xEA00 + (f16 if active else 0), pixel), active_color if active else ECG_IDLE)
    if style == 'osc':
        if not active:
            return text(px_chr(0xE950, pixel) * 4, ECG_IDLE)
        s = ''.join(px_chr(0xEC50 + ((i * 4 + f16) % 16), pixel) for i in range(4))
        return text(s, active_color)
    if style == 'gauge':
        lvl = min(15, max(1, round((min(120, tps_val or 20) / 120.0) * 15))) if active else 0
        return text(px_chr(0xEC60 + lvl, pixel) + px_chr(0xEC70 + lvl, pixel), active_color if active else ECG_IDLE)
    if style == 'binary':
        f2 = (f16 + 7) % 16
        return text(px_chr(0xEC80 + (f16 if active else 0), pixel) + px_chr(0xEC80 + (f2 if active else 0), pixel), active_color if active else ECG_IDLE)
    cf = f16 if active else 0
    return text(px_chr(0xEA50 + cf, pixel) + px_chr(0xEA60 + cf, pixel), active_color if active else ECG_IDLE)


def tps_color(value):
    if value >= 45:
        return TEAL
    if value >= 15:
        return GOLD
    return CORAL


def mix(a, b, t):
    t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
    return '#' + ''.join(f'{round(x + (y - x) * t):02x}'
                         for x, y in zip(bytes.fromhex(a[1:]), bytes.fromhex(b[1:])))


def text(value, color, bold=False):
    props = {'color': color}
    if bold:
        props['weight'] = 'bold'
    return {'type': 'text', 'props': props, 'children': [value]}


def doppler_stops(pct):
    if pct < 35:
        return ('#78a5ff', '#94e2ff', '#a08cff', '#89b4fa')
    if pct < 65:
        return (TEAL, GREEN, '#f9e29b', TEAL)
    if pct < 80:
        return (GOLD, ORANGE, '#f59b82', GOLD)
    return DANGER_STOPS


def bar(pct, length, phase, style='pcb', low_red=True, doppler=False, phase_shift=False, pixel=False):
    clamped = min(100, max(0, pct or 0))
    eff = ('warp' if clamped < 40 else ('eye' if clamped < 75 else 'chirp')) if phase_shift else style
    remaining = 100 - clamped
    filled = round(length * remaining / 100)
    if remaining > 0 and filled == 0:
        filled = 1
    if remaining < 100 and filled == length and length > 1:
        filled = length - 1
    filled = min(length, max(0, filled))

    is_crit = bool(low_red) and clamped >= 80
    stops = doppler_stops(clamped) if doppler else (DANGER_STOPS if is_crit else (ECG_STOPS if eff == 'ecg' else STOPS))
    step16 = int(phase * 5.2) % 16
    tile_shift = int(phase * 1.3)
    breath = (0.72 + 0.28 * math.sin(phase * 3.8)) if is_crit else 1.0
    pulse = 0.35 + 0.35 * math.sin(phase * 4.4)
    chirp_ph = [(-step16) % 8]

    def pick_cp(i, lit, is_tip):
        if eff == 'dna':
            return (0xE900 if lit else 0xE920) + ((i * 4 - step16) % 16)
        if eff == 'ecg':
            return (0xE940 + ((i * 4 + step16) % 16)) if lit else 0xE950
        if eff == 'quantum':
            return (0xE960 + ((i * 4 - step16) % 16)) if lit else 0xE970
        if eff == 'solenoid':
            return (0xE980 if lit else 0xE990) + ((-step16) % 16)
        if eff == 'vernier':
            if is_tip:
                return 0xE9A2
            if lit:
                return 0xE9A1 if (i % 4 == 0) else 0xE9A0
            return 0xE9A3
        if eff == 'eye':
            return (0xEA80 + ((i * 8 - step16) % 16)) if lit else 0xEA90
        if eff == 'fiber':
            return (0xEAA0 + ((i * 8 - step16) % 16)) if lit else 0xEAB0
        if eff == 'tape':
            return (0xEAC0 + ((i * 4 - step16) % 16)) if lit else 0xEAD0
        if eff == 'polymer':
            return (0xEAE0 if lit else 0xEAF0) + ((i * 4 - step16) % 16)
        if eff == 'axon':
            return (0xEB00 if lit else 0xEB10) + ((i * 8 - step16) % 16)
        if eff == 'chirp':
            if not lit:
                return 0xEB38
            frac = 1.0 if filled <= 1 else i / (filled - 1)
            tier = 2 if is_crit else (0 if frac < 0.36 else (1 if frac < 0.72 else 2))
            cp = 0xEB20 + tier * 8 + (chirp_ph[0] % 8)
            chirp_ph[0] = (chirp_ph[0] + (2 if tier == 0 else (4 if tier == 1 else 8))) % 8
            return cp
        if eff == 'vortex':
            return (0xEB40 + ((i * 8 - step16) % 16)) if lit else 0xEB50
        if eff == 'gears':
            if not lit:
                return 0xEB70
            return 0xEB60 + (((-step16) % 16) if (i % 2 == 0) else ((step16 + 8) % 16))
        if eff == 'feynman':
            if is_tip:
                return 0xEB90
            return (0xEB80 + ((i * 4 - step16) % 16)) if lit else 0xEB91
        if eff == 'warp':
            return (0xEBA0 + ((i * 4 - step16) % 16)) if lit else (0xEBB0 + (i % 4))
        return (0xE9A8 if lit else 0xE9AC) + ((i - tile_shift) % 4)

    for i in range(filled):
        is_tip = (i + 1 == filled < length)
        pos = (i / max(1, length - 1) * 0.85 - phase * 0.14) % 1 * len(stops)
        j = int(pos)
        color = mix(stops[j], stops[(j + 1) % len(stops)], pos - j)
        if eff in ('pcb', 'axon', 'fiber', 'feynman'):
            wave = math.pow(0.5 + 0.5 * math.sin(i * 0.65 - phase * 3.4), 5)
            color = mix(color, BAR_TIP, wave * 0.50)
        if is_crit:
            color = scale_hex(color, breath)
        if is_tip:
            color = mix(color, BAR_TIP, 0.78 if eff in ('vernier', 'feynman') else pulse)
        yield text(px_chr(pick_cp(i, True, is_tip), pixel), color)

    if length > filled:
        empty_chars = ''.join(px_chr(pick_cp(i, False, False), pixel) for i in range(filled, length))
        yield text(empty_chars, BAR_EMPTY)


def size(parts):
    return sum(width(p['children'][0]) for p in parts)


def clamp(*items):
    return {'type': 'text', 'props': {'maxLines': 1}, 'children': list(items)}


def row(*items, gap=1, justify='start'):
    return {'type': 'row', 'props': {'gap': gap, 'justify': justify}, 'children': list(items)}


def column(*items):
    return {'type': 'col', 'props': {'gap': 0}, 'children': list(items)}


def split_model(name):
    for marker in (' · ', '-·-', ' • '):
        if marker in name:
            head, tail = name.split(marker, 1)
            head, tail = head.strip(), tail.strip()
            if head:
                return head, tail
    return name, ''


def model_nodes(shown_name):
    match = MODEL_SUFFIX.search(shown_name)
    if match and match.start() > 0:
        return [
            text(shown_name[:match.start()], MODEL, True),
            text(shown_name[match.start():], MODEL_MUTED),
        ]
    return [text(shown_name, MODEL, True)]


def render(state):
    thread = state.get('thread') or {}
    tid = thread.get('id') or ''
    model = thread.get('model') or {}
    raw_name = label(model.get('display_name') or model.get('id') or 'Codex')
    name, embedded_source = split_model(raw_name)
    source = embedded_source or label(model.get('provider') or '')
    if source == 'custom':
        source = label(switch_label(tid) or source)
    effort = fit(label(model.get('reasoning_level') or ''), 10)

    usage = thread.get('usage') or {}
    ctx, total = usage.get('context') or {}, usage.get('total') or {}
    window, used = ctx.get('context_window_size'), ctx.get('used_tokens')
    if not window:
        window = initial_window(model.get('id') or name, (state.get('config') or {}).get('profile'))
    pct = ctx.get('used_percentage')

    native_inputs = total.get('total_input_tokens', 0)
    native_outputs = total.get('output_tokens', 0)
    native_cached = total.get('cache_read_input_tokens')
    has_native_total = bool(total)

    display_last, display_avg, streaming_est = None, None, 0
    rates = None
    if UUID.fullmatch(tid):
        rates = speeds(tid)
        native_out_arg = native_outputs if (has_native_total or not used) else None
        display_last, display_avg, streaming_est = rates.snapshot(
            tid, (thread.get('agent') or {}).get('state'), native_out_arg
        )

    # Prefer fresher rollout token_usage_record totals if Codex native snapshot lags during tool calls.
    inputs, outputs, cached = native_inputs, native_outputs, native_cached
    use_rollout_totals = (
        rates is not None
        and rates.rollout_thread_usage is not None
        and (not has_native_total or rates.rollout_thread_usage[1] > native_outputs)
    )
    if use_rollout_totals:
        inputs, outputs, cached = rates.rollout_thread_usage
        if rates.rollout_last_total is not None and window:
            used = rates.rollout_last_total
            pct = round(100 * used / window)

    if pct is None and window and (used is not None or not (has_native_total or use_rollout_totals)):
        pct = round(100 * (used or 0) / window)
    pct = min(100, max(0, round(pct))) if pct is not None else None
    percent = f'{pct}%' if pct is not None else '--%'

    if has_native_total or use_rollout_totals:
        total_tokens = inputs + outputs + streaming_est
    elif not used:
        total_tokens = streaming_est
    else:
        total_tokens = None
    tokens = fmt_tokens(total_tokens)

    prefs = maybe_cycle_bar(load_science_prefs(), tid, pct)
    now_phase = time.monotonic()
    agent_state = (thread.get('agent') or {}).get('state')
    is_busy = bool(streaming_est > 0 or (isinstance(agent_state, str) and agent_state.lower() in ('running', 'working', 'streaming', 'thinking')))

    is_pixel = bool(prefs.get('pixel', False))
    badge_glyph = build_badge_glyph(prefs['badge'], now_phase, is_pixel)
    b_col = badge_color(prefs['badge']) if is_busy else mix(badge_color(prefs['badge']), DIM, 0.30)
    eff_badge_pos = 'mid' if prefs['badgePos'] == 'footer' else prefs['badgePos']

    hit = f'{min(100, round(cached * 100 / inputs))}%' if inputs and cached is not None else ''
    right1_items = [text(tokens, BLUE, True), text('tokens', DIM)]
    if badge_glyph and eff_badge_pos == 'right':
        right1_items = [text(badge_glyph, b_col), text('·', RULE)] + right1_items
    right1 = row(*right1_items, justify='end')

    last_text = fmt_tps(display_last)
    meter_color = tps_color(display_last) if last_text is not None else TEAL
    meter_node = build_tps_meter_node(prefs['tpsMeter'], is_busy, display_last or 0, now_phase, meter_color, is_pixel)
    if last_text is not None:
        avg_text = fmt_tps(display_avg) or '--'
        last_group = [text(last_text, tps_color(display_last), True), text('tps', DIM)]
        if meter_node is not None:
            last_group = [meter_node] + last_group
        right2 = row(
            row(*last_group),
            row(text('avg', DIM), text(avg_text, YELLOW)),
            gap=2,
            justify='end',
        )
    else:
        r2_items = [meter_node, text('ready', DIM)] if meter_node is not None else [text('ready', DIM)]
        right2 = row(*r2_items, justify='end')

    # The stdio server may be shared by multiple terminals. Only the TUI knows their widths.
    dot = text(' • ', RULE)
    capacity = fmt_tokens(window)
    head = model_nodes(fit(name, 32))
    if badge_glyph and eff_badge_pos == 'left':
        head = [text(badge_glyph, b_col), text(' ', DIM)] + head
    if effort:
        head += [text(' ', DIM), text(effort, EFFORT, True)]
    show_source = bool(source and source.casefold() != name.casefold())
    if show_source:
        shown = fit(source, 24)
        base, _, tag = shown.partition(' [')
        if badge_glyph and eff_badge_pos == 'mid':
            head += [text(' ', DIM), text(badge_glyph, b_col), text(' ', DIM), text(base, SUB)]
        else:
            head += [dot, text(base, SUB)]
        if tag:
            head.append(text(' [' + tag, TAG))
    elif badge_glyph and eff_badge_pos == 'mid':
        head += [text(' ', DIM), text(badge_glyph, b_col)]

    fixed = len(capacity) + len(' Context  ') + len(percent) + (len(' · cache ' + hit) if hit else 0)
    natural = size(head) - fixed
    length = min(14 if UUID.fullmatch(tid) else 34, natural if natural >= 8 else 14)
    left1 = clamp(*head)
    meter = [
        text(capacity, TEAL, True),
        clamp(text('Context', DIM)),
        clamp(*bar(pct or 0, length, now_phase, prefs['bar'], prefs['lowRed'], prefs.get('doppler', False), prefs.get('phaseShift', False), is_pixel)),
        text(percent, CORAL if (pct or 0) >= 80 else ORANGE, True),
    ]
    if hit:
        meter.extend([text('·', RULE), text('cache', DIM), text(hit, GREEN if cached * 2 >= inputs else SUB)])
    right_pad = {'type': 'text', 'props': {'preserveWhitespace': True}, 'children': [' ']}
    right_block = row(column(right1, right2), right_pad, gap=1)
    return row(column(left1, row(*meter)), right_block, gap=2, justify='between')


def respond(method, params):
    if method == 'initialize':
        return {'protocolVersion': '2025-06-18', 'capabilities': {'tools': {}, 'resources': {}},
                'serverInfo': {'name': 'aurora', 'version': '1.0.0'}}
    if method == 'ping':
        return {}
    if method == 'tools/list':
        return {'tools': [TOOL]}
    if method == 'tools/call':
        if params.get('name') != TOOL['name']:
            raise ValueError
        return {'content': [{'type': 'text', 'text': URI}]}
    if method == 'resources/list':
        return {'resources': [RESOURCE]}
    if method == 'resources/templates/list':
        return {'resourceTemplates': []}
    if method == 'resources/read':
        if params.get('uri') != URI:
            raise ValueError
        state = params.get('_meta', {}).get('com.openai/codex-statusline-state') or {}
        tree = json.dumps(render(state), ensure_ascii=False, separators=(',', ':'))
        return {'contents': [{'uri': URI, 'mimeType': 'application/json', 'text': tree}]}
    raise KeyError(method)


def main():
    for line in sys.stdin.buffer:
        reply = {'jsonrpc': '2.0', 'id': None}
        try:
            request = json.loads(line)
            if not isinstance(request, dict) or not isinstance(request.get('method'), str):
                reply['error'] = {'code': -32600, 'message': 'Invalid request'}
            elif 'id' not in request:
                continue
            else:
                reply['id'] = request['id']
                reply['result'] = respond(request['method'], request.get('params') or {})
        except json.JSONDecodeError:
            reply['error'] = {'code': -32700, 'message': 'Parse error'}
        except KeyError:
            reply['error'] = {'code': -32601, 'message': 'Method not found'}
        except (TypeError, ValueError, AttributeError, OverflowError):
            reply['error'] = {'code': -32602, 'message': 'Invalid parameters'}
        print(json.dumps(reply, separators=(',', ':')), flush=True)


if __name__ == '__main__':
    main()
