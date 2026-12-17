<div align="center">

# Aurora Science CLI Statusline

<p align="center">
  <a href="https://linux.do" alt="LINUX DO">
    <img src="https://img.shields.io/badge/LINUX-DO-FFB003.svg?logo=data:image/svg%2bxml;base64,DQo8c3ZnIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgd2lkdGg9IjEwMCIgaGVpZ2h0PSIxMDAiPjxwYXRoIGQ9Ik00Ni44Mi0uMDU1aDYuMjVxMjMuOTY5IDIuMDYyIDM4IDIxLjQyNmM1LjI1OCA3LjY3NiA4LjIxNSAxNi4xNTYgOC44NzUgMjUuNDV2Ni4yNXEtMi4wNjQgMjMuOTY4LTIxLjQzIDM4LTExLjUxMiA3Ljg4NS0yNS40NDUgOC44NzRoLTYuMjVxLTIzLjk3LTIuMDY0LTM4LjAwNC0yMS40M1EuOTcxIDY3LjA1Ni0uMDU0IDUzLjE4di02LjQ3M0MxLjM2MiAzMC43ODEgOC41MDMgMTguMTQ4IDIxLjM3IDguODE3IDI5LjA0NyAzLjU2MiAzNy41MjcuNjA0IDQ2LjgyMS0uMDU2IiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZWNlY2VjO2ZpbGwtb3BhY2l0eToxIi8+PHBhdGggZD0iTTQ3LjI2NiAyLjk1N3EyMi41My0uNjUgMzcuNzc3IDE1LjczOGE0OS43IDQ5LjcgMCAwIDEgNi44NjcgMTAuMTU3cS00MS45NjQuMjIyLTgzLjkzIDAgOS43NS0xOC42MTYgMzAuMDI0LTI0LjM4N2E2MSA2MSAwIDAgMSA5LjI2Mi0xLjUwOCIgc3R5bGU9InN0cm9rZTpub25lO2ZpbGwtcnVsZTpldmVub2RkO2ZpbGw6IzE5MTkxOTtmaWxsLW9wYWNpdHk6MSIvPjxwYXRoIGQ9Ik03Ljk4IDcwLjkyNmMyNy45NzctLjAzNSA1NS45NTQgMCA4My45My4xMTNRODMuNDI2IDg3LjQ3MyA2Ni4xMyA5NC4wODZxLTE4LjgxIDYuNTQ0LTM2LjgzMi0xLjg5OC0xNC4yMDMtNy4wOS0yMS4zMTctMjEuMjYyIiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZjlhZjAwO2ZpbGwtb3BhY2l0eToxIi8+PC9zdmc+" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-94e2d5.svg" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/CLIs-Claude%20Code%20%7C%20Codex%20%7C%20agy-89b4fa.svg" alt="Supported CLIs" />
  <img src="https://img.shields.io/badge/Glyphs-298%20Vector%20%2F%20296%20Pixel-e0a8f8.svg" alt="Custom PUA Fonts" />
  <img src="https://img.shields.io/badge/Tests-12%2F12%20Passing-a6e3a1.svg" alt="Plugin Tests Passing" />
  <a href="https://usemagpie.ai/a/t5wqqdbsmc4l4pjn">
    <img src="https://img.shields.io/badge/Online%20Studio-Live%20Preview-f38ba8.svg" alt="Online Interactive Studio" />
  </a>
</p>

**Claude Code · Codex CLI · Antigravity CLI (`agy`) 统一极光状态栏 +「走近科学」矢量 & 8-BIT 像素贴纸字体套件**

*不改你原本的英文字体（Consolas / JetBrains Mono）和中文字体（微软雅黑），只挂载一个几十 KB 的私有区补丁字体，把旋转卢瑟福原子核、DNA 双螺旋、PCB 示波电路板、心电监护仪搬进终端状态栏。*

[效果预览](#二高清效果预览) · [核心亮点](#一核心亮点) · [贴纸图鉴](#三走近科学贴纸图鉴) · [3 步安装](#四3-步安装指南windows-照抄即可) · [`/bar` 换肤](#五命令行实时换肤指南bar-零重启秒切) · [技术原理](#六技术原理与架构设计) · [排障指南](#八常见问题-faq--排障)

**[点此打开在线互动展板：免安装实时试戴「矢量原版 ↔ 8-BIT 像素版」→](https://usemagpie.ai/a/t5wqqdbsmc4l4pjn)**

<br />

<img src="./assets/hero-statusline.gif" alt="Aurora Science StatusLine Hero" width="860" />

</div>

---

## 一、核心亮点

| 维度 | 传统 CLI 状态栏 | Aurora Science CLI Statusline |
| --- | --- | --- |
| **字体侵入性** | 往往要求整套换 Nerd Font，影响原有英文/中文排版 | **零侵入回退字体**：只占用私有区 `U+E900–U+EA7F`（91 KB 矢量 / 61 KB 像素），原有 Consolas + 微软雅黑纹丝不动 |
| **上下文进度条** | 单调的 `███░░░` 静态方块，快爆仓不明显 | **6 套 10fps 满血消耗型科学仪表**（PCB / DNA / ECG / 量子波包 / 电磁线圈 / 游标卡尺），`≥80%` 自动触发红橙呼吸告警 |
| **风格切换** | 换风格要重写代码 | **矢量原版 & 8-BIT 像素版共用完全相同的码点**，一行代码不改，`-Pixel` 参数一键切换画风 |
| **皮肤热切换** | 改完脚本要重启 CLI | 在 Claude Code 里敲 **`/bar`** 零 Token 消耗即时秒切，且 **Codex CLI / `agy CLI` 自动读取同一份 `prefs.json` 同步换肤** |
| **TPS & 子代理统计** | 刷新慢、子代理需等结算才入账 | Claude Code 进程内直接读内存 `$.agent.list()`（**零磁盘轮询**），子代理运行期间实时汇总 Token，搭配 4 款动态 TPS 示波仪 |
| **四分之一窄屏适配** | 窗格拉窄直接换行错位、状态栏炸裂 | **多级自适应退化**：窄屏下依次省略装饰图形与次要字段，死守 `tps` / `avg` / Context 百分比，30 列零换行 |
| **会话名展示** | 挤在状态栏里被截断成 `...` 很丑 | **移入终端标签/窗口标题栏**（Codex `[tui].terminal_title` + `agy` 原生 `title.cjs`），把宽度全留给核心指标 |

---

## 二、高清效果预览

### 1. 矢量科学原版 vs 8-BIT 像素科学版（同一码点，零改代码秒切）

两套字体共享同一组私有区码点（`U+E900–U+EA7F`）。无论你是喜欢丝滑高精度仪器风，还是复古硬核 8-BIT 像素风，都只需一条命令切换：

<p align="center">
  <img src="./assets/vector-vs-pixel.gif" alt="Vector Science vs 8-BIT Pixel Science" width="860" />
</p>

### 2. 三端统一联动（Claude Code / Codex CLI / `agy CLI`）

一份配置驱动三个主力 AI CLI：在 Claude Code 里用 `/bar` 选好皮肤，Codex CLI 与 `agy CLI` 下一次刷新自动同步。下图中 `agy CLI` 同时演示了 **`≥80%` 残血红橙呼吸告警**：

<p align="center">
  <img src="./assets/three-cli-sync.gif" alt="Three CLI Unified StatusLine Sync" width="860" />
</p>

### 3. 六套满血消耗型 Context 进度条（矢量原版 & 8-BIT 像素版全览）

开局 `0%` 已用时整条满血点亮，随上下文消耗从右向左逐渐退成暗影空壳轨道；已用达到 `≥80%` 时切换暖红 / 琥珀呼吸脉冲，提醒你及时 `/compact` 或开新会话：

<p align="center">
  <img src="./assets/studio-bars-vector.gif" alt="6 Science Context Bars - Vector Edition" width="860" />
  <br />
  <img src="./assets/studio-bars-pixel.gif" alt="6 Science Context Bars - 8-BIT Pixel Edition" width="860" />
</p>

### 4. 六套旋转科学徽章 + 四套实时 TPS 示波仪表

科学徽章默认嵌在思考强度与供应商之间（`xhigh ⚛ Google`），支持 4 个挂载位置；TPS 示波仪随实时吐字速度自动加速心率 / 频谱 / 转速，空闲时自动拉平成基线：

<p align="center">
  <img src="./assets/badges-meters.gif" alt="6 Science Badges and 4 Live TPS Meters" width="860" />
</p>

---

## 三、「走近科学」贴纸图鉴

<details open>
<summary><b>一、主 Context 进度条（6 选 1，满血消耗型，18 格宽）</b></summary>

| 编号 | 名称 | `/bar` 命令 | 视觉特征与消耗表现 |
| :---: | --- | --- | --- |
| `1` | **PCB 示波电路板**（默认） | `/bar pcb` | 45° 印刷电路走线 + 焊盘过孔光脉冲巡游，消耗段断电为暗铜断路 |
| `2` | **DNA 双螺旋** | `/bar dna` | 3 碱基对立体旋转双链，消耗段退成暗影空壳双链 |
| `3` | **心电监护仪 ECG** | `/bar ecg` | 真实 P-QRS-T 窦性心律流动，上下文快耗尽时拉直为虚线基线 |
| `4` | **量子干涉波包** | `/bar quantum` | 薛定谔包络驻波高频振荡，消耗部分坍缩为量子本征基线 |
| `5` | **粒子对撞电磁线圈** | `/bar solenoid` | 斜绕螺线管包裹高能粒子束飞驰，消耗段断电变暗灰线圈 |
| `6` | **实验室游标刻度尺** | `/bar vernier` | 精密三级动储刻度 + 菱形游标指针，极搭黑白胶片/极简终端背景 |

</details>

<details open>
<summary><b>二、旋转科学徽章（6 选 1 + 可关闭，支持 4 个挂载位）</b></summary>

| 名称 | `/bar` 命令 | 占宽 | 动态细节 |
| --- | --- | :---: | --- |
| **卢瑟福原子核**（默认） | `/bar badge atom` | 2 格无缝 | 3 条交叉椭圆轨道 + 3 颗电子公转，有子代理运转时加速 |
| **黑洞吸积盘** | `/bar badge planet` | 2 格无缝 | 星际穿越 Gargantua 吸积环 + 相对论光斑公转 |
| **牛顿摆** | `/bar badge cradle` | 2 格无缝 | 4 颗钢球动量守恒交替碰撞摆动 |
| **实验室圆盘雷达** | `/bar badge radar` | 2 格无缝 | 双同心距环 + 旋转扫描线 + 目标回波闪烁 |
| **苯环共轭 π 键** | `/bar badge benzene` | 1 格 | 有机化学六元苯环，共轭双键持续共振 |
| **同位素核能三叶** | `/bar badge isotope` | 1 格 | 核能三叶标志自转 |
| **关闭徽章** | `/bar badge off` | — | 恢复极简圆点 `•` |

</details>

<details open>
<summary><b>三、实时 TPS 示波仪（4 选 1 + 可关闭，紧贴 tps 左侧）</b></summary>

| 名称 | `/bar` 命令 | 占宽 | 速率联动机制 |
| --- | --- | :---: | --- |
| **迷你心电示波器**（默认） | `/bar tps ecg` | 4 格 | TPS 越高心率越狂飙，空闲 `0 tps` 自动拉成水平基线 |
| **8 通道科研频谱** | `/bar tps fft` | 4 格 | 4 格双列细柱 + 峰值浮标，随吐字速率高低起伏 |
| **高速离心机转子** | `/bar tps gyro` | 1 格 | 紧凑单格旋转涡轮，窄屏友好 |
| **牛顿摆节拍器** | `/bar tps cradle` | 2 格 | 吐字越快摆动越急促 |
| **纯数字模式** | `/bar tps off` | — | 只显示 `38 tps  avg 25` |

</details>

---

## 四、3 步安装指南（Windows 照抄即可）

### 前置要求
- **Windows 10 / 11 + Windows Terminal**（原生支持逗号分隔回退字体链，不覆盖原字体）
- **Python 3**（用于 Claude Code 兜底脚本与 Codex MCP 状态栏）
- **Node.js**（仅使用 `agy CLI` 时需要）

### 第 1 步：克隆仓库

```powershell
git clone https://github.com/Aschenbath/aurora-cli-statusline.git
cd aurora-cli-statusline
```

### 第 2 步：运行一键安装脚本（按需求任选一条）

```powershell
# ① 默认推荐：安装「矢量科学原版」+ Claude Code / Codex / agy 全部配置
.\install.ps1

# ② 想要 8-BIT 像素科学版（同一套码点，一行代码不改）：
.\install.ps1 -Pixel

# ③ 只装 Claude Code（不动 Codex 和 agy）：
.\install.ps1 -SkipCodex -SkipAgy

# ④ 只想先看看脚本会改哪些路径，不实际落盘：
.\install.ps1 -DryRun
```

> **若 PowerShell 提示禁止运行脚本**：先执行一次 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`（或用 `powershell -ExecutionPolicy Bypass -File .\install.ps1`）。

<details>
<summary><b>查看 <code>install.ps1</code> 全部参数与自动化操作清单</b></summary>

| 参数 | 说明 |
| --- | --- |
| *(无参数)* | 安装矢量版 `ScienceLabBar.ttf` + 配置 WT + 部署 CC / Codex / agy |
| `-Pixel` | 改用 8-BIT 像素版 `SciencePixelBar.ttf` |
| `-DryRun` | 仅预览会修改的文件与字体字符串，不写入磁盘 |
| `-Uninstall` | 卸载补丁字体并将 Windows Terminal `font.face` 还原为原字体 |
| `-SkipWT` | 不修改 Windows Terminal 的 `settings.json` |
| `-SkipClaude` | 不部署 Claude Code 状态栏与 `aurora-statusline` 插件 |
| `-SkipCodex` | 不部署 Codex CLI 状态栏 |
| `-SkipAgy` | 不部署 `agy CLI` 状态栏与标题脚本 |

**脚本自动完成的 5 件事**：
1. 安装 `ScienceLabBar.ttf`（或 `-Pixel` 时的 `SciencePixelBar.ttf`）到 `%LOCALAPPDATA%\Microsoft\Windows\Fonts\` 并注册到 `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts`；
2. 将 Windows Terminal `settings.json` 中的 `profiles.defaults.font.face` 更新为 `"<原字体>, ScienceLabBar"`（若原本未指定则设为 `"Consolas, ScienceLabBar"`）；
3. 复制 `claude-code/statusline.py` 和 `claude-code/aurora-statusline` 到 `~/.claude/` 并更新 `~/.claude/settings.json`；
4. 复制 `codex-cli/statusline.py` 到 `~/.codex/aurora-statusline.py`（若 `~/.codex/config.toml` 尚未配置 `[mcp_servers.aurora]`，会打印精确 TOML 片段提示粘贴）；
5. 复制 `agy-cli/statusline.cjs` 与 `title.cjs` 到 `~/.gemini/antigravity-cli/` 并更新其 `settings.json`。

</details>

### 第 3 步：重启终端生效（关键！）

1. **关闭所有 Windows Terminal 窗口并重新打开一次**（DirectWrite 仅在进程启动时读取新安装的用户字体，不重开会暂时显示 `◆?` 或 `□`）。
2. 启动 `claude`（或已有会话输入 `/reload-plugins`），立即看到 10fps 极光科学状态栏。
3. 使用 Codex CLI 时，重开一次 `codex` 会话即可加载新版 MCP 状态栏。

---

## 五、命令行实时换肤指南（`/bar` 零重启秒切）

在 Claude Code 任意输入框（甚至模型正在输出时）敲 `/bar` 即可即时换肤，**不发模型请求、不消耗 Token**，配置持久化在 `~/.claude/plugins/local/aurora-statusline/prefs.json`，**Codex CLI** 和 **`agy CLI`** 自动读取联动。

### 3 套推荐预设配方（直接复制）

- **默认实验台风**（PCB 示波板 + 原子核 + 心电 TPS）：
  `/bar reset`
- **星际极客风**（DNA 双螺旋 + 黑洞吸积盘 + 8 通道频谱）：
  `/bar dna` → `/bar badge planet` → `/bar tps fft`
- **极简胶片专注风**（实验室游标卡尺 + 苯环徽章 + 纯数字 TPS）：
  `/bar vernier` → `/bar badge benzene` → `/bar tps off`

### 全部 `/bar` 命令速查

```text
/bar                                  查看当前搭配与全部可选项
/bar next                             顺切下一套进度条（pcb → dna → ecg → quantum → solenoid → vernier）
/bar pcb | dna | ecg | quantum | solenoid | vernier    指定主进度条（也支持 /bar 1 ~ /bar 6）

/bar badge atom | planet | cradle | radar | benzene | isotope | off   换科学徽章
/bar badge mid | left | right | footer                                调徽章位置（默认 mid：强度与供应商之间）

/bar tps ecg | fft | gyro | cradle | off                              换实时 TPS 示波器
/bar red on | off                                                     开关 ≥80% 残血红橙呼吸告警
/bar reset                                                            一键恢复默认搭配
```

### 随时在「矢量版 ↔ 8-BIT 像素版」之间无痛互切

两套字体码点 100% 一致，切换只需更新字体并重开 Windows Terminal：

```powershell
.\install.ps1 -SkipClaude -SkipCodex -SkipAgy          # 切回 矢量科学原版
.\install.ps1 -Pixel -SkipClaude -SkipCodex -SkipAgy   # 切到 8-BIT 像素科学版
```

<details>
<summary><b>查看三端共享的 <code>prefs.json</code> 格式（也可手动编辑）</b></summary>

文件路径：`~/.claude/plugins/local/aurora-statusline/prefs.json`

```json
{
  "bar": "pcb",
  "badge": "atom",
  "badgePos": "mid",
  "tpsMeter": "ecg",
  "lowRed": true
}
```

</details>

---

## 六、技术原理与架构设计

### 1. 三端数据流与联动架构

```mermaid
flowchart LR
  User["在 Claude Code 输入 /bar"] -->|immediate: true 零模型调用| Prefs["~/.claude/plugins/local/aurora-statusline/prefs.json"]
  Prefs -->|实时内存生效| CC["Claude Code 插件 (10fps + $.agent.list() 子代理汇总)"]
  Prefs -->|mtime_ns 缓存热读| Codex["Codex CLI MCP Footer (statusline.py)"]
  Prefs -->|mtime_ns 缓存热读| Agy["Antigravity CLI (statusline.cjs)"]
  CC & Codex & Agy -->|输出 U+E900~U+EA7F Truecolor ANSI| WT["Windows Terminal / WezTerm / Kitty"]
  Font["ScienceLabBar.ttf 或 SciencePixelBar.ttf"] -.->|回退字体链渲染| WT
```

### 2. 为什么既不改主字体，又不会出现中缝/错位？

- **严格对齐 Consolas 网格**：两套字体均按 `2048 UPM`、`advanceWidth = 1126` 构建，精确匹配 `Consolas` 单格宽高比，绝不挤歪英文字母与中文方块字。
- **2 格无缝拼接（零中缝）**：像原子核、黑洞吸积盘、牛顿摆、圆盘雷达这类 2 格宽图形，在 TrueType 构建阶段显式执行 `recalcBounds(glyf)` 修正 `hmtx.lsb`，并在左右半幅接缝处叠加 `22` 单位微出血，彻底消除终端字符单元格之间的 1px 竖缝。
- **零磁盘 I/O 的子代理实时汇总**：Claude Code 插件每 `1s`（活跃）/ `3s`（空闲）直接查询进程内 `$.agent.list()`，按 `agent.id` 合并 `agent.usage` 与 `turn.step` 增量，避免重复计数，并在子代理结束被回收后保持峰值直到 `/clear`。
- **窄屏退化优先级**：针对四分之一分屏等极窄窗口，状态栏内置逐级裁剪策略——优先依次省略渠道名、弱后缀、`Context` 文字、TPS 装饰仪、`cache`、`1M`，**把最后的空间留给 `tps`、`avg` 和 Context 百分比**，实测 `34–110` 列全程零换行。

### 3. 私有区码点分区表（`U+E900–U+EA7F`）

方便二次开发或自己画新皮肤时直接对照：

| 码点区间 | 字形用途 | 占宽 / 帧数 |
| --- | --- | --- |
| `U+E900–E90F` / `U+E920–E92F` | DNA 双螺旋（点亮 / 暗影空壳） | 1 格 × 16 帧 |
| `U+E940–E94F` / `U+E950` | 心电监护仪 ECG（波形 / 平直虚线） | 1 格 × 16 帧 + 1 |
| `U+E960–E96F` / `U+E970` | 量子干涉波包（波包 / 坍缩基线） | 1 格 × 16 帧 + 1 |
| `U+E980–E98F` / `U+E990–E99F` | 粒子对撞电磁线圈（通电 / 断电） | 1 格 × 16 帧 × 2 |
| `U+E9A0–E9A3` | 实验室游标刻度尺（普通 / 主刻 / 指针 / 空） | 1 格 × 4 态 |
| `U+E9A8–E9AB` / `U+E9AC–E9AF` | PCB 示波电路板（通电走线 / 暗铜断路） | 1 格 × 4 节 × 2 |
| `U+E9B0–E9BF` + `U+E9C0–E9CF` | 卢瑟福原子核（左半 + 右半） | 2 格无缝 × 16 帧 |
| `U+E9D0–E9DF` + `U+E9E0–E9EF` | 黑洞吸积盘（左半 + 右半） | 2 格无缝 × 16 帧 |
| `U+E9F0–E9F7` | 苯环共轭 π 键 | 1 格 × 8 帧 |
| `U+EA00–EA0F` | 高速离心机转子 (`gyro`) | 1 格 × 16 帧 |
| `U+EA10–EA1F` | 8 通道双列科研频谱 (`fft`) | 1 格 × 16 级 |
| `U+EA20–EA2F` + `U+EA30–EA3F` | 实验室圆盘雷达（左半 + 右半） | 2 格无缝 × 16 帧 |
| `U+EA40–EA41` | 矢量圆角胶囊左右半圆帽 | 1 格 × 2 |
| `U+EA50–EA5F` + `U+EA60–EA6F` | 牛顿摆（左半 + 右半） | 2 格无缝 × 16 帧 |
| `U+EA70–EA7F` | 同位素核能三叶 | 1 格 × 16 帧 |

---

## 七、macOS / Linux / 其他终端手动配置

状态栏代码本身完全跨平台（TypeScript / Python / Node.js）。在非 Windows Terminal 环境下，只需双击安装 [`font/ScienceLabBar.ttf`](./font/ScienceLabBar.ttf)（或 [`font/SciencePixelBar.ttf`](./font/SciencePixelBar.ttf)），并添加到终端回退字体链：

- **WezTerm**：
  ```lua
  config.font = wezterm.font_with_fallback({ 'JetBrains Mono', 'ScienceLabBar' })
  ```
- **Kitty**（`kitty.conf`）：
  ```conf
  symbol_map U+E900-U+EA7F ScienceLabBar
  ```
- **Alacritty / Ghostty / iTerm2**：在字体配置中把 `ScienceLabBar`（或 `SciencePixelBar`）加为第二回退字体即可。

---

## 八、常见问题 FAQ & 排障

| 现象 / 问题 | 原因与解决方法 |
| --- | --- |
| 进度条或徽章显示成 **`◆?`** 或 **`□`** | Windows Terminal 启动时会缓存 DirectWrite 字体表。**把所有 WT 窗口全部关闭再重开一次**即可正常显示；同时确认 WT `settings.json` 的 `profiles.defaults.font.face` 包含 `ScienceLabBar`（或 `SciencePixelBar`）。 |
| 在 Claude Code 里敲 `/bar` 提示未知命令 | 在会话内执行 `/reload-plugins`，确认 `~/.claude/settings.json` 的 `env.CLAUDE_CODE_PLUGIN_DIRS` 指向了 `~/.claude/plugins/local/aurora-statusline`。 |
| Codex CLI 状态栏没有变化 | 确认 `~/.codex/config.toml` 已合并 [`codex-cli/config.snippet.toml`](./codex-cli/config.snippet.toml) 里的 `[tui]` 与 `[mcp_servers.aurora]`，然后重开一次 `codex` 会话以重载 MCP 子进程。 |
| 我原本用的是 JetBrains Mono / Cascadia Code，会被覆盖成 Consolas 吗？ | **不会**。`install.ps1` 会读取你当前的 `profiles.defaults.font.face`，仅在末尾追加 `, ScienceLabBar`，保留你原本的主字体。 |
| 怎么一键卸载还原？ | 执行 `.\install.ps1 -Uninstall` 并重开 Windows Terminal，即可移除补丁字体并恢复原始 `font.face`。 |

---

## 九、本地工坊预览、二次定制字形与单元测试

- **在线免安装试戴**：https://usemagpie.ai/a/t5wqqdbsmc4l4pjn
- **本地启动贴纸工坊**（调滑块试各种进度条 / 徽章 / TPS 仪 / 字号 / 矢量与像素对比）：
  ```powershell
  python -m http.server 8765
  # 浏览器访问 http://127.0.0.1:8765/studio/
  ```
- **自己画新科学仪器并重新编译 TTF**（仅依赖 `pip install fonttools`）：
  ```powershell
  python font/build_science_font.py          # 重新生成 font/ScienceLabBar.ttf
  python font/build_pixel_science_font.py    # 重新生成 font/SciencePixelBar.ttf
  ```
- **运行 Claude Code 插件校验与 12 项单元测试**：
  ```powershell
  claude plugin validate "$HOME\.claude\plugins\local\aurora-statusline"
  claude plugin test "$HOME\.claude\plugins\local\aurora-statusline"
  # 预期：12 pass / 0 fail，0 warnings
  ```

---

## 十、仓库目录结构

```text
aurora-cli-statusline/
├── LICENSE                            # MIT License
├── install.ps1                        # Windows 一键安装 / -Pixel 像素切肤 / -DryRun / -Uninstall
├── assets/
│   ├── hero-statusline.gif            # 主状态栏 2x Retina 10fps 动图
│   ├── vector-vs-pixel.gif            # 矢量科学原版 vs 8-BIT 像素科学版同屏对比
│   ├── three-cli-sync.gif             # Claude Code / Codex / agy 三端联动 + 86% 告警演示
│   ├── studio-bars-vector.gif         # 6 套满血消耗进度条（矢量科学原版卡片动图）
│   ├── studio-bars-pixel.gif          # 6 套满血消耗进度条（8-BIT 像素科学版卡片动图）
│   ├── bars-showcase.gif              # 6 套满血消耗进度条 + 残血告警对比
│   └── badges-meters.gif              # 6 套科学徽章 + 4 套 TPS 示波仪对比
├── font/
│   ├── ScienceLabBar.ttf              # 91 KB 矢量科学补丁字体（298 字形）
│   ├── SciencePixelBar.ttf            # 61 KB 8-BIT 像素科学补丁字体（296 字形）
│   ├── build_science_font.py          # 矢量科学字体 fontTools 构建源码
│   └── build_pixel_science_font.py    # 像素科学字体 fontTools 构建源码
├── studio/
│   └── index.html                     # 「走近科学 · 终端贴纸工坊」双模式交互预览页
├── claude-code/
│   ├── statusline.py                  # ~/.claude/statusline.py（增量偏移缓存兜底）
│   └── aurora-statusline/             # CC 进程内 10fps 插件（/bar 热切 + 实时 TPS + 子代理汇总 + 12 项测试）
├── codex-cli/
│   ├── statusline.py                  # Codex CLI MCP 状态栏（自动联动 prefs.json）
│   └── config.snippet.toml            # ~/.codex/config.toml 参考配置
└── agy-cli/
    ├── statusline.cjs                 # agy CLI 状态栏（自动联动 prefs.json + 窄屏退化）
    ├── title.cjs                      # agy CLI 终端标题脚本
    └── settings.snippet.json          # ~/.gemini/antigravity-cli/settings.json 参考配置
```

---

## 十一、开源协议与社区致谢

- 本项目基于 **[MIT License](./LICENSE)** 完整开源，无任何闭源组件。
- 感谢并认可 **[LINUX DO 社区](https://linux.do/)** 的开源分享氛围——8-BIT 像素科学版等灵感正来自社区佬友的讨论与反馈！如果你有新的科学仪表脑洞（比如示波器李萨如图形、太阳系行星轨道、示踪粒子云室等），非常欢迎提 Issue 或 PR 一起往 `U+E900–U+EA7F` 里加贴纸！
