<div align="center">

<img src="./assets/logo.png" alt="Aurora Science CLI Statusline" width="96" height="96" />

# Aurora Science CLI Statusline v2.2

<p align="center">
  <a href="https://linux.do" alt="LINUX DO">
    <img src="https://img.shields.io/badge/LINUX-DO-FFB003.svg?logo=data:image/svg%2bxml;base64,DQo8c3ZnIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgd2lkdGg9IjEwMCIgaGVpZ2h0PSIxMDAiPjxwYXRoIGQ9Ik00Ni44Mi0uMDU1aDYuMjVxMjMuOTY5IDIuMDYyIDM4IDIxLjQyNmM1LjI1OCA3LjY3NiA4LjIxNSAxNi4xNTYgOC44NzUgMjUuNDV2Ni4yNXEtMi4wNjQgMjMuOTY4LTIxLjQzIDM4LTExLjUxMiA3Ljg4NS0yNS40NDUgOC44NzRoLTYuMjVxLTIzLjk3LTIuMDY0LTM4LjAwNC0yMS40M1EuOTcxIDY3LjA1Ni0uMDU0IDUzLjE4di02LjQ3M0MxLjM2MiAzMC43ODEgOC41MDMgMTguMTQ4IDIxLjM3IDguODE3IDI5LjA0NyAzLjU2MiAzNy41MjcuNjA0IDQ2LjgyMS0uMDU2IiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZWNlY2VjO2ZpbGwtb3BhY2l0eToxIi8+PHBhdGggZD0iTTQ3LjI2NiAyLjk1N3EyMi41My0uNjUgMzcuNzc3IDE1LjczOGE0OS43IDQ5LjcgMCAwIDEgNi44NjcgMTAuMTU3cS00MS45NjQuMjIyLTgzLjkzIDAgOS43NS0xOC42MTYgMzAuMDI0LTI0LjM4N2E2MSA2MSAwIDAgMSA5LjI2Mi0xLjUwOCIgc3R5bGU9InN0cm9rZTpub25lO2ZpbGwtcnVsZTpldmVub2RkO2ZpbGw6IzE5MTkxOTtmaWxsLW9wYWNpdHk6MSIvPjxwYXRoIGQ9Ik03Ljk4IDcwLjkyNmMyNy45NzctLjAzNSA1NS45NTQgMCA4My45My4xMTNRODMuNDI2IDg3LjQ3MyA2Ni4xMyA5NC4wODZxLTE4LjgxIDYuNTQ0LTM2LjgzMi0xLjg5OC0xNC4yMDMtNy4wOS0yMS4zMTctMjEuMjYyIiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZjlhZjAwO2ZpbGwtb3BhY2l0eToxIi8+PC9zdmc+" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-94e2d5.svg" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/CLIs-Claude%20Code%20%7C%20Codex%20%7C%20agy%20%7C%20stdin-89b4fa.svg" alt="Supported CLIs" />
  <img src="https://img.shields.io/badge/Vol.1%2B2-16%20Bars%20%C2%B7%2012%20Badges%20%C2%B7%207%20TPS%20%C2%B7%207%20Palettes-e0a8f8.svg" alt="Vol.2 Complete Collection" />
  <img src="https://img.shields.io/badge/Glyphs-1%2C430%20Dual--Bank%20(Vector%20%2B%208--BIT)-fab387.svg" alt="Custom Dual-Bank PUA Font" />
  <img src="https://img.shields.io/badge/Tests-81%2F81%20Passing-a6e3a1.svg" alt="All 81 Tests Passing" />
  <a href="https://aschenbath.github.io/aurora-cli-statusline/studio/">
    <img src="https://img.shields.io/badge/Online%20Studio-v2.2%20Live-94e2d5.svg" alt="Online Interactive Studio" />
  </a>
</p>

**Claude Code · Codex CLI · Antigravity CLI (`agy`) 统一极光状态栏 +「走近科学」Vol.1 & Vol.2 矢量 & 8-BIT 像素双字库套件**

*不动你原本的中英文字体，只挂载一个 315 KB 双字库私有区回退字体（内置 716 矢量 + 714 8-BIT 像素共 1,430 字形），三端共享一份配置、零重启热切画风/色板/进度条方向，装完即带独立短命令 `aurora`。*

[30 秒安装](#一30-秒一键安装免-git-clone) · [常用命令](#二常用命令速查aurora-与-bar-语法完全同构) · [效果全览](#三高清效果全览) · [贴纸图鉴](#四走近科学全套贴纸图鉴) · [FAQ 排障](#五常见问题-faq--排障) · [开发文档](./docs/DEVELOPMENT.md)

**[打开在线贴纸工坊 v2.2：免安装试戴全部 16 条进度条 + 12 款挂件 + 7 款 TPS 仪 + 7 套极光色板 + 导出动态 SVG 卡片 →](https://aschenbath.github.io/aurora-cli-statusline/studio/)**

<br />

<img src="./assets/hero-statusline.webp" alt="Aurora Science StatusLine Hero" width="860" />

</div>

---

## 一、30 秒一键安装（免 `git clone`）

自动探测本机已安装的 CLI（Claude Code / Codex CLI / `agy` CLI），自动安全合并 `~/.codex/config.toml`（不破坏原有 `[tui]` 与 `[[...]]` 配置），自动配置 Windows Terminal、VS Code / VS Code Insiders / Cursor / Windsurf、macOS Terminal.app、Ghostty / Kitty 字体，并安装统一本地短命令 `aurora`。

### 1. 复制一行回车

```powershell
# Windows (PowerShell 5.1 / 7)
irm https://aschenbath.github.io/aurora-cli-statusline/i.ps1 | iex
```

```bash
# macOS / Linux
curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/i.sh | sh
```

<details>
<summary>按需传参安装（指定精选套装 / 限定某几个 CLI / 干跑预览）</summary>

```powershell
# Windows：直接套用 retro 像素套装，或只配置 claude 与 codex
& ([scriptblock]::Create((irm https://aschenbath.github.io/aurora-cli-statusline/i.ps1))) -Preset retro
& ([scriptblock]::Create((irm https://aschenbath.github.io/aurora-cli-statusline/i.ps1))) -Only claude,codex -BarMode used
```

```bash
# macOS / Linux：直接套用 retro 套装，或只配置 codex 并设置浅色色板
curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/i.sh | sh -s -- --preset retro
curl -fsSL https://aschenbath.github.io/aurora-cli-statusline/i.sh | sh -s -- --only codex --palette latte
```

</details>

### 2. 最后一步：按你的终端重开生效

| 终端 | 安装脚本已自动处理 | 你需要做的最后一步 |
| --- | --- | --- |
| **Windows Terminal** | 已自动修补 `defaults` 与各 profile 的 `font.face`（Nerd Font 自动把 `ScienceLabBar` 置前防冲突） | 关闭**所有** WT 窗口再重新打开一次 |
| **VS Code / Insiders / Cursor / Windsurf** | 已自动写入/追加 `terminal.integrated.fontFamily`（Win: `Consolas, 'ScienceLabBar'`；macOS: `'AuroraMono', 'Menlo', 'ScienceLabBar'`；Linux: `monospace, 'ScienceLabBar'`） | **完全退出所有编辑器窗口**（macOS 按 `Cmd+Q`）再重开，让 Chromium 刷新系统字体缓存 |
| **macOS Terminal.app** | 已安装 `AuroraMono` 补丁字体并尝试自动切换 | 按 `Cmd+Q` 完全退出 Terminal.app 再重开（若未切，在设置 → 描述文件 → 字体选 `AuroraMono`） |
| **Ghostty / Kitty** | 已写入带标记块的 `U+E900-U+EF59 -> ScienceLabBar` 双字库映射 | 重载配置或重开终端 |
| **iTerm2 / Warp / WezTerm** | 已安装 `ScienceLabBar` 与 `AuroraMono` | iTerm2 / Warp 选 `AuroraMono`（iTerm2 也可在 Non-ASCII 选 `ScienceLabBar`）；WezTerm 加 `font_with_fallback` 后重开 |

### 3. 验真与开始玩

- 终端输入 **`aurora doctor`** 一眼验真双字库与三端配置（缺项可 **`aurora doctor --fix`** 自动修补）。
- 在 Claude Code 里输入 **`/bar`**（已有会话先 `/reload-plugins`）呼出透明实时试戴展板；纯 Codex / `agy` 用户直接用 `aurora` 本地命令换肤，三端实时联动！

---

## 二、常用命令速查（`aurora` 与 `/bar` 语法完全同构）

装完一次后，日常换肤、排障、升级、卸载全用极简短命令，**不再需要复制长链接**。

| 高频场景 | Claude Code 会话内（零 Token） | 任意终端 / Codex / `agy` 通用 |
| --- | --- | --- |
| **实时试戴展板 / 分类直达选择器** | `/bar` · `/bar color` · `/bar context` · `/bar preset` · `/bar badge` · `/bar tps`（回车弹出可视化预览列表，像 `/theme` 一样上下键实时试看） | `aurora` / `aurora status` |
| **一键演示（0→99% + 0→120 tps）** | `/bar` 展板按 `d`（或 `/bar demo`） | `aurora demo` |
| **零重启切矢量 ↔ 8-BIT 像素** | `/bar pixel` · `/bar vector`（展板按 `v`） | `aurora pixel` · `aurora vector` |
| **一键套用 7 套精选主题** | `/bar preset`（可视选择）或 `/bar preset <lab\|cyber\|swiss\|bio\|retro\|morph\|zen>` | `aurora preset retro` |
| **切换 7 套极光色板 / 明暗自适应** | `/bar color`（可视选择）或 `/bar color <aurora\|borealis\|corona\|glacier\|sakura\|mono\|latte\|auto>` | `aurora palette borealis` |
| **切换 Context 方向/红移/相变** | `/bar context`（可视选择）或 `/bar fill drain\|used` | `aurora fill used` / `aurora drain` |
| **收藏个人方案 & 分享短配方码** | `/bar save work` · `/bar use work` · `/bar code` · `/bar <配方码>` | `aurora save work` · `aurora use work` · `aurora code` |
| **一键自检 / 自动修补 / 启停单端** | `/bar doctor` | `aurora doctor [--fix]` · `aurora on\|off claude\|codex\|agy` |
| **无痛升级 / 彻底干净卸载** | — | `aurora update` · `aurora uninstall`（保留配置加 `--keep-prefs`） |

<details>
<summary><b>展开查看全部 `/bar` 展板快捷键、组合命令与 4 套推荐高颜值配方</b></summary>

#### `/bar` 原生展板快捷键（宽屏自动双栏显示常用命令速查，列表到顶/到底停住不回绕）
- **`↑` / `↓`（或滚轮 / `j` / `k`）**：上下浏览，8 行可视区 10fps 逐行实时预览（16 款进度条整整 2 屏）
- **`←` / `→` / `Tab`**：切换 4 大分页（`进度条 16` · `小挂件 12` · `TPS 仪 7` · `位置与开关`）
- **`v`**：零重启实时热切 `矢量原版 ↔ 8-BIT 像素版`
- **`Space`**：在「位置与开关」页确认挂件位置、轮换色板、切换 `drain/used` 与各项物理开关（光标路过绝不误改）
- **`1`–`7` / `s` / `p` / `r`**：试穿 7 套主题 / 盲盒随机 / 切 3 档负载预览 / 恢复默认 · **`Enter`** 保存并三端同步 · **`Esc`** 取消还原

#### 4 套推荐高颜值单行配方（支持 Tab 组合补全，也可直接粘贴短配方码）
- **星际高能红移**：`/bar chirp badge pulsar tps gauge doppler on`（短码 `V:chirp/pulsar-m/gauge/rd`）
- **瑞士精密机械**：`/bar gears badge crystal tps gauge`（短码 `V:gears/crystal-m/gauge/r`）
- **阿波罗复古像素**：`/bar preset retro`（短码 `P:tape/radar-m/binary/r`）
- **浅色白天护眼（正向已用）**：`/bar vernier badge atom tps off palette latte fill used`（短码 `V:vernier/atom-m/off/ru@latte`）

#### 其他完整子命令
```text
/bar <名称或 1~16>                                切换主进度条（支持 /bar next）
/bar badge <挂件名|off> [mid|left|right|footer]   换挂件样式或挂载位置
/bar tps <ecg|fft|gyro|cradle|osc|gauge|binary|off>   换实时 TPS 仪表
/bar red|doppler|phase|cycle|telemetry|taskbar on|off 各项开关
/bar random | /bar reset                          随机盲盒 / 恢复默认
```

</details>

---

## 三、核心亮点 & 高清效果全览

| 维度 | Aurora Science CLI Statusline v2.2 |
| --- | --- |
| **零侵入双字库字体** | `ScienceLabBar.ttf`（315 KB）单文件封装矢量（`U+E900–EC8F`）+ 8-BIT 像素（`U+EC90–EF59`）共 1,430 字形，不动原有中英文字体；macOS 单字体终端另配 OFL-1.1 补丁字体 `AuroraMono` |
| **16 条进度条 · 方向可选** | 满血能量条（`drain`，开局全亮秀贴纸）与正向已用条（`used`，用了多少亮多少）一键切换，数字始终保持符合直觉的已用 `%`；支持 `≥80%` 残血呼吸、多普勒红移与物理相变 |
| **7 套极光光谱色板 + 明暗自适应** | 6 套暗底清透极光：`aurora`（极光暮夜）/ `borealis`（翡翠北极光）/ `corona`（磁暴红极光）/ `glacier`（极夜冰川）/ `sakura`（夜樱星云）/ `mono`（月光银盐仅告警留红）+ 浅底 `latte`（白昼浅底高对比），`auto` 按 `COLORFGBG`（含 256 色亮度）与 `AURORA_THEME` 自动切浅深（平滑兼容旧别名 `amber → corona`、`nord → glacier`） |
| **零占宽物理相位微语义** | Prompt Cache 5 分钟余温提示（240–300s 琥珀、>300s 降温暗灰）、思考/工具/卡顿微色温、并行子代理 `×N` 轻标；全端多级窄屏退化，窄至 20–30 列零折行 |
| **三端同步 + 通用渲染协议** | Claude Code / Codex CLI / `agy` CLI 实时共享 `prefs.json` 与项目级白名单 `.aurora.json`；附带 `aurora render` 标准 stdin JSON → 2 行 ANSI 协议，轻松接入 Gemini CLI / OpenCode / tmux |

> 全部展示动图均基于真实 `ScienceLabBar.ttf` + `AuroraMono` 字形以 **2× Retina（1720px 宽）24-bit 无损动态 WebP** 渲染，零 256 色抖动与缩放发虚，所见即所得（可用 `python scripts/render_showcase_assets.py` 一键重绘）。

### 1. 原生 `/bar` 交互式实时预览展板

<p align="center">
  <img src="./assets/bar-studio-tui.webp" alt="Native Claude Code /bar Interactive Live-Preview Studio Pane" width="860" />
</p>

### 2. 7 套极光光谱色板同屏对比（6 暗底 + 白昼浅底 `latte`，按 `c` 一键切换）

<p align="center">
  <img src="./assets/aurora-palettes.webp" alt="7 Aurora Spectrum Palettes Side-by-Side Live Comparison" width="860" />
</p>

### 3. 矢量 ↔ 8-BIT 像素双字库零重启热切 & 三端同步

<p align="center">
  <img src="./assets/vector-vs-pixel.webp" alt="Vector Science vs 8-BIT Pixel Science" width="860" />
</p>

<p align="center">
  <img src="./assets/three-cli-sync.webp" alt="Three CLI Unified StatusLine Sync" width="860" />
</p>

<details>
<summary><b>展开查看全部 16 条进度条 · 12 款挂件 · 7 款 TPS 仪动图全览（Vol.1 + Vol.2 矢量 & 8-BIT 像素）</b></summary>

<p align="center">
  <b>Vol.1 经典 6 款进度条（矢量 & 8-BIT 像素）</b><br />
  <img src="./assets/studio-bars-vector.webp" alt="Vol.1 6 Science Context Bars - Vector Edition" width="860" /><br />
  <img src="./assets/studio-bars-pixel.webp" alt="Vol.1 6 Science Context Bars - 8-BIT Pixel Edition" width="860" />
</p>

<p align="center">
  <b>Vol.2 新增 10 款进度条（矢量 & 8-BIT 像素）</b><br />
  <img src="./assets/vol2-bars-vector.webp" alt="Vol.2 10 New Science Context Bars - Vector Edition" width="860" /><br />
  <img src="./assets/vol2-bars-pixel.webp" alt="Vol.2 10 New Science Context Bars - 8-BIT Pixel Edition" width="860" />
</p>

<p align="center">
  <b>Vol.1 & Vol.2 全部 12 款旋转挂件 + 7 款实时 TPS 仪表</b><br />
  <img src="./assets/badges-meters.webp" alt="Vol.1 6 Science Badges and 4 Live TPS Meters" width="860" /><br />
  <img src="./assets/vol2-badges-meters.webp" alt="Vol.2 6 New Science Badges and 3 New TPS Meters" width="860" />
</p>

</details>

---

## 四、「走近科学」全套贴纸图鉴

<details>
<summary><b>一、全部 16 款主 Context 进度条（<code>/bar 1</code> ~ <code>/bar 16</code> 或名称秒切）</b></summary>

| 编号 | 名称 | 命令 | 视觉特征 |
| :---: | --- | --- | --- |
| `1` | **PCB 示波电路板**（默认） | `/bar pcb` | 45° 印刷电路走线 + 焊盘过孔光脉冲，空段暗铜断路 |
| `2` | **DNA 双螺旋** | `/bar dna` | 3 碱基对立体旋转双链，空段暗影空壳双链 |
| `3` | **心电监护仪 ECG** | `/bar ecg` | P-QRS-T 窦性心律流动，空段虚线基线 |
| `4` | **量子干涉波包** | `/bar quantum` | 薛定谔包络驻波高频振荡，空段本征基线 |
| `5` | **粒子对撞电磁线圈** | `/bar solenoid` | 斜绕螺线管包裹高能粒子束，空段断电暗灰 |
| `6` | **实验室游标刻度尺** | `/bar vernier` | 三级刻度 + 菱形游标指针，极搭胶片/极简风格 |
| `7` | **高速差分眼图** | `/bar eye` | SerDes 交叉菱形眼图 + 时钟刻度，空段 0V 基线 |
| `8` | **光纤全反射波导** | `/bar fiber` | 玻璃纤壁 45° 锯齿全反射光束 + 撞壁光斑 |
| `9` | **图灵穿孔纸带** | `/bar tape` | 阿波罗计算机双轨穿孔带 + 中轴导孔滚过 |
| `10` | **共轭苯环碳链** | `/bar polymer` | 六元苯环串联锯齿共轭双键碳骨架 |
| `11` | **神经元髓鞘传导** | `/bar axon` | 胶囊髓鞘 + 郎飞结动作电位电光跳跃 |
| `12` | **LIGO 引力波啁啾** | `/bar chirp` | 左疏右密三级变频啁啾波，空段平直时空 |
| `13` | **卡门涡街** | `/bar vortex` | 上下交错反向旋转涡旋沿尾流漂移 |
| `14` | **透明咬合齿轮链** | `/bar gears` | 奇偶格正反转真实啮合传动，空段静止齿廓 |
| `15` | **费曼粒子传播子** | `/bar feynman` | 费米子世界线 + 波浪光子交换 + 碰撞星芒顶角 |
| `16` | **曲速星轨** | `/bar warp` | 多层长短光速星轨彗尾飞驰，空段深空星点 |

</details>

<details>
<summary><b>二、全部 12 款旋转科学挂件（支持 <code>mid</code> / <code>left</code> / <code>right</code> / <code>footer</code>）</b></summary>

| 名称 | 命令 | 占宽 | 动态细节 |
| --- | --- | :---: | --- |
| **卢瑟福原子核**（默认） | `/bar badge atom` | 2 格 | 3 条交叉椭圆轨道 + 电子公转 |
| **黑洞吸积盘** | `/bar badge planet` | 2 格 | Gargantua 吸积环 + 相对论光斑公转 |
| **牛顿摆** | `/bar badge cradle` | 2 格 | 4 颗钢球动量守恒交替碰撞 |
| **实验室圆盘雷达** | `/bar badge radar` | 2 格 | 双同心距环 + 旋转扫描线 + 回波 |
| **苯环共轭 π 键** | `/bar badge benzene` | 1 格 | 六元苯环共轭双键共振 |
| **同位素核能三叶** | `/bar badge isotope` | 1 格 | 核能三叶高速自转 |
| **竖版迷你 DNA** | `/bar badge helix` | 1 格 | 竖立旋转迷你双螺旋 |
| **牛顿三棱镜色散** | `/bar badge prism` | 2 格 | 白光经棱镜折射为三束流动光谱 |
| **灯塔脉冲星** | `/bar badge pulsar` | 2 格 | 中子星磁轴双极光束扫射 |
| **混沌双摆** | `/bar badge pendulum` | 2 格 | 双连杆摆球非周期甩动 + 尾迹 |
| **磁场双极子** | `/bar badge magnet` | 1 格 | 条形磁芯 + 脉动扩散磁感线 |
| **3D 旋转晶格** | `/bar badge crystal` | 1 格 | 正八面体晶胞 3D 绕轴自转 |
| **关闭挂件** | `/bar badge off` | — | 恢复极简圆点 `•` |

</details>

<details>
<summary><b>三、全部 7 款实时 TPS 仪表（随实时吐字速率动态联动）</b></summary>

| 名称 | 命令 | 占宽 | 速率联动机制 |
| --- | --- | :---: | --- |
| **迷你心电示波器**（默认） | `/bar tps ecg` | 4 格 | TPS 越高心率越快，空闲自动拉成水平基线 |
| **8 通道科研频谱** | `/bar tps fft` | 4 格 | 双列细柱 + 峰值浮标随吐字起伏 |
| **离心机转子** | `/bar tps gyro` | 1 格 | 紧凑单格涡轮，极窄屏友好 |
| **牛顿摆节拍器** | `/bar tps cradle` | 2 格 | 吐字越快摆动越急促 |
| **李萨如示波驻波** | `/bar tps osc` | 4 格 | 双频相干正弦驻波实时示波 |
| **模拟指针转速表** | `/bar tps gauge` | 2 格 | 半圆表盘指针随 `0~120+` TPS 真实甩针 |
| **矩阵 LED 流水灯** | `/bar tps binary` | 2 格 | 3×3 二进制点阵跳动指示 |
| **纯数字模式** | `/bar tps off` | — | 只显示 `64 tps  avg 38` |

</details>

---

## 五、常见问题 FAQ & 排障

遇到任何显示问题，先跑一条 **`aurora doctor`**（带 `--fix` 自动修补常见问题）。

| 现象 / 问题 | 原因与解决方法 |
| --- | --- |
| **VS Code / Cursor 集成终端显示成箭头或方块 `□`** | VS Code 缺省未配 `terminal.integrated.fontFamily` 时会落入系统图标字体（Segoe Fluent Icons）。v2.2 安装器与 `aurora doctor --fix` 现已自动补写；手动配置请按平台填入：<br>• **Windows**：`"terminal.integrated.fontFamily": "Consolas, 'ScienceLabBar'"`<br>• **macOS**：`"terminal.integrated.fontFamily": "'AuroraMono', 'Menlo', 'ScienceLabBar'"`<br>• **Linux**：`"terminal.integrated.fontFamily": "monospace, 'ScienceLabBar'"`<br>配完**必须完全退出所有编辑器窗口再重开**。若启用 WebGL 时字形占位偏宽，可额外加 `"terminal.integrated.gpuAcceleration": "off"`。 |
| **主字体是 Nerd Font，Vol.2 图形变成 VS Code 图标** | Nerd Font v3 的 Codicons 占用了 `U+EA60–U+EC1E`。v2.2 安装器已自动将 `ScienceLabBar` 置于 Nerd Font 之前；若手工配置，请把 `'ScienceLabBar'` 放在 Nerd Font 前面，或直接切换零冲突的 `aurora pixel`（使用 `U+EC90–U+EF59`）/ `AuroraMono`。 |
| **macOS 终端里图形显示成 `[?]`** | macOS CoreText 不会自动回退私有区字符：请将终端字体设为安装器附带的 **`AuroraMono`**（iTerm2 也可在 Non-ASCII 选 `ScienceLabBar`），然后按 **`Cmd+Q`** 彻底退出重开。 |
| **Claude Code 敲 `/bar` 提示未知命令** | 会话内执行 `/reload-plugins`，或运行 `aurora doctor` 检查 `~/.claude/settings.json` 的 `env.CLAUDE_CODE_PLUGIN_DIRS`。 |
| **如何无痛升级或彻底卸载？** | 升级运行 **`aurora update`**（自动保留你的 `prefs.json` 搭配）；卸载运行 **`aurora uninstall`**（自动还原字体、终端/编辑器配置、三端脚本与注册项，不留满屏方块；加 `--keep-prefs` 可保留偏好）。 |

---

## 六、开发者文档与开源致谢

- 架构图、单真源契约 `spec/theme-manifest.json`、PUA 码点分区表、`aurora render` 通用 stdin 协议、字体编译与全量 78 项测试运行说明，见 **[`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md)**。
- 本项目代码基于 **[MIT License](./LICENSE)** 完整开源；预打补丁字体 `AuroraMono` 基于 JetBrains Mono（**[SIL OFL 1.1](./font/OFL-JetBrainsMono.txt)**）衍生制作并依规重命名。
- 感谢 **[LINUX DO 社区](https://linux.do/)** 的开源分享与实测反馈（8-BIT 像素版、Vol.2 仪表、VS Code 自动配置与众多稳定性改进都来自社区佬友的真实声音）。
