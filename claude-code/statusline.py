#!/usr/bin/env python3
from datetime import datetime
import json
import math
import os
import sys
import time
import unicodedata
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


MIN_BAR_WIDTH = 8
SHORT_MODEL_BAR = 14
SEP_TEXT = " • "
CACHE_VERSION = 4
CACHE_MAX_ENTRIES = 30
TAIL_STEPS_LIMIT = 48
MERGED_TAIL_LIMIT = 64
HEAD_SAMPLE_BYTES = 128
RESET = "\033[0m"
BAR_FILLED = "━"
BAR_EMPTY = "─"
DEBUG_PATH = Path.home() / ".claude" / "statusline-debug.json"
CACHE_PATH = Path.home() / ".claude" / "statusline-token-cache.json"


def detect_terminal_width():
    env_cols = os.environ.get("COLUMNS")
    if env_cols:
        try:
            val = int(env_cols)
            if val > 0:
                return val
        except Exception:
            pass

    if sys.platform == "win32":
        try:
            import ctypes
            from ctypes import wintypes
            kernel32 = ctypes.windll.kernel32
            CreateFileW = kernel32.CreateFileW
            CreateFileW.argtypes = [
                wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD,
                ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE,
            ]
            CreateFileW.restype = wintypes.HANDLE

            class COORD(ctypes.Structure):
                _fields_ = [("X", ctypes.c_short), ("Y", ctypes.c_short)]

            class SMALL_RECT(ctypes.Structure):
                _fields_ = [
                    ("Left", ctypes.c_short), ("Top", ctypes.c_short),
                    ("Right", ctypes.c_short), ("Bottom", ctypes.c_short),
                ]

            class CSBI(ctypes.Structure):
                _fields_ = [
                    ("dwSize", COORD), ("dwCursorPosition", COORD),
                    ("wAttributes", wintypes.WORD), ("srWindow", SMALL_RECT),
                    ("dwMaximumWindowSize", COORD),
                ]

            GetCSBI = kernel32.GetConsoleScreenBufferInfo
            GetCSBI.argtypes = [wintypes.HANDLE, ctypes.POINTER(CSBI)]
            GetCSBI.restype = wintypes.BOOL

            CloseHandle = kernel32.CloseHandle
            CloseHandle.argtypes = [wintypes.HANDLE]
            CloseHandle.restype = wintypes.BOOL

            invalid = ctypes.c_void_p(-1).value
            handle = CreateFileW("CONOUT$", 0x80000000 | 0x40000000, 3, None, 3, 0, None)
            if handle and handle != invalid:
                try:
                    csbi = CSBI()
                    if GetCSBI(handle, ctypes.byref(csbi)):
                        cols = csbi.srWindow.Right - csbi.srWindow.Left + 1
                        if cols > 0:
                            return cols
                finally:
                    CloseHandle(handle)
        except Exception:
            pass

    for fd in (1, 2, 0):
        try:
            cols = os.get_terminal_size(fd).columns
            if cols > 0:
                return cols
        except Exception:
            continue
    return None


def fg(rgb):
    r, g, b = rgb
    return f"\033[38;2;{r};{g};{b}m"


def lerp_rgb(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return (
        round(c1[0] + (c2[0] - c1[0]) * t),
        round(c1[1] + (c2[1] - c1[1]) * t),
        round(c1[2] + (c2[2] - c1[2]) * t),
    )


# 7-color pastel palette (coral, green, amber/yellow, blue, pink/magenta, teal, white/gray)
PALETTE = {
    "model": (226, 232, 250),       # soft white
    "model_sub": (166, 173, 200),   # light gray
    "effort": (243, 166, 214),      # pink / magenta
    "teal": (148, 226, 213),        # teal
    "blue": (137, 180, 250),        # blue
    "green": (166, 227, 161),       # green
    "orange": (250, 179, 135),      # yellow-orange
    "yellow": (249, 226, 175),      # pale yellow
    "coral": (243, 139, 168),       # red / coral
    "dim": (134, 140, 162),         # muted gray
    "rule": (69, 71, 90),           # dark hairline
    "bar_stops": (
        (148, 226, 213),            # teal
        (137, 180, 250),            # blue
        (216, 166, 247),            # magenta / lavender
        (243, 139, 168),            # coral
    ),
    "bar_empty": (54, 58, 74),
}

TEXT = fg(PALETTE["model"])
EFFORT_FG = fg(PALETTE["effort"])
DIM = fg(PALETTE["dim"])


def pick(*values):
    for value in values:
        if value is not None and value != "":
            return value
    return None


def short_model(data):
    model = data.get("model")
    if isinstance(model, dict):
        display = pick(model.get("display_name"), model.get("id"), "unknown")
    else:
        display = pick(model, "unknown")
    display = str(display).strip()
    display = display.replace("Claude ", "")
    display = display.replace(" (1M context)", "")
    display = display.replace("claude-", "")
    return " ".join(display.split())


def split_model(model):
    for marker in (" · ", "-·-", " • "):
        if marker in model:
            head, tail = model.split(marker, 1)
            head = head.strip()
            tail = tail.strip()
            if head:
                return head, tail or None
    return model, None


def effort_level(data):
    effort = data.get("effort")
    if isinstance(effort, dict):
        level = pick(effort.get("level"), data.get("effortLevel"))
    else:
        level = pick(data.get("effortLevel"), effort)
    if not level:
        return "medium"
    return str(level)


def fmt_tokens(tokens):
    if tokens is None:
        return "--"
    try:
        value = float(tokens)
    except Exception:
        return "--"
    if value >= 1_000_000:
        scaled = value / 1_000_000
        if scaled.is_integer():
            return f"{int(scaled)}M"
        return f"{scaled:.2f}M"
    if value >= 1_000:
        scaled = value / 1_000
        if scaled.is_integer():
            return f"{int(scaled)}K"
        return f"{scaled:.1f}K"
    return str(int(value))


def to_float(value):
    try:
        return float(value)
    except Exception:
        return None


def first_number(obj, keys):
    if isinstance(obj, dict):
        for key, value in obj.items():
            if key in keys:
                number = to_float(value)
                if number is not None:
                    return number
            nested = first_number(value, keys)
            if nested is not None:
                return nested
    elif isinstance(obj, list):
        for item in obj:
            nested = first_number(item, keys)
            if nested is not None:
                return nested
    return None


def context_stats(data):
    context = data.get("context_window") or {}

    used = first_number(context, {
        "total_tokens", "used_tokens", "current_tokens", "totalTokens", "usedTokens", "currentTokens",
        "token_count", "tokenCount", "total_token_count", "totalTokenCount", "used", "context_tokens",
    })

    total_input = first_number(context, {"total_input_tokens", "totalInputTokens"})
    total_output = first_number(context, {"total_output_tokens", "totalOutputTokens"})
    if used is None and (total_input is not None or total_output is not None):
        used = (total_input or 0) + (total_output or 0)

    if used is None:
        input_tokens = first_number(context, {"input_tokens", "inputTokens", "prompt_tokens", "promptTokens"})
        output_tokens = first_number(context, {"output_tokens", "outputTokens", "completion_tokens", "completionTokens"})
        cache_tokens = first_number(context, {"cache_creation_input_tokens", "cacheCreationInputTokens", "cache_read_input_tokens", "cacheReadInputTokens"})
        if input_tokens is not None or output_tokens is not None or cache_tokens is not None:
            used = (input_tokens or 0) + (output_tokens or 0) + (cache_tokens or 0)

    maximum = first_number(context, {
        "max_tokens", "context_window_size", "limit_tokens", "maxTokens", "contextWindowSize",
        "limitTokens", "maximum", "max", "max_context_tokens", "maxContextTokens",
    })

    percent = first_number(context, {
        "used_percentage", "usage_percentage", "percent_used", "usagePercent", "percentUsed", "percentage", "context_percentage",
    })

    if used is None and percent is not None and maximum is not None:
        used = percent / 100 * maximum

    if percent is None and used is not None and maximum:
        percent = used / maximum * 100

    return used, maximum, percent


def usage_total(usage):
    if not isinstance(usage, dict):
        return 0
    total = 0
    for key in (
        "input_tokens",
        "output_tokens",
        "cache_creation_input_tokens",
        "cache_read_input_tokens",
    ):
        value = usage.get(key)
        if isinstance(value, (int, float)):
            total += value
    return total


def parse_timestamp(value):
    if not value or not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except Exception:
        return None


def fmt_tps(value):
    if value is None:
        return "--"
    try:
        num = float(value)
    except Exception:
        return "--"
    if num <= 0:
        return "--"
    if num >= 10:
        return f"{num:.0f}"
    return f"{num:.1f}"


def _merge_intervals(intervals):
    valid = []
    for iv in intervals:
        if not isinstance(iv, (list, tuple)) or len(iv) < 2:
            continue
        s, e = iv[0], iv[1]
        if isinstance(s, (int, float)) and isinstance(e, (int, float)) and e > s:
            valid.append((float(s), float(e)))
    if not valid:
        return []
    valid.sort(key=lambda x: x[0])
    merged = [[round(valid[0][0], 3), round(valid[0][1], 3)]]
    for s, e in valid[1:]:
        s_r = round(s, 3)
        e_r = round(e, 3)
        if s_r <= merged[-1][1]:
            if e_r > merged[-1][1]:
                merged[-1][1] = e_r
        else:
            merged.append([s_r, e_r])
    return merged


def _intervals_duration(merged):
    return sum(e - s for s, e in merged if e > s)


def _compute_overlap_last_tps(steps):
    if not steps:
        return None
    latest = max(steps, key=lambda x: x[1])
    ws, we = latest[0], latest[1]
    wd = we - ws
    if wd <= 0:
        return None
    tok_in_window = 0.0
    for s, e, out_val in steps:
        dur = e - s
        if dur <= 0 or out_val <= 0:
            continue
        ov = min(e, we) - max(s, ws)
        if ov > 0:
            tok_in_window += out_val * (ov / dur)
    return (tok_in_window / wd) if tok_in_window > 0 else None


def _save_cache_atomic(cache):
    if len(cache) > CACHE_MAX_ENTRIES:
        keys = list(cache.keys())[-CACHE_MAX_ENTRIES:]
        cache = {k: cache[k] for k in keys}
    tmp_path = CACHE_PATH.with_name(f"{CACHE_PATH.name}.{os.getpid()}.tmp")
    payload = json.dumps(cache, ensure_ascii=False)
    try:
        tmp_path.write_text(payload, encoding="utf-8")
        for attempt in range(3):
            try:
                os.replace(tmp_path, CACHE_PATH)
                return
            except PermissionError:
                if attempt == 2:
                    raise
                time.sleep(0.01)
    except Exception:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass


def _default_agent_id_from_path(path):
    stem = path.stem
    if stem.startswith("agent-") and len(stem) > 6:
        return stem[6:]
    return stem


def _update_file_state(path, stat, cached_file, allow_sidechain):
    if (
        isinstance(cached_file, dict)
        and cached_file.get("mtime_ns") == stat.st_mtime_ns
        and cached_file.get("size") == stat.st_size
        and isinstance(cached_file.get("offset"), int)
    ):
        return cached_file

    use_incremental = (
        isinstance(cached_file, dict)
        and isinstance(cached_file.get("offset"), int)
        and 0 < cached_file["offset"] <= stat.st_size
        and isinstance(cached_file.get("head"), str)
    )

    try:
        with path.open("rb") as file:
            head_hex = file.read(HEAD_SAMPLE_BYTES).hex()
            if use_incremental and cached_file.get("head") == head_hex:
                offset = cached_file["offset"]
                tokens = int(cached_file.get("tokens", 0) or 0)
                agent_id = cached_file.get("agent_id")
                settled_out = float(cached_file.get("settled_out", 0.0) or 0.0)
                settled_intervals = list(cached_file.get("settled_intervals") or [])
                settled_tail_steps = list(cached_file.get("settled_tail_steps") or [])
                settled_last_start = cached_file.get("settled_last_start")
                settled_last_end = cached_file.get("settled_last_end")
                recent_starts = dict(cached_file.get("recent_starts") or {})
                recent_resps = {
                    k: {
                        "end": v.get("end"),
                        "out": float(v.get("out", 0.0) or 0.0),
                        "tot": int(v.get("tot", 0) or 0),
                    }
                    for k, v in (cached_file.get("recent_resps") or {}).items()
                    if isinstance(v, dict)
                }
                file.seek(offset)
            else:
                offset = 0
                tokens = 0
                agent_id = None
                settled_out = 0.0
                settled_intervals = []
                settled_tail_steps = []
                settled_last_start = None
                settled_last_end = None
                recent_starts = {}
                recent_resps = {}
                file.seek(0)

            while True:
                line_start = file.tell()
                raw_line = file.readline()
                if not raw_line:
                    break
                ends_newline = raw_line.endswith(b"\n")
                try:
                    item = json.loads(raw_line.decode("utf-8"))
                except Exception:
                    if not ends_newline:
                        # Incomplete trailing line currently being written; retry on next refresh.
                        offset = line_start
                        break
                    offset = file.tell()
                    continue

                offset = file.tell()
                if not isinstance(item, dict):
                    continue

                if allow_sidechain and not agent_id:
                    raw_aid = item.get("agentId")
                    if isinstance(raw_aid, str) and raw_aid:
                        agent_id = raw_aid

                item_type = item.get("type")
                if item_type == "api-request":
                    req_id = item.get("id")
                    start_ts = parse_timestamp(item.get("timestamp"))
                    if req_id and start_ts is not None:
                        recent_starts[req_id] = start_ts
                elif item_type == "assistant":
                    if not allow_sidechain and item.get("isSidechain"):
                        continue
                    message = item.get("message")
                    if not isinstance(message, dict) or message.get("model") == "<synthetic>":
                        continue
                    usage = message.get("usage")
                    if not isinstance(usage, dict):
                        continue
                    tot_val = int(usage_total(usage))
                    out_tokens = usage.get("output_tokens")
                    out_val = float(out_tokens) if isinstance(out_tokens, (int, float)) else 0.0
                    ref = item.get("requestRef") or message.get("id")
                    if not ref:
                        tokens += tot_val
                        continue
                    end_ts = parse_timestamp(item.get("timestamp"))
                    cur = recent_resps.get(ref)
                    if cur is None:
                        recent_resps[ref] = {"end": end_ts, "out": out_val, "tot": tot_val}
                        tokens += tot_val
                    else:
                        if end_ts is not None and (cur["end"] is None or end_ts > cur["end"]):
                            cur["end"] = end_ts
                        if out_val > cur["out"]:
                            cur["out"] = out_val
                        if tot_val > cur["tot"]:
                            tokens += tot_val - cur["tot"]
                            cur["tot"] = tot_val
    except Exception:
        return cached_file if isinstance(cached_file, dict) else None

    if len(recent_resps) > 24:
        evict_keys = list(recent_resps.keys())[:-12]
        evicted_any = False
        for ref in evict_keys:
            resp = recent_resps.pop(ref)
            start_ts = recent_starts.pop(ref, None)
            end_ts = resp.get("end")
            out_val = resp.get("out", 0.0)
            if start_ts is not None and end_ts is not None and out_val > 0 and end_ts > start_ts:
                settled_out += out_val
                settled_intervals.append([start_ts, end_ts])
                settled_tail_steps.append([round(start_ts, 3), round(end_ts, 3), out_val])
                if settled_last_end is None or end_ts >= settled_last_end:
                    settled_last_start = start_ts
                    settled_last_end = end_ts
                evicted_any = True
        if evicted_any:
            settled_intervals = _merge_intervals(settled_intervals)
            settled_tail_steps.sort(key=lambda x: x[1])
            settled_tail_steps = settled_tail_steps[-TAIL_STEPS_LIMIT:]

    if len(recent_starts) > 48:
        keep_refs = set(recent_resps.keys())
        trimmed = {}
        start_keys = list(recent_starts.keys())
        tail_cutoff = max(0, len(start_keys) - 24)
        for idx, k in enumerate(start_keys):
            if idx >= tail_cutoff or k in keep_refs:
                trimmed[k] = recent_starts[k]
        recent_starts = trimmed

    if allow_sidechain and not agent_id:
        agent_id = _default_agent_id_from_path(path)

    return {
        "mtime_ns": stat.st_mtime_ns,
        "size": stat.st_size,
        "offset": offset,
        "head": head_hex,
        "agent_id": agent_id,
        "tokens": tokens,
        "settled_out": settled_out,
        "settled_intervals": settled_intervals,
        "settled_tail_steps": settled_tail_steps,
        "settled_last_start": settled_last_start,
        "settled_last_end": settled_last_end,
        "recent_starts": recent_starts,
        "recent_resps": recent_resps,
    }


def _collect_file_metrics(fstate):
    tokens = int(fstate.get("tokens", 0) or 0)
    total_out = float(fstate.get("settled_out", 0.0) or 0.0)
    intervals = list(fstate.get("settled_intervals") or [])
    steps = list(fstate.get("settled_tail_steps") or [])
    last_start = fstate.get("settled_last_start")
    last_end = fstate.get("settled_last_end")
    recent_starts = fstate.get("recent_starts") or {}
    recent_resps = fstate.get("recent_resps") or {}

    for ref, resp in recent_resps.items():
        start_ts = recent_starts.get(ref)
        end_ts = resp.get("end")
        out_val = float(resp.get("out", 0.0) or 0.0)
        if start_ts is not None and end_ts is not None and out_val > 0 and end_ts > start_ts:
            total_out += out_val
            intervals.append([start_ts, end_ts])
            steps.append([round(start_ts, 3), round(end_ts, 3), out_val])
            if last_end is None or end_ts >= last_end:
                last_start = start_ts
                last_end = end_ts

    return tokens, total_out, intervals, steps, last_start, last_end


def _discover_subagent_files(main_path):
    sub_dir = main_path.with_suffix("") / "subagents"
    if not sub_dir.is_dir():
        return []
    found = []
    try:
        for sp in sub_dir.rglob("agent-*.jsonl"):
            try:
                st = sp.stat()
            except Exception:
                continue
            try:
                rel = sp.relative_to(sub_dir).as_posix()
            except Exception:
                rel = sp.name
            found.append((rel, sp, st))
    except Exception:
        return []
    found.sort(key=lambda x: x[0])
    return found


def transcript_stats(data, fallback):
    transcript_path = data.get("transcript_path")
    if not transcript_path:
        return fallback, None, None

    path = Path(transcript_path)
    try:
        main_stat = path.stat()
    except Exception:
        return fallback, None, None

    sub_files = _discover_subagent_files(path)
    files_sig = [["__main__", main_stat.st_mtime_ns, main_stat.st_size]]
    for rel, _, st in sub_files:
        files_sig.append([rel, st.st_mtime_ns, st.st_size])

    cache_key = str(path)
    try:
        cache = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        if not isinstance(cache, dict):
            cache = {}
    except Exception:
        cache = {}

    cached = cache.get(cache_key)
    if (
        isinstance(cached, dict)
        and cached.get("version") == CACHE_VERSION
        and cached.get("files_sig") == files_sig
    ):
        return (
            cached.get("tokens", fallback) or fallback,
            cached.get("last_tps"),
            cached.get("avg_tps"),
        )

    cached_main = cached.get("main") if (isinstance(cached, dict) and cached.get("version") == CACHE_VERSION) else None
    cached_subs = cached.get("subs") if (isinstance(cached, dict) and cached.get("version") == CACHE_VERSION) else {}
    if not isinstance(cached_subs, dict):
        cached_subs = {}

    main_state = _update_file_state(path, main_stat, cached_main, allow_sidechain=False)
    if not isinstance(main_state, dict):
        return fallback, None, None

    new_subs = {}
    for rel, sp, st in sub_files:
        sstate = _update_file_state(sp, st, cached_subs.get(rel), allow_sidechain=True)
        if isinstance(sstate, dict):
            new_subs[rel] = sstate

    total_tokens = 0
    total_out = 0.0
    all_intervals = []
    all_tail_steps = []
    source_tokens = {}
    source_watermarks = {}

    sources = [("__main__", main_state)]
    for rel, sstate in new_subs.items():
        aid = sstate.get("agent_id") or rel
        sources.append((aid, sstate))

    for src_id, fstate in sources:
        f_tok, f_out, f_ivs, f_steps, f_last_s, f_last_e = _collect_file_metrics(fstate)
        total_tokens += f_tok
        total_out += f_out
        all_intervals.extend(f_ivs)
        all_tail_steps.extend(f_steps)
        source_tokens[src_id] = source_tokens.get(src_id, 0) + f_tok
        if f_last_s is not None and f_last_e is not None:
            wm = [round(f_last_s * 1000), round(f_last_e * 1000)]
            prev_wm = source_watermarks.get(src_id)
            if prev_wm is None or wm[1] >= prev_wm[1]:
                source_watermarks[src_id] = wm

    merged_all = _merge_intervals(all_intervals)
    active_wall_sec = _intervals_duration(merged_all)
    avg_tps = (total_out / active_wall_sec) if (active_wall_sec > 0 and total_out > 0) else None

    all_tail_steps.sort(key=lambda x: x[1])
    tail_steps = all_tail_steps[-TAIL_STEPS_LIMIT:]
    last_tps = _compute_overlap_last_tps(tail_steps)

    merged_tail_ms = [[round(s * 1000), round(e * 1000)] for s, e in merged_all[-MERGED_TAIL_LIMIT:]]
    tail_steps_ms = [[round(s * 1000), round(e * 1000), out_v] for s, e, out_v in tail_steps]

    # Refresh insertion order for LRU pruning
    cache.pop(cache_key, None)
    cache[cache_key] = {
        "version": CACHE_VERSION,
        "files_sig": files_sig,
        "mtime_ns": main_stat.st_mtime_ns,
        "size": main_stat.st_size,
        "tokens": total_tokens,
        "total_out": total_out,
        "active_wall_ms": round(active_wall_sec * 1000),
        "last_tps": last_tps,
        "avg_tps": avg_tps,
        "source_tokens": source_tokens,
        "source_watermarks": source_watermarks,
        "merged_tail": merged_tail_ms,
        "tail_steps": tail_steps_ms,
        "main": main_state,
        "subs": new_subs,
    }
    _save_cache_atomic(cache)

    return total_tokens or fallback, last_tps, avg_tps


def char_width(ch):
    if unicodedata.combining(ch):
        return 0
    return 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1


def display_width(text):
    return sum(char_width(ch) for ch in text)


def truncate_display(text, max_width):
    if max_width <= 0:
        return ""
    if display_width(text) <= max_width:
        return text
    if max_width == 1:
        return "…"
    out = []
    used = 0
    limit = max_width - 1
    for ch in text:
        w = char_width(ch)
        if used + w > limit:
            break
        out.append(ch)
        used += w
    return "".join(out).rstrip() + "…"


WEAK_MODEL_SUFFIXES = ("-cc-format", "-preview", "-thinking", "-latest")


def strip_weak_suffix(head):
    low = head.lower()
    for suf in WEAK_MODEL_SUFFIXES:
        if low.endswith(suf) and len(head) > len(suf):
            return head[:-len(suf)]
    return head


def build_right1(tokens_text, mode):
    if mode == "none":
        return [], 0
    if mode == "bare":
        return [(tokens_text, PALETTE["blue"], 0.46)], display_width(tokens_text)
    suffix = "tok" if mode == "tok" else "tokens"
    spans = [
        (tokens_text, PALETTE["blue"], 0.46),
        (" ", PALETTE["dim"], 0.0),
        (suffix, PALETTE["dim"], 0.24),
    ]
    return spans, display_width(f"{tokens_text} {suffix}")


def line1_spans(head, effort, provider):
    spans = [
        (head, PALETTE["model"], 0.42),
        (" ", PALETTE["dim"], 0.0),
        (effort, PALETTE["effort"], 0.46),
    ]
    if provider:
        spans.extend([
            (SEP_TEXT, PALETTE["rule"], 0.18),
            (provider, PALETTE["model_sub"], 0.34),
        ])
    return spans


def plan_line1(head, effort, provider, tokens_text, target_w, min_gap):
    sep_w = display_width(SEP_TEXT)
    effort_w = display_width(effort)
    full_he_w = display_width(head) + 1 + effort_w
    stripped = strip_weak_suffix(head)
    stripped_he_w = display_width(stripped) + 1 + effort_w

    r1_full, r1_full_w = build_right1(tokens_text, "full")
    if target_w is None:
        l1 = line1_spans(head, effort, provider)
        return l1, sum(display_width(t) for t, _, _ in l1), r1_full, r1_full_w

    avail_full = target_w - min_gap - r1_full_w
    if provider and full_he_w + sep_w + display_width(provider) <= avail_full:
        l1 = line1_spans(head, effort, provider)
        return l1, full_he_w + sep_w + display_width(provider), r1_full, r1_full_w
    if provider:
        avail_prov = avail_full - full_he_w - sep_w
        if avail_prov >= 8:
            shown_prov = truncate_display(provider, avail_prov)
            l1 = line1_spans(head, effort, shown_prov)
            return l1, full_he_w + sep_w + display_width(shown_prov), r1_full, r1_full_w
    if full_he_w <= avail_full:
        l1 = line1_spans(head, effort, None)
        return l1, full_he_w, r1_full, r1_full_w
    if stripped != head and stripped_he_w <= avail_full:
        l1 = line1_spans(stripped, effort, None)
        return l1, stripped_he_w, r1_full, r1_full_w

    for mode in ("tok", "bare"):
        r1, r1_w = build_right1(tokens_text, mode)
        if stripped_he_w <= target_w - min_gap - r1_w:
            l1 = line1_spans(stripped, effort, None)
            return l1, stripped_he_w, r1, r1_w

    r1_bare, r1_bare_w = build_right1(tokens_text, "bare")
    avail_bare = target_w - min_gap - r1_bare_w
    if avail_bare >= 4 + 1 + effort_w:
        shown_head = truncate_display(stripped, avail_bare - 1 - effort_w)
        l1 = line1_spans(shown_head, effort, None)
        return l1, display_width(shown_head) + 1 + effort_w, r1_bare, r1_bare_w

    shown_head = truncate_display(stripped, max(4, target_w - 1 - effort_w))
    l1 = line1_spans(shown_head, effort, None)
    return l1, sum(display_width(t) for t, _, _ in l1), [], 0


def cache_spans(data):
    pc = data.get("prompt_cache")
    if not isinstance(pc, dict):
        return [], 0
    hit_ratio = to_float(pc.get("hit_ratio"))
    observed = pc.get("caching_observed")
    requests = to_float(pc.get("requests")) or 0

    if hit_ratio is None or (not observed and requests <= 0):
        return [], 0

    pct = hit_ratio * 100 if hit_ratio <= 1.0 else hit_ratio
    pct = max(0.0, min(100.0, pct))
    pct_text = f"{pct:.0f}%"
    pct_rgb = PALETTE["green"] if pct >= 50 else PALETTE["model_sub"]
    spans = [
        ("cache", PALETTE["dim"], 0.24),
        (" ", PALETTE["dim"], 0.0),
        (pct_text, pct_rgb, 0.46),
    ]
    return spans, display_width(f"cache {pct_text}")


def gradient_rgb(stops, pos):
    count = len(stops)
    if count == 1:
        return stops[0]
    wrapped = pos % 1.0
    scaled = wrapped * count
    idx = int(scaled) % count
    nxt = (idx + 1) % count
    frac = scaled - int(scaled)
    return lerp_rgb(stops[idx], stops[nxt], frac)


def bar_spans(percent, width, now):
    if percent is None:
        filled = 0
    else:
        try:
            clamped = max(0.0, min(100.0, float(percent)))
        except Exception:
            clamped = 0.0
        filled = round(clamped / 100 * width)
        if clamped > 0 and filled == 0:
            filled = 1
    filled = max(0, min(width, filled))

    stops = PALETTE["bar_stops"]
    color_phase = (now * 0.16) % 1.0
    denom = max(1, width - 1)

    spans = []
    for i in range(filled):
        pos = i / denom
        base = gradient_rgb(stops, pos * 0.85 - color_phase)
        spans.append((BAR_FILLED, base, 0.50))
    if filled < width:
        spans.append((BAR_EMPTY * (width - filled), PALETTE["bar_empty"], 0.18))
    return spans


def render_sheen_line(spans, row, total_cols, now):
    beam_center = (now * 0.42) % 1.6 - 0.3
    half_width = 0.16
    highlight = (255, 252, 255)
    denom = max(1, total_cols)

    out = []
    col = 0
    last_rgb = None
    for text, base_rgb, strength in spans:
        for ch in text:
            w = char_width(ch)
            if ch == " ":
                out.append(" ")
                col += w
                continue
            if strength > 0:
                u = (col + row * 8.0) / denom
                dist = abs(u - beam_center) / half_width
                if dist < 1.0:
                    boost = (math.cos(dist * math.pi * 0.5) ** 2) * strength
                    rgb = lerp_rgb(base_rgb, highlight, boost)
                else:
                    rgb = base_rgb
            else:
                rgb = base_rgb
            if rgb != last_rgb:
                out.append(fg(rgb))
                last_rgb = rgb
            out.append(ch)
            col += w
    out.append(RESET)
    return "".join(out)


def dump_debug(data, used, maximum, percent, cumulative, last_tps, avg_tps, term_cols, layout_mode):
    if os.environ.get("CLAUDE_STATUSLINE_DEBUG") != "1":
        return
    payload = {
        "used": used,
        "maximum": maximum,
        "percent": percent,
        "cumulative": cumulative,
        "last_tps": last_tps,
        "avg_tps": avg_tps,
        "term_cols": term_cols,
        "layout_mode": layout_mode,
        "keys": sorted(list(data.keys())),
        "data": data,
    }
    try:
        DEBUG_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


def read_status_input():
    raw = sys.stdin.buffer.read()
    if not raw:
        return {}
    for encoding in ("utf-8-sig", "utf-16", "utf-16-le", sys.stdin.encoding or "utf-8"):
        try:
            text = raw.decode(encoding)
            return json.loads(text)
        except Exception:
            continue
    return {}


def main():
    try:
        data = read_status_input()
    except Exception:
        print("Claude Code statusline")
        print("-- Context", end="")
        return

    try:
        model = short_model(data)
        model_head, model_provider = split_model(model)
        effort = effort_level(data)
        used, maximum, percent = context_stats(data)
        cumulative, last_tps, avg_tps = transcript_stats(data, used)
        term_cols = detect_terminal_width()
        flush_right = term_cols is not None
        layout_mode = "flush-right" if flush_right else "fallback-grid"
        dump_debug(data, used, maximum, percent, cumulative, last_tps, avg_tps, term_cols, layout_mode)

        now = time.time()
        percent_text = "--%" if percent is None else f"{float(percent):.0f}%"
        max_text = fmt_tokens(maximum) if maximum is not None else "--"
        context_text = f"{max_text} Context"
        cache_list, cache_width = cache_spans(data)
        cache_extra = (3 + cache_width) if cache_list else 0

        pct_rgb = PALETTE["coral"] if (percent is not None and float(percent) >= 80) else PALETTE["orange"]
        tokens_text = fmt_tokens(cumulative)
        has_tps = (last_tps is not None and last_tps > 0) or (avg_tps is not None and avg_tps > 0)
        last_tps_text = fmt_tps(last_tps)
        avg_tps_text = fmt_tps(avg_tps)

        tps_gap = " " if (term_cols is not None and term_cols < 80) else "  "

        def build_right2(mode):
            if mode == "none":
                return [], 0
            if has_tps:
                if mode == "no-avg":
                    spans = [
                        (last_tps_text, PALETTE["coral"], 0.48),
                        (" ", PALETTE["dim"], 0.0),
                        ("tps", PALETTE["dim"], 0.24),
                    ]
                    return spans, display_width(f"{last_tps_text} tps")
                spans = [
                    (last_tps_text, PALETTE["coral"], 0.48),
                    (" ", PALETTE["dim"], 0.0),
                    ("tps", PALETTE["dim"], 0.24),
                    (tps_gap, PALETTE["dim"], 0.0),
                    ("avg", PALETTE["dim"], 0.24),
                    (" ", PALETTE["dim"], 0.0),
                    (avg_tps_text, PALETTE["yellow"], 0.46),
                ]
                return spans, display_width(f"{last_tps_text} tps{tps_gap}avg {avg_tps_text}")
            return [("ready", PALETTE["dim"], 0.24)], display_width("ready")

        if flush_right:
            target_w = max(20, term_cols - (2 if term_cols < 80 else 4))
            min_gap = 1 if target_w < 36 else 2
        else:
            target_w = None
            min_gap = 2

        left1_spans, natural_l1, right1_spans, right1_width = plan_line1(
            model_head, effort, model_provider, tokens_text, target_w, min_gap
        )

        has_cache = bool(cache_list)
        max_w = display_width(max_text)
        pct_w = display_width(percent_text)
        min_bar_full = 6 if (term_cols is not None and term_cols < 80) else MIN_BAR_WIDTH

        stages = [
            (True, True, has_cache, True, min_bar_full, "full"),
            (False, True, has_cache, True, 5, "full"),
            (False, True, False, True, 5, "full"),
            (False, False, False, True, 4, "full"),
            (False, False, False, True, 4, "no-avg"),
            (False, False, False, False, 0, "no-avg"),
            (False, False, False, False, 0, "none"),
        ]

        def fixed_w_for(show_ctx, show_max, show_cache, has_bar):
            w = 0
            if show_max:
                w += max_w + (display_width(" Context") if show_ctx else 0)
            if has_bar:
                w += (1 if w > 0 else 0) + 1
            elif w > 0:
                w += 1
            w += pct_w
            if show_cache:
                w += cache_extra
            return w

        chosen = stages[0]
        right2_spans, right2_width = build_right2("full")
        ctx_fixed = fixed_w_for(True, True, has_cache, True)
        max_bar = SHORT_MODEL_BAR

        if flush_right:
            chosen = stages[-1]
            right2_spans, right2_width = build_right2("none")
            ctx_fixed = fixed_w_for(False, False, False, False)
            max_bar = 0
            for st in stages:
                show_ctx, show_max, show_cache, has_bar, st_min_bar, r2_mode = st
                r2_s, r2_w = build_right2(r2_mode)
                avail_l2 = target_w - (min_gap + r2_w if r2_w > 0 else 0)
                fx = fixed_w_for(show_ctx, show_max, show_cache, has_bar)
                room = avail_l2 - fx
                if (has_bar and room >= st_min_bar) or (not has_bar and room >= 0):
                    chosen = st
                    right2_spans, right2_width = r2_s, r2_w
                    ctx_fixed = fx
                    max_bar = max(0, room)
                    break

        show_ctx, show_max, show_cache, has_bar, st_min_bar, _ = chosen
        bar_width = 0
        if has_bar:
            if not flush_right:
                bar_width = (natural_l1 - ctx_fixed) if (natural_l1 - ctx_fixed >= st_min_bar) else SHORT_MODEL_BAR
            elif natural_l1 - ctx_fixed >= st_min_bar and natural_l1 - ctx_fixed <= max_bar:
                bar_width = natural_l1 - ctx_fixed
            elif natural_l1 - ctx_fixed > max_bar:
                bar_width = max_bar
            else:
                bar_width = max(st_min_bar, min(SHORT_MODEL_BAR, max_bar))

        left2_spans = []
        if show_max:
            left2_spans.append((max_text, PALETTE["teal"], 0.46))
            if show_ctx:
                left2_spans.extend([(" ", PALETTE["dim"], 0.0), ("Context", PALETTE["dim"], 0.24)])
            left2_spans.append((" ", PALETTE["dim"], 0.0))
        if has_bar and bar_width > 0:
            left2_spans.extend(bar_spans(percent, bar_width, now))
            left2_spans.append((" ", PALETTE["dim"], 0.0))
        left2_spans.append((percent_text, pct_rgb, 0.46))
        if show_cache and cache_list:
            left2_spans.extend([
                (" ", PALETTE["dim"], 0.0),
                ("·", PALETTE["rule"], 0.20),
                (" ", PALETTE["dim"], 0.0),
                *cache_list,
            ])

        left2_w = ctx_fixed + bar_width
        left_w = max(natural_l1, left2_w)

        if flush_right:
            if right1_spans:
                gap1 = " " * max(min_gap, target_w - natural_l1 - right1_width)
                spans1 = [*left1_spans, (gap1, PALETTE["dim"], 0.0), *right1_spans]
            else:
                spans1 = list(left1_spans)
            if right2_spans:
                gap2 = " " * max(min_gap, target_w - left2_w - right2_width)
                spans2 = [*left2_spans, (gap2, PALETTE["dim"], 0.0), *right2_spans]
            else:
                spans2 = list(left2_spans)
        else:
            pad1 = " " * max(0, left_w - natural_l1)
            sep_spans = [
                ("  ", PALETTE["dim"], 0.0),
                ("│", PALETTE["rule"], 0.20),
                ("  ", PALETTE["dim"], 0.0),
            ]
            spans1 = [*left1_spans, *([(pad1, PALETTE["dim"], 0.0)] if pad1 else []), *sep_spans, *right1_spans]
            spans2 = [*left2_spans, *sep_spans, *right2_spans]

        total_cols = max(
            sum(display_width(t) for t, _, _ in spans1),
            sum(display_width(t) for t, _, _ in spans2),
        )
        header = render_sheen_line(spans1, 0, total_cols, now)
        line2 = render_sheen_line(spans2, 1, total_cols, now)
    except Exception as error:
        header = f"{TEXT}Claude-Code{RESET} {EFFORT_FG}statusline{RESET}"
        line2 = f"{DIM}fallback: {type(error).__name__}{RESET}"

    print(header)
    print(line2, end="")


if __name__ == "__main__":
    main()
