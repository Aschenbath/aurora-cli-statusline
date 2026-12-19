[CmdletBinding()]
param(
  [switch]$Pixel,
  [ValidateSet('', 'pcb','dna','ecg','quantum','solenoid','vernier','eye','fiber','tape','polymer','axon','chirp','vortex','gears','feynman','warp')]
  [string]$Bar = '',
  [ValidateSet('', 'atom','planet','cradle','radar','benzene','isotope','helix','prism','pulsar','pendulum','magnet','crystal','off')]
  [string]$Badge = '',
  [ValidateSet('', 'mid','left','right','footer')]
  [string]$BadgePos = '',
  [ValidateSet('', 'ecg','fft','gyro','cradle','osc','gauge','binary','off')]
  [string]$TpsMeter = '',
  [switch]$NoLowRed,
  [switch]$Doppler,
  [switch]$PhaseShift,
  [switch]$Cycle,
  [switch]$PresetOnly,
  [switch]$Uninstall,
  [switch]$DryRun,
  [switch]$SkipWT,
  [switch]$SkipClaude,
  [switch]$SkipCodex,
  [switch]$SkipAgy
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$FontName = if ($Pixel) { 'SciencePixelBar' } else { 'ScienceLabBar' }
$OtherFontName = if ($Pixel) { 'ScienceLabBar' } else { 'SciencePixelBar' }
$FontFile = "$FontName.ttf"

function Resolve-RealPython {
  $cmd = Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
  if ($cmd) {
    if ($cmd -like '*WindowsApps*') {
      try {
        $real = & $cmd -c "import sys; print(sys.executable)" 2>$null
        if ($real -and (Test-Path $real)) { return $real.Trim() }
      } catch {}
    }
    if (Test-Path $cmd) { return $cmd }
  }
  return 'python.exe'
}

function Resolve-RealNode {
  $n = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($n -and $n.Source) { return $n.Source }
  return 'node'
}

function Ensure-JsonObject($obj, [string]$prop) {
  if (-not ($obj.PSObject.Properties.Name -contains $prop) -or $null -eq $obj.$prop) {
    $obj | Add-Member -NotePropertyName $prop -NotePropertyValue ([pscustomobject]@{}) -Force
  }
}

function Find-WTSettings {
  return Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'Packages') -Filter 'Microsoft.WindowsTerminal*' -Directory -ErrorAction SilentlyContinue |
    ForEach-Object { Join-Path $_.FullName 'LocalState\settings.json' } |
    Where-Object { Test-Path $_ } |
    Select-Object -First 1
}

function Broadcast-FontChange([string]$fontPath, [bool]$remove = $false) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AuroraFontNotify {
  [DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
  public static extern int AddFontResourceW(string lpFileName);
  [DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
  public static extern int RemoveFontResourceW(string lpFileName);
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
  public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
}
"@ -ErrorAction SilentlyContinue
  try {
    if ($remove) {
      [void][AuroraFontNotify]::RemoveFontResourceW($fontPath)
    } else {
      [void][AuroraFontNotify]::AddFontResourceW($fontPath)
    }
    $res = [UIntPtr]::Zero
    [void][AuroraFontNotify]::SendMessageTimeout([IntPtr]0xffff, 0x001D, [UIntPtr]::Zero, [IntPtr]::Zero, 2, 1000, [ref]$res)
  } catch {}
}

$userFontsDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'

# ---------------------------------------------------------------------------
# Uninstall / Revert mode
# ---------------------------------------------------------------------------
if ($Uninstall) {
  Write-Host "=== Aurora Science CLI Statusline Uninstaller ===" -ForegroundColor Yellow
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不修改任何文件" -ForegroundColor Yellow }

  if (-not $SkipWT) {
    $wtSettings = Find-WTSettings
    if ($wtSettings) {
      $wtJson = Get-Content -Raw -Encoding UTF8 $wtSettings | ConvertFrom-Json
      $curFace = [string]$wtJson.profiles.defaults.font.face
      $cleanFace = (($curFace -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') }) -join ', '
      if (-not $cleanFace) { $cleanFace = 'Consolas' }
      Write-Host "[1/2] 还原 Windows Terminal font.face: `"$curFace`" -> `"$cleanFace`""
      if (-not $DryRun) {
        $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $cleanFace -Force
        $wtJson | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $wtSettings -Encoding UTF8
      }
    }
  }

  Write-Host "[2/2] 移除用户目录补丁字体与注册表项"
  foreach ($fn in @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar')) {
    $p = Join-Path $userFontsDir "$fn.ttf"
    if (Test-Path $p) {
      Write-Host "  删除 $p"
      if (-not $DryRun) {
        Broadcast-FontChange $p $true
        Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts' -Name "$fn (TrueType)" -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
      }
    }
  }

  Write-Host "`n卸载完成：如需同时停用 Claude Code / agy 状态栏，可在各自 settings.json 中删除 statusLine 或 CLAUDE_CODE_PLUGIN_DIRS 对应条目。" -ForegroundColor Cyan
  exit 0
}

# ---------------------------------------------------------------------------
# Install mode
# ---------------------------------------------------------------------------
$modeLabel = if ($Pixel) { '8-BIT 像素科学版 (SciencePixelBar)' } else { '矢量科学原版 (ScienceLabBar)' }
Write-Host "=== Aurora Science CLI Statusline Installer ===" -ForegroundColor Cyan
Write-Host "字体风格: $modeLabel"
Write-Host "仓库目录: $RepoRoot"
if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }

$hasPreset = ($Bar -ne '') -or ($Badge -ne '') -or ($BadgePos -ne '') -or ($TpsMeter -ne '') -or $NoLowRed -or $Doppler -or $PhaseShift -or $Cycle

function Write-AuroraPrefs {
  $ccPluginDir = Join-Path $HOME '.claude\plugins\local\aurora-statusline'
  $prefsPath = Join-Path $ccPluginDir 'prefs.json'
  $prefs = [ordered]@{
    bar        = 'pcb'
    badge      = 'atom'
    badgePos   = 'mid'
    tpsMeter   = 'ecg'
    lowRed     = $true
    cycle      = $false
    doppler    = $false
    phaseShift = $false
  }
  if (Test-Path $prefsPath) {
    try {
      $old = Get-Content -Raw -Encoding UTF8 $prefsPath | ConvertFrom-Json
      foreach ($k in @('bar','badge','badgePos','tpsMeter','lowRed','cycle','doppler','phaseShift')) {
        if ($old.PSObject.Properties.Name -contains $k -and $null -ne $old.$k) {
          $prefs[$k] = $old.$k
        }
      }
    } catch {}
  }
  if ($Bar -ne '')      { $prefs['bar'] = $Bar }
  if ($Badge -ne '')    { $prefs['badge'] = $Badge }
  if ($BadgePos -ne '') { $prefs['badgePos'] = $BadgePos }
  if ($TpsMeter -ne '') { $prefs['tpsMeter'] = $TpsMeter }
  $prefs['lowRed']     = -not $NoLowRed
  $prefs['doppler']    = [bool]$Doppler
  $prefs['phaseShift'] = [bool]$PhaseShift
  $prefs['cycle']      = [bool]$Cycle

  Write-Host "`n[套装] 应用自定义贴纸组合 -> $prefsPath" -ForegroundColor Green
  Write-Host "  bar=$($prefs['bar']) · badge=$($prefs['badge'])/$($prefs['badgePos']) · tps=$($prefs['tpsMeter']) · lowRed=$($prefs['lowRed']) · doppler=$($prefs['doppler']) · phase=$($prefs['phaseShift']) · cycle=$($prefs['cycle'])"
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $ccPluginDir | Out-Null
    $json = ($prefs | ConvertTo-Json -Depth 4)
    [System.IO.File]::WriteAllText($prefsPath, $json, (New-Object System.Text.UTF8Encoding($false)))
  }
}

if ($PresetOnly) {
  Write-Host "=== Aurora Science CLI Statusline · 快速切换套装 ===" -ForegroundColor Cyan
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }
  Write-AuroraPrefs
  Write-Host "`n已写入 prefs.json：Claude Code 执行 /reload-plugins（或新开会话），Codex CLI / agy CLI 自动热生效！" -ForegroundColor Cyan
  exit 0
}

# 1. Install selected font (ScienceLabBar.ttf or SciencePixelBar.ttf)
$fontSrc = Join-Path $RepoRoot "font\$FontFile"
$fontDst = Join-Path $userFontsDir $FontFile
Write-Host "`n[1/5] 安装自定义补丁字体 $FontFile -> $fontDst" -ForegroundColor Green
if (-not $DryRun) {
  New-Item -ItemType Directory -Force -Path $userFontsDir | Out-Null
  $oldRegPath = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts' -Name "$FontName (TrueType)" -ErrorAction SilentlyContinue)."$FontName (TrueType)"
  try {
    Copy-Item -LiteralPath $fontSrc -Destination $fontDst -Force -ErrorAction Stop
  } catch {
    # Windows Terminal locks the active TTF file while open; write a versioned filename and re-point HKCU registry.
    $stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $fontDst = Join-Path $userFontsDir "${FontName}_${stamp}.ttf"
    Write-Host "  原字体文件被运行中的终端占用，改写为新版文件 -> $fontDst" -ForegroundColor Yellow
    Copy-Item -LiteralPath $fontSrc -Destination $fontDst -Force
  }
  if ($oldRegPath -and ($oldRegPath -ne $fontDst)) {
    Broadcast-FontChange $oldRegPath $true
  }
  Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts' -Name "$FontName (TrueType)" -Value $fontDst
  Broadcast-FontChange $fontDst $false
}

# 2. Configure Windows Terminal font fallback ("<PrimaryFont>, ScienceLabBar" or "SciencePixelBar")
if (-not $SkipWT) {
  $wtSettings = Find-WTSettings
  if ($wtSettings) {
    Write-Host "`n[2/5] 配置 Windows Terminal 回退字体: $wtSettings" -ForegroundColor Green
    $wtJson = Get-Content -Raw -Encoding UTF8 $wtSettings | ConvertFrom-Json
    Ensure-JsonObject $wtJson 'profiles'
    Ensure-JsonObject $wtJson.profiles 'defaults'
    Ensure-JsonObject $wtJson.profiles.defaults 'font'
    $curFace = [string]$wtJson.profiles.defaults.font.face
    $baseParts = @(($curFace -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') })
    if ($baseParts.Count -eq 0) { $baseParts = @('Consolas') }
    $newFace = (@($baseParts) + @($FontName)) -join ', '
    if ($curFace -ne $newFace) {
      Write-Host "  font.face: `"$curFace`" -> `"$newFace`""
      if (-not $DryRun) {
        $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $newFace -Force
        $wtJson | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $wtSettings -Encoding UTF8
      }
    } else {
      Write-Host "  已是 `"$newFace`"，跳过。"
    }
  } else {
    Write-Host "`n[2/5] 未检测到 Windows Terminal settings.json，跳过（非 WT 终端请手动将 $FontName 设为回退字体）。" -ForegroundColor Yellow
  }
}

$pyExe = Resolve-RealPython
$nodeExe = Resolve-RealNode

# 3. Claude Code statusline.py + aurora-statusline plugin
if (-not $SkipClaude) {
  $ccDir = Join-Path $HOME '.claude'
  $ccPluginDir = Join-Path $ccDir 'plugins\local\aurora-statusline'
  $ccScriptDst = Join-Path $ccDir 'statusline.py'
  $ccSettingsPath = Join-Path $ccDir 'settings.json'

  Write-Host "`n[3/5] 安装 Claude Code 状态栏与 aurora-statusline 插件 -> $ccPluginDir" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $ccPluginDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'claude-code\statusline.py') -Destination $ccScriptDst -Force
    Copy-Item -Path (Join-Path $RepoRoot 'claude-code\aurora-statusline\*') -Destination $ccPluginDir -Recurse -Force

    $ccJson = if (Test-Path $ccSettingsPath) {
      Get-Content -Raw -Encoding UTF8 $ccSettingsPath | ConvertFrom-Json
    } else {
      [pscustomobject]@{}
    }
    Ensure-JsonObject $ccJson 'env'
    $pluginDirFwd = ($ccPluginDir -replace '\\', '/')
    $curDirs = [string]$ccJson.env.CLAUDE_CODE_PLUGIN_DIRS
    if ([string]::IsNullOrWhiteSpace($curDirs)) {
      $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue $pluginDirFwd -Force
    } elseif ($curDirs -notmatch [regex]::Escape($pluginDirFwd)) {
      $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue "$curDirs;$pluginDirFwd" -Force
    }
    $pyFwd = ($pyExe -replace '\\', '/')
    $scriptFwd = ($ccScriptDst -replace '\\', '/')
    $ccJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
      type = 'command'
      command = "$pyFwd -B -X utf8 $scriptFwd"
    }) -Force
    $ccJson | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $ccSettingsPath -Encoding UTF8
  }
}

# 4. Codex CLI statusline MCP script
if (-not $SkipCodex) {
  $codexDir = Join-Path $HOME '.codex'
  $codexDst = Join-Path $codexDir 'aurora-statusline.py'
  $codexCfg = Join-Path $codexDir 'config.toml'
  Write-Host "`n[4/5] 安装 Codex CLI 状态栏脚本 -> $codexDst" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $codexDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'codex-cli\statusline.py') -Destination $codexDst -Force
  }
  if ((Test-Path $codexCfg) -and ((Get-Content -Raw -Encoding UTF8 $codexCfg) -match '\[mcp_servers\.aurora\]')) {
    Write-Host "  检测到 ~/.codex/config.toml 已配置 [mcp_servers.aurora]，未覆盖。"
  } else {
    Write-Host "  请将以下片段合并到 $codexCfg：" -ForegroundColor Yellow
    Write-Host @"
[tui]
status_line_provider = { server = "aurora", tool = "statusline" }
status_line = ["model", "reasoning", "provider"]
status_line_use_colors = true
terminal_title = ["spinner", "project", "thread"]

[mcp_servers.aurora]
command = '$pyExe'
args = ['-I', '-B', '-u', '$codexDst']
"@
  }
}

# 5. Antigravity CLI (agy) statusline + terminal title
if (-not $SkipAgy) {
  $agyDir = Join-Path $HOME '.gemini\antigravity-cli'
  $agyStatusDst = Join-Path $agyDir 'statusline.cjs'
  $agyTitleDst = Join-Path $agyDir 'title.cjs'
  $agySettingsPath = Join-Path $agyDir 'settings.json'

  Write-Host "`n[5/5] 安装 agy CLI 状态栏与终端标题脚本 -> $agyDir" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $agyDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'agy-cli\statusline.cjs') -Destination $agyStatusDst -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'agy-cli\title.cjs') -Destination $agyTitleDst -Force

    $agyJson = if (Test-Path $agySettingsPath) {
      Get-Content -Raw -Encoding UTF8 $agySettingsPath | ConvertFrom-Json
    } else {
      [pscustomobject]@{}
    }
    $agyJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
      type = 'command'
      command = "$nodeExe $agyStatusDst"
      enabled = $true
    }) -Force
    $agyJson | Add-Member -NotePropertyName 'title' -NotePropertyValue ([pscustomobject]@{
      type = 'command'
      command = "$nodeExe $agyTitleDst"
      enabled = $true
    }) -Force
    $agyJson | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $agySettingsPath -Encoding UTF8
  }
}

if ($hasPreset) {
  Write-AuroraPrefs
}

Write-Host "`n=== 安装完成 ===" -ForegroundColor Cyan
Write-Host "第 1 步（必做）：关闭所有 Windows Terminal 窗口后重新打开一次（刷新字体缓存）。"
Write-Host "第 2 步：打开 Claude Code（已打开的会话执行 /reload-plugins），直接输入 /bar 打开交互式实时预览展板。"
Write-Host "提示：切完后 Codex CLI 和 agy CLI 会自动读取同一份 prefs.json 同步换肤！"
