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
LIVE_POLL_INTERVAL_SEC = 0.20
CACHE_TTL_SEC = 300.0
CACHE_COOLING_SEC = 240.0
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


def as_dict(value):
    return value if isinstance(value, dict) else {}


def as_int(value, default=None):
    if value is None or isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(num):
        return default
    return int(num)


def as_float(value, default=None):
    if value is None or isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(num):
        return default
    return num


def as_str(value, default=''):
    if value is None:
        return default
    if isinstance(value, str):
        return value
    return str(value)


def _configure_stdio():
    if hasattr(sys.stdout, 'reconfigure'):
        try:
            sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        except (OSError, ValueError, AttributeError):
            pass


def lookup(path, sql, args):
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=0.05)) as db:
        row = db.execute(sql, args).fetchone()
        return row[0] if row else None


@lru_cache(maxsize=32)
def switch_label(thread_id):
    # The stdio process may outlive one window. Pin a display name per viewed thread.
    try:
        settings = as_dict(json.loads((SWITCH / 'settings.json').read_text('utf-8-sig')))
        provider = settings.get('currentProviderCodex')
        if not isinstance(provider, str) or not provider:
            return None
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


def _strip_toml_string(raw):
    s = raw.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'"):
        if s[0] == "'":
            return s[1:-1]
        try:
            return json.loads(s)
        except ValueError:
            return s[1:-1]
    return s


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
                value = _strip_toml_string(raw)
        else:
            value = _strip_toml_string(raw)
        if isinstance(value, str) and value:
            catalog = Path(value).expanduser()
    return catalog


def _windows_parent_exe_name(ppid):
    """Query parent executable basename via Win32 API (<1ms, zero subprocesses)."""
    from ctypes import wintypes

    PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    TH32CS_SNAPPROCESS = 0x00000002
    INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value

    kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.QueryFullProcessImageNameW.argtypes = [
        wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)
    ]
    kernel32.QueryFullProcessImageNameW.restype = wintypes.BOOL
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL

    handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, ppid)
    if handle:
        try:
            buf = ctypes.create_unicode_buffer(1024)
            size = wintypes.DWORD(len(buf))
            if kernel32.QueryFullProcessImageNameW(handle, 0, buf, ctypes.byref(size)):
                return os.path.basename(buf.value)
        finally:
            kernel32.CloseHandle(handle)

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ('dwSize', wintypes.DWORD),
            ('cntUsage', wintypes.DWORD),
            ('th32ProcessID', wintypes.DWORD),
            ('th32DefaultHeapID', ctypes.c_void_p),
            ('th32ModuleID', wintypes.DWORD),
            ('cntThreads', wintypes.DWORD),
            ('th32ParentProcessID', wintypes.DWORD),
            ('pcPriClassBase', ctypes.c_long),
            ('dwFlags', wintypes.DWORD),
            ('szExeFile', wintypes.WCHAR * 260),
        ]

    kernel32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    kernel32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    kernel32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.Process32FirstW.restype = wintypes.BOOL
    kernel32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
    kernel32.Process32NextW.restype = wintypes.BOOL

    snap = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if not snap or snap == INVALID_HANDLE_VALUE:
        return None
    try:
        entry = PROCESSENTRY32W()
        entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
        if kernel32.Process32FirstW(snap, ctypes.byref(entry)):
            while True:
                if entry.th32ProcessID == ppid:
                    return entry.szExeFile
                if not kernel32.Process32NextW(snap, ctypes.byref(entry)):
                    break
    finally:
        kernel32.CloseHandle(snap)
    return None


def _windows_parent_cmdline(ppid):
    """Read parent process command line via PEB (<2ms, zero subprocesses)."""
    from ctypes import wintypes

    PROCESS_QUERY_INFORMATION = 0x0400
    PROCESS_VM_READ = 0x0010

    class UNICODE_STRING(ctypes.Structure):
        _fields_ = [
            ('Length', wintypes.USHORT),
            ('MaximumLength', wintypes.USHORT),
            ('Buffer', ctypes.c_void_p),
        ]

    class PROCESS_BASIC_INFORMATION(ctypes.Structure):
        _fields_ = [
            ('Reserved1', ctypes.c_void_p),
            ('PebBaseAddress', ctypes.c_void_p),
            ('Reserved2', ctypes.c_void_p * 2),
            ('UniqueProcessId', ctypes.c_void_p),
            ('Reserved3', ctypes.c_void_p),
        ]

    kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)
    ntdll = ctypes.WinDLL('ntdll', use_last_error=True)
    kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.ReadProcessMemory.argtypes = [
        wintypes.HANDLE, ctypes.c_void_p, ctypes.c_void_p,
        ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)
    ]
    kernel32.ReadProcessMemory.restype = wintypes.BOOL
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL
    ntdll.NtQueryInformationProcess.argtypes = [
        wintypes.HANDLE, wintypes.ULONG, ctypes.c_void_p,
        wintypes.ULONG, ctypes.POINTER(wintypes.ULONG)
    ]
    ntdll.NtQueryInformationProcess.restype = ctypes.c_long

    handle = kernel32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, ppid)
    if not handle:
        return None
    try:
        pbi = PROCESS_BASIC_INFORMATION()
        ret_len = wintypes.ULONG()
        if ntdll.NtQueryInformationProcess(handle, 0, ctypes.byref(pbi), ctypes.sizeof(pbi), ctypes.byref(ret_len)) != 0:
            return None
        if not pbi.PebBaseAddress:
            return None
        is_64 = ctypes.sizeof(ctypes.c_void_p) == 8
        proc_params_off = 0x20 if is_64 else 0x10
        cmdline_off = 0x70 if is_64 else 0x40
        params_ptr = ctypes.c_void_p()
        nread = ctypes.c_size_t()
        if not kernel32.ReadProcessMemory(
            handle, ctypes.c_void_p(pbi.PebBaseAddress + proc_params_off),
            ctypes.byref(params_ptr), ctypes.sizeof(params_ptr), ctypes.byref(nread)
        ) or nread.value != ctypes.sizeof(params_ptr) or not params_ptr.value:
            return None
        us = UNICODE_STRING()
        if not kernel32.ReadProcessMemory(
            handle, ctypes.c_void_p(params_ptr.value + cmdline_off),
            ctypes.byref(us), ctypes.sizeof(us), ctypes.byref(nread)
        ) or nread.value != ctypes.sizeof(us) or not us.Length or us.Length > 32768 or not us.Buffer:
            return None
        char_count = us.Length // 2
        if char_count <= 0:
            return None
        byte_count = char_count * 2
        raw_buf = (ctypes.c_wchar * char_count)()
        if not kernel32.ReadProcessMemory(
            handle, ctypes.c_void_p(us.Buffer), raw_buf, byte_count, ctypes.byref(nread)
        ) or nread.value != byte_count:
            return None
        return raw_buf.value
    finally:
        kernel32.CloseHandle(handle)


@lru_cache(maxsize=1)
def launch_catalog():
    """Read only this MCP host's catalog override via fast Win32 ctypes, once per stdio process."""
    if os.name != 'nt':
        return None
    try:
        ppid = os.getppid()
        exe_name = _windows_parent_exe_name(ppid)
        if not exe_name or exe_name.lower() != 'codex.exe':
            return None
        cmdline = _windows_parent_cmdline(ppid)
        if not cmdline:
            return None
        return catalog_override(windows_argv(cmdline))
    except Exception:
        return None


_TOML_SECTION_RE = re.compile(r'^\s*(?:\[\[([^\]]+)\]\]|\[([^\]]+)\])\s*(?:#.*)?$')
_TOML_KV_RE = re.compile(r'^\s*(profile|model_catalog_json)\s*=\s*("(?:[^"\\]|\\.)*"|\'[^\']*\')\s*(?:#.*)?$')


def _parse_toml_catalog_fallback(raw_text, profile=None):
    """Lightweight regex fallback to read model_catalog_json when tomllib is unavailable (Python < 3.11)."""
    section = ''
    root_profile = None
    root_catalog = None
    profile_catalogs = {}
    for line in raw_text.splitlines():
        sec_m = _TOML_SECTION_RE.match(line)
        if sec_m:
            if sec_m.group(1) is not None:
                section = '[[' + sec_m.group(1).strip() + ']]'
            else:
                section = sec_m.group(2).strip()
            continue
        kv_m = _TOML_KV_RE.match(line)
        if not kv_m:
            continue
        key, raw_val = kv_m.group(1), kv_m.group(2)
        val = _strip_toml_string(raw_val)
        if not isinstance(val, str) or not val:
            continue
        if not section:
            if key == 'profile':
                root_profile = val
            elif key == 'model_catalog_json':
                root_catalog = val
        elif key == 'model_catalog_json' and section.startswith('profiles.'):
            prof_name = _strip_toml_string(section[len('profiles.'):])
            profile_catalogs[prof_name] = val
    target_profile = profile or root_profile
    if target_profile and target_profile in profile_catalogs:
        return profile_catalogs[target_profile]
    return root_catalog


@lru_cache(maxsize=8)
def configured_catalog(profile, mtime):
    raw_text = (HOME / 'config.toml').read_text('utf-8-sig')
    if tomllib is None:
        value = _parse_toml_catalog_fallback(raw_text, profile)
        if isinstance(value, str) and value:
            return HOME / Path(value).expanduser()
        return None
    config = as_dict(tomllib.loads(raw_text))
    profile = profile or config.get('profile')
    profiles = as_dict(config.get('profiles'))
    selected = as_dict(profiles.get(profile)) if profile else {}
    value = selected.get('model_catalog_json', config.get('model_catalog_json'))
    if isinstance(value, str) and value:
        # Config-file paths are relative to the file that declares them.
        return HOME / Path(value).expanduser()
    return None


@lru_cache(maxsize=16)
def catalog_window(model_id, path, mtime):
    data = as_dict(json.loads(path.read_text('utf-8-sig')))
    models = data.get('models')
    if not isinstance(models, list):
        return None
    for entry in models:
        if isinstance(entry, dict) and entry.get('slug') == model_id:
            window = as_int(entry.get('context_window'))
            percent = as_int(entry.get('effective_context_window_percent'), 95)
            if window is not None and window > 0 and percent is not None and 0 < percent <= 100:
                return window * percent // 100
    return None


def initial_window(model_id, profile=None):
    if not model_id:
        return None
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
    return None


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
        self.last_response_at = None

        self.settled_out_total = None
        self.last_tps = None
        self.session_out = 0
        self.session_dur = 0.0
        self.rollout_thread_usage = None  # (inputs, outputs, cached)
        self.rollout_last_total = None

        self.calibration = 1.0
        self.live_est_raw = 0.0
        self._live_poll_at = 0.0
        self._live_poll_est = None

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
        self.last_response_at = at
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
            rec = as_dict(json.loads(line))
            payload = as_dict(rec.get('payload'))
            usage = as_dict(payload.get('usage'))
            thread_u = as_dict(payload.get('thread_token_usage'))
            total_out = as_int(thread_u.get('output_tokens'))
            req_out = as_int(usage.get('output_tokens'))
            tt_in = as_int(thread_u.get('input_tokens'))
            tt_cached = as_int(thread_u.get('cached_input_tokens'))
            thread_usage = (tt_in, total_out, tt_cached) if (tt_in is not None and total_out is not None) else None
            last_total = as_int(usage.get('total_tokens'))
            u_in = as_int(usage.get('input_tokens'))
            if last_total is None and u_in is not None and req_out is not None:
                last_total = u_in + req_out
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
            rec = as_dict(json.loads(line))
            payload = as_dict(rec.get('payload'))
            info = as_dict(payload.get('info'))
            total_u = as_dict(info.get('total_token_usage'))
            last_u = as_dict(info.get('last_token_usage'))
            total_out = as_int(total_u.get('output_tokens'))
            req_out = as_int(last_u.get('output_tokens'))
            tt_in = as_int(total_u.get('input_tokens'))
            tt_cached = as_int(total_u.get('cached_input_tokens'))
            thread_usage = (tt_in, total_out, tt_cached) if (tt_in is not None and total_out is not None) else None
            last_total = as_int(last_u.get('total_tokens'))
            l_in = as_int(last_u.get('input_tokens'))
            if last_total is None and l_in is not None and req_out is not None:
                last_total = l_in + req_out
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
        mono = time.monotonic()
        active = agent_state in ('thinking', 'working', 'waiting')
        if active and self.active_since is None:
            self.active_since = now
        elif not active:
            self.active_since = None
            self.live_est_raw = 0.0
            self._live_poll_est = None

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
                        self.last_response_at = now
                self.native_out_seen = native_outputs

        live_tps = None
        streaming_est = 0
        if active and agent_state != 'waiting' and self.tool_call_at is None:
            since = self.req_start or self.active_since
            if since is not None:
                if mono - self._live_poll_at >= LIVE_POLL_INTERVAL_SEC:
                    self._live_poll_at = mono
                    try:
                        self._live_poll_est = live_stream_tokens(thread_id, since, now)
                    except (OSError, sqlite3.Error, ValueError):
                        self._live_poll_est = None
                raw_est = self._live_poll_est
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


def char_width(c):
    if not c:
        return 0
    cp = ord(c)
    if cp == 0 or cp < 0x20 or (0x7F <= cp < 0xA0):
        return 0
    if cp in (0x200B, 0x200C, 0x200D, 0xFE0E, 0xFE0F, 0xFEFF):
        return 0
    if (0xFE00 <= cp <= 0xFE0F) or (0xE0100 <= cp <= 0xE01EF):
        return 0
    if unicodedata.combining(c) or unicodedata.category(c) in ('Mn', 'Me', 'Cf'):
        return 0
    if (0x1F300 <= cp <= 0x1FAF8) or unicodedata.east_asian_width(c) in ('W', 'F'):
        return 2
    return 1


def _graphemes(value):
    """Group characters into display clusters so ZWJ / VS / combining marks stay intact."""
    clusters = []
    i = 0
    n = len(value)
    while i < n:
        ch = value[i]
        cluster = [ch]
        i += 1
        while i < n:
            nxt = value[i]
            cp = ord(nxt)
            if nxt == '\u200d':
                cluster.append(nxt)
                i += 1
                if i < n:
                    cluster.append(value[i])
                    i += 1
                continue
            if (0xFE00 <= cp <= 0xFE0F) or (0xE0100 <= cp <= 0xE01EF) or unicodedata.combining(nxt) or unicodedata.category(nxt) in ('Mn', 'Me'):
                cluster.append(nxt)
                i += 1
                continue
            break
        clusters.append(''.join(cluster))
    return clusters


def _cluster_width(cluster):
    if not cluster:
        return 0
    base_w = sum(char_width(c) for c in cluster)
    if base_w == 0:
        return 0
    if '\u200d' in cluster or '\ufe0f' in cluster:
        return 2
    return base_w


def width(value):
    if not value:
        return 0
    return sum(_cluster_width(g) for g in _graphemes(value))


def fit(value, limit):
    if limit < 1:
        return ''
    if width(value) <= limit:
        return value
    if limit == 1:
        return '…'
    out = []
    used = 0
    target = limit - 1
    for g in _graphemes(value):
        gw = _cluster_width(g)
        if used + gw > target:
            break
        out.append(g)
        used += gw
    return ''.join(out).rstrip() + '…'


def label(value):
    s = as_str(value)
    return ' '.join(''.join(c if c.isprintable() else ' ' for c in s[:150]).split())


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


def _rgb_hex(rgb):
    return f'#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}'


def _build_palette(stops, danger, dim, tip, white, gray, dark, teal, blue, pink, gold, green, coral,
                   model_muted=None, model_tag=None, orange=None, yellow=None, rule=None, ecg_idle=None, ecg_stops=None):
    t_hex = _rgb_hex(teal)
    b_hex = _rgb_hex(blue)
    g_hex = _rgb_hex(green)
    c_hex = _rgb_hex(coral)
    gold_hex = _rgb_hex(gold)
    dim_hex = _rgb_hex(dim)
    dark_hex = _rgb_hex(dark)
    return {
        'model': _rgb_hex(white),
        'model_muted': _rgb_hex(model_muted or dark),
        'sub': _rgb_hex(gray),
        'tag': _rgb_hex(model_tag or dark),
        'effort': _rgb_hex(pink),
        'teal': t_hex,
        'blue': b_hex,
        'green': g_hex,
        'orange': _rgb_hex(orange or gold),
        'gold': gold_hex,
        'yellow': _rgb_hex(yellow or gold),
        'coral': c_hex,
        'dim': dark_hex,
        'rule': _rgb_hex(rule or dim),
        'bar_empty': dim_hex,
        'ecg_idle': _rgb_hex(ecg_idle or dim),
        'bar_tip': _rgb_hex(tip),
        'stops': tuple(_rgb_hex(s) for s in stops),
        'ecg_stops': tuple(_rgb_hex(s) for s in ecg_stops) if ecg_stops else (t_hex, g_hex, t_hex, b_hex),
        'danger_stops': tuple(_rgb_hex(s) for s in danger),
    }


PALETTES = {
    'aurora': {
        'model': '#e4eafc',
        'model_muted': '#98a0bc',
        'sub': '#acb4d0',
        'tag': '#7e86a0',
        'effort': '#f8b2e0',
        'teal': '#94e2d5',
        'blue': '#89b4fa',
        'green': '#a6e3a1',
        'orange': '#fab387',
        'gold': '#f9d295',
        'yellow': '#f9e2af',
        'coral': '#f38ba8',
        'dim': '#888fa8',
        'rule': '#545a72',
        'bar_empty': '#4e546c',
        'ecg_idle': '#5c637e',
        'bar_tip': '#f4f8ff',
        'stops': ('#94e2d5', '#89b4fa', '#e0a8f8', '#f38ba8'),
        'ecg_stops': ('#94e2d5', '#a6e3a1', '#94e2d5', '#89b4fa'),
        'danger_stops': ('#f38ba8', '#fab387', '#f38ba8', '#dc5a7e'),
    },
    'borealis': _build_palette(
        stops=((168, 249, 162), (110, 242, 200), (116, 215, 255), (147, 180, 255)),
        danger=((243, 139, 168), (250, 179, 135), (243, 139, 168), (220, 90, 126)),
        dim=(68, 86, 96), tip=(242, 255, 248), white=(236, 250, 245),
        gray=(180, 212, 206), dark=(130, 158, 156), teal=(110, 242, 200),
        blue=(116, 215, 255), pink=(168, 249, 162), gold=(232, 246, 176),
        green=(168, 249, 162), coral=(243, 139, 168),
        ecg_stops=((168, 249, 162), (110, 242, 200), (116, 215, 255), (168, 249, 162)),
    ),
    'corona': _build_palette(
        stops=((255, 216, 158), (255, 155, 179), (247, 120, 186), (198, 149, 255)),
        danger=((255, 118, 138), (255, 178, 128), (255, 118, 138), (230, 88, 116)),
        dim=(86, 76, 102), tip=(255, 246, 244), white=(245, 240, 238),
        gray=(188, 178, 202), dark=(148, 142, 168), teal=(255, 216, 158),
        blue=(255, 155, 179), pink=(247, 120, 186), gold=(255, 226, 168),
        green=(184, 235, 198), coral=(255, 118, 138),
        ecg_stops=((255, 216, 158), (255, 172, 188), (247, 120, 186), (198, 149, 255)),
    ),
    'glacier': _build_palette(
        stops=((142, 240, 232), (130, 200, 255), (165, 180, 252), (196, 181, 253)),
        danger=((243, 139, 168), (250, 179, 135), (243, 139, 168), (215, 92, 128)),
        dim=(72, 84, 108), tip=(242, 248, 255), white=(238, 244, 255),
        gray=(188, 202, 224), dark=(136, 152, 178), teal=(142, 240, 232),
        blue=(130, 200, 255), pink=(196, 181, 253), gold=(248, 228, 176),
        green=(166, 235, 208), coral=(243, 139, 168),
        ecg_stops=((142, 240, 232), (166, 235, 218), (130, 200, 255), (165, 180, 252)),
    ),
    'sakura': _build_palette(
        stops=((255, 196, 221), (255, 146, 194), (212, 165, 255), (154, 200, 255)),
        danger=((255, 118, 148), (255, 174, 158), (255, 118, 148), (225, 84, 122)),
        dim=(86, 76, 104), tip=(255, 244, 252), white=(248, 240, 248),
        gray=(202, 186, 218), dark=(148, 138, 168), teal=(255, 196, 221),
        blue=(154, 200, 255), pink=(255, 146, 194), gold=(252, 226, 184),
        green=(184, 238, 208), coral=(255, 118, 148),
        ecg_stops=((255, 196, 221), (212, 165, 255), (154, 200, 255), (255, 146, 194)),
    ),
    'mono': _build_palette(
        stops=((244, 247, 255), (200, 211, 232), (154, 168, 196), (220, 232, 245)),
        danger=((243, 139, 168), (250, 179, 135), (243, 139, 168), (215, 85, 120)),
        dim=(74, 80, 98), tip=(255, 255, 255), white=(244, 247, 255),
        gray=(198, 206, 222), dark=(134, 142, 160), teal=(214, 226, 242),
        blue=(192, 208, 232), pink=(228, 214, 240), gold=(234, 226, 204),
        green=(166, 227, 161), coral=(243, 139, 168),
        ecg_stops=((244, 247, 255), (206, 224, 232), (244, 247, 255), (186, 198, 220)),
    ),
    'latte': _build_palette(
        stops=((4, 165, 229), (30, 102, 245), (136, 57, 239), (210, 15, 57)),
        danger=((210, 15, 57), (223, 142, 29), (210, 15, 57), (190, 18, 60)),
        dim=(134, 138, 156), tip=(30, 32, 48), white=(76, 79, 105),
        gray=(108, 111, 133), dark=(140, 143, 161), teal=(23, 146, 153),
        blue=(30, 102, 245), pink=(234, 118, 203), gold=(223, 142, 29),
        green=(64, 160, 43), coral=(210, 15, 57),
    ),
}

# Exact Claude Code Aurora 7-color pastel palette defaults (backward compatible)
MODEL, MODEL_MUTED, SUB, TAG, EFFORT = '#e4eafc', '#98a0bc', '#acb4d0', '#7e86a0', '#f8b2e0'
TEAL, BLUE, GREEN, ORANGE = '#94e2d5', '#89b4fa', '#a6e3a1', '#fab387'
GOLD, YELLOW, CORAL, DIM, RULE = '#f9d295', '#f9e2af', '#f38ba8', '#888fa8', '#545a72'
BAR_EMPTY, ECG_IDLE, BAR_TIP = '#4e546c', '#5c637e', '#f4f8ff'
STOPS = (TEAL, BLUE, '#e0a8f8', CORAL)
ECG_STOPS = (TEAL, GREEN, TEAL, BLUE)
DANGER_STOPS = (CORAL, ORANGE, CORAL, '#dc5a7e')

PALETTE_ALIASES = {'amber': 'corona', 'nord': 'glacier'}
_PALETTE_SET = ('aurora', 'borealis', 'corona', 'glacier', 'sakura', 'mono', 'latte', 'auto')
_BAR_MODE_SET = ('drain', 'used')
PREFS_PATH = Path.home() / '.claude' / 'plugins' / 'local' / 'aurora-statusline' / 'prefs.json'
_PREFS_CACHE = {'path': None, 'mtime': None, 'data': None}
_DEFAULT_PREFS = {
    'bar': 'pcb', 'barMode': 'drain', 'badge': 'atom', 'badgePos': 'mid', 'tpsMeter': 'ecg',
    'pixel': False, 'palette': 'aurora', 'lowRed': True, 'cycle': False,
    'doppler': False, 'phaseShift': False,
}
_BAR_ORDER = ('pcb', 'dna', 'ecg', 'quantum', 'solenoid', 'vernier', 'eye', 'fiber', 'tape', 'polymer', 'axon', 'chirp', 'vortex', 'gears', 'feynman', 'warp')
_BADGE_SET = ('atom', 'planet', 'cradle', 'radar', 'benzene', 'isotope', 'helix', 'prism', 'pulsar', 'pendulum', 'magnet', 'crystal', 'off')
_TPS_SET = ('ecg', 'fft', 'gyro', 'cradle', 'osc', 'gauge', 'binary', 'off')
_PRESETS = {
    'lab':   {'bar': 'pcb',     'badge': 'atom',    'badgePos': 'mid', 'tpsMeter': 'ecg',    'pixel': False, 'lowRed': True, 'doppler': False, 'phaseShift': False, 'cycle': False},
    'cyber': {'bar': 'chirp',   'badge': 'pulsar',  'badgePos': 'mid', 'tpsMeter': 'gauge',  'pixel': False, 'lowRed': True, 'doppler': True,  'phaseShift': False, 'cycle': False},
    'swiss': {'bar': 'gears',   'badge': 'crystal', 'badgePos': 'mid', 'tpsMeter': 'gauge',  'pixel': False, 'lowRed': True, 'doppler': False, 'phaseShift': False, 'cycle': False},
    'bio':   {'bar': 'polymer', 'badge': 'helix',   'badgePos': 'mid', 'tpsMeter': 'ecg',    'pixel': False, 'lowRed': True, 'doppler': False, 'phaseShift': False, 'cycle': False},
    'retro': {'bar': 'tape',    'badge': 'radar',   'badgePos': 'mid', 'tpsMeter': 'binary', 'pixel': True,  'lowRed': True, 'doppler': False, 'phaseShift': False, 'cycle': False},
    'morph': {'bar': 'warp',    'badge': 'prism',   'badgePos': 'mid', 'tpsMeter': 'gauge',  'pixel': False, 'lowRed': True, 'doppler': True,  'phaseShift': True,  'cycle': False},
    'zen':   {'bar': 'vernier', 'badge': 'off',     'badgePos': 'mid', 'tpsMeter': 'off',    'pixel': False, 'lowRed': True, 'doppler': False, 'phaseShift': False, 'cycle': False},
}
_PROJECT_WHITELIST = frozenset({
    'preset', 'bar', 'barMode', 'badge', 'badgePos', 'tpsMeter', 'pixel',
    'palette', 'lowRed', 'doppler', 'phaseShift', 'cycle',
})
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


_XTERM_CUBE_LEVELS = (0, 95, 135, 175, 215, 255)


def _is_light_xterm_bg(bg):
    if 0 <= bg <= 15:
        return bg == 7 or (9 <= bg <= 15)
    if 16 <= bg <= 231:
        idx = bg - 16
        r = _XTERM_CUBE_LEVELS[idx // 36]
        g = _XTERM_CUBE_LEVELS[(idx % 36) // 6]
        b = _XTERM_CUBE_LEVELS[idx % 6]
        return (0.299 * r + 0.587 * g + 0.114 * b) >= 145
    if 232 <= bg <= 255:
        return bg >= 244
    return False


def normalize_palette_name(name):
    if not isinstance(name, str):
        return None
    key = name.strip().lower()
    return PALETTE_ALIASES.get(key, key)


def resolve_palette_name(name):
    norm = normalize_palette_name(name)
    if norm == 'auto':
        for env_key in ('AURORA_THEME', 'TERM_THEME'):
            theme = os.environ.get(env_key, '').strip().lower()
            if theme == 'light':
                return 'latte'
            if theme == 'dark':
                return 'aurora'
        raw = os.environ.get('COLORFGBG', '').strip()
        if raw:
            parts = [p.strip() for p in raw.split(';') if p.strip()]
            if parts:
                last = parts[-1]
                if last.isascii() and last.isdigit():
                    if _is_light_xterm_bg(int(last)):
                        return 'latte'
        return 'aurora'
    return norm if norm in PALETTES else 'aurora'


def resolve_palette(name='aurora'):
    return PALETTES[resolve_palette_name(name)]


def resolve_prefs_path():
    env_path = os.environ.get('AURORA_PREFS_PATH', '').strip()
    if env_path:
        return Path(env_path).expanduser()
    home = Path.home()
    primary = home / '.claude' / 'plugins' / 'local' / 'aurora-statusline' / 'prefs.json'
    if primary.is_file():
        return primary
    xdg = home / '.config' / 'aurora-statusline' / 'prefs.json'
    if xdg.is_file():
        return xdg
    return primary if (home / '.claude').is_dir() else xdg


def _apply_prefs_dict(base, raw):
    if not isinstance(raw, dict):
        return base
    preset_name = raw.get('preset')
    if isinstance(preset_name, str) and preset_name in _PRESETS:
        base.update(_PRESETS[preset_name])
    if raw.get('bar') in _BAR_ORDER:
        base['bar'] = raw['bar']
    if raw.get('barMode') in _BAR_MODE_SET:
        base['barMode'] = raw['barMode']
    if raw.get('badge') in _BADGE_SET:
        base['badge'] = raw['badge']
    if raw.get('badgePos') in ('mid', 'left', 'right', 'footer'):
        base['badgePos'] = raw['badgePos']
    if raw.get('tpsMeter') in _TPS_SET:
        base['tpsMeter'] = raw['tpsMeter']
    if isinstance(raw.get('pixel'), bool):
        base['pixel'] = raw['pixel']
    raw_palette = normalize_palette_name(raw.get('palette'))
    if raw_palette in _PALETTE_SET:
        base['palette'] = raw_palette
    if isinstance(raw.get('lowRed'), bool):
        base['lowRed'] = raw['lowRed']
    if isinstance(raw.get('cycle'), bool):
        base['cycle'] = raw['cycle']
    if isinstance(raw.get('doppler'), bool):
        base['doppler'] = raw['doppler']
    if isinstance(raw.get('phaseShift'), bool):
        base['phaseShift'] = raw['phaseShift']
    return base


def _extract_project_cwd(state):
    state = as_dict(state)
    thread = as_dict(state.get('thread'))
    for container in (state, thread):
        cwd = container.get('cwd')
        if isinstance(cwd, str) and cwd.strip():
            return cwd.strip()
        ws = container.get('workspace')
        if isinstance(ws, str) and ws.strip():
            return ws.strip()
        if isinstance(ws, dict):
            for key in ('current_dir', 'project_dir', 'cwd', 'path'):
                val = ws.get(key)
                if isinstance(val, str) and val.strip():
                    return val.strip()
    try:
        return os.getcwd()
    except OSError:
        return None


def _load_project_override(cwd):
    if not cwd:
        return None
    try:
        cfg_path = Path(cwd) / '.aurora.json'
        if not cfg_path.is_file():
            return None
        raw = json.loads(cfg_path.read_text(encoding='utf-8-sig'))
        if not isinstance(raw, dict):
            return None
        return {k: v for k, v in raw.items() if k in _PROJECT_WHITELIST}
    except Exception:
        return None


def _load_global_prefs():
    prefs_path = resolve_prefs_path()
    try:
        st = prefs_path.stat()
        mtime = st.st_mtime_ns
        if (
            _PREFS_CACHE['path'] == prefs_path
            and _PREFS_CACHE['mtime'] == mtime
            and _PREFS_CACHE['data'] is not None
        ):
            return dict(_PREFS_CACHE['data'])
        raw = json.loads(prefs_path.read_text(encoding='utf-8-sig'))
        prefs = _apply_prefs_dict(dict(_DEFAULT_PREFS), raw)
        _PREFS_CACHE['path'] = prefs_path
        _PREFS_CACHE['mtime'] = mtime
        _PREFS_CACHE['data'] = dict(prefs)
        return prefs
    except Exception:
        return dict(_DEFAULT_PREFS)


def load_science_prefs(cwd=None):
    prefs = _load_global_prefs()
    override = _load_project_override(cwd)
    if override:
        prefs = _apply_prefs_dict(prefs, override)
    return prefs


def save_science_prefs(prefs, path=None):
    target = Path(path) if path is not None else resolve_prefs_path()
    tmp = target.with_name(f'{target.name}.{os.getpid()}.{time.monotonic_ns()}.tmp')
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_text(json.dumps(prefs, ensure_ascii=False, indent=2), encoding='utf-8')
        last_err = None
        for attempt in range(3):
            try:
                os.replace(tmp, target)
                last_err = None
                break
            except OSError as exc:
                last_err = exc
                if attempt < 2:
                    time.sleep(0.02)
        if last_err is not None:
            raise last_err
        _PREFS_CACHE['path'] = target
        _PREFS_CACHE['mtime'] = target.stat().st_mtime_ns
        _PREFS_CACHE['data'] = dict(prefs)
        return True
    except OSError:
        return False
    finally:
        try:
            if tmp.exists():
                tmp.unlink()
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
        next_bar = _BAR_ORDER[(idx + 1) % len(_BAR_ORDER)]
        updated = dict(prefs)
        updated['bar'] = next_bar
        global_prefs = _load_global_prefs()
        global_prefs['bar'] = next_bar
        save_science_prefs(global_prefs)
        return updated
    if pct <= _CYCLE_RESET_PCT:
        _CYCLE_STATE[key] = True
    return prefs


def scale_hex(hex_color, factor):
    r, g, b = bytes.fromhex(hex_color[1:])
    return f'#{min(255, max(0, round(r * factor))):02x}{min(255, max(0, round(g * factor))):02x}{min(255, max(0, round(b * factor))):02x}'


def badge_color(style, pal=None):
    p = pal or PALETTES['aurora']
    return {
        'planet': p['effort'],
        'prism': p['effort'],
        'cradle': p['yellow'],
        'pendulum': p['yellow'],
        'radar': p['green'],
        'helix': p['green'],
        'benzene': p['orange'],
        'magnet': p['orange'],
        'isotope': p['coral'],
        'pulsar': p['coral'],
        'crystal': p['blue'],
    }.get(style, p['teal'])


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


def build_tps_meter_node(style, active, tps_val, phase, active_color, pixel=False, pal=None):
    if style == 'off':
        return None
    p = pal or PALETTES['aurora']
    idle_col = p['ecg_idle']
    speed = 0.35 + min(1.45, ((tps_val or 20) / 120.0) * 1.45) if active else 0.0
    f16 = int(phase * (4.0 + speed * 4.5)) % 16
    if style == 'ecg':
        if not active:
            return text(px_chr(0xE950, pixel) * 4, idle_col)
        s = ''.join(px_chr(0xE940 + ((i * 4 + f16) % 16), pixel) for i in range(4))
        return text(s, active_color)
    if style == 'fft':
        if not active:
            return text(px_chr(0xEA10, pixel) * 4, idle_col)
        norm = min(1.0, max(0.15, (tps_val or 20) / 90.0))
        s = ''.join(
            px_chr(0xEA10 + min(15, max(1, round((0.18 + 0.82 * norm * (0.5 + 0.5 * math.sin(phase * 5.2 + i * 1.45))) * 15))), pixel)
            for i in range(4)
        )
        return text(s, active_color)
    if style == 'gyro':
        return text(px_chr(0xEA00 + (f16 if active else 0), pixel), active_color if active else idle_col)
    if style == 'osc':
        if not active:
            return text(px_chr(0xE950, pixel) * 4, idle_col)
        s = ''.join(px_chr(0xEC50 + ((i * 4 + f16) % 16), pixel) for i in range(4))
        return text(s, active_color)
    if style == 'gauge':
        lvl = min(15, max(1, round((min(120, tps_val or 20) / 120.0) * 15))) if active else 0
        return text(px_chr(0xEC60 + lvl, pixel) + px_chr(0xEC70 + lvl, pixel), active_color if active else idle_col)
    if style == 'binary':
        f2 = (f16 + 7) % 16
        return text(px_chr(0xEC80 + (f16 if active else 0), pixel) + px_chr(0xEC80 + (f2 if active else 0), pixel), active_color if active else idle_col)
    cf = f16 if active else 0
    return text(px_chr(0xEA50 + cf, pixel) + px_chr(0xEA60 + cf, pixel), active_color if active else idle_col)


def tps_color(value, pal=None):
    p = pal or PALETTES['aurora']
    if value >= 45:
        return p['teal']
    if value >= 15:
        return p['gold']
    return p['coral']


def mix(a, b, t):
    t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
    return '#' + ''.join(f'{round(x + (y - x) * t):02x}'
                         for x, y in zip(bytes.fromhex(a[1:]), bytes.fromhex(b[1:])))


def text(value, color, bold=False):
    props = {'color': color}
    if bold:
        props['weight'] = 'bold'
    return {'type': 'text', 'props': props, 'children': [value]}


def doppler_stops(pct, pal=None):
    p = pal or PALETTES['aurora']
    if pct < 35:
        return ('#78a5ff', '#94e2ff', '#a08cff', p['blue'])
    if pct < 65:
        return (p['teal'], p['green'], '#f9e29b', p['teal'])
    if pct < 80:
        return (p['gold'], p['orange'], '#f59b82', p['gold'])
    return p['danger_stops']


def bar(pct, length, phase, style='pcb', low_red=True, doppler=False, phase_shift=False, pixel=False, pal=None, bar_mode='drain'):
    p = pal or PALETTES['aurora']
    clamped = min(100, max(0, pct or 0))
    eff = ('warp' if clamped < 40 else ('eye' if clamped < 75 else 'chirp')) if phase_shift else style
    ratio = clamped if bar_mode == 'used' else (100 - clamped)
    filled = round(length * ratio / 100)
    if ratio > 0 and filled == 0:
        filled = 1
    if ratio < 100 and filled == length and length > 1:
        filled = length - 1
    filled = min(length, max(0, filled))

    is_crit = bool(low_red) and clamped >= 80
    stops = doppler_stops(clamped, p) if doppler else (p['danger_stops'] if is_crit else (p['ecg_stops'] if eff == 'ecg' else p['stops']))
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
            color = mix(color, p['bar_tip'], wave * 0.50)
        if is_crit:
            color = scale_hex(color, breath)
        if is_tip:
            color = mix(color, p['bar_tip'], 0.78 if eff in ('vernier', 'feynman') else pulse)
        yield text(px_chr(pick_cp(i, True, is_tip), pixel), color)

    if length > filled:
        empty_chars = ''.join(px_chr(pick_cp(i, False, False), pixel) for i in range(filled, length))
        yield text(empty_chars, p['bar_empty'])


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


def model_nodes(shown_name, pal=None):
    p = pal or PALETTES['aurora']
    match = MODEL_SUFFIX.search(shown_name)
    if match and match.start() > 0:
        return [
            text(shown_name[:match.start()], p['model'], True),
            text(shown_name[match.start():], p['model_muted']),
        ]
    return [text(shown_name, p['model'], True)]


def _extract_columns(state):
    state = as_dict(state)
    for key in ('columns', 'width', 'terminal_width'):
        val = as_int(state.get(key))
        if val is not None and val > 0:
            return max(20, min(1000, val))
    for sub in ('viewport', 'terminal'):
        box = as_dict(state.get(sub))
        for key in ('columns', 'width'):
            val = as_int(box.get(key))
            if val is not None and val > 0:
                return max(20, min(1000, val))
    return None


def _row_text_width(items, gap=1):
    if not items:
        return 0
    total = 0
    for item in items:
        t = item.get('type')
        if t == 'text':
            for ch in item.get('children') or []:
                if isinstance(ch, str):
                    total += width(ch)
                elif isinstance(ch, dict):
                    total += _row_text_width([ch], gap=0)
        elif t == 'row':
            g = as_int(as_dict(item.get('props')).get('gap'), 1) or 0
            total += _row_text_width(item.get('children') or [], gap=g)
    if len(items) > 1:
        total += gap * (len(items) - 1)
    return total


def _cache_hit_color(cached, inputs, cache_age, pal):
    if cache_age is not None:
        if cache_age >= CACHE_TTL_SEC:
            return pal['dim']
        if cache_age >= CACHE_COOLING_SEC:
            return pal['gold']
    if cached is not None and cached >= 0 and inputs and cached * 2 >= inputs:
        return pal['green']
    return pal['sub']


def _build_head(name, effort, source, badge_glyph, b_col, eff_badge_pos, pal, max_model=32, max_source=24, show_source_flag=True, show_effort=True, show_badge=True):
    shown_model = fit(name, max_model)
    head = model_nodes(shown_model, pal)
    use_badge = bool(show_badge and badge_glyph)
    if use_badge and eff_badge_pos == 'left':
        head = [text(badge_glyph, b_col), text(' ', pal['dim'])] + head
    if show_effort and effort:
        head += [text(' ', pal['dim']), text(effort, pal['effort'], True)]
    show_source = bool(show_source_flag and source and source.casefold() != name.casefold())
    if show_source:
        shown = fit(source, max_source)
        base, _, tag = shown.partition(' [')
        if use_badge and eff_badge_pos == 'mid':
            head += [text(' ', pal['dim']), text(badge_glyph, b_col), text(' ', pal['dim']), text(base, pal['sub'])]
        else:
            head += [text(' • ', pal['rule']), text(base, pal['sub'])]
        if tag:
            head.append(text(' [' + tag, pal['tag']))
    elif use_badge and eff_badge_pos == 'mid':
        head += [text(' ', pal['dim']), text(badge_glyph, b_col)]
    return head


def _build_right1(tokens, badge_glyph, b_col, eff_badge_pos, pal, mode='full', show_badge=True):
    if mode == 'none':
        return []
    if mode == 'bare':
        items = [text(tokens, pal['blue'], True)]
    elif mode == 'tok':
        items = [text(tokens, pal['blue'], True), text('tok', pal['dim'])]
    else:
        items = [text(tokens, pal['blue'], True), text('tokens', pal['dim'])]
    if show_badge and badge_glyph and eff_badge_pos == 'right' and mode == 'full':
        items = [text(badge_glyph, b_col), text('·', pal['rule'])] + items
    return items


def _build_right2(last_text, avg_text, display_last, meter_node, pal, mode='full-meter'):
    if mode == 'none':
        return None, 0
    use_meter = meter_node if mode == 'full-meter' else None
    if last_text is not None:
        if mode == 'no-avg':
            node = row(text(last_text, tps_color(display_last, pal), True), text('tps', pal['dim']), justify='end')
            return node, _row_text_width([node], gap=0)
        last_group = [text(last_text, tps_color(display_last, pal), True), text('tps', pal['dim'])]
        if use_meter is not None:
            last_group = [use_meter] + last_group
        node = row(
            row(*last_group),
            row(text('avg', pal['dim']), text(avg_text, pal['yellow'])),
            gap=2,
            justify='end',
        )
        return node, _row_text_width([node], gap=0)
    r2_items = [use_meter, text('ready', pal['dim'])] if use_meter is not None else [text('ready', pal['dim'])]
    node = row(*r2_items, justify='end')
    return node, _row_text_width([node], gap=0)


def render(state):
    state = as_dict(state)
    thread = as_dict(state.get('thread'))
    tid = as_str(thread.get('id'))
    raw_model = thread.get('model')
    model = as_dict(raw_model) if isinstance(raw_model, dict) else ({'display_name': raw_model} if isinstance(raw_model, str) else {})
    raw_name = label(as_str(model.get('display_name')) or as_str(model.get('id')) or 'Codex')
    name, embedded_source = split_model(raw_name)
    source = embedded_source or label(as_str(model.get('provider')))
    if source == 'custom':
        source = label(switch_label(tid) or source)
    effort = fit(label(as_str(model.get('reasoning_level'))), 10)

    usage = as_dict(thread.get('usage'))
    ctx = as_dict(usage.get('context'))
    total = as_dict(usage.get('total'))
    window = as_int(ctx.get('context_window_size'))
    used = as_int(ctx.get('used_tokens'))
    config = as_dict(state.get('config'))
    profile = as_str(config.get('profile')) or None
    if not window:
        window = initial_window(as_str(model.get('id')) or name, profile)
    pct = as_float(ctx.get('used_percentage'))

    native_inputs = as_int(total.get('total_input_tokens'), 0)
    native_outputs = as_int(total.get('output_tokens'), 0)
    native_cached = as_int(total.get('cache_read_input_tokens'))
    has_native_total = any(total.get(k) is not None for k in ('total_input_tokens', 'output_tokens', 'cache_read_input_tokens'))

    agent = as_dict(thread.get('agent'))
    agent_state = agent.get('state')

    display_last, display_avg, streaming_est = None, None, 0
    rates = None
    if UUID.fullmatch(tid):
        rates = speeds(tid)
        native_out_arg = native_outputs if (has_native_total or not used) else None
        display_last, display_avg, streaming_est = rates.snapshot(
            tid, agent_state, native_out_arg
        )

    # Prefer fresher rollout token_usage_record totals if Codex native snapshot lags during tool calls.
    inputs, outputs, cached = native_inputs, native_outputs, native_cached
    use_rollout_totals = (
        rates is not None
        and rates.rollout_thread_usage is not None
        and (not has_native_total or (rates.rollout_thread_usage[1] or 0) > native_outputs)
    )
    if use_rollout_totals:
        r_in, r_out, r_cached = rates.rollout_thread_usage
        inputs = r_in if r_in is not None else 0
        outputs = r_out if r_out is not None else 0
        cached = r_cached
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

    cwd = _extract_project_cwd(state)
    prefs = maybe_cycle_bar(load_science_prefs(cwd), tid, pct)
    pal = resolve_palette(prefs.get('palette', 'aurora'))
    now_phase = time.monotonic()
    is_busy = bool(streaming_est > 0 or (isinstance(agent_state, str) and agent_state.lower() in ('running', 'working', 'streaming', 'thinking')))

    is_pixel = bool(prefs.get('pixel', False))
    badge_glyph = build_badge_glyph(prefs['badge'], now_phase, is_pixel)
    b_col = badge_color(prefs['badge'], pal) if is_busy else mix(badge_color(prefs['badge'], pal), pal['dim'], 0.30)
    eff_badge_pos = 'mid' if prefs['badgePos'] == 'footer' else prefs['badgePos']

    hit = (
        f'{max(0, min(100, round(cached * 100 / inputs)))}%'
        if inputs and inputs > 0 and cached is not None and cached >= 0
        else ''
    )
    last_resp_ts = (
        rates.last_response_at if (rates is not None and rates.last_response_at is not None)
        else as_float(usage.get('last_response_at')) or as_float(state.get('last_response_at'))
    )
    cache_age = max(0.0, time.time() - last_resp_ts) if last_resp_ts is not None else None
    cache_col = _cache_hit_color(cached, inputs, cache_age, pal)

    last_text = fmt_tps(display_last)
    avg_text = fmt_tps(display_avg) or '--'
    meter_color = tps_color(display_last, pal) if last_text is not None else pal['teal']
    meter_node = build_tps_meter_node(prefs['tpsMeter'], is_busy, display_last or 0, now_phase, meter_color, is_pixel, pal)

    capacity = fmt_tokens(window)
    bar_mode = prefs.get('barMode', 'drain')
    cols = _extract_columns(state)

    if cols is None:
        # Default desktop layout when terminal width is unknown (shared stdio server).
        right1_items = _build_right1(tokens, badge_glyph, b_col, eff_badge_pos, pal, mode='full', show_badge=True)
        right1 = row(*right1_items, justify='end')
        right2, _ = _build_right2(last_text, avg_text, display_last, meter_node, pal, mode='full-meter')
        head = _build_head(name, effort, source, badge_glyph, b_col, eff_badge_pos, pal)

        fixed = width(capacity) + width(' Context  ') + width(percent) + (width(' · cache ' + hit) if hit else 0)
        natural = size(head) - fixed
        length = min(14 if UUID.fullmatch(tid) else 34, natural if natural >= 8 else 14)
        left1 = clamp(*head)
        meter = [
            text(capacity, pal['teal'], True),
            clamp(text('Context', pal['dim'])),
            clamp(*bar(pct or 0, length, now_phase, prefs['bar'], prefs['lowRed'], prefs.get('doppler', False), prefs.get('phaseShift', False), is_pixel, pal, bar_mode)),
            text(percent, pal['coral'] if (pct or 0) >= 80 else pal['orange'], True),
        ]
        if hit:
            meter.extend([text('·', pal['rule']), text('cache', pal['dim']), text(hit, cache_col)])
        right_pad = {'type': 'text', 'props': {'preserveWhitespace': True}, 'children': [' ']}
        right_block = row(column(right1, right2), right_pad, gap=1)
        return row(column(left1, row(*meter)), right_block, gap=2, justify='between')

    # Narrow-screen adaptive multi-stage layout guaranteed to fit within `cols`.
    # Account for joint two-column width: max(left1, left2) + outer_gap + max(r1, r2) + pad_w <= cols.
    outer_gap = 1 if cols < 40 else 2
    use_right_pad = cols >= 36
    pad_w = 2 if use_right_pad else 0
    row_w = max(16, cols - pad_w)

    l1_plans = [
        ('full', True, True, True, 32, 24),
        ('full', True, True, True, 24, 14),
        ('full', False, True, True, 28, 0),
        ('full', False, True, False, 28, 0),
        ('tok',  False, True, False, 24, 0),
        ('bare', False, True, False, 20, 0),
        ('bare', False, False, False, 18, 0),
        ('none', False, False, False, 18, 0),
    ]

    def _select_line1(min_r_w):
        for r1_mode, inc_src, inc_eff, inc_badge, max_m, max_s in l1_plans:
            r1_items = _build_right1(tokens, badge_glyph, b_col, eff_badge_pos, pal, mode=r1_mode, show_badge=inc_badge)
            r1_w = _row_text_width(r1_items, gap=1) if r1_items else 0
            joint_r = max(r1_w, min_r_w)
            avail_l1 = row_w - (outer_gap + joint_r if joint_r > 0 else 0)
            if avail_l1 < 4:
                continue
            if inc_src and source and source.casefold() != name.casefold():
                base_head = _build_head(
                    name, effort, '', badge_glyph, b_col, eff_badge_pos, pal,
                    max_model=max_m, show_source_flag=False, show_effort=inc_eff,
                    show_badge=(inc_badge and eff_badge_pos != 'mid'),
                )
                sep_w = (width(badge_glyph) + 2) if (inc_badge and badge_glyph and eff_badge_pos == 'mid') else 3
                rem_src = min(max_s, avail_l1 - size(base_head) - sep_w)
                if rem_src >= 6:
                    cand_head = _build_head(
                        name, effort, source, badge_glyph, b_col, eff_badge_pos, pal,
                        max_model=max_m, max_source=rem_src, show_source_flag=True,
                        show_effort=inc_eff, show_badge=inc_badge,
                    )
                    if size(cand_head) <= avail_l1:
                        return cand_head, r1_items, r1_w
                continue
            eff_w = (1 + width(effort)) if (inc_eff and effort) else 0
            badge_w = (width(badge_glyph) + 1) if (inc_badge and badge_glyph and eff_badge_pos in ('left', 'mid')) else 0
            m_budget = min(max_m, avail_l1 - eff_w - badge_w)
            if m_budget < 4:
                continue
            cand_head = _build_head(
                name, effort, '', badge_glyph, b_col, eff_badge_pos, pal,
                max_model=m_budget, show_source_flag=False, show_effort=inc_eff,
                show_badge=inc_badge,
            )
            if size(cand_head) <= avail_l1:
                return cand_head, r1_items, r1_w
        return None, [], 0

    # Jointly plan Line 1 and Line 2 so neither column exceeds the shared budget.
    has_hit = bool(hit)
    min_bar_full = 6 if cols < 80 else 8
    l2_stages = [
        (True,  True,  has_hit, True,  min_bar_full, 'full-meter'),
        (False, True,  has_hit, True,  5,            'full-meter'),
        (False, True,  has_hit, True,  5,            'full'),
        (False, True,  False,   True,  5,            'full'),
        (False, False, False,   True,  4,            'full'),
        (False, False, False,   True,  4,            'no-avg'),
        (False, False, False,   False, 0,            'no-avg'),
        (False, False, False,   False, 0,            'none'),
    ]

    cap_w = width(capacity)
    ctx_word_w = width('Context')
    pct_w = width(percent)
    # In row(*meter) with gap=1:
    # cap [1] Context [1] bar [1] pct [1] · [1] cache [1] hit
    def _l2_fixed_w(show_ctx, show_cap, show_cache, has_bar):
        elems = []
        if show_cap:
            elems.append(cap_w)
            if show_ctx:
                elems.append(ctx_word_w)
        if has_bar:
            elems.append(0)  # placeholder for bar slot so gap count is exact
        elems.append(pct_w)
        if show_cache:
            elems.extend([1, width('cache'), width(hit)])
        return sum(elems) + max(0, len(elems) - 1)

    chosen_head = None
    chosen_r1_items = []
    chosen_stage = l2_stages[-1]
    chosen_r2 = text('', pal['dim'])
    chosen_r2_w = 0
    bar_len = 0

    for stage in l2_stages:
        show_ctx, show_cap, show_cache, has_bar, min_b, r2_mode = stage
        r2_node, r2_w = _build_right2(last_text, avg_text, display_last, meter_node, pal, mode=r2_mode)
        cand_head, cand_r1_items, cand_r1_w = _select_line1(r2_w)
        if cand_head is None:
            continue
        joint_r = max(cand_r1_w, r2_w)
        avail_left = row_w - (outer_gap + joint_r if joint_r > 0 else 0)
        fx = _l2_fixed_w(show_ctx, show_cap, show_cache, has_bar)
        room = avail_left - fx
        if (has_bar and room >= min_b) or (not has_bar and room >= 0):
            chosen_head = cand_head
            chosen_r1_items = cand_r1_items
            chosen_stage = stage
            chosen_r2 = r2_node if r2_node is not None else text('', pal['dim'])
            chosen_r2_w = r2_w
            if has_bar:
                left1_w = size(chosen_head)
                max_b = min(14 if UUID.fullmatch(tid) else 34, room)
                nat = left1_w - fx
                if min_b <= nat <= max_b:
                    bar_len = nat
                elif nat > max_b:
                    bar_len = max_b
                else:
                    bar_len = max(min_b, min(14, max_b))
            break

    if chosen_head is None:
        chosen_r1_items = []
        chosen_r2 = text('', pal['dim'])
        chosen_r2_w = 0
        chosen_stage = l2_stages[-1]
        bar_len = 0
        chosen_head = model_nodes(fit(name, max(1, row_w)), pal)

    left1 = clamp(*chosen_head)
    right1 = row(*chosen_r1_items, justify='end') if chosen_r1_items else text('', pal['dim'])

    show_ctx, show_cap, show_cache, has_bar, _, _ = chosen_stage
    meter = []
    if show_cap:
        meter.append(text(capacity, pal['teal'], True))
        if show_ctx:
            meter.append(clamp(text('Context', pal['dim'])))
    if has_bar and bar_len > 0:
        meter.append(clamp(*bar(pct or 0, bar_len, now_phase, prefs['bar'], prefs['lowRed'], prefs.get('doppler', False), prefs.get('phaseShift', False), is_pixel, pal, bar_mode)))
    meter.append(text(percent, pal['coral'] if (pct or 0) >= 80 else pal['orange'], True))
    if show_cache and hit:
        meter.extend([text('·', pal['rule']), text('cache', pal['dim']), text(hit, cache_col)])

    if not chosen_r1_items and chosen_r2_w == 0:
        return column(left1, row(*meter))
    if use_right_pad:
        right_pad = {'type': 'text', 'props': {'preserveWhitespace': True}, 'children': [' ']}
        right_block = row(column(right1, chosen_r2), right_pad, gap=1)
    else:
        right_block = column(right1, chosen_r2)
    return row(column(left1, row(*meter)), right_block, gap=outer_gap, justify='between')


class MethodNotFoundError(Exception):
    pass


class InvalidParamsError(Exception):
    pass


def respond(method, params):
    params = as_dict(params)
    if method == 'initialize':
        return {'protocolVersion': '2025-06-18', 'capabilities': {'tools': {}, 'resources': {}},
                'serverInfo': {'name': 'aurora', 'version': '1.0.0'}}
    if method == 'ping':
        return {}
    if method == 'tools/list':
        return {'tools': [TOOL]}
    if method == 'tools/call':
        if params.get('name') != TOOL['name']:
            raise InvalidParamsError('Unknown tool')
        return {'content': [{'type': 'text', 'text': URI}]}
    if method == 'resources/list':
        return {'resources': [RESOURCE]}
    if method == 'resources/templates/list':
        return {'resourceTemplates': []}
    if method == 'resources/read':
        if params.get('uri') != URI:
            raise InvalidParamsError('Unknown resource URI')
        meta = as_dict(params.get('_meta'))
        state = as_dict(meta.get('com.openai/codex-statusline-state'))
        tree = json.dumps(render(state), ensure_ascii=False, separators=(',', ':'))
        return {'contents': [{'uri': URI, 'mimeType': 'application/json', 'text': tree}]}
    raise MethodNotFoundError(method)


def main():
    _configure_stdio()
    for raw_line in sys.stdin.buffer:
        if raw_line.startswith(b'\xef\xbb\xbf'):
            raw_line = raw_line[3:]
        if not raw_line.strip():
            continue
        reply = {'jsonrpc': '2.0', 'id': None}
        try:
            request = json.loads(raw_line.decode('utf-8', errors='replace'))
            if not isinstance(request, dict) or not isinstance(request.get('method'), str):
                reply['error'] = {'code': -32600, 'message': 'Invalid request'}
            elif 'id' not in request:
                continue
            else:
                reply['id'] = request['id']
                reply['result'] = respond(request['method'], request.get('params'))
        except json.JSONDecodeError:
            reply['error'] = {'code': -32700, 'message': 'Parse error'}
        except MethodNotFoundError:
            reply['error'] = {'code': -32601, 'message': 'Method not found'}
        except InvalidParamsError:
            reply['error'] = {'code': -32602, 'message': 'Invalid parameters'}
        except Exception as exc:
            reply['error'] = {'code': -32603, 'message': f'Internal error: {type(exc).__name__}'}
        try:
            print(json.dumps(reply, ensure_ascii=False, separators=(',', ':')), flush=True)
        except Exception:
            try:
                print(json.dumps(reply, ensure_ascii=True, separators=(',', ':')), flush=True)
            except Exception:
                pass


if __name__ == '__main__':
    main()
