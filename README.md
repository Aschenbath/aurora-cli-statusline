<div align="center">

# Aurora Science CLI Statusline

**三端 AI CLI（Claude Code · Codex CLI · Antigravity CLI）统一极光状态栏 +「走近科学」自定义矢量贴纸字体套件**

*不改原英文字体（Consolas）与中文字体（微软雅黑），仅用 91 KB 私有区矢量补丁字体 + 10fps 进程内动画，把实验室仪表搬进终端状态栏。*

**[在线体验「走近科学 · 终端贴纸工坊」交互展板 →](https://usemagpie.ai/a/t5wqqdbsmc4l4pjn)**

<br />

<img src="./assets/hero-statusline.gif" alt="Aurora Science StatusLine Hero" width="860" />

</div>

---

## 视觉展示

### 1. 六套满血消耗型 Context 进度条 + 残血呼吸告警

开局 `0%` 已用时整条满血点亮，随上下文消耗从右向左退成暗影轨道；已用达到 `≥ 80%` 时自动切换暖红 / 琥珀呼吸脉冲告警。随时通过 `/bar 1..6` 或 `/bar next` 秒切：

<p align="center">
  <img src="./assets/bars-showcase.gif" alt="6 Science Context Bars Showcase" width="860" />
</p>

### 2. 六套旋转科学徽章 + 四套实时 TPS 示波仪表

科学徽章默认以亮青色嵌入思考强度与供应商之间（`xhigh ⚛ Google`），左侧模型名与下方 `1M Context` 严丝合缝对齐；TPS 示波仪随实时吐字速率加速心率 / 频谱 / 转速，空闲自动拉平成静态基线：

<p align="center">
  <img src="./assets/badges-meters.gif" alt="6 Science Badges and 4 Live TPS Meters" width="860" />
</p>

---

## 核心特性

| 模块 | 能力说明 |
| --- | --- |
| **自定义矢量补丁字体** | `font/ScienceLabBar.ttf`（`91 KB`，`298` 个私有区 `U+E900–U+EA7F` 矢量字形），字宽与光学中轴严格对齐 `Consolas`，作为 Windows Terminal 回退字体（`"Consolas, ScienceLabBar"`），零侵入原英文字体与中文字体 |
| **本地实时热切 `/bar`** | 在 Claude Code 任意对话中（甚至模型吐字期间）输入 `/bar ...` 即可秒切进度条、徽章、徽章位置、TPS 示波器与告警开关，**不发模型请求、不消耗 Token**，自动持久化到 `prefs.json` |
| **实时滑动窗口 TPS + 子代理汇总** | Hook `turn.step` 3 秒 30 桶环形缓冲实时算瞬时 TPS；叠加纯内存 `$.agent.list()` 同步（活动 `1s` / 空闲 `3s`，零磁盘扫描），重载插件前已在运行的子代理也能 1 秒内补齐总 `tokens` |
| **四分之一窄屏自适应退化** | 按优先级逐步隐藏低权重装饰段（渠道名 → 弱后缀 → `Context` → TPS 仪 → `cache` → `1M`），优先保住 `tps` 与 `avg`，30 列窄窗格下零换行、零字符撕裂 |
| **三端 CLI 统一布局与标题** | Claude Code / Codex CLI / Antigravity CLI 统一采用 `<模型名> <思考强度> · <供应商>`；会话名移至原生输入栏右上角或终端窗口/标签标题栏，不再挤占状态栏 |
| **「走近科学」贴纸工坊** | 完整保留 [`studio/index.html`](./studio/index.html) 交互式贴纸搭配页与 [`font/build_science_font.py`](./font/build_science_font.py) `fontTools` 矢量源码，随时二次定制新字形 |

---

## 换电脑一键开箱即用（Windows）

```powershell
git clone https://github.com/Aschenbath/aurora-cli-statusline.git
cd aurora-cli-statusline
.\install.ps1
```

> 可选开关：`-DryRun`（仅预览变更不写入）、`-SkipWT`、`-SkipClaude`、`-SkipCodex`、`-SkipAgy`。

安装完成后只需两步：
1. **关闭所有 Windows Terminal 窗口并重新打开一次**（DirectWrite 仅在进程启动时扫描新装的用户字体）。
2. 在 Claude Code 中执行 `/reload-plugins`（新开会话会自动加载）。
3. 若 Codex 的 `~/.codex/config.toml` 尚未配置 `[mcp_servers.aurora]`，按脚本输出的片段合并即可（模板见 [`codex-cli/config.snippet.toml`](./codex-cli/config.snippet.toml)）。

---

## `/bar` 实时热切命令速查

| 命令 | 说明 |
| --- | --- |
| `/bar` | 查看当前贴纸搭配与全部命令 |
| `/bar next` | 一键轮换下一套 Context 进度条（边看边盲挑） |
| `/bar pcb` 或 `/bar 1` | PCB 示波电路板（默认） |
| `/bar dna` 或 `/bar 2` | DNA 双螺旋（经典 3 碱基对立体旋转） |
| `/bar ecg` 或 `/bar 3` | 心电监护仪 ECG（P-QRS-T 波形 → 耗尽拉直虚线） |
| `/bar quantum` 或 `/bar 4` | 量子干涉波包（薛定谔驻波 → 坍缩本征基线） |
| `/bar solenoid` 或 `/bar 5` | 粒子对撞电磁线圈（螺线管 + 高能粒子束） |
| `/bar vernier` 或 `/bar 6` | 实验室游标刻度尺（精密三级刻度 + 菱形指针） |
| `/bar badge atom\|planet\|cradle\|radar\|benzene\|isotope\|off` | 切换科学徽章（默认 `atom` 卢瑟福原子核） |
| `/bar badge mid\|left\|right\|footer` | 切换徽章位置（默认 `mid` 位于思考强度与供应商之间） |
| `/bar tps ecg\|fft\|gyro\|cradle\|off` | 切换 TPS 示波仪（默认 `ecg` 4 格心电） |
| `/bar red on\|off` | 开关 `≥ 80%` 残血告警呼吸脉冲 |
| `/bar reset` | 恢复默认搭配 |

---

## 三端 CLI 对应关系

| CLI | 状态栏入口 | 会话标题位置 | 说明 |
| --- | --- | --- | --- |
| **Claude Code** | `claude-code/statusline.py` + `aurora-statusline` 插件 | 原生输入栏右上角 | 10fps 矢量动画、`/bar` 热切、3s 滑动窗口 TPS、`$.agent.list()` 实时汇总 |
| **Codex CLI** | `codex-cli/statusline.py`（MCP `aurora`） | `[tui] terminal_title` | 同款科学矢量进度条 / 旋转徽章 / TPS 示波仪，自动读取 `/bar` 保存的 `prefs.json` 同步皮肤，右侧保留 2 列边距 |
| **Antigravity CLI (`agy`)** | `agy-cli/statusline.cjs` | `agy-cli/title.cjs` | 同款科学矢量进度条 / 旋转徽章 / TPS 示波仪，自动读取 `prefs.json` 同步皮肤，支持窄屏渐进退化与终端标题 |

---

## 贴纸工坊预览 & 二次开发

### 在线互动展板（免安装直接试戴）
- **「走近科学 · 终端贴纸工坊」**：https://usemagpie.ai/a/t5wqqdbsmc4l4pjn

### 本地打开「走近科学 · 终端贴纸工坊」
```powershell
python -m http.server 8765
# 浏览器访问 http://127.0.0.1:8765/studio/
```

### 修改矢量字形并重新生成 `ScienceLabBar.ttf`
```powershell
pip install fonttools
python font/build_science_font.py
Copy-Item font\ScienceLabBar.ttf claude-code\aurora-statusline\fonts\ScienceLabBar.ttf -Force
```

### 运行 Claude Code 插件校验与单元测试（12 项）
```powershell
claude plugin validate "$HOME\.claude\plugins\local\aurora-statusline"
claude plugin test "$HOME\.claude\plugins\local\aurora-statusline"
```

---

## 仓库目录结构

```text
aurora-cli-statusline/
├── install.ps1                        # Windows 一键开箱安装脚本
├── assets/
│   ├── hero-statusline.gif            # 主状态栏 10fps 实机动画
│   ├── bars-showcase.gif              # 6 套满血消耗进度条 + 残血告警对比
│   └── badges-meters.gif              # 6 套科学徽章 + 4 套 TPS 示波仪对比
├── font/
│   ├── ScienceLabBar.ttf              # 91 KB 矢量补丁字体（298 字形）
│   └── build_science_font.py          # fontTools 矢量字形生成源码
├── studio/
│   └── index.html                     # 「走近科学 · 终端贴纸工坊」交互预览页
├── claude-code/
│   ├── statusline.py                  # ~/.claude/statusline.py
│   └── aurora-statusline/             # CC 进程内状态栏插件（源码 + 12 项测试）
├── codex-cli/
│   ├── statusline.py                  # Codex CLI MCP 状态栏脚本
│   └── config.snippet.toml            # ~/.codex/config.toml 参考配置
└── agy-cli/
    ├── statusline.cjs                 # agy CLI 状态栏脚本
    ├── title.cjs                      # agy CLI 终端标题脚本
    └── settings.snippet.json          # ~/.gemini/antigravity-cli/settings.json 参考配置
```
