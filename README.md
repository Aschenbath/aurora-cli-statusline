<div align="center">

# Aurora Science CLI Statusline

<p align="center">
  <a href="https://linux.do" alt="LINUX DO">
    <img src="https://img.shields.io/badge/LINUX-DO-FFB003.svg?logo=data:image/svg%2bxml;base64,DQo8c3ZnIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgd2lkdGg9IjEwMCIgaGVpZ2h0PSIxMDAiPjxwYXRoIGQ9Ik00Ni44Mi0uMDU1aDYuMjVxMjMuOTY5IDIuMDYyIDM4IDIxLjQyNmM1LjI1OCA3LjY3NiA4LjIxNSAxNi4xNTYgOC44NzUgMjUuNDV2Ni4yNXEtMi4wNjQgMjMuOTY4LTIxLjQzIDM4LTExLjUxMiA3Ljg4NS0yNS40NDUgOC44NzRoLTYuMjVxLTIzLjk3LTIuMDY0LTM4LjAwNC0yMS40M1EuOTcxIDY3LjA1Ni0uMDU0IDUzLjE4di02LjQ3M0MxLjM2MiAzMC43ODEgOC41MDMgMTguMTQ4IDIxLjM3IDguODE3IDI5LjA0NyAzLjU2MiAzNy41MjcuNjA0IDQ2LjgyMS0uMDU2IiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZWNlY2VjO2ZpbGwtb3BhY2l0eToxIi8+PHBhdGggZD0iTTQ3LjI2NiAyLjk1N3EyMi41My0uNjUgMzcuNzc3IDE1LjczOGE0OS43IDQ5LjcgMCAwIDEgNi44NjcgMTAuMTU3cS00MS45NjQuMjIyLTgzLjkzIDAgOS43NS0xOC42MTYgMzAuMDI0LTI0LjM4N2E2MSA2MSAwIDAgMSA5LjI2Mi0xLjUwOCIgc3R5bGU9InN0cm9rZTpub25lO2ZpbGwtcnVsZTpldmVub2RkO2ZpbGw6IzE5MTkxOTtmaWxsLW9wYWNpdHk6MSIvPjxwYXRoIGQ9Ik03Ljk4IDcwLjkyNmMyNy45NzctLjAzNSA1NS45NTQgMCA4My45My4xMTNRODMuNDI2IDg3LjQ3MyA2Ni4xMyA5NC4wODZxLTE4LjgxIDYuNTQ0LTM2LjgzMi0xLjg5OC0xNC4yMDMtNy4wOS0yMS4zMTctMjEuMjYyIiBzdHlsZT0ic3Ryb2tlOm5vbmU7ZmlsbC1ydWxlOmV2ZW5vZGQ7ZmlsbDojZjlhZjAwO2ZpbGwtb3BhY2l0eToxIi8+PC9zdmc+" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-94e2d5.svg" alt="MIT License" />
  </a>
</p>

**Claude Code · Codex CLI · Antigravity CLI (`agy`) 统一极光状态栏 +「走近科学」矢量 & 8-BIT 像素贴纸字体套件**

*不改你原本的英文字体（Consolas）和中文字体（微软雅黑），只挂载一个几十 KB 的私有区补丁字体，把旋转原子核、DNA 双螺旋、PCB 电路板、心电监护仪搬进终端状态栏。*

**[在线互动展板：矢量原版 ↔ 8-BIT 像素版实时试戴 →](https://usemagpie.ai/a/t5wqqdbsmc4l4pjn)**

<br />

<img src="./assets/hero-statusline.gif" alt="Aurora Science StatusLine Hero" width="860" />

</div>

---

## 一、效果预览

### 1. 六套满血消耗型 Context 进度条 + 残血呼吸告警

开局 `0%` 已用时整条满血点亮，随上下文消耗从右向左逐渐退成暗影轨道；已用达到 `≥ 80%` 时自动切换暖红 / 琥珀呼吸脉冲提醒你及时 `/compact` 或开新会话：

<p align="center">
  <img src="./assets/bars-showcase.gif" alt="6 Science Context Bars Showcase" width="860" />
</p>

### 2. 六套旋转科学徽章 + 四套实时 TPS 示波仪表

科学徽章默认嵌在思考强度与供应商之间（`xhigh ⚛ Google`），左边缘与 `1M Context` 严格对齐；TPS 示波仪随实时吐字速度自动加速心率 / 频谱 / 转速，空闲时自动拉平成基线：

<p align="center">
  <img src="./assets/badges-meters.gif" alt="6 Science Badges and 4 Live TPS Meters" width="860" />
</p>

### 3. 矢量科学原版 vs 8-BIT 像素科学版（同一码点零改代码秒切）

两套字体共享同一组私有区码点（`U+E900–U+EA7F`），装完想换风格只需重跑一条 `.\install.ps1` 或 `.\install.ps1 -Pixel`：

<p align="center">
  <img src="./assets/vector-vs-pixel.gif" alt="Vector Science vs 8-BIT Pixel Science" width="860" />
</p>

### 4. 三端统一联动（Claude Code / Codex CLI / agy CLI）

在 Claude Code 里用 `/bar` 切换皮肤后，Codex CLI 与 `agy CLI` 会自动读取同一份 `prefs.json` 跟着同步变身：

<p align="center">
  <img src="./assets/three-cli-sync.gif" alt="Three CLI Unified StatusLine Sync" width="860" />
</p>

---

## 二、3 步安装指南（Windows 照抄即可）

### 前置要求
- **Windows 10 / 11 + Windows Terminal**（支持回退字体链，不替换你原本的等宽字体与中文字体）
- **Python 3**（用于 Claude Code / Codex 状态栏脚本）
- **Node.js**（仅使用 `agy CLI` 时需要）

### 第 1 步：克隆仓库
打开 PowerShell，执行：

```powershell
git clone https://github.com/Aschenbath/aurora-cli-statusline.git
cd aurora-cli-statusline
```

### 第 2 步：运行一键安装脚本（按需求任选一条）

```powershell
# ① 默认推荐：安装「矢量科学原版」+ Claude Code / Codex / agy 全部配置
.\install.ps1

# ② 想要 8-BIT 像素风科学版（同一个码点，一行代码不改）：
.\install.ps1 -Pixel

# ③ 只装 Claude Code（不动 Codex 和 agy）：
.\install.ps1 -SkipCodex -SkipAgy

# ④ 只想先看看脚本会改哪些路径，不实际写入：
.\install.ps1 -DryRun
```

> **安装脚本会自动完成 5 件事**：
> 1. 把 `ScienceLabBar.ttf`（或 `-Pixel` 时的 `SciencePixelBar.ttf`）装到当前用户字体目录 `%LOCALAPPDATA%\Microsoft\Windows\Fonts\`；
> 2. 在 Windows Terminal 的 `settings.json` 中把 `profiles.defaults.font.face` 追加为 `"<你原来的字体>, ScienceLabBar"`（英文和中文保持原字体不变）；
> 3. 把 `statusline.py` 和 `aurora-statusline` 插件复制到 `~/.claude/` 并写入 `~/.claude/settings.json`；
> 4. 把 Codex 状态栏复制到 `~/.codex/aurora-statusline.py`（若 `~/.codex/config.toml` 尚未配置 `[mcp_servers.aurora]`，脚本会打印精确配置片段供你粘贴）；
> 5. 把 `agy` 状态栏与终端标题脚本复制到 `~/.gemini/antigravity-cli/` 并更新其 `settings.json`。

### 第 3 步：重启终端生效（关键！）
1. **关闭所有 Windows Terminal 窗口并重新打开一次**（DirectWrite 仅在进程启动时读取新安装的用户字体，不重开会暂时显示 `◆?` 或 `□`）。
2. 打开 `claude`（或已有会话执行 `/reload-plugins`），立即看到 10fps 旋转状态栏！
3. 如果同时用 Codex CLI，重开一次 `codex` 会话即可加载新版 MCP 状态栏。

---

## 三、命令行实时换肤指南（`/bar` 零重启秒切）

安装后**不需要改任何代码**——在 Claude Code 任意对话输入框（甚至模型正在输出时）直接输入 `/bar` 命令即可实时换肤，**不发模型请求、不消耗 Token**，并自动保存到 `~/.claude/plugins/local/aurora-statusline/prefs.json`。

> **三端自动联动**：你在 Claude Code 里用 `/bar` 切完皮肤后，**Codex CLI** 和 **`agy CLI`** 下一次刷新状态栏会自动读取同一份 `prefs.json` 跟着同步变身！

### 常用场景直接照抄

```text
# 盲挑进度条：每敲一次顺切下一套（pcb → dna → ecg → quantum → solenoid → vernier）
/bar next

# 直接指定某一套 Context 进度条
/bar pcb         # 1. PCB 示波电路板（默认）
/bar dna         # 2. DNA 双螺旋（3 碱基对立体旋转）
/bar ecg         # 3. 心电监护仪 ECG（耗尽变平直虚线）
/bar quantum     # 4. 量子干涉波包（耗尽坍缩为基线）
/bar solenoid    # 5. 粒子对撞电磁线圈
/bar vernier     # 6. 实验室精密游标刻度尺

# 换科学徽章（或关掉）
/bar badge atom      # 卢瑟福原子核（默认）
/bar badge planet    # 黑洞吸积盘
/bar badge cradle    # 牛顿摆
/bar badge radar     # 实验室圆盘雷达
/bar badge benzene   # 苯环共轭大 π 键
/bar badge isotope   # 同位素核能三叶
/bar badge off       # 关闭徽章，恢复普通圆点 •

# 调整科学徽章的位置
/bar badge mid       # 放在思考强度与供应商之间（默认：xhigh ⚛ Google）
/bar badge left      # 放在模型名最前面（⚛ gemini-4-neon ...）
/bar badge right     # 放在右上角 tokens 左侧（⚛ 3 · 51.40M tokens）
/bar badge footer    # 放在底部 SessionMode 行

# 换实时 TPS 示波器（紧贴 tps 左侧）
/bar tps ecg         # 4 格实时心电示波器（默认）
/bar tps fft         # 4 格 8 通道科研频谱柱
/bar tps gyro        # 1 格高速离心机转子
/bar tps cradle      # 2 格牛顿摆节拍器
/bar tps off         # 只要纯数字

# 开关 ≥80% 残血告警呼吸 / 查看当前状态 / 恢复默认
/bar red on          # 开启残血变红呼吸（默认）
/bar red off         # 关闭残血变红
/bar                 # 查看当前搭配与命令清单
/bar reset           # 一键恢复默认搭配
```

### 想在「矢量版」和「8-BIT 像素版」之间切换？
因为两套字体的私有区码点完全一致（`U+E900–U+EA7F`），只需重新跑一条安装命令并重开 Windows Terminal 即可：
- 切回 **矢量科学原版**：`.\install.ps1 -SkipClaude -SkipCodex -SkipAgy`
- 切到 **8-BIT 像素科学版**：`.\install.ps1 -Pixel -SkipClaude -SkipCodex -SkipAgy`

---

## 四、常见问题排障

| 现象 | 原因与解决方法 |
| --- | --- |
| 进度条或徽章显示成 **`◆?`** 或 **`□`** | Windows Terminal 启动后会缓存字体表。**把所有 WT 窗口全部关掉再重开一次**即可正常显示。若仍不行，检查 WT `settings.json` 的 `profiles.defaults.font.face` 是否包含 `ScienceLabBar`（或 `SciencePixelBar`）。 |
| 在 Claude Code 里输入 `/bar` 提示未知命令 | 在会话里执行一次 `/reload-plugins`，确认 `~/.claude/settings.json` 的 `env.CLAUDE_CODE_PLUGIN_DIRS` 指向了 `~/.claude/plugins/local/aurora-statusline`。 |
| Codex CLI 状态栏没变化 | 确认 `~/.codex/config.toml` 已合并 [`codex-cli/config.snippet.toml`](./codex-cli/config.snippet.toml) 里的 `[tui]` 与 `[mcp_servers.aurora]`，然后重开一次 `codex` 会话（重载 MCP 子进程）。 |
| 四分之一窄屏会不会换行错乱？ | 不会。已内置多级自适应退化（依次省略渠道名、弱后缀、`Context`、TPS 仪、`cache`、`1M`），优先保住 `tps` 与 `avg`，30 列窄窗格下零换行。 |

---

## 五、macOS / Linux / 其他终端手动配置

状态栏代码本身跨平台（Python / Node / TypeScript）。在非 Windows Terminal 终端里，只需安装 [`font/ScienceLabBar.ttf`](./font/ScienceLabBar.ttf)（或 [`font/SciencePixelBar.ttf`](./font/SciencePixelBar.ttf)）并配置为回退字体：
- **WezTerm**：`config.font = wezterm.font_with_fallback({ 'JetBrains Mono', 'ScienceLabBar' })`
- **Kitty**：`symbol_map U+E900-U+EA7F ScienceLabBar`
- **iTerm2**：Profiles → Text → 勾选 Use a different font for non-ASCII text，或配合 Nerd/Fallback 配置。

---

## 六、一键卸载 / 还原

想还原 Windows Terminal 字体配置并移除补丁字体，执行：

```powershell
.\install.ps1 -Uninstall
```

执行后重开 Windows Terminal 即可恢复原状。

---

## 七、贴纸工坊预览 & 二次定制字形

- **在线展板（免安装试戴矢量 + 像素双版）**：https://usemagpie.ai/a/t5wqqdbsmc4l4pjn
- **本地启动贴纸工坊**：
  ```powershell
  python -m http.server 8765
  # 浏览器访问 http://127.0.0.1:8765/studio/
  ```
- **修改矢量或像素字形并重新编译字体**（依赖 `pip install fonttools`）：
  ```powershell
  python font/build_science_font.py          # 重新生成 font/ScienceLabBar.ttf
  python font/build_pixel_science_font.py    # 重新生成 font/SciencePixelBar.ttf
  ```
- **运行 Claude Code 插件校验与 12 项单元测试**：
  ```powershell
  claude plugin validate "$HOME\.claude\plugins\local\aurora-statusline"
  claude plugin test "$HOME\.claude\plugins\local\aurora-statusline"
  ```

---

## 八、仓库目录结构

```text
aurora-cli-statusline/
├── install.ps1                        # Windows 一键安装 / 切像素版 / 卸载脚本
├── assets/
│   ├── hero-statusline.gif            # 主状态栏 2x Retina 10fps 动图
│   ├── bars-showcase.gif              # 6 套满血消耗进度条 + 残血告警对比
│   ├── badges-meters.gif              # 6 套科学徽章 + 4 套 TPS 示波仪对比
│   ├── vector-vs-pixel.gif            # 矢量科学原版 vs 8-BIT 像素科学版对比
│   └── three-cli-sync.gif             # Claude Code / Codex / agy 三端联动演示
├── font/
│   ├── ScienceLabBar.ttf              # 91 KB 矢量科学补丁字体（298 字形）
│   ├── SciencePixelBar.ttf            # 61 KB 8-BIT 像素科学补丁字体（296 字形）
│   ├── build_science_font.py          # 矢量科学字体 fontTools 源码
│   └── build_pixel_science_font.py    # 像素科学字体 fontTools 源码
├── studio/
│   └── index.html                     # 「走近科学 · 终端贴纸工坊」双模式交互预览页
├── claude-code/
│   ├── statusline.py                  # ~/.claude/statusline.py（增量偏移缓存）
│   └── aurora-statusline/             # CC 进程内 10fps 插件（/bar 热切 + 实时 TPS + 子代理汇总 + 12 项测试）
├── codex-cli/
│   ├── statusline.py                  # Codex CLI MCP 状态栏（自动联动 prefs.json）
│   └── config.snippet.toml            # ~/.codex/config.toml 参考配置
└── agy-cli/
    ├── statusline.cjs                 # agy CLI 状态栏（自动联动 prefs.json）
    ├── title.cjs                      # agy CLI 终端标题脚本
    └── settings.snippet.json          # ~/.gemini/antigravity-cli/settings.json 参考配置
```

---

## 九、开源协议与社区致谢

- 本项目基于 [MIT License](./LICENSE) 完整开源，无任何闭源部分。
- 感谢并认可 [LINUX DO 社区](https://linux.do/) 的开源分享氛围，像素科学版等灵感正来自社区佬友的讨论与反馈，欢迎在社区内交流折腾经验或提 PR！
