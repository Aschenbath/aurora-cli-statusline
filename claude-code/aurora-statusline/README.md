# aurora-statusline

In-process Claude Code terminal status line mod with a 10fps aurora shimmer animation, flush-right adaptive layout, and real-time `turn.step` streaming tokens-per-second (TPS) tracking.

## Features

- Renders a two-line adaptive terminal status line (with compact 1-row fallback) driven by a 100ms in-process clock, paired with the bundled `fonts/ScienceLabBar.ttf` fallback font (`"Consolas, ScienceLabBar"` in Windows Terminal) and a live local `/bar` slash command (persisted to `prefs.json`):
  - **6 hot-switchable remaining-capacity context bars** (`/bar pcb|dna|ecg|quantum|solenoid|vernier|next` or `/bar 1..6`, default `pcb`, starting full at `0%` used and depleting toward `100%`, with crimson/amber breathing warning at `≥80%` used via `/bar red on|off`).
  - **6 hot-switchable rotating science badges** (`/bar badge atom|planet|cradle|radar|benzene|isotope|off`, default `atom` between reasoning effort and provider; position switchable via `/bar badge mid|left|right|footer`).
  - **4 hot-switchable live TPS instruments** (`/bar tps ecg|fft|gyro|cradle|off`, default 4-cell `ecg` beside `tps`, dynamically scaling speed with live TPS and cleanly omitted on narrow/quarter-screen panes before touching `cache`/`tps`/`avg`).
- Formats line 1 as `<model> <effort> • <provider>` (placing reasoning effort immediately after the model name; session name is left to Claude Code's native prompt border) and progressively hides low-priority segments on narrow terminals (provider, weak model suffix, `Context` word, `cache`, then `1M`) while keeping `tps` and `avg` intact down to ~30 columns without wrapping.
- Hooks `turn.step` across the main loop and concurrent subagents using a fixed 30-bucket (3s) in-memory ring buffer to display responsive sliding-window live TPS and settle exact output/total tokens with zero extra disk I/O.
- Periodically polls in-memory `$.agent.list()` (every 1s while active, 3s when idle) to aggregate already-running and mid-step subagent usage (`agent.usage` with `agent.tokenCount` fallback) per `agent.id`, deduplicating against `turn.step` settlements so pre-reload and concurrent subagents appear immediately without double-counting.
- Pairs with direct `python.exe -B -X utf8 ~/.claude/statusline.py` execution using incremental `.jsonl` byte-offset caching.

## Setup

Add this folder to `env.CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json` (or load it for one session with `claude --plugin-dir <path>`), and configure `statusLine.command` to invoke `statusline.py` directly.
