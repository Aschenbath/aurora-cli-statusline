# aurora-statusline

In-process Claude Code terminal status line mod with a 10fps aurora shimmer animation, flush-right adaptive layout, and real-time `turn.step` streaming tokens-per-second (TPS) tracking.

## Features

- Renders a two-line adaptive terminal status line (with compact 1-row fallback) driven by a 100ms in-process clock, paired with the bundled `fonts/ScienceLabBar.ttf` fallback font (`"Consolas, ScienceLabBar"` in Windows Terminal) and a live local `/bar` slash command (persisted to `prefs.json`):
  - **6 hot-switchable remaining-capacity context bars** (`/bar pcb|dna|ecg|quantum|solenoid|vernier|next` or `/bar 1..6`, default `pcb`, starting full at `0%` used and depleting toward `100%`, with crimson/amber breathing warning at `≥80%` used via `/bar red on|off`).
  - **Prefix typeahead & Tab completion for `/bar`** via `prompt.autocomplete` and `ui.key` (`component: 'Prompt', key: 'tab'`), plus unambiguous prefix matching on `/bar` execution (e.g. `/bar p` + `Tab` → `/bar pcb`, `/bar badge pl` + `Tab` → `/bar badge planet`).
  - **Auto-cycle on full context** (`/bar cycle [on|off]`, persisted as `cycle` in `prefs.json` and synced to Codex CLI & agy CLI): automatically advances to the next bar style when context reaches `≥95%` (with hysteresis reset at `≤80%`), or when `/compact` / `/clear` runs.
  - **6 hot-switchable rotating science badges** (`/bar badge atom|planet|cradle|radar|benzene|isotope|off`, default `atom` between reasoning effort and provider; position switchable via `/bar badge mid|left|right|footer`).
  - **4 hot-switchable live TPS instruments** (`/bar tps ecg|fft|gyro|cradle|off`, default 4-cell `ecg` beside `tps`, dynamically scaling speed with live TPS and cleanly omitted on narrow/quarter-screen panes before touching `cache`/`tps`/`avg`).
- Formats line 1 as `<model> <effort> • <provider>` (placing reasoning effort immediately after the model name; session name is left to Claude Code's native prompt border) and progressively hides low-priority segments on narrow terminals (provider, weak model suffix, `Context` word, `cache`, then `1M`) while keeping `tps` and `avg` intact down to ~30 columns without wrapping.
- Hooks `turn.step` across the main loop and concurrent subagents using a fixed 30-bucket (3s) in-memory ring buffer for live streaming TPS, interval-union active wall-clock duration for session `avg` (so parallel subagent throughput adds up instead of diluting the denominator), and overlap-weighted recent `tps` for settled concurrent waves.
- Syncs with `statusline.py`'s v4 incremental cache (`~/.claude/statusline-token-cache.json`) via `$.session.info()` and `$.fs.read()`, merging persisted main + `subagents/**/agent-*.jsonl` history with unabsorbed in-process steps and `$.agent.list()` usage without losing history on `/resume` or double-counting tokens.
- Pairs with direct `python.exe -B -X utf8 ~/.claude/statusline.py` execution using per-file incremental `.jsonl` byte-offset caching, per-request `usage` deduplication across multi-block `assistant` rows, and session-wide active wall-clock interval merging.

## Concurrent Metrics Notes

- **Before**: `statusline.py` read only the main `.jsonl` (ignoring `subagents/**/agent-*.jsonl` and summing duplicate `usage` across `thinking`/`text`/`tool_use` rows); `aurora-statusline` summed step durations serially (`sessionDurSec += durSec`), flattening concurrent speedup in `avg`, and overwrote resumed-session `avg` whenever a single subagent step settled.
- **Now**: Both `statusline.py` and `aurora-statusline` compute $\text{avg} = \sum \text{output\_tokens} / |\bigcup [s_i, e_i]|$ over main + all subagents and overlap-weighted `tps` over the latest step's interval; tokens are deduplicated per `requestRef` and bridged via per-source `(startMs, endMs)` watermarks.
- **Limits**: Elapsed intervals use end-to-end request time (`api-request` / `reqStartMs` to response end) because Claude Code `.jsonl` transcripts do not record first-token timestamps; very short high-TTFT tool steps therefore remain honest end-to-end throughput.

## Setup

Add this folder to `env.CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json` (or load it for one session with `claude --plugin-dir <path>`), and configure `statusLine.command` to invoke `statusline.py` directly.
