# Aurora Science CLI Statusline · 开发与架构参考（v2.2）

本文档面向二次开发者、贡献者与希望把 Aurora 状态栏接入自定义 Agent CLI / tmux 的玩家。

---

## 一、三端架构与单真源契约

```mermaid
flowchart LR
  User["/bar 或本地 aurora 命令"] --> Prefs["prefs.json (单份共享配置 + .aurora.json 项目覆盖)"]
  Prefs -->|实时内存 + 慢周期热同步| CC["Claude Code 插件 (hooks/register.tsx)"]
  Prefs -->|mtime 缓存热读| Codex["Codex CLI MCP Footer (codex-cli/statusline.py)"]
  Prefs -->|按次轻量读取| Agy["Antigravity CLI (agy-cli/statusline.cjs)"]
  Prefs -->|标准 stdin JSON 协议| Render["aurora render (cli/aurora.cjs)"]
  CC & Codex & Agy & Render -->|Truecolor ANSI + U+E900..U+EF59| Term["WT / VS Code / Terminal.app / Ghostty / Kitty"]
  Font["ScienceLabBar.ttf (1430 双字库) / AuroraMono"] -.-> Term
```

### 单一真源 `spec/theme-manifest.json`
仓库根目录的 [`spec/theme-manifest.json`](../spec/theme-manifest.json) 统一声明了：
- `version`: `"2.2.0"`
- `bars`（16 款）、`badges`（13 款含 `off`）、`badgePos`（4 位）、`tpsMeters`（8 款含 `off`）、`barModes`（`drain` / `used`）
- `presets`（7 套精选配方）与 `palettes`（5 套色板 `aurora` / `latte` / `amber` / `nord` / `mono` 的精确 RGB，另支持 `auto`）
- `fonts.pixelRangeTable`（34 段连续 BMP PUA 映射，与 `font/merge_dual_font.py` 完全一致）
- `recipe` 短配方码规范：`<V|P>:<bar>/<badge>[-<l|m|r|f>]/<tps>[/<flags>][@<palette>]`（flags：`r` lowRed、`d` doppler、`p` phaseShift、`c` cycle、`u` barMode=used；全关编码 `/-`，解析兼容 `/-` 与省略，大小写不敏感，支持 `@auto`）

### `prefs.json` 路径解析顺序（三端与 `aurora` CLI 统一）
1. 环境变量 `AURORA_PREFS_PATH`（支持 `~` 展开）
2. 若 `~/.claude/plugins/local/aurora-statusline/prefs.json` 已存在则使用它
3. 若 `~/.config/aurora-statusline/prefs.json` 已存在则使用它
4. 均不存在时：若 `~/.claude` 目录存在则落盘前者，否则落盘 `~/.config/aurora-statusline/prefs.json`

### 项目级静默覆盖 `.aurora.json`
在任意项目根目录放置 `.aurora.json`（只采纳白名单纯枚举/布尔字段：`preset`, `bar`, `barMode`, `badge`, `badgePos`, `tpsMeter`, `pixel`, `palette`, `lowRed`, `doppler`, `phaseShift`, `cycle`, `telemetry`, `taskbar`，绝不执行脚本），进入该项目即自动覆盖当前视觉风格且不污染全局 `prefs.json`。

---

## 二、通用 `aurora render` 标准协议（接入任意新 CLI / tmux）

无需复制粘贴渲染核，任何新 Agent CLI（如 Gemini CLI / OpenCode / Aider / 自研 CLI）只需写 20 行数据采集胶水，把 JSON 通过 stdin 管道喂给 `aurora render` 即可获得完整的 16 条能量条、12 款挂件、7 款 TPS 仪、双字库、5 套色板与窄屏退化：

```bash
echo '{"model":"gemini-2.5-pro","effort":"high","provider":"Google","tokens":1280000,"max_tokens":1000000,"context_pct":36,"cache_pct":82,"tps":58,"avg_tps":34,"working":true}' \
  | aurora render --cols 96
```

---

## 三、PUA 码点分区表

- **矢量科学原版**：`U+E900–U+EC8F`（716 字形）
- **8-BIT 像素镜像**：`U+EC90–U+EF59`（714 字形，按 `pixelRangeTable` 34 段紧凑映射）
- **Nerd Font v3 提示**：Nerd Font v3 的 Codicons 位于 `U+EA60–U+EC1E`（与矢量区重叠 339 码位；8-BIT 像素区 `U+EC90–U+EF59` 零重叠）。若主字体为 Nerd Font，请将 `ScienceLabBar` 置于主字体之前，或使用 `AuroraMono` / 8-BIT 像素模式。

<details>
<summary><b>展开查看完整矢量码点映射表</b></summary>

| 码点区间 | 字形用途 | 占宽 / 帧数 |
| --- | --- | --- |
| `U+E900–E90F` / `U+E920–E92F` | DNA 双螺旋（点亮 / 暗影空壳） | 1 格 × 16 帧 × 2 |
| `U+E940–E94F` / `U+E950` | 心电监护仪 ECG（波形 / 平直虚线） | 1 格 × 16 帧 + 1 |
| `U+E960–E96F` / `U+E970` | 量子干涉波包（波包 / 坍缩基线） | 1 格 × 16 帧 + 1 |
| `U+E980–E98F` / `U+E990–E99F` | 粒子对撞电磁线圈（通电 / 断电） | 1 格 × 16 帧 × 2 |
| `U+E9A0–E9A3` | 实验室游标刻度尺（普通 / 主刻 / 指针 / 空） | 1 格 × 4 态 |
| `U+E9A8–E9AB` / `U+E9AC–E9AF` | PCB 示波电路板（通电 / 暗铜断路） | 1 格 × 4 节 × 2 |
| `U+E9B0–E9CF` / `U+E9D0–E9EF` | 卢瑟福原子核 / 黑洞吸积盘 | 2 格无缝 × 16 帧 |
| `U+E9F0–E9F7` / `U+EA00–EA0F` / `U+EA10–EA1F` | 苯环 / 离心机转子 / 8 通道 FFT 频谱 | 1 格 × 8 / 16 / 16 |
| `U+EA20–EA3F` / `U+EA50–EA6F` / `U+EA70–EA7F` | 圆盘雷达 / 牛顿摆 / 同位素三叶 | 2 格 / 2 格 / 1 格 × 16 |
| `U+EA80–EA8F` / `U+EA90` | **Vol.2** 高速差分眼图 (`eye`) | 1 格 × 16 帧 + 1 |
| `U+EAA0–EAAF` / `U+EAB0` | **Vol.2** 光纤全反射波导 (`fiber`) | 1 格 × 16 帧 + 1 |
| `U+EAC0–EACF` / `U+EAD0` | **Vol.2** 图灵穿孔纸带 (`tape`) | 1 格 × 16 帧 + 1 |
| `U+EAE0–EAEF` / `U+EAF0–EAFF` | **Vol.2** 共轭苯环碳链 (`polymer`) | 1 格 × 16 帧 × 2 |
| `U+EB00–EB0F` / `U+EB10–EB1F` | **Vol.2** 神经元髓鞘传导 (`axon`) | 1 格 × 16 帧 × 2 |
| `U+EB20–EB37` / `U+EB38` | **Vol.2** LIGO 引力波啁啾（三级变频 × 8 帧 + 平直时空） | 1 格 × 24 + 1 |
| `U+EB40–EB4F` / `U+EB50` | **Vol.2** 卡门涡街 (`vortex`) | 1 格 × 16 帧 + 1 |
| `U+EB60–EB6F` / `U+EB70` | **Vol.2** 透明咬合齿轮链（奇偶正反真实啮合） | 1 格 × 16 帧 + 1 |
| `U+EB80–EB8F` / `U+EB90` / `U+EB91` | **Vol.2** 费曼粒子传播子（世界线 + 碰撞星芒 + 虚线真空） | 1 格 × 16 + 2 |
| `U+EBA0–EBAF` / `U+EBB0–EBB3` | **Vol.2** 曲速星轨（彗尾 + 4 静态深空砖） | 1 格 × 16 + 4 |
| `U+EBC0–EBCF` | **Vol.2** 竖版迷你 DNA 挂件 (`helix`) | 1 格 × 16 帧 |
| `U+EBD0–EBEF` / `U+EBF0–EC0F` / `U+EC10–EC2F` | **Vol.2** 牛顿三棱镜 / 灯塔脉冲星 / 混沌双摆 | 2 格无缝 × 16 帧 |
| `U+EC30–EC3F` / `U+EC40–EC4F` | **Vol.2** 磁场双极子 / 3D 旋转晶格 | 1 格 × 16 帧 |
| `U+EC50–EC5F` / `U+EC60–EC7F` / `U+EC80–EC8F` | **Vol.2** 李萨如示波 / 模拟指针转速表 / 矩阵 LED | 4 格 / 2 格 / 2 格 × 16 |

</details>

---

## 四、本地工坊预览、字体编译与全套测试

### 本地启动 Sticker Studio
```bash
python -m http.server 8765
# 访问 http://127.0.0.1:8765/studio/
```

### 重新编译矢量 / 像素双字库与 `AuroraMono`（需 `pip install fonttools`）
```bash
python font/build_science_font.py          # 生成矢量原版 font/ScienceLabBar.ttf
python font/build_pixel_science_font.py    # 生成 8-BIT 像素版 font/SciencePixelBar.ttf
python font/merge_dual_font.py             # 合并双字库并同步到 claude-code/aurora-statusline/fonts/
python font/build_auroramono_font.py       # 基于 JetBrains Mono v2.304 (OFL-1.1) 生成 AuroraMono-*.ttf
```

### 运行全仓库一致性校验与 78 项自动化测试（与 `.github/workflows/ci.yml` 一致）
```bash
# 1. 单真源契约、TTF 多子表 cmap 零方块、6 端关键 RGB、安装器编码/EOL 与 Python 语法全检
python scripts/verify_all.py

# 2. Claude Code 插件校验与 31 项单元测试
claude plugin validate ./claude-code/aurora-statusline
claude plugin test ./claude-code/aurora-statusline

# 3. Codex CLI 17 项 Python 单元测试
python -m unittest tests/test_codex_agy.py -v

# 4. agy CLI（13 项）+ aurora CLI / 引导脚本 / 安装卸载沙箱 E2E（17 项）
node --test tests/test_agy.mjs tests/test_cli_and_installers.mjs
```
