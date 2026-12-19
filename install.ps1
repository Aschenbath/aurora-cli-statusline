[CmdletBinding()]
param(
  [switch]$Pixel,
  [ValidateSet('', 'lab','cyber','swiss','bio','retro','morph','zen')]
  [string]$Preset = '',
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
  [switch]$Doctor,
  [switch]$Uninstall,
  [switch]$DryRun,
  [switch]$SkipWT,
  [switch]$SkipClaude,
  [switch]$SkipCodex,
  [switch]$SkipAgy
)

$ErrorActionPreference = 'Stop'
$PagesBase = 'https://aschenbath.github.io/aurora-cli-statusline'
$RawBase = 'https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main'
$ScriptPath = $MyInvocation.MyCommand.Path
$RepoRoot = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { '' }
$IsRemote = -not ($RepoRoot -and (Test-Path (Join-Path $RepoRoot 'font\ScienceLabBar.ttf')))
$TmpRepo = ''

$FontName = 'ScienceLabBar'
$FontFile = 'ScienceLabBar.ttf'

function Download-AuroraAsset([string]$rel, [string]$dst) {
  $dir = Split-Path -Parent $dst
  if ($dir -and -not (Test-Path $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
  } catch {}
  $wc = New-Object System.Net.WebClient
  try {
    try {
      $wc.DownloadFile("$PagesBase/$rel", $dst)
      return
    } catch {
      $wc.DownloadFile("$RawBase/$rel", $dst)
      return
    }
  } finally {
    $wc.Dispose()
  }
}

function Prepare-RemoteRepo([bool]$remote, [bool]$isDryRun, [bool]$noClaude, [bool]$noCodex, [bool]$noAgy) {
  if (-not $remote) { return @{ RepoRoot = $RepoRoot; TmpRepo = '' } }
  if ($isDryRun) {
    Write-Host "[Remote] DryRun 预览：正式运行将从 $PagesBase 自动拉取约 600 KB 运行文件（免 git clone）" -ForegroundColor Yellow
    return @{ RepoRoot = (Join-Path $env:TEMP 'aurora-statusline-dryrun'); TmpRepo = '' }
  }
  $tmp = Join-Path $env:TEMP ("aurora-statusline-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  Write-Host "`n[0/5] 从 $PagesBase 自动拉取运行文件（约 600 KB，免 git clone）..." -ForegroundColor Green
  Download-AuroraAsset 'font/ScienceLabBar.ttf' (Join-Path $tmp 'font\ScienceLabBar.ttf')
  if (-not $noClaude) {
    Download-AuroraAsset 'claude-code/statusline.py' (Join-Path $tmp 'claude-code\statusline.py')
    Download-AuroraAsset 'claude-code/aurora-statusline/.claude-plugin/plugin.json' (Join-Path $tmp 'claude-code\aurora-statusline\.claude-plugin\plugin.json')
    Download-AuroraAsset 'assets/logo.png' (Join-Path $tmp 'claude-code\aurora-statusline\.claude-plugin\icon.png')
    Download-AuroraAsset 'claude-code/aurora-statusline/hooks/hooks.json' (Join-Path $tmp 'claude-code\aurora-statusline\hooks\hooks.json')
    Download-AuroraAsset 'claude-code/aurora-statusline/hooks/register.tsx' (Join-Path $tmp 'claude-code\aurora-statusline\hooks\register.tsx')
    $ccFontsDir = Join-Path $tmp 'claude-code\aurora-statusline\fonts'
    New-Item -ItemType Directory -Force -Path $ccFontsDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $tmp 'font\ScienceLabBar.ttf') -Destination (Join-Path $ccFontsDir 'ScienceLabBar.ttf') -Force
  }
  if (-not $noCodex) {
    Download-AuroraAsset 'codex-cli/statusline.py' (Join-Path $tmp 'codex-cli\statusline.py')
  }
  if (-not $noAgy) {
    Download-AuroraAsset 'agy-cli/statusline.cjs' (Join-Path $tmp 'agy-cli\statusline.cjs')
    Download-AuroraAsset 'agy-cli/title.cjs' (Join-Path $tmp 'agy-cli\title.cjs')
  }
  return @{ RepoRoot = $tmp; TmpRepo = $tmp }
}

function Resolve-RealPython {
  $all = @(Get-Command python.exe, python3.exe -All -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -Unique)
  # 1. Prefer real non-WindowsApps Python first (avoids triggering Microsoft Store stub on fresh Win11!)
  foreach ($cmd in $all) {
    if ($cmd -and ($cmd -notlike '*WindowsApps*') -and (Test-Path $cmd)) {
      return $cmd
    }
  }
  # 2. Check py launcher if installed
  $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
  if ($pyLauncher -and (Test-Path $pyLauncher)) {
    try {
      $real = & $pyLauncher -3 -c "import sys; print(sys.executable)" 2>$null
      if ($LASTEXITCODE -eq 0 -and $real -and ($real.Trim() -notlike '*WindowsApps*') -and (Test-Path $real.Trim())) {
        return $real.Trim()
      }
    } catch {}
  }
  # 3. Check Microsoft Store Python only if it actually runs (never return a 0-byte WindowsApps stub!)
  foreach ($cmd in $all) {
    if ($cmd -and ($cmd -like '*WindowsApps*')) {
      try {
        $real = & $cmd -c "import sys; print(sys.executable)" 2>$null
        if ($LASTEXITCODE -eq 0 -and $real -and ($real.Trim() -notlike '*WindowsApps*') -and (Test-Path $real.Trim())) {
          return $real.Trim()
        }
      } catch {}
    }
  }
  return ''
}

function Resolve-RealNode {
  $n = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($n -and $n.Source) { return $n.Source }
  return 'node'
}

function Write-Utf8NoBom([string]$path, [string]$text) {
  $dir = Split-Path -Parent $path
  if ($dir -and -not (Test-Path $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))
}

function Backup-Once([string]$path) {
  if (Test-Path $path) {
    $bak = "$path.aurora.bak"
    if (-not (Test-Path $bak)) {
      Copy-Item -LiteralPath $path -Destination $bak -Force
    }
  }
}

function ConvertFrom-JsonC([string]$raw) {
  if ([string]::IsNullOrWhiteSpace($raw)) { return [pscustomobject]@{} }
  # Strip UTF-8 BOM, // line comments, /* */ block comments (outside strings), and trailing commas
  $s = $raw.TrimStart([char]0xFEFF)
  $sb = New-Object System.Text.StringBuilder
  $inStr = $false
  $esc = $false
  $i = 0
  $n = $s.Length
  while ($i -lt $n) {
    $c = $s[$i]
    if ($inStr) {
      [void]$sb.Append($c)
      if ($esc) { $esc = $false }
      elseif ($c -eq '\') { $esc = $true }
      elseif ($c -eq '"') { $inStr = $false }
      $i++
    } else {
      if ($c -eq '"') {
        $inStr = $true
        [void]$sb.Append($c)
        $i++
      } elseif ($c -eq '/' -and ($i + 1) -lt $n -and $s[$i + 1] -eq '/') {
        $i += 2
        while ($i -lt $n -and $s[$i] -ne "`n") { $i++ }
      } elseif ($c -eq '/' -and ($i + 1) -lt $n -and $s[$i + 1] -eq '*') {
        $i += 2
        while (($i + 1) -lt $n -and -not ($s[$i] -eq '*' -and $s[$i + 1] -eq '/')) { $i++ }
        $i += 2
      } else {
        [void]$sb.Append($c)
        $i++
      }
    }
  }
  $clean = [regex]::Replace($sb.ToString(), ',(\s*[\]}])', '$1')
  return ($clean | ConvertFrom-Json)
}

function Quote-CmdArg([string]$p) {
  if ($p -match '\s') { return "`"$p`"" }
  return $p
}

function Ensure-JsonObject($obj, [string]$prop) {
  if (-not ($obj.PSObject.Properties.Name -contains $prop) -or $null -eq $obj.$prop) {
    $obj | Add-Member -NotePropertyName $prop -NotePropertyValue ([pscustomobject]@{}) -Force
  }
}

function Find-AllWTSettings {
  $found = @()
  $pkgRoot = Join-Path $env:LOCALAPPDATA 'Packages'
  if (Test-Path $pkgRoot) {
    $found += @(Get-ChildItem -Path $pkgRoot -Filter 'Microsoft.WindowsTerminal*' -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'LocalState\settings.json' } |
      Where-Object { Test-Path $_ })
  }
  $unpackaged = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows Terminal\settings.json'
  if (Test-Path $unpackaged) { $found += $unpackaged }
  return @($found | Select-Object -Unique)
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

# Apply curated preset defaults when -Preset is specified
if ($Preset -ne '') {
  $presetMap = @{
    lab   = @{ bar = 'pcb';     badge = 'atom';    badgePos = 'mid'; tps = 'ecg';    pixel = $false; doppler = $false; phase = $false }
    cyber = @{ bar = 'chirp';   badge = 'pulsar';  badgePos = 'mid'; tps = 'gauge';  pixel = $false; doppler = $true;  phase = $false }
    swiss = @{ bar = 'gears';   badge = 'crystal'; badgePos = 'mid'; tps = 'gauge';  pixel = $false; doppler = $false; phase = $false }
    bio   = @{ bar = 'polymer'; badge = 'helix';   badgePos = 'mid'; tps = 'ecg';    pixel = $false; doppler = $false; phase = $false }
    retro = @{ bar = 'tape';    badge = 'radar';   badgePos = 'mid'; tps = 'binary'; pixel = $true;  doppler = $false; phase = $false }
    morph = @{ bar = 'warp';    badge = 'prism';   badgePos = 'mid'; tps = 'gauge';  pixel = $false; doppler = $true;  phase = $true  }
    zen   = @{ bar = 'vernier'; badge = 'off';     badgePos = 'mid'; tps = 'off';    pixel = $false; doppler = $false; phase = $false }
  }
  $pk = $presetMap[$Preset]
  if ($Bar -eq '')      { $Bar = $pk.bar }
  if ($Badge -eq '')    { $Badge = $pk.badge }
  if ($BadgePos -eq '') { $BadgePos = $pk.badgePos }
  if ($TpsMeter -eq '') { $TpsMeter = $pk.tps }
  if (-not $Pixel -and $pk.pixel) { $Pixel = [switch]$true }
  if (-not $Doppler -and $pk.doppler) { $Doppler = [switch]$true }
  if (-not $PhaseShift -and $pk.phase) { $PhaseShift = [switch]$true }
}

# ---------------------------------------------------------------------------
# Doctor mode: 1-second health check & live glyph test
# ---------------------------------------------------------------------------
if ($Doctor) {
  Write-Host "=== Aurora Science CLI Statusline · 环境自检 (-Doctor) ===" -ForegroundColor Cyan
  $regKey = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
  $anyFont = $false
  foreach ($fn in @('ScienceLabBar', 'SciencePixelBar')) {
    $regVal = (Get-ItemProperty -Path $regKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue)."$fn (TrueType)"
    if ($regVal -and (Test-Path $regVal)) {
      Write-Host "  [OK] 注册表字体 $fn -> $regVal" -ForegroundColor Green
      $anyFont = $true
    }
  }
  if (-not $anyFont) {
    Write-Host "  [!!] 未检测到 ScienceLabBar / SciencePixelBar 注册表项，请先运行 .\install.ps1" -ForegroundColor Red
  }

  $wtList = Find-AllWTSettings
  if ($wtList.Count -gt 0) {
    foreach ($wtSettings in $wtList) {
      $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $wtSettings)
      $defFace = [string]$wtJson.profiles.defaults.font.face
      if ($defFace -match 'Science(Lab|Pixel)Bar') {
        Write-Host "  [OK] Windows Terminal defaults.font.face = `"$defFace`" ($wtSettings)" -ForegroundColor Green
      } else {
        Write-Host "  [!!] Windows Terminal defaults.font.face 未包含科学字体 (`"$defFace`") ($wtSettings)" -ForegroundColor Yellow
      }
      if ($wtJson.profiles.list) {
        foreach ($prof in $wtJson.profiles.list) {
          if ($prof.font -and $prof.font.face -and ([string]$prof.font.face -notmatch 'Science(Lab|Pixel)Bar')) {
            Write-Host "  [!!] 配置文件 `"$($prof.name)`" 单独覆盖了 font.face = `"$($prof.font.face)`"（运行安装脚本会自动补齐）" -ForegroundColor Yellow
          }
        }
      }
    }
  } else {
    Write-Host "  [--] 未检测到 Windows Terminal settings.json（若使用 WezTerm/Kitty/Alacritty 请确认回退字体）" -ForegroundColor DarkGray
  }

  $ccSettingsPath = Join-Path $HOME '.claude\settings.json'
  $prefsPath = Join-Path $HOME '.claude\plugins\local\aurora-statusline\prefs.json'
  if (Test-Path $ccSettingsPath) {
    $ccRaw = Get-Content -Raw -Encoding UTF8 $ccSettingsPath
    if ($ccRaw -match 'aurora-statusline') {
      Write-Host "  [OK] Claude Code 插件与状态栏已配置 ($ccSettingsPath)" -ForegroundColor Green
    } else {
      Write-Host "  [!!] $ccSettingsPath 未包含 aurora-statusline，请运行 .\install.ps1" -ForegroundColor Yellow
    }
  }
  if (Test-Path $prefsPath) {
    try {
      $pf = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $prefsPath)
      $styleLabel = if ($pf.pixel) { 'pixel' } else { 'vector' }
      Write-Host "  [OK] 共享皮肤 prefs.json: style=$styleLabel · bar=$($pf.bar) · badge=$($pf.badge)/$($pf.badgePos) · tps=$($pf.tpsMeter) · doppler=$($pf.doppler) · phase=$($pf.phaseShift)" -ForegroundColor Green
    } catch {
      Write-Host "  [!!] prefs.json 解析失败：$_" -ForegroundColor Red
    }
  } else {
    Write-Host "  [--] prefs.json 尚未生成（将使用默认 PCB + 原子核 + 心电示波）" -ForegroundColor DarkGray
  }

  $codexScript = Join-Path $HOME '.codex\aurora-statusline.py'
  if (Test-Path $codexScript) { Write-Host "  [OK] Codex CLI 脚本就绪: $codexScript" -ForegroundColor Green }
  $agyScript = Join-Path $HOME '.gemini\antigravity-cli\statusline.cjs'
  if (Test-Path $agyScript) { Write-Host "  [OK] agy CLI 脚本就绪: $agyScript" -ForegroundColor Green }

  $dna = [char]0xE900 + [char]0xE904 + [char]0xE908 + [char]0xE90C
  $gear = [char]0xEB60 + [char]0xEB68 + [char]0xEB60 + [char]0xEB68
  $atom = [char]0xE9B0 + [char]0xE9C0
  $prism = [char]0xEBD0 + [char]0xEBE0
  $gauge = [char]0xEC6A + [char]0xEC7A
  $pDna = [char]0xEC90 + [char]0xEC94 + [char]0xEC98 + [char]0xEC9C
  $pGear = [char]0xEE53 + [char]0xEE5B + [char]0xEE53 + [char]0xEE5B
  $pAtom = [char]0xECFE + [char]0xED0E
  $pPrism = [char]0xEE9A + [char]0xEEAA
  $pGauge = [char]0xEF34 + [char]0xEF44
  Write-Host "`n  矢量字形实测：DNA $dna   齿轮 $gear   原子 $atom   三棱镜 $prism   转速表 $gauge" -ForegroundColor Cyan
  Write-Host "  像素字形实测：DNA $pDna   齿轮 $pGear   原子 $pAtom   三棱镜 $pPrism   转速表 $pGauge" -ForegroundColor Magenta
  Write-Host "  如果两行 10 组都是清晰图标（不是 □），说明双字库已 100% 生效，可用 /bar pixel ↔ /bar vector 零重启热切；若为 □，请完全关闭所有 Windows Terminal 窗口后重开一次。"
  exit 0
}

# ---------------------------------------------------------------------------
# Uninstall / Revert mode
# ---------------------------------------------------------------------------
if ($Uninstall) {
  Write-Host "=== Aurora Science CLI Statusline Uninstaller ===" -ForegroundColor Yellow
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不修改任何文件" -ForegroundColor Yellow }

  if (-not $SkipWT) {
    foreach ($wtSettings in (Find-AllWTSettings)) {
      $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $wtSettings)
      $wtChanged = $false
      $curFace = [string]$wtJson.profiles.defaults.font.face
      $cleanFace = (($curFace -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') }) -join ', '
      if (-not $cleanFace) { $cleanFace = 'Consolas' }
      if ($curFace -ne $cleanFace) {
        Write-Host "[1/2] 还原 Windows Terminal defaults.font.face: `"$curFace`" -> `"$cleanFace`" ($wtSettings)"
        $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $cleanFace -Force
        $wtChanged = $true
      }
      if ($wtJson.profiles.list) {
        foreach ($prof in $wtJson.profiles.list) {
          if ($prof.font -and $prof.font.face -and ([string]$prof.font.face -match 'Science(Lab|Pixel)Bar|DNAHelixBar')) {
            $pfCur = [string]$prof.font.face
            $pfClean = (($pfCur -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') }) -join ', '
            if ($pfClean) {
              Write-Host "  还原配置 `"$($prof.name)`" font.face: `"$pfCur`" -> `"$pfClean`""
              $prof.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $pfClean -Force
              $wtChanged = $true
            }
          }
        }
      }
      if ($wtChanged -and -not $DryRun) {
        Backup-Once $wtSettings
        Write-Utf8NoBom $wtSettings ($wtJson | ConvertTo-Json -Depth 32)
      }
    }
  }

  Write-Host "[2/2] 移除用户目录补丁字体与注册表项"
  $regKey = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
  foreach ($fn in @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar')) {
    $targets = New-Object System.Collections.Generic.HashSet[string]([System.StringComparer]::OrdinalIgnoreCase)
    $regVal = (Get-ItemProperty -Path $regKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue)."$fn (TrueType)"
    if ($regVal -and (Test-Path $regVal)) { [void]$targets.Add($regVal) }
    if (Test-Path $userFontsDir) {
      Get-ChildItem -Path $userFontsDir -Filter "${fn}*.ttf" -File -ErrorAction SilentlyContinue | ForEach-Object {
        [void]$targets.Add($_.FullName)
      }
    }
    foreach ($p in $targets) {
      Write-Host "  删除 $p"
      if (-not $DryRun) {
        Broadcast-FontChange $p $true
        Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
      }
    }
    if (-not $DryRun) {
      Remove-ItemProperty -Path $regKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue
    }
  }

  Write-Host "`n卸载完成：如需同时停用 Claude Code / agy 状态栏，可在各自 settings.json 中删除 statusLine 或 CLAUDE_CODE_PLUGIN_DIRS 对应条目。" -ForegroundColor Cyan
  exit 0
}

$hasPreset = $Pixel -or ($Preset -ne '') -or ($Bar -ne '') -or ($Badge -ne '') -or ($BadgePos -ne '') -or ($TpsMeter -ne '') -or $NoLowRed -or $Doppler -or $PhaseShift -or $Cycle

function Write-AuroraPrefs {
  $ccPluginDir = Join-Path $HOME '.claude\plugins\local\aurora-statusline'
  $prefsPath = Join-Path $ccPluginDir 'prefs.json'
  $prefs = [ordered]@{
    bar        = 'pcb'
    badge      = 'atom'
    badgePos   = 'mid'
    tpsMeter   = 'ecg'
    pixel      = $false
    lowRed     = $true
    cycle      = $false
    doppler    = $false
    phaseShift = $false
  }
  if (Test-Path $prefsPath) {
    try {
      $old = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $prefsPath)
      foreach ($k in @('bar','badge','badgePos','tpsMeter','pixel','lowRed','cycle','doppler','phaseShift')) {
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
  $prefs['pixel']      = [bool]$Pixel
  $prefs['lowRed']     = -not $NoLowRed
  $prefs['doppler']    = [bool]$Doppler
  $prefs['phaseShift'] = [bool]$PhaseShift
  $prefs['cycle']      = [bool]$Cycle

  Write-Host "`n[套装] 应用自定义贴纸组合 -> $prefsPath" -ForegroundColor Green
  Write-Host "  style=$(if ($prefs['pixel']) { 'pixel' } else { 'vector' }) · bar=$($prefs['bar']) · badge=$($prefs['badge'])/$($prefs['badgePos']) · tps=$($prefs['tpsMeter']) · lowRed=$($prefs['lowRed']) · doppler=$($prefs['doppler']) · phase=$($prefs['phaseShift']) · cycle=$($prefs['cycle'])"
  if (-not $DryRun) {
    Write-Utf8NoBom $prefsPath ($prefs | ConvertTo-Json -Depth 4)
  }
}

if ($PresetOnly) {
  Write-Host "=== Aurora Science CLI Statusline · 快速切换套装 ===" -ForegroundColor Cyan
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }
  Write-AuroraPrefs
  Write-Host "`n已写入 prefs.json：Claude Code 执行 /reload-plugins（或新开会话），Codex CLI / agy CLI 自动热生效！" -ForegroundColor Cyan
  exit 0
}

# ---------------------------------------------------------------------------
# Install mode
# ---------------------------------------------------------------------------
$modeLabel = if ($Pixel) { '双字库 ScienceLabBar（默认启用 8-BIT 像素，支持 /bar 零重启热切矢量）' } else { '双字库 ScienceLabBar（默认矢量原版，支持 /bar pixel 零重启热切 8-BIT 像素）' }
Write-Host "=== Aurora Science CLI Statusline Installer ===" -ForegroundColor Cyan
Write-Host "字体风格: $modeLabel"
if (-not $IsRemote) { Write-Host "仓库目录: $RepoRoot" }
if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }

try {
$prep = Prepare-RemoteRepo ([bool]$IsRemote) ([bool]$DryRun) ([bool]$SkipClaude) ([bool]$SkipCodex) ([bool]$SkipAgy)
$RepoRoot = $prep.RepoRoot
$TmpRepo = $prep.TmpRepo

# 1. Install selected font (ScienceLabBar.ttf)
$fontSrc = Join-Path $RepoRoot "font\$FontFile"
$fontDst = Join-Path $userFontsDir $FontFile
Write-Host "`n[1/5] 安装自定义补丁字体 $FontFile -> $fontDst" -ForegroundColor Green
if (-not $DryRun) {
  New-Item -ItemType Directory -Force -Path $userFontsDir | Out-Null
  $fontsRegKey = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
  if (-not (Test-Path $fontsRegKey)) {
    New-Item -Path $fontsRegKey -Force | Out-Null
  }
  $oldRegPath = (Get-ItemProperty -Path $fontsRegKey -Name "$FontName (TrueType)" -ErrorAction SilentlyContinue)."$FontName (TrueType)"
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
  Set-ItemProperty -Path $fontsRegKey -Name "$FontName (TrueType)" -Value $fontDst
  Broadcast-FontChange $fontDst $false
}

# 2. Configure ALL Windows Terminal installations (Store Stable + Preview + Unpackaged)
if (-not $SkipWT) {
  $wtList = Find-AllWTSettings
  if ($wtList.Count -gt 0) {
    foreach ($wtSettings in $wtList) {
      Write-Host "`n[2/5] 配置 Windows Terminal 回退字体: $wtSettings" -ForegroundColor Green
      $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $wtSettings)
      Ensure-JsonObject $wtJson 'profiles'
      Ensure-JsonObject $wtJson.profiles 'defaults'
      Ensure-JsonObject $wtJson.profiles.defaults 'font'
      $wtChanged = $false

      $curFace = [string]$wtJson.profiles.defaults.font.face
      $baseParts = @(($curFace -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') })
      if ($baseParts.Count -eq 0) { $baseParts = @('Consolas') }
      $newFace = (@($baseParts) + @($FontName)) -join ', '
      if ($curFace -ne $newFace) {
        Write-Host "  defaults.font.face: `"$curFace`" -> `"$newFace`""
        $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $newFace -Force
        $wtChanged = $true
      } else {
        Write-Host "  defaults.font.face 已是 `"$newFace`"，跳过。"
      }

      # Also patch any individual profile that overrides font.face so fallback glyphs never render as boxes
      if ($wtJson.profiles.list) {
        foreach ($prof in $wtJson.profiles.list) {
          if ($prof.font -and $prof.font.face) {
            $pfCur = [string]$prof.font.face
            $pfBase = @(($pfCur -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') })
            if ($pfBase.Count -gt 0) {
              $pfNew = (@($pfBase) + @($FontName)) -join ', '
              if ($pfCur -ne $pfNew) {
                Write-Host "  profile `"$($prof.name)`" font.face: `"$pfCur`" -> `"$pfNew`""
                $prof.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $pfNew -Force
                $wtChanged = $true
              }
            }
          }
        }
      }

      if ($wtChanged -and -not $DryRun) {
        Backup-Once $wtSettings
        Write-Utf8NoBom $wtSettings ($wtJson | ConvertTo-Json -Depth 32)
      }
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
      ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $ccSettingsPath)
    } else {
      [pscustomobject]@{}
    }
    Backup-Once $ccSettingsPath
    Ensure-JsonObject $ccJson 'env'
    $pluginDirFwd = ($ccPluginDir -replace '\\', '/')
    $curDirs = [string]$ccJson.env.CLAUDE_CODE_PLUGIN_DIRS
    if ([string]::IsNullOrWhiteSpace($curDirs)) {
      $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue $pluginDirFwd -Force
    } elseif ($curDirs -notmatch [regex]::Escape($pluginDirFwd)) {
      $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue "$curDirs;$pluginDirFwd" -Force
    }
    if ($pyExe) {
      $pyFwd = Quote-CmdArg ($pyExe -replace '\\', '/')
      $scriptFwd = Quote-CmdArg ($ccScriptDst -replace '\\', '/')
      $ccJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
        type = 'command'
        command = "$pyFwd -B -X utf8 $scriptFwd"
      }) -Force
    } else {
      Write-Host "  [提示] 未检测到可用的 Python 3（已跳过 WindowsApps 占位符），仅配置了插件目录；如需 statusLine 兜底脚本请先安装 Python 3。" -ForegroundColor Yellow
    }
    Write-Utf8NoBom $ccSettingsPath ($ccJson | ConvertTo-Json -Depth 32)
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
command = '$(if ($pyExe) { $pyExe } else { 'python.exe' })'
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
      ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 $agySettingsPath)
    } else {
      [pscustomobject]@{}
    }
    Backup-Once $agySettingsPath
    $nodeArg = Quote-CmdArg $nodeExe
    $agyJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
      type = 'command'
      command = "$nodeArg $(Quote-CmdArg $agyStatusDst)"
      enabled = $true
    }) -Force
    $agyJson | Add-Member -NotePropertyName 'title' -NotePropertyValue ([pscustomobject]@{
      type = 'command'
      command = "$nodeArg $(Quote-CmdArg $agyTitleDst)"
      enabled = $true
    }) -Force
    Write-Utf8NoBom $agySettingsPath ($agyJson | ConvertTo-Json -Depth 32)
  }
}

if ($hasPreset) {
  Write-AuroraPrefs
}

} finally {
  if ($TmpRepo -and (Test-Path $TmpRepo)) {
    Remove-Item -LiteralPath $TmpRepo -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Write-Host "`n=== 安装完成 ===" -ForegroundColor Cyan
Write-Host "第 1 步（必做）：关闭所有 Windows Terminal 窗口后重新打开一次（刷新字体缓存）。"
Write-Host "第 2 步：打开 Claude Code（已打开的会话执行 /reload-plugins），直接输入 /bar 打开交互式实时预览展板。"
Write-Host "提示：切完后 Codex CLI 和 agy CLI 会自动读取同一份 prefs.json 同步换肤！"
