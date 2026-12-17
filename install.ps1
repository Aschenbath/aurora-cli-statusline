[CmdletBinding()]
param(
  [switch]$DryRun,
  [switch]$SkipWT,
  [switch]$SkipClaude,
  [switch]$SkipCodex,
  [switch]$SkipAgy
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Resolve-RealPython {
  $candidates = @(
    (Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
  )
  foreach ($c in $candidates) {
    if (-not $c) { continue }
    if ($c -like '*WindowsApps*') {
      try {
        $real = & $c -c "import sys; print(sys.executable)" 2>$null
        if ($real -and (Test-Path $real)) { return $real.Trim() }
      } catch {}
    }
    if (Test-Path $c) { return $c }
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

Write-Host "=== Aurora Science CLI Statusline Installer ===" -ForegroundColor Cyan
Write-Host "Repo: $RepoRoot"
if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }

# 1. Install ScienceLabBar.ttf to Windows user fonts
$fontSrc = Join-Path $RepoRoot 'font\ScienceLabBar.ttf'
$userFontsDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'
$fontDst = Join-Path $userFontsDir 'ScienceLabBar.ttf'
Write-Host "`n[1/5] 安装自定义矢量字体 ScienceLabBar.ttf -> $fontDst" -ForegroundColor Green
if (-not $DryRun) {
  New-Item -ItemType Directory -Force -Path $userFontsDir | Out-Null
  Copy-Item -LiteralPath $fontSrc -Destination $fontDst -Force
  Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts' -Name 'ScienceLabBar (TrueType)' -Value $fontDst
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AuroraFontNotify {
  [DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
  public static extern int AddFontResourceW(string lpFileName);
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
  public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
}
"@ -ErrorAction SilentlyContinue
  try {
    [void][AuroraFontNotify]::AddFontResourceW($fontDst)
    $res = [UIntPtr]::Zero
    [void][AuroraFontNotify]::SendMessageTimeout([IntPtr]0xffff, 0x001D, [UIntPtr]::Zero, [IntPtr]::Zero, 2, 1000, [ref]$res)
  } catch {}
}

# 2. Configure Windows Terminal font fallback ("<CurrentFont>, ScienceLabBar")
if (-not $SkipWT) {
  $wtSettings = Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'Packages') -Filter 'Microsoft.WindowsTerminal*' -Directory -ErrorAction SilentlyContinue |
    ForEach-Object { Join-Path $_.FullName 'LocalState\settings.json' } |
    Where-Object { Test-Path $_ } |
    Select-Object -First 1

  if ($wtSettings) {
    Write-Host "`n[2/5] 配置 Windows Terminal 回退字体: $wtSettings" -ForegroundColor Green
    $wtJson = Get-Content -Raw -Encoding UTF8 $wtSettings | ConvertFrom-Json
    Ensure-JsonObject $wtJson 'profiles'
    Ensure-JsonObject $wtJson.profiles 'defaults'
    Ensure-JsonObject $wtJson.profiles.defaults 'font'
    $curFace = [string]$wtJson.profiles.defaults.font.face
    if ([string]::IsNullOrWhiteSpace($curFace)) { $curFace = 'Consolas' }
    if ($curFace -notmatch '(?i)\bScienceLabBar\b') {
      $newFace = "$curFace, ScienceLabBar"
      Write-Host "  font.face: `"$curFace`" -> `"$newFace`""
      if (-not $DryRun) {
        $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $newFace -Force
        $wtJson | ConvertTo-Json -Depth 32 | Set-Content -LiteralPath $wtSettings -Encoding UTF8
      }
    } else {
      Write-Host "  已包含 ScienceLabBar，跳过。"
    }
  } else {
    Write-Host "`n[2/5] 未检测到 Windows Terminal settings.json，跳过。" -ForegroundColor Yellow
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

Write-Host "`n=== 安装完成 ===" -ForegroundColor Cyan
Write-Host "1. 首次安装字体后，请关闭所有 Windows Terminal 窗口并重新打开一次。"
Write-Host "2. 在 Claude Code 内执行 /reload-plugins，之后用 /bar 实时切换 6 套科学进度条、6 套徽章与 4 套 TPS 仪。"
