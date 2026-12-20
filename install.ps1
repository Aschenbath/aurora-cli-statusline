[CmdletBinding()]
param(
  [switch]$Pixel,
  [switch]$Vector,
  [ValidateSet('', 'lab','cyber','swiss','bio','retro','morph','zen')]
  [string]$Preset = '',
  [ValidateSet('', 'aurora','borealis','corona','glacier','sakura','mono','latte','auto','amber','nord')]
  [string]$Palette = '',
  [ValidateSet('', 'drain','used')]
  [string]$BarMode = '',
  [ValidateSet('', 'pcb','dna','ecg','quantum','solenoid','vernier','eye','fiber','tape','polymer','axon','chirp','vortex','gears','feynman','warp')]
  [string]$Bar = '',
  [ValidateSet('', 'atom','planet','cradle','radar','benzene','isotope','helix','prism','pulsar','pendulum','magnet','crystal','off')]
  [string]$Badge = '',
  [ValidateSet('', 'mid','left','right','footer')]
  [string]$BadgePos = '',
  [ValidateSet('', 'ecg','fft','gyro','cradle','osc','gauge','binary','off')]
  [string]$TpsMeter = '',
  [string[]]$Only = @(),
  [switch]$NoLowRed,
  [switch]$Doppler,
  [switch]$PhaseShift,
  [switch]$Cycle,
  [switch]$PresetOnly,
  [switch]$KeepPrefs,
  [switch]$Doctor,
  [switch]$Uninstall,
  [switch]$DryRun,
  [switch]$SkipWT,
  [switch]$SkipEditors,
  [switch]$SkipClaude,
  [switch]$SkipCodex,
  [switch]$SkipAgy
)

$ErrorActionPreference = 'Stop'
$Version = 'v2.2'
$PagesBase = 'https://aschenbath.github.io/aurora-cli-statusline'
$RawBase = 'https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main'
$ScriptPath = $MyInvocation.MyCommand.Path
$RepoRoot = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { '' }
$IsRemote = -not ($RepoRoot -and (Test-Path -LiteralPath (Join-Path $RepoRoot 'font\ScienceLabBar.ttf')))
$TmpRepo = ''

$UserHome = if ($env:AURORA_HOME -and $env:AURORA_HOME.Trim() -ne '') {
  $env:AURORA_HOME.Trim()
} elseif ($env:USERPROFILE -and $env:USERPROFILE.Trim() -ne '') {
  $env:USERPROFILE.Trim()
} else {
  $HOME
}
$FontRegKey = if ($env:AURORA_FONT_REG_KEY -and $env:AURORA_FONT_REG_KEY.Trim() -ne '') {
  $env:AURORA_FONT_REG_KEY.Trim()
} else {
  'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
}
$EnvRegSubKey = if ($env:AURORA_ENV_REG_SUBKEY -and $env:AURORA_ENV_REG_SUBKEY.Trim() -ne '') {
  $env:AURORA_ENV_REG_SUBKEY.Trim()
} else {
  'Environment'
}

$FontName = 'ScienceLabBar'
$FontFile = 'ScienceLabBar.ttf'
$BoundParams = @{}
foreach ($k in $PSBoundParameters.Keys) { $BoundParams[$k] = $true }
$PaletteAliasMap = @{ amber = 'corona'; nord = 'glacier' }
if ($Palette -ne '') {
  $palLower = $Palette.ToLowerInvariant()
  if ($PaletteAliasMap.ContainsKey($palLower)) {
    $Palette = $PaletteAliasMap[$palLower]
  } else {
    $Palette = $palLower
  }
}

function Test-TtfMagic([string]$filePath) {
  if (-not (Test-Path -LiteralPath $filePath)) { return $false }
  $item = Get-Item -LiteralPath $filePath -ErrorAction SilentlyContinue
  if (-not $item -or $item.Length -lt 12) { return $false }
  $fs = $null
  try {
    $fs = [System.IO.File]::OpenRead($filePath)
    $hdr = New-Object byte[] 4
    $read = $fs.Read($hdr, 0, 4)
    if ($read -lt 4) { return $false }
    $isTrueType = ($hdr[0] -eq 0x00 -and $hdr[1] -eq 0x01 -and $hdr[2] -eq 0x00 -and $hdr[3] -eq 0x00)
    $isOtto     = ($hdr[0] -eq 0x4F -and $hdr[1] -eq 0x54 -and $hdr[2] -eq 0x54 -and $hdr[3] -eq 0x4F)
    $isTrueTag  = ($hdr[0] -eq 0x74 -and $hdr[1] -eq 0x72 -and $hdr[2] -eq 0x75 -and $hdr[3] -eq 0x65)
    return ($isTrueType -or $isOtto -or $isTrueTag)
  } finally {
    if ($fs) { $fs.Dispose() }
  }
}

function Invoke-HttpDownload([string]$url, [string]$tmpPath, [int]$timeoutMs = 15000) {
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
  } catch {}
  $resp = $null
  $inStream = $null
  $outStream = $null
  try {
    $req = [System.Net.HttpWebRequest]::Create($url)
    $req.Timeout = $timeoutMs
    $req.ReadWriteTimeout = $timeoutMs
    $req.UserAgent = "AuroraStatuslineInstaller/2.2"
    $resp = $req.GetResponse()
    $inStream = $resp.GetResponseStream()
    $outStream = [System.IO.File]::Create($tmpPath)
    $inStream.CopyTo($outStream)
    $outStream.Flush()
  } finally {
    if ($outStream) { $outStream.Dispose() }
    if ($inStream) { $inStream.Dispose() }
    if ($resp) { $resp.Dispose() }
  }
}

function Test-DownloadedAsset([string]$rel, [string]$filePath) {
  if (-not (Test-Path -LiteralPath $filePath)) { return $false }
  $item = Get-Item -LiteralPath $filePath -ErrorAction SilentlyContinue
  if (-not $item -or $item.Length -le 0) { return $false }
  $lower = $rel.ToLowerInvariant()
  if ($lower.EndsWith('.ttf')) {
    return (Test-TtfMagic $filePath)
  }
  if ($lower.EndsWith('.png')) {
    $fs = $null
    try {
      $fs = [System.IO.File]::OpenRead($filePath)
      $hdr = New-Object byte[] 4
      $read = $fs.Read($hdr, 0, 4)
      return ($read -eq 4 -and $hdr[0] -eq 0x89 -and $hdr[1] -eq 0x50 -and $hdr[2] -eq 0x4E -and $hdr[3] -eq 0x47)
    } finally {
      if ($fs) { $fs.Dispose() }
    }
  }
  $text = [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)
  $head = $text.TrimStart([char]0xFEFF).TrimStart()
  if ($head -match '^(?i)(<!doctype|<html|<head|<body)') {
    return $false
  }
  if ($lower.EndsWith('.json')) {
    try {
      [void]($head | ConvertFrom-Json)
    } catch {
      return $false
    }
  }
  return $true
}

function Download-AuroraAsset([string]$rel, [string]$dst) {
  $dir = Split-Path -Parent $dst
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  $tmpPath = "$dst.$PID.aurora.dl.tmp"
  $urls = @("$PagesBase/$rel", "$RawBase/$rel")
  $lastErr = $null

  foreach ($u in $urls) {
    if (Test-Path -LiteralPath $tmpPath) {
      Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
    }
    try {
      Invoke-HttpDownload $u $tmpPath 15000
      if (-not (Test-DownloadedAsset $rel $tmpPath)) {
        throw "下载文件未通过格式校验（可能被代理劫持为 HTML 或文件损坏）：$u"
      }
      if (Test-Path -LiteralPath $dst) {
        Remove-Item -LiteralPath $dst -Force -ErrorAction SilentlyContinue
      }
      Move-Item -LiteralPath $tmpPath -Destination $dst -Force
      return
    } catch {
      $lastErr = $_
      if (Test-Path -LiteralPath $tmpPath) {
        Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
      }
    }
  }
  throw "下载 $rel 失败（已尝试 Pages 与 Raw 源）：$lastErr"
}

function Prepare-RemoteRepo([bool]$remote, [bool]$isDryRun, [bool]$wantClaude, [bool]$wantCodex, [bool]$wantAgy) {
  if (-not $remote) { return @{ RepoRoot = $RepoRoot; TmpRepo = '' } }
  if ($isDryRun) {
    Write-Host "[Remote] DryRun 预览：正式运行将从 $PagesBase 自动拉取运行文件（免 git clone）" -ForegroundColor Yellow
    return @{ RepoRoot = (Join-Path $env:TEMP 'aurora-statusline-dryrun'); TmpRepo = '' }
  }
  $tmp = Join-Path $env:TEMP ("aurora-statusline-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  Write-Host "`n[0/6] 从 $PagesBase 自动拉取运行文件（免 git clone）..." -ForegroundColor Green
  Download-AuroraAsset 'font/ScienceLabBar.ttf' (Join-Path $tmp 'font\ScienceLabBar.ttf')
  Download-AuroraAsset 'cli/aurora.cjs' (Join-Path $tmp 'cli\aurora.cjs')
  if ($wantClaude) {
    Download-AuroraAsset 'claude-code/statusline.py' (Join-Path $tmp 'claude-code\statusline.py')
    Download-AuroraAsset 'claude-code/aurora-statusline/.claude-plugin/plugin.json' (Join-Path $tmp 'claude-code\aurora-statusline\.claude-plugin\plugin.json')
    Download-AuroraAsset 'assets/logo.png' (Join-Path $tmp 'claude-code\aurora-statusline\.claude-plugin\icon.png')
    Download-AuroraAsset 'claude-code/aurora-statusline/hooks/hooks.json' (Join-Path $tmp 'claude-code\aurora-statusline\hooks\hooks.json')
    Download-AuroraAsset 'claude-code/aurora-statusline/hooks/register.tsx' (Join-Path $tmp 'claude-code\aurora-statusline\hooks\register.tsx')
    $ccFontsDir = Join-Path $tmp 'claude-code\aurora-statusline\fonts'
    New-Item -ItemType Directory -Force -Path $ccFontsDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $tmp 'font\ScienceLabBar.ttf') -Destination (Join-Path $ccFontsDir 'ScienceLabBar.ttf') -Force
  }
  if ($wantCodex) {
    Download-AuroraAsset 'codex-cli/statusline.py' (Join-Path $tmp 'codex-cli\statusline.py')
  }
  if ($wantAgy) {
    Download-AuroraAsset 'agy-cli/statusline.cjs' (Join-Path $tmp 'agy-cli\statusline.cjs')
    Download-AuroraAsset 'agy-cli/title.cjs' (Join-Path $tmp 'agy-cli\title.cjs')
  }
  return @{ RepoRoot = $tmp; TmpRepo = $tmp }
}

function Test-RealExecutableFile([string]$p) {
  if (-not $p) { return $false }
  if ($p -like '*\WindowsApps\*') { return $false }
  if (-not (Test-Path -LiteralPath $p)) { return $false }
  $item = Get-Item -LiteralPath $p -ErrorAction SilentlyContinue
  if (-not $item -or $item.Length -le 0) { return $false }
  return $true
}

function Test-Python37Plus([string]$pyPath) {
  if (-not (Test-RealExecutableFile $pyPath)) { return $false }
  try {
    & $pyPath -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 7) else 1)" 2>$null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

function Resolve-RealPython {
  $all = @(Get-Command python.exe, python3.exe -All -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -Unique)
  # 1. Prefer real non-WindowsApps Python >= 3.7 (never invoke Microsoft Store 0-byte stub!)
  foreach ($cmd in $all) {
    if (Test-Python37Plus $cmd) {
      return $cmd
    }
  }
  # 2. Check py launcher if installed (handle multi-line stdout safely)
  $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
  if ($pyLauncher -and (Test-RealExecutableFile $pyLauncher)) {
    try {
      $real = & $pyLauncher -3 -c "import sys; print(sys.executable)" 2>$null
      if ($LASTEXITCODE -eq 0 -and $real) {
        $cand = ($real | Where-Object { $_ -and $_.ToString().Trim() -ne '' } | Select-Object -Last 1).ToString().Trim()
        if (Test-Python37Plus $cand) {
          return $cand
        }
      }
    } catch {}
  }
  return ''
}

function Resolve-RealNode {
  $n = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($n -and $n.Source -and (Test-Path -LiteralPath $n.Source)) { return $n.Source }
  return ''
}

function Expand-TildePath([string]$p) {
  if ($p -eq '~') { return $UserHome }
  if ($p.StartsWith('~/') -or $p.StartsWith('~\')) {
    return (Join-Path $UserHome $p.Substring(2))
  }
  return $p
}

function Resolve-PrefsPath {
  if ($env:AURORA_PREFS_PATH -and $env:AURORA_PREFS_PATH.Trim() -ne '') {
    return [System.IO.Path]::GetFullPath((Expand-TildePath $env:AURORA_PREFS_PATH.Trim()))
  }
  $claudeDir = Join-Path $UserHome '.claude'
  $claudePrefs = Join-Path $claudeDir 'plugins\local\aurora-statusline\prefs.json'
  $xdgPrefs = Join-Path $UserHome '.config\aurora-statusline\prefs.json'
  if (Test-Path -LiteralPath $claudePrefs) { return $claudePrefs }
  if (Test-Path -LiteralPath $xdgPrefs) { return $xdgPrefs }
  if (Test-Path -LiteralPath $claudeDir) { return $claudePrefs }
  return $xdgPrefs
}

function ConvertTo-CleanJson($obj, [int]$depth = 32) {
  $json = $obj | ConvertTo-Json -Depth $depth
  return ([regex]::Replace($json, '(?<!\\)(?:\\\\)*\\u0027', {
    param($m)
    $m.Value.Substring(0, $m.Value.Length - 6) + "'"
  })) + "`n"
}

function Format-JsonStringLiteral([string]$val) {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append('"')
  for ($i = 0; $i -lt $val.Length; $i++) {
    $ch = $val[$i]
    switch ([int][char]$ch) {
      0x22 { [void]$sb.Append('\"') }
      0x5C { [void]$sb.Append('\\') }
      0x08 { [void]$sb.Append('\b') }
      0x0C { [void]$sb.Append('\f') }
      0x0A { [void]$sb.Append('\n') }
      0x0D { [void]$sb.Append('\r') }
      0x09 { [void]$sb.Append('\t') }
      default {
        if ([int][char]$ch -lt 0x20) {
          [void]$sb.Append(('\u{0:x4}' -f [int][char]$ch))
        } else {
          [void]$sb.Append($ch)
        }
      }
    }
  }
  [void]$sb.Append('"')
  return $sb.ToString()
}

function Set-JsonCStringProperty([string]$rawText, [string]$propName, [string]$newValue, [bool]$remove = $false) {
  if ([string]::IsNullOrWhiteSpace($rawText)) { return $null }
  $hasBom = ($rawText.Length -gt 0 -and [int][char]$rawText[0] -eq 0xFEFF)
  $s = if ($hasBom) { $rawText.Substring(1) } else { $rawText }
  $eol = if ($s.Contains("`r`n")) { "`r`n" } else { "`n" }
  $n = $s.Length
  $i = 0
  $depth = 0
  $rootStart = -1
  $rootEnd = -1
  $foundKeyStart = -1
  $foundValStart = -1
  $foundValEnd = -1
  $lastTokenBeforeRootEnd = ''
  $lastTokenIdx = -1

  while ($i -lt $n) {
    $c = $s[$i]
    if ($c -eq ' ' -or $c -eq "`t" -or $c -eq "`r" -or $c -eq "`n") { $i++; continue }
    if ($c -eq '/' -and ($i + 1) -lt $n -and $s[$i + 1] -eq '/') {
      $i += 2
      while ($i -lt $n -and $s[$i] -ne "`n") { $i++ }
      continue
    }
    if ($c -eq '/' -and ($i + 1) -lt $n -and $s[$i + 1] -eq '*') {
      $i += 2
      while (($i + 1) -lt $n -and -not ($s[$i] -eq '*' -and $s[$i + 1] -eq '/')) { $i++ }
      $i += 2
      continue
    }
    if ($c -eq '{') {
      if ($depth -eq 0) { $rootStart = $i }
      $depth++
      if ($depth -eq 1) { $lastTokenBeforeRootEnd = '{'; $lastTokenIdx = $i }
      $i++; continue
    }
    if ($c -eq '}') {
      if ($depth -eq 1) { $rootEnd = $i; break }
      $depth--
      if ($depth -eq 1) { $lastTokenBeforeRootEnd = '}'; $lastTokenIdx = $i }
      $i++; continue
    }
    if ($c -eq '[') { $depth++; $i++; continue }
    if ($c -eq ']') { $depth--; if ($depth -eq 1) { $lastTokenBeforeRootEnd = ']'; $lastTokenIdx = $i }; $i++; continue }
    if ($c -eq '"') {
      $strStart = $i
      $i++
      $esc = $false
      while ($i -lt $n) {
        $sc = $s[$i]
        if ($esc) { $esc = $false }
        elseif ($sc -eq '\') { $esc = $true }
        elseif ($sc -eq '"') { $i++; break }
        $i++
      }
      $strEnd = $i
      if ($depth -eq 1) {
        $j = $strEnd
        while ($j -lt $n) {
          $jc = $s[$j]
          if ($jc -eq ' ' -or $jc -eq "`t" -or $jc -eq "`r" -or $jc -eq "`n") { $j++ }
          elseif ($jc -eq '/' -and ($j + 1) -lt $n -and $s[$j + 1] -eq '/') { $j += 2; while ($j -lt $n -and $s[$j] -ne "`n") { $j++ } }
          elseif ($jc -eq '/' -and ($j + 1) -lt $n -and $s[$j + 1] -eq '*') { $j += 2; while (($j + 1) -lt $n -and -not ($s[$j] -eq '*' -and $s[$j + 1] -eq '/')) { $j++ }; $j += 2 }
          else { break }
        }
        if ($j -lt $n -and $s[$j] -eq ':') {
          $keyVal = $null
          try { $keyVal = ($s.Substring($strStart, $strEnd - $strStart) | ConvertFrom-Json) } catch {}
          if ($keyVal -eq $propName) {
            $vStart = $j + 1
            while ($vStart -lt $n) {
              $vc = $s[$vStart]
              if ($vc -eq ' ' -or $vc -eq "`t" -or $vc -eq "`r" -or $vc -eq "`n") { $vStart++ }
              elseif ($vc -eq '/' -and ($vStart + 1) -lt $n -and $s[$vStart + 1] -eq '/') { $vStart += 2; while ($vStart -lt $n -and $s[$vStart] -ne "`n") { $vStart++ } }
              elseif ($vc -eq '/' -and ($vStart + 1) -lt $n -and $s[$vStart + 1] -eq '*') { $vStart += 2; while (($vStart + 1) -lt $n -and -not ($s[$vStart] -eq '*' -and $s[$vStart + 1] -eq '/')) { $vStart++ }; $vStart += 2 }
              else { break }
            }
            if ($vStart -lt $n -and $s[$vStart] -eq '"') {
              $vEnd = $vStart + 1
              $vesc = $false
              while ($vEnd -lt $n) {
                $vc2 = $s[$vEnd]
                if ($vesc) { $vesc = $false }
                elseif ($vc2 -eq '\') { $vesc = $true }
                elseif ($vc2 -eq '"') { $vEnd++; break }
                $vEnd++
              }
              $foundKeyStart = $strStart
              $foundValStart = $vStart
              $foundValEnd = $vEnd
            }
          }
        }
        $lastTokenBeforeRootEnd = '"'; $lastTokenIdx = $strEnd - 1
      }
      continue
    }
    if ($depth -eq 1) { $lastTokenBeforeRootEnd = $c; $lastTokenIdx = $i }
    $i++
  }

  if ($rootStart -lt 0 -or $rootEnd -lt 0) { return $null }

  if ($foundKeyStart -ge 0) {
    if (-not $remove) {
      $lit = Format-JsonStringLiteral $newValue
      return ($s.Substring(0, $foundValStart) + $lit + $s.Substring($foundValEnd))
    }
    # Remove single-line or clean key:value entry while preserving surrounding comments
    $lineStart = $foundKeyStart
    while ($lineStart -gt 0 -and $s[$lineStart - 1] -ne "`n") { $lineStart-- }
    $prefix = $s.Substring($lineStart, $foundKeyStart - $lineStart)
    if ($prefix.Trim() -ne '') { return $null }
    $after = $foundValEnd
    while ($after -lt $n -and ($s[$after] -eq ' ' -or $s[$after] -eq "`t")) { $after++ }
    $hadTrailingComma = $false
    if ($after -lt $n -and $s[$after] -eq ',') { $hadTrailingComma = $true; $after++ }
    while ($after -lt $n -and ($s[$after] -eq ' ' -or $s[$after] -eq "`t" -or $s[$after] -eq "`r")) { $after++ }
    if ($after -lt $n -and $s[$after] -eq "`n") { $after++ }
    elseif ($after -lt $n -and $s[$after] -ne '}') { return $null }
    $beforePart = $s.Substring(0, $lineStart)
    if (-not $hadTrailingComma) {
      # Also strip a trailing comma on the preceding non-comment token if we were the last property
      $beforePart = [regex]::Replace($beforePart, ',(?=\s*(?://[^\r\n]*\r?\n\s*|/\*[\s\S]*?\*/\s*)*$)', '')
    }
    return ($beforePart + $s.Substring($after))
  }

  if ($remove) { return $s }

  # Insert new property before closing '}'
  $indent = '  '
  $mIndent = [regex]::Match($s, '(?m)^([ \t]+)"')
  if ($mIndent.Success) { $indent = $mIndent.Groups[1].Value }
  $lit = Format-JsonStringLiteral $newValue
  $entry = "${indent}`"${propName}`": ${lit}"
  if ($lastTokenBeforeRootEnd -eq '{') {
    $res = $s.Substring(0, $rootStart + 1) + $eol + $entry + $eol + $s.Substring($rootEnd)
    return $res
  }
  $insertBefore = $s.Substring(0, $rootEnd)
  if ($lastTokenBeforeRootEnd -ne ',' -and $lastTokenIdx -ge 0) {
    $insertBefore = $insertBefore.Substring(0, $lastTokenIdx + 1) + ',' + $insertBefore.Substring($lastTokenIdx + 1)
  }
  if (-not $insertBefore.EndsWith("`n")) {
    $insertBefore += $eol
  }
  return ($insertBefore + $entry + $eol + $s.Substring($rootEnd))
}

function Merge-FontList([string]$current, [string]$fontToken, [string]$defaultPrefix = '') {
  $rawParts = New-Object System.Collections.Generic.List[string]
  if (-not [string]::IsNullOrWhiteSpace($current)) {
    foreach ($seg in ($current -split ',')) {
      $t = $seg.Trim()
      if (-not $t) { continue }
      $unq = $t.Trim('"', "'").Trim()
      if ($unq -match '^(?i)(Science(Lab|Pixel)Bar|DNAHelixBar)$') { continue }
      $rawParts.Add($t)
    }
  }
  if ($rawParts.Count -eq 0) {
    if ($defaultPrefix) { return "$defaultPrefix, $fontToken" }
    return $fontToken
  }
  $nfIdx = -1
  for ($idx = 0; $idx -lt $rawParts.Count; $idx++) {
    $unq = $rawParts[$idx].Trim('"', "'").Trim()
    if ($unq -match '(?i)(nerd\s*font|\bNFM?\b|\bNFP\b)') {
      $nfIdx = $idx
      break
    }
  }
  if ($nfIdx -ge 0) {
    $rawParts.Insert($nfIdx, $fontToken)
  } else {
    $rawParts.Add($fontToken)
  }
  return ($rawParts -join ', ')
}

function Test-IsAuroraClaudeStatusCmd([string]$cmd, [string]$scriptPath) {
  $nc = ($cmd -replace '\\', '/').ToLowerInvariant()
  $ns = ($scriptPath -replace '\\', '/').ToLowerInvariant()
  return (($ns -and $nc.Contains($ns)) -or ($nc -match '(?:^|[\\/\s''"])\.claude/statusline\.py(?:$|[\s''"])') -or ($nc -match 'aurora-statusline'))
}

function Test-IsAuroraAgyCmd([string]$cmd, [string]$scriptPath, [string]$fileName) {
  $nc = ($cmd -replace '\\', '/').ToLowerInvariant()
  $ns = ($scriptPath -replace '\\', '/').ToLowerInvariant()
  $fnEsc = [regex]::Escape($fileName.ToLowerInvariant())
  return (($ns -and $nc.Contains($ns)) -or ($nc -match "(?:^|[\\/\s'`"])antigravity-cli/$fnEsc(?:$|[\s'`"])") -or ($nc -match 'aurora-statusline'))
}

function Write-Utf8NoBom([string]$path, [string]$text) {
  $dir = Split-Path -Parent $path
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  $tmpPath = "$path.$PID.aurora.tmp"
  try {
    [System.IO.File]::WriteAllText($tmpPath, $text, (New-Object System.Text.UTF8Encoding($false)))
    if (Test-Path -LiteralPath $path) {
      try {
        [System.IO.File]::Replace($tmpPath, $path, $null)
      } catch {
        Move-Item -LiteralPath $tmpPath -Destination $path -Force
      }
    } else {
      Move-Item -LiteralPath $tmpPath -Destination $path -Force
    }
  } finally {
    if (Test-Path -LiteralPath $tmpPath) {
      Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
    }
  }
}

function Backup-Once([string]$path) {
  if (Test-Path -LiteralPath $path) {
    $bak = "$path.aurora.bak"
    if (-not (Test-Path -LiteralPath $bak)) {
      Copy-Item -LiteralPath $path -Destination $bak -Force
    }
  }
}

function ConvertFrom-JsonC([string]$raw) {
  if ([string]::IsNullOrWhiteSpace($raw)) { return [pscustomobject]@{} }
  # Single-pass state machine: strips BOM, // and /* */ comments, and trailing commas ONLY outside strings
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
      } elseif ($c -eq ',') {
        # Look ahead past whitespace and comments to see if this comma is a trailing comma
        $j = $i + 1
        while ($j -lt $n) {
          $ch = $s[$j]
          if ($ch -eq ' ' -or $ch -eq "`t" -or $ch -eq "`r" -or $ch -eq "`n") {
            $j++
          } elseif ($ch -eq '/' -and ($j + 1) -lt $n -and $s[$j + 1] -eq '/') {
            $j += 2
            while ($j -lt $n -and $s[$j] -ne "`n") { $j++ }
          } elseif ($ch -eq '/' -and ($j + 1) -lt $n -and $s[$j + 1] -eq '*') {
            $j += 2
            while (($j + 1) -lt $n -and -not ($s[$j] -eq '*' -and $s[$j + 1] -eq '/')) { $j++ }
            $j += 2
          } else {
            break
          }
        }
        if ($j -lt $n -and ($s[$j] -eq '}' -or $s[$j] -eq ']')) {
          $i++
          continue
        }
        [void]$sb.Append($c)
        $i++
      } else {
        [void]$sb.Append($c)
        $i++
      }
    }
  }
  $clean = $sb.ToString().Trim()
  if (-not $clean) { return [pscustomobject]@{} }
  return ($clean | ConvertFrom-Json)
}

function Quote-CmdArg([string]$p) {
  if ($p -match '[&^()!\s]') { return "`"$p`"" }
  return $p
}

function Normalize-PathKey([string]$p) {
  return (($p.Trim() -replace '\\', '/').TrimEnd('/')).ToLowerInvariant()
}

function Ensure-JsonObject($obj, [string]$prop) {
  if (-not ($obj.PSObject.Properties.Name -contains $prop) -or $null -eq $obj.$prop) {
    $obj | Add-Member -NotePropertyName $prop -NotePropertyValue ([pscustomobject]@{}) -Force
  }
}

function Find-AllWTSettings {
  $found = @()
  $pkgRoot = Join-Path $env:LOCALAPPDATA 'Packages'
  if (Test-Path -LiteralPath $pkgRoot) {
    $found += @(Get-ChildItem -Path $pkgRoot -Filter 'Microsoft.WindowsTerminal*' -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'LocalState\settings.json' } |
      Where-Object { Test-Path -LiteralPath $_ })
  }
  $unpackaged = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows Terminal\settings.json'
  if (Test-Path -LiteralPath $unpackaged) { $found += $unpackaged }
  return @($found | Select-Object -Unique)
}

function Find-EditorSettings {
  $list = @()
  if ($env:APPDATA) {
    foreach ($ed in @(
      @{ Name = 'VS Code';          Dir = (Join-Path $env:APPDATA 'Code\User');            Path = (Join-Path $env:APPDATA 'Code\User\settings.json') },
      @{ Name = 'VS Code Insiders'; Dir = (Join-Path $env:APPDATA 'Code - Insiders\User'); Path = (Join-Path $env:APPDATA 'Code - Insiders\User\settings.json') },
      @{ Name = 'Cursor';           Dir = (Join-Path $env:APPDATA 'Cursor\User');          Path = (Join-Path $env:APPDATA 'Cursor\User\settings.json') },
      @{ Name = 'Windsurf';         Dir = (Join-Path $env:APPDATA 'Windsurf\User');        Path = (Join-Path $env:APPDATA 'Windsurf\User\settings.json') }
    )) {
      if ((Test-Path -LiteralPath $ed.Path) -or (Test-Path -LiteralPath $ed.Dir)) { $list += $ed }
    }
  }
  return $list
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
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern IntPtr SendMessageTimeoutW(IntPtr hWnd, uint Msg, UIntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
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

function Broadcast-EnvironmentChange {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AuroraEnvNotify {
  [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern IntPtr SendMessageTimeoutW(IntPtr hWnd, uint Msg, UIntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
}
"@ -ErrorAction SilentlyContinue
  try {
    $res = [UIntPtr]::Zero
    [void][AuroraEnvNotify]::SendMessageTimeoutW([IntPtr]0xffff, 0x001A, [UIntPtr]::Zero, 'Environment', 2, 1000, [ref]$res)
  } catch {}
}

function Quote-TomlLiteral([string]$val) {
  if ($val -notlike "*'*") { return "'$val'" }
  $esc = $val.Replace('\', '\\').Replace('"', '\"')
  return "`"$esc`""
}

function Parse-TomlKeyPath([string]$inner) {
  $parts = New-Object System.Collections.Generic.List[string]
  $i = 0
  $n = $inner.Length
  while ($i -lt $n) {
    while ($i -lt $n -and [char]::IsWhiteSpace($inner[$i])) { $i++ }
    if ($i -ge $n) { break }
    $sb = New-Object System.Text.StringBuilder
    if ($inner[$i] -eq '"') {
      $i++
      while ($i -lt $n) {
        if ($inner[$i] -eq '\' -and ($i + 1) -lt $n) {
          [void]$sb.Append($inner[$i + 1])
          $i += 2
        } elseif ($inner[$i] -eq '"') {
          $i++
          break
        } else {
          [void]$sb.Append($inner[$i])
          $i++
        }
      }
    } elseif ($inner[$i] -eq "'") {
      $i++
      while ($i -lt $n -and $inner[$i] -ne "'") {
        [void]$sb.Append($inner[$i])
        $i++
      }
      if ($i -lt $n -and $inner[$i] -eq "'") { $i++ }
    } else {
      while ($i -lt $n -and $inner[$i] -ne '.' -and -not [char]::IsWhiteSpace($inner[$i])) {
        [void]$sb.Append($inner[$i])
        $i++
      }
    }
    $parts.Add($sb.ToString())
    while ($i -lt $n -and [char]::IsWhiteSpace($inner[$i])) { $i++ }
    if ($i -lt $n -and $inner[$i] -eq '.') { $i++ }
  }
  return ,($parts.ToArray())
}

function Parse-TomlHeader([string]$line) {
  $trimmed = $line.Trim()
  if (-not $trimmed.StartsWith('[')) { return $null }
  $isArray = $trimmed.StartsWith('[[')
  $openLen = if ($isArray) { 2 } else { 1 }
  $i = $openLen
  $n = $trimmed.Length
  $inQ = ''
  $closeIdx = -1
  while ($i -lt $n) {
    $c = $trimmed[$i]
    if ($inQ -eq '"') {
      if ($c -eq '\' -and ($i + 1) -lt $n) { $i += 2; continue }
      if ($c -eq '"') { $inQ = '' }
      $i++; continue
    }
    if ($inQ -eq "'") {
      if ($c -eq "'") { $inQ = '' }
      $i++; continue
    }
    if ($c -eq '"' -or $c -eq "'") { $inQ = [string]$c; $i++; continue }
    if ($c -eq '#') { return $null }
    if ($isArray -and $c -eq ']' -and ($i + 1) -lt $n -and $trimmed[$i + 1] -eq ']') {
      $closeIdx = $i; break
    }
    if (-not $isArray -and $c -eq ']') {
      $closeIdx = $i; break
    }
    $i++
  }
  if ($closeIdx -lt $openLen) { return $null }
  $rest = $trimmed.Substring($closeIdx + $openLen).Trim()
  if ($rest -and -not $rest.StartsWith('#')) { return $null }
  $inner = $trimmed.Substring($openLen, $closeIdx - $openLen).Trim()
  if (-not $inner) { return $null }
  $parts = Parse-TomlKeyPath $inner
  if ($parts.Count -eq 0) { return $null }
  return @{ IsArray = $isArray; Parts = $parts; Raw = $inner }
}

function Update-TomlState([string]$line, [hashtable]$st) {
  $i = 0
  $n = $line.Length
  while ($i -lt $n) {
    if ($st.MlStr -eq '"""') {
      if ($line[$i] -eq '\' -and ($i + 1) -lt $n) { $i += 2; continue }
      if (($i + 2) -lt $n -and $line.Substring($i, 3) -eq '"""') { $st.MlStr = ''; $i += 3; continue }
      $i++; continue
    }
    if ($st.MlStr -eq "'''") {
      if (($i + 2) -lt $n -and $line.Substring($i, 3) -eq "'''") { $st.MlStr = ''; $i += 3; continue }
      $i++; continue
    }
    $c = $line[$i]
    if ($c -eq '#') { break }
    if (($i + 2) -lt $n -and $line.Substring($i, 3) -eq '"""') { $st.MlStr = '"""'; $i += 3; continue }
    if (($i + 2) -lt $n -and $line.Substring($i, 3) -eq "'''") { $st.MlStr = "'''"; $i += 3; continue }
    if ($c -eq '"') {
      $i++
      while ($i -lt $n) {
        if ($line[$i] -eq '\' -and ($i + 1) -lt $n) { $i += 2; continue }
        if ($line[$i] -eq '"') { $i++; break }
        $i++
      }
      continue
    }
    if ($c -eq "'") {
      $i++
      while ($i -lt $n -and $line[$i] -ne "'") { $i++ }
      if ($i -lt $n -and $line[$i] -eq "'") { $i++ }
      continue
    }
    if ($c -eq '[') { $st.BracketDepth++ }
    elseif ($c -eq ']') { if ($st.BracketDepth -gt 0) { $st.BracketDepth-- } }
    elseif ($c -eq '{') { $st.BraceDepth++ }
    elseif ($c -eq '}') { if ($st.BraceDepth -gt 0) { $st.BraceDepth-- } }
    $i++
  }
}

function Parse-TomlSections([string[]]$lines) {
  $sections = New-Object System.Collections.ArrayList
  $cur = @{ Header = $null; Start = 0; End = $lines.Count }
  $st = @{ MlStr = ''; BracketDepth = 0; BraceDepth = 0 }
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    if ($st.MlStr -eq '' -and $st.BracketDepth -eq 0 -and $st.BraceDepth -eq 0) {
      $hdr = Parse-TomlHeader $line
      if ($null -ne $hdr) {
        $cur.End = $i
        [void]$sections.Add($cur)
        $cur = @{ Header = $hdr; Start = $i; End = $lines.Count }
        continue
      }
    }
    Update-TomlState $line $st
  }
  $cur.End = $lines.Count
  [void]$sections.Add($cur)
  return ,$sections
}

function Test-TomlIsTui($hdr) {
  return ($null -ne $hdr -and (-not $hdr.IsArray) -and $hdr.Parts.Count -eq 1 -and $hdr.Parts[0] -eq 'tui')
}

function Test-TomlIsMcpAuroraExact($hdr) {
  return ($null -ne $hdr -and (-not $hdr.IsArray) -and $hdr.Parts.Count -eq 2 -and $hdr.Parts[0] -eq 'mcp_servers' -and $hdr.Parts[1] -eq 'aurora')
}

function Test-TomlIsMcpAuroraSubtree($hdr) {
  return ($null -ne $hdr -and $hdr.Parts.Count -ge 2 -and $hdr.Parts[0] -eq 'mcp_servers' -and $hdr.Parts[1] -eq 'aurora')
}

function Get-TomlStmtKey([string]$line) {
  if ($line -match '^\s*([A-Za-z0-9_.-]+|"[^"]+"|''[^'']+'')\s*=') {
    $parts = Parse-TomlKeyPath $Matches[1]
    if ($parts.Count -gt 0) { return ($parts -join '.') }
  }
  return $null
}

function Split-TomlStatements([string[]]$bodyLines) {
  $blocks = New-Object System.Collections.ArrayList
  $curBlock = $null
  $st = @{ MlStr = ''; BracketDepth = 0; BraceDepth = 0 }
  foreach ($line in $bodyLines) {
    if ($null -eq $curBlock) {
      $tr = $line.Trim()
      if (-not $tr -or $tr.StartsWith('#')) {
        $bl = New-Object System.Collections.Generic.List[string]
        $bl.Add($line)
        [void]$blocks.Add(@{ Key = $null; Lines = $bl })
        continue
      }
      $k = Get-TomlStmtKey $line
      $bl = New-Object System.Collections.Generic.List[string]
      $bl.Add($line)
      $curBlock = @{ Key = $k; Lines = $bl }
      Update-TomlState $line $st
      if ($st.MlStr -eq '' -and $st.BracketDepth -eq 0 -and $st.BraceDepth -eq 0) {
        [void]$blocks.Add($curBlock)
        $curBlock = $null
      }
    } else {
      $curBlock.Lines.Add($line)
      Update-TomlState $line $st
      if ($st.MlStr -eq '' -and $st.BracketDepth -eq 0 -and $st.BraceDepth -eq 0) {
        [void]$blocks.Add($curBlock)
        $curBlock = $null
      }
    }
  }
  if ($null -ne $curBlock) { [void]$blocks.Add($curBlock) }
  return ,$blocks
}

function Merge-CodexToml([string]$rawToml, [string]$pyExePath, [string]$codexScriptPath) {
  $eol = if ($rawToml -and $rawToml.Contains("`r`n")) { "`r`n" } else { "`n" }
  $lines = if ($rawToml) { @($rawToml.TrimStart([char]0xFEFF) -split "`r?`n") } else { @() }
  $sections = Parse-TomlSections $lines

  $providerLine = 'status_line_provider = { server = "aurora", tool = "statusline" }'
  $defaultTuiBody = @(
    $providerLine,
    'status_line = ["model", "reasoning", "provider"]',
    'status_line_use_colors = true',
    'terminal_title = ["spinner", "project", "thread"]'
  )
  $cmdVal = if ($pyExePath) { $pyExePath } else { 'python.exe' }
  $mcpBlock = @(
    '[mcp_servers.aurora]',
    ("command = " + (Quote-TomlLiteral $cmdVal)),
    ("args = ['-I', '-B', '-u', " + (Quote-TomlLiteral $codexScriptPath) + "]")
  )

  # Collect complete statement blocks from duplicate [tui] sections (preserving multiline arrays)
  $tuiSecs = @($sections | Where-Object { Test-TomlIsTui $_.Header })
  $extraTuiBlocks = New-Object System.Collections.ArrayList
  if ($tuiSecs.Count -gt 1) {
    for ($t = 1; $t -lt $tuiSecs.Count; $t++) {
      $dupBody = @()
      if (($tuiSecs[$t].Start + 1) -lt $tuiSecs[$t].End) {
        $dupBody = @($lines[($tuiSecs[$t].Start + 1)..($tuiSecs[$t].End - 1)])
      }
      foreach ($blk in (Split-TomlStatements $dupBody)) {
        if ($null -ne $blk.Key) { [void]$extraTuiBlocks.Add($blk) }
      }
    }
  }

  $out = New-Object System.Collections.Generic.List[string]
  $seenTui = $false
  $seenMcp = $false

  foreach ($sec in $sections) {
    if ($null -eq $sec.Header) {
      for ($i = $sec.Start; $i -lt $sec.End; $i++) { $out.Add($lines[$i]) }
      continue
    }
    if (Test-TomlIsMcpAuroraExact $sec.Header) {
      if (-not $seenMcp) {
        $seenMcp = $true
        foreach ($ml in $mcpBlock) { $out.Add($ml) }
        $out.Add('')
      }
      continue
    }
    if (Test-TomlIsTui $sec.Header) {
      if ($seenTui) { continue }
      $seenTui = $true
      $mainBody = @()
      if (($sec.Start + 1) -lt $sec.End) {
        $mainBody = @($lines[($sec.Start + 1)..($sec.End - 1)])
      }
      $bodyBlocks = Split-TomlStatements $mainBody
      $existingKeys = New-Object System.Collections.Generic.HashSet[string]
      foreach ($b in $bodyBlocks) {
        if ($null -ne $b.Key) { [void]$existingKeys.Add($b.Key) }
      }
      foreach ($ex in $extraTuiBlocks) {
        if ($null -ne $ex.Key -and $existingKeys.Add($ex.Key)) {
          [void]$bodyBlocks.Add($ex)
        }
      }
      $finalBlocks = New-Object System.Collections.ArrayList
      $replacedProvider = $false
      foreach ($blk in $bodyBlocks) {
        if ($blk.Key -eq 'status_line_provider') {
          if (-not $replacedProvider) {
            $pl = New-Object System.Collections.Generic.List[string]
            $pl.Add($providerLine)
            [void]$finalBlocks.Add(@{ Key = 'status_line_provider'; Lines = $pl })
            $replacedProvider = $true
          }
          continue
        }
        [void]$finalBlocks.Add($blk)
      }
      if (-not $replacedProvider) {
        $pl = New-Object System.Collections.Generic.List[string]
        $pl.Add($providerLine)
        $finalBlocks.Insert(0, @{ Key = 'status_line_provider'; Lines = $pl })
      }
      $hasColors = $false
      foreach ($blk in $finalBlocks) {
        if ($blk.Key -eq 'status_line_use_colors') { $hasColors = $true; break }
      }
      if (-not $hasColors) {
        $cl = New-Object System.Collections.Generic.List[string]
        $cl.Add('status_line_use_colors = true')
        [void]$finalBlocks.Add(@{ Key = 'status_line_use_colors'; Lines = $cl })
      }
      $out.Add('[tui]')
      foreach ($blk in $finalBlocks) {
        foreach ($bl in $blk.Lines) { $out.Add($bl) }
      }
      continue
    }
    for ($i = $sec.Start; $i -lt $sec.End; $i++) { $out.Add($lines[$i]) }
  }

  while ($out.Count -gt 0 -and $out[$out.Count - 1].Trim() -eq '') { $out.RemoveAt($out.Count - 1) }
  if (-not $seenTui) {
    if ($out.Count -gt 0) { $out.Add('') }
    $out.Add('[tui]')
    foreach ($tl in $defaultTuiBody) { $out.Add($tl) }
  }
  if (-not $seenMcp) {
    if ($out.Count -gt 0) { $out.Add('') }
    foreach ($ml in $mcpBlock) { $out.Add($ml) }
  }
  return ($out -join $eol) + $eol
}

function Remove-CodexAuroraFromToml([string]$rawToml) {
  if (-not $rawToml) { return '' }
  $eol = if ($rawToml.Contains("`r`n")) { "`r`n" } else { "`n" }
  $lines = @($rawToml.TrimStart([char]0xFEFF) -split "`r?`n")
  $sections = Parse-TomlSections $lines
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($sec in $sections) {
    if ($null -eq $sec.Header) {
      for ($i = $sec.Start; $i -lt $sec.End; $i++) { $out.Add($lines[$i]) }
      continue
    }
    if (Test-TomlIsMcpAuroraSubtree $sec.Header) { continue }
    if (Test-TomlIsTui $sec.Header) {
      $out.Add($lines[$sec.Start])
      $body = @()
      if (($sec.Start + 1) -lt $sec.End) {
        $body = @($lines[($sec.Start + 1)..($sec.End - 1)])
      }
      foreach ($blk in (Split-TomlStatements $body)) {
        if ($blk.Key -eq 'status_line_provider' -and (($blk.Lines -join "`n") -match '(?i)aurora')) { continue }
        foreach ($bl in $blk.Lines) { $out.Add($bl) }
      }
      continue
    }
    for ($i = $sec.Start; $i -lt $sec.End; $i++) { $out.Add($lines[$i]) }
  }
  while ($out.Count -gt 0 -and $out[$out.Count - 1].Trim() -eq '') { $out.RemoveAt($out.Count - 1) }
  if ($out.Count -eq 0) { return '' }
  return ($out -join $eol) + $eol
}

function Update-UserPath([string]$binDir, [bool]$remove = $false) {
  $envKey = $null
  try {
    $envKey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($EnvRegSubKey, $true)
    if ($null -eq $envKey) {
      $envKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($EnvRegSubKey)
    }
    $cur = [string]$envKey.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    $parts = New-Object System.Collections.Generic.List[string]
    $normTarget = Normalize-PathKey $binDir
    $found = $false
    if ($cur) {
      foreach ($seg in ($cur -split ';')) {
        $t = $seg.Trim()
        if (-not $t) { continue }
        if ((Normalize-PathKey $t) -eq $normTarget) {
          $found = $true
          if (-not $remove) { $parts.Add($t) }
        } else {
          $parts.Add($t)
        }
      }
    }
    $changed = $false
    if ($remove) {
      if ($found) {
        $envKey.SetValue('Path', ($parts -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString)
        $changed = $true
      }
    } else {
      if (-not $found) {
        $parts.Add($binDir)
        $envKey.SetValue('Path', ($parts -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString)
        $changed = $true
      }
      if ($env:Path -notlike "*$binDir*") {
        $env:Path = "$env:Path;$binDir"
      }
    }
    if ($changed) {
      Broadcast-EnvironmentChange
    }
  } finally {
    if ($envKey) { $envKey.Dispose() }
  }
}

$userFontsDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'
$auroraInstallDir = Join-Path $env:LOCALAPPDATA 'aurora-statusline'
$auroraBinDir = Join-Path $auroraInstallDir 'bin'

# Track explicit boolean overrides from CLI flags and -Preset
$PresetSetKeys = @{}
if ($Preset -ne '') {
  $presetMap = @{
    lab   = @{ bar = 'pcb';     badge = 'atom';    badgePos = 'mid'; tps = 'ecg';    pixel = $false; lowRed = $true; doppler = $false; phase = $false; cycle = $false }
    cyber = @{ bar = 'chirp';   badge = 'pulsar';  badgePos = 'mid'; tps = 'gauge';  pixel = $false; lowRed = $true; doppler = $true;  phase = $false; cycle = $false }
    swiss = @{ bar = 'gears';   badge = 'crystal'; badgePos = 'mid'; tps = 'gauge';  pixel = $false; lowRed = $true; doppler = $false; phase = $false; cycle = $false }
    bio   = @{ bar = 'polymer'; badge = 'helix';   badgePos = 'mid'; tps = 'ecg';    pixel = $false; lowRed = $true; doppler = $false; phase = $false; cycle = $false }
    retro = @{ bar = 'tape';    badge = 'radar';   badgePos = 'mid'; tps = 'binary'; pixel = $true;  lowRed = $true; doppler = $false; phase = $false; cycle = $false }
    morph = @{ bar = 'warp';    badge = 'prism';   badgePos = 'mid'; tps = 'gauge';  pixel = $false; lowRed = $true; doppler = $true;  phase = $true;  cycle = $false }
    zen   = @{ bar = 'vernier'; badge = 'off';     badgePos = 'mid'; tps = 'off';    pixel = $false; lowRed = $true; doppler = $false; phase = $false; cycle = $false }
  }
  $pk = $presetMap[$Preset]
  if ($Bar -eq '')      { $Bar = $pk.bar }
  if ($Badge -eq '')    { $Badge = $pk.badge }
  if ($BadgePos -eq '') { $BadgePos = $pk.badgePos }
  if ($TpsMeter -eq '') { $TpsMeter = $pk.tps }
  $PresetSetKeys['pixel']      = $pk.pixel
  $PresetSetKeys['lowRed']     = $pk.lowRed
  $PresetSetKeys['doppler']    = $pk.doppler
  $PresetSetKeys['phaseShift'] = $pk.phase
  $PresetSetKeys['cycle']      = $pk.cycle
}

# Resolve target CLIs: -Only > -Skip* > smart auto-detection
$OnlyTargets = @()
if ($Only -and $Only.Count -gt 0) {
  foreach ($item in $Only) {
    foreach ($tok in ($item -split ',')) {
      $t = $tok.Trim().ToLowerInvariant()
      if (-not $t) { continue }
      if ($t -notin @('claude', 'codex', 'agy')) {
        throw "无效的 -Only 目标: `"$t`"（有效值：claude, codex, agy）"
      }
      if ($OnlyTargets -notcontains $t) { $OnlyTargets += $t }
    }
  }
}

$WantClaude = $true
$WantCodex  = $true
$WantAgy    = $true
if ($OnlyTargets.Count -gt 0) {
  $WantClaude = ($OnlyTargets -contains 'claude')
  $WantCodex  = ($OnlyTargets -contains 'codex')
  $WantAgy    = ($OnlyTargets -contains 'agy')
} elseif ($BoundParams.ContainsKey('SkipClaude') -or $BoundParams.ContainsKey('SkipCodex') -or $BoundParams.ContainsKey('SkipAgy')) {
  $WantClaude = -not [bool]$SkipClaude
  $WantCodex  = -not [bool]$SkipCodex
  $WantAgy    = -not [bool]$SkipAgy
} else {
  # Smart CLI auto-detection
  $hasClaude = [bool](Get-Command claude -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath (Join-Path $UserHome '.claude'))
  $hasCodex  = [bool](Get-Command codex -ErrorAction SilentlyContinue)  -or (Test-Path -LiteralPath (Join-Path $UserHome '.codex'))
  $hasAgy    = [bool](Get-Command agy -ErrorAction SilentlyContinue)    -or (Test-Path -LiteralPath (Join-Path $UserHome '.gemini\antigravity-cli'))
  if (-not $hasClaude -and -not $hasCodex -and -not $hasAgy) {
    $WantClaude = $true
    $WantCodex  = $false
    $WantAgy    = $false
  } else {
    $WantClaude = $hasClaude
    $WantCodex  = $hasCodex
    $WantAgy    = $hasAgy
  }
}

function Resolve-RegFontPath([string]$regVal) {
  if ([string]::IsNullOrWhiteSpace($regVal)) { return '' }
  if ([System.IO.Path]::IsPathRooted($regVal)) { return $regVal }
  $uCand = Join-Path $userFontsDir $regVal
  if (Test-Path -LiteralPath $uCand) { return $uCand }
  if ($env:WINDIR) {
    $sCand = Join-Path (Join-Path $env:WINDIR 'Fonts') $regVal
    if (Test-Path -LiteralPath $sCand) { return $sCand }
  }
  return $uCand
}

# ---------------------------------------------------------------------------
# Doctor mode: delegates to aurora.cjs if available, plus WT process warning
# ---------------------------------------------------------------------------
if ($Doctor) {
  $nodeExe = Resolve-RealNode
  $localCli = Join-Path $auroraInstallDir 'aurora.cjs'
  $repoCli = if ($RepoRoot) { Join-Path $RepoRoot 'cli\aurora.cjs' } else { '' }
  $cliPath = if ($repoCli -and (Test-Path -LiteralPath $repoCli)) { $repoCli } elseif (Test-Path -LiteralPath $localCli) { $localCli } else { '' }

  if ($nodeExe -and $cliPath) {
    & $nodeExe $cliPath doctor
  } else {
    Write-Host "=== Aurora Science CLI Statusline $Version · 环境自检 (-Doctor) ===" -ForegroundColor Cyan
    $anyFont = $false
    foreach ($fn in @('ScienceLabBar', 'SciencePixelBar', 'AuroraMono-Regular')) {
      $regVal = (Get-ItemProperty -Path $FontRegKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue)."$fn (TrueType)"
      $resolvedFont = Resolve-RegFontPath $regVal
      if ($resolvedFont -and (Test-Path -LiteralPath $resolvedFont)) {
        $okMagic = Test-TtfMagic $resolvedFont
        Write-Host "  [$(if ($okMagic) { 'OK' } else { '!!' })] 注册表字体 $fn -> $resolvedFont" -ForegroundColor $(if ($okMagic) { 'Green' } else { 'Red' })
        $anyFont = $true
      }
    }
    if (-not $anyFont) {
      Write-Host "  [!!] 未检测到 ScienceLabBar 字体注册表项，请先运行 .\install.ps1" -ForegroundColor Red
    }
    foreach ($wtSettings in (Find-AllWTSettings)) {
      try {
        $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $wtSettings)
        $defFace = [string]$wtJson.profiles.defaults.font.face
        if ($defFace -match 'Science(Lab|Pixel)Bar|AuroraMono') {
          Write-Host "  [OK] Windows Terminal defaults.font.face = `"$defFace`"" -ForegroundColor Green
        } else {
          Write-Host "  [!!] Windows Terminal defaults.font.face 未含科学字体 (`"$defFace`")" -ForegroundColor Yellow
        }
      } catch {
        Write-Host "  [!!] Windows Terminal settings.json 解析失败 ($wtSettings): $($_.Exception.Message)" -ForegroundColor Red
      }
    }
    $prefsPath = Resolve-PrefsPath
    if (Test-Path -LiteralPath $prefsPath) {
      Write-Host "  [OK] prefs.json: $prefsPath" -ForegroundColor Green
    } else {
      Write-Host "  [--] prefs.json 尚未生成 ($prefsPath)" -ForegroundColor DarkGray
    }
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
  }

  $wtProcs = @(Get-Process -Name 'WindowsTerminal' -ErrorAction SilentlyContinue)
  if ($wtProcs.Count -gt 0) {
    Write-Host "  [!] 当前检测到 $($wtProcs.Count) 个运行中的 WindowsTerminal 进程；如刚安装/升级字体见 □，请完全关闭所有 WT 窗口后重开一次。" -ForegroundColor Yellow
  }
  return
}

# ---------------------------------------------------------------------------
# Full Uninstall / Revert mode
# ---------------------------------------------------------------------------
if ($Uninstall) {
  Write-Host "=== Aurora Science CLI Statusline $Version Uninstaller ===" -ForegroundColor Yellow
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不修改任何文件" -ForegroundColor Yellow }

  $UninstClaude = if ($OnlyTargets.Count -gt 0) { $OnlyTargets -contains 'claude' } else { -not [bool]$SkipClaude }
  $UninstCodex  = if ($OnlyTargets.Count -gt 0) { $OnlyTargets -contains 'codex' }  else { -not [bool]$SkipCodex }
  $UninstAgy    = if ($OnlyTargets.Count -gt 0) { $OnlyTargets -contains 'agy' }    else { -not [bool]$SkipAgy }

  # 1. Revert Windows Terminal fonts (remove face property if empty, never force Consolas)
  if (-not $SkipWT) {
    foreach ($wtSettings in (Find-AllWTSettings)) {
      try {
        $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $wtSettings)
        $wtChanged = $false
        if ($wtJson.profiles -and $wtJson.profiles.defaults -and $wtJson.profiles.defaults.font -and ($wtJson.profiles.defaults.font.PSObject.Properties.Name -contains 'face')) {
          $curFace = [string]$wtJson.profiles.defaults.font.face
          if ($curFace -match 'Science(Lab|Pixel)Bar|DNAHelixBar') {
            $cleanParts = @(($curFace -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') })
            if ($cleanParts.Count -eq 0) {
              Write-Host "[1/6] 移除 Windows Terminal defaults.font.face（原值仅含科学字体 `"$curFace`"）"
              $wtJson.profiles.defaults.font.PSObject.Properties.Remove('face')
            } else {
              $cleanFace = $cleanParts -join ', '
              Write-Host "[1/6] 还原 Windows Terminal defaults.font.face: `"$curFace`" -> `"$cleanFace`""
              $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $cleanFace -Force
            }
            $wtChanged = $true
          }
        }
        if ($wtJson.profiles -and $wtJson.profiles.list) {
          foreach ($prof in $wtJson.profiles.list) {
            if ($prof.font -and ($prof.font.PSObject.Properties.Name -contains 'face')) {
              $pfCur = [string]$prof.font.face
              if ($pfCur -match 'Science(Lab|Pixel)Bar|DNAHelixBar') {
                $pfClean = @(($pfCur -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notin @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar') })
                if ($pfClean.Count -eq 0) {
                  Write-Host "  移除配置 `"$($prof.name)`" font.face"
                  $prof.font.PSObject.Properties.Remove('face')
                } else {
                  $pfStr = $pfClean -join ', '
                  Write-Host "  还原配置 `"$($prof.name)`" font.face: `"$pfCur`" -> `"$pfStr`""
                  $prof.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $pfStr -Force
                }
                $wtChanged = $true
              }
            }
          }
        }
        if ($wtChanged -and -not $DryRun) {
          Backup-Once $wtSettings
          Write-Utf8NoBom $wtSettings (ConvertTo-CleanJson $wtJson 32)
        }
      } catch {
        Write-Host "  [WARN] 跳过解析失败的 Windows Terminal 配置 ($wtSettings): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  }

  # 2. Revert VS Code / VS Code Insiders / Cursor / Windsurf fontFamily
  if (-not $SkipEditors) {
    foreach ($ed in (Find-EditorSettings)) {
      if (-not (Test-Path -LiteralPath $ed.Path)) { continue }
      try {
        $rawEd = Get-Content -Raw -Encoding UTF8 -LiteralPath $ed.Path
        $edJson = ConvertFrom-JsonC $rawEd
        if ($edJson.PSObject.Properties.Name -contains 'terminal.integrated.fontFamily') {
          $ff = [string]$edJson.'terminal.integrated.fontFamily'
          if ($ff -match 'Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?') {
            $parts = @(($ff -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and ($_ -notmatch '^[''"]?(Science(Lab|Pixel)Bar|AuroraMono(-Regular|-Bold)?)[''"]?$') })
            Write-Host "[2/6] 清理 $($ed.Name) terminal.integrated.fontFamily 中的 Aurora 字体"
            if (-not $DryRun) {
              Backup-Once $ed.Path
              $isAutoDefault = ($ff.Trim() -eq "Consolas, 'ScienceLabBar'") -and ($parts.Count -eq 1) -and ($parts[0] -eq 'Consolas')
              $removeKey = ($parts.Count -eq 0 -or $isAutoDefault)
              $newVal = if ($removeKey) { '' } else { $parts -join ', ' }
              $patched = Set-JsonCStringProperty $rawEd 'terminal.integrated.fontFamily' $newVal $removeKey
              if ($null -ne $patched) {
                Write-Utf8NoBom $ed.Path $patched
              } else {
                if ($removeKey) {
                  $edJson.PSObject.Properties.Remove('terminal.integrated.fontFamily')
                } else {
                  $edJson | Add-Member -NotePropertyName 'terminal.integrated.fontFamily' -NotePropertyValue $newVal -Force
                }
                Write-Utf8NoBom $ed.Path (ConvertTo-CleanJson $edJson 32)
              }
            }
          }
        }
      } catch {
        Write-Host "  [WARN] 跳过解析失败的 $($ed.Name) 配置 ($($ed.Path)): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  }

  # 3. Clean Claude Code plugin, script, and settings.json
  if ($UninstClaude) {
    $ccDir = Join-Path $UserHome '.claude'
    $ccPluginDir = Join-Path $ccDir 'plugins\local\aurora-statusline'
    $ccScript = Join-Path $ccDir 'statusline.py'
    $ccSettings = Join-Path $ccDir 'settings.json'
    $ccPrefs = Join-Path $ccPluginDir 'prefs.json'
    if (Test-Path -LiteralPath $ccSettings) {
      try {
        $ccJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $ccSettings)
        $ccChanged = $false
        if ($ccJson.env -and ($ccJson.env.PSObject.Properties.Name -contains 'CLAUDE_CODE_PLUGIN_DIRS')) {
          $curDirs = [string]$ccJson.env.CLAUDE_CODE_PLUGIN_DIRS
          $keptDirs = @(($curDirs -split ';') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and ($_ -notmatch 'aurora-statusline') })
          if (($keptDirs -join ';') -ne $curDirs) {
            if ($keptDirs.Count -eq 0) {
              $ccJson.env.PSObject.Properties.Remove('CLAUDE_CODE_PLUGIN_DIRS')
            } else {
              $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue ($keptDirs -join ';') -Force
            }
            $ccChanged = $true
          }
        }
        if ($ccJson.statusLine -and $ccJson.statusLine.command -and (Test-IsAuroraClaudeStatusCmd ([string]$ccJson.statusLine.command) $ccScript)) {
          $ccJson.PSObject.Properties.Remove('statusLine')
          $ccChanged = $true
        }
        if ($ccChanged) {
          Write-Host "[3/6] 从 $ccSettings 摘除 Aurora 插件与 statusLine"
          if (-not $DryRun) {
            Backup-Once $ccSettings
            Write-Utf8NoBom $ccSettings (ConvertTo-CleanJson $ccJson 32)
          }
        }
      } catch {
        Write-Host "  [WARN] 跳过解析失败的 Claude Code 配置 ($ccSettings): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
    if (Test-Path -LiteralPath $ccScript) {
      Write-Host "  移除 $ccScript"
      if (-not $DryRun) { Remove-Item -LiteralPath $ccScript -Force -ErrorAction SilentlyContinue }
    }
    if (Test-Path -LiteralPath $ccPluginDir) {
      if ($KeepPrefs -and (Test-Path -LiteralPath $ccPrefs)) {
        Write-Host "  清理 $ccPluginDir（-KeepPrefs：保留 prefs.json）"
        if (-not $DryRun) {
          Get-ChildItem -LiteralPath $ccPluginDir -Force | Where-Object { $_.Name -ne 'prefs.json' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
      } else {
        Write-Host "  移除 $ccPluginDir"
        if (-not $DryRun) { Remove-Item -LiteralPath $ccPluginDir -Recurse -Force -ErrorAction SilentlyContinue }
      }
    }
  }

  # 4. Clean Codex CLI script and config.toml Aurora sections
  if ($UninstCodex) {
    $codexDir = Join-Path $UserHome '.codex'
    $codexScript = Join-Path $codexDir 'aurora-statusline.py'
    $codexCfg = Join-Path $codexDir 'config.toml'
    if (Test-Path -LiteralPath $codexScript) {
      Write-Host "[4/6] 移除 $codexScript"
      if (-not $DryRun) { Remove-Item -LiteralPath $codexScript -Force -ErrorAction SilentlyContinue }
    }
    if (Test-Path -LiteralPath $codexCfg) {
      $rawToml = Get-Content -Raw -Encoding UTF8 -LiteralPath $codexCfg
      $cleanToml = Remove-CodexAuroraFromToml $rawToml
      if ($cleanToml -ne $rawToml) {
        Write-Host "  从 $codexCfg 摘除 Aurora 配置段"
        if (-not $DryRun) {
          Backup-Once $codexCfg
          Write-Utf8NoBom $codexCfg $cleanToml
        }
      }
    }
  }

  # 5. Clean agy CLI scripts and settings.json
  if ($UninstAgy) {
    $agyDir = Join-Path $UserHome '.gemini\antigravity-cli'
    $agySettings = Join-Path $agyDir 'settings.json'
    $agyStatusPath = Join-Path $agyDir 'statusline.cjs'
    $agyTitlePath = Join-Path $agyDir 'title.cjs'
    foreach ($f in @('statusline.cjs', 'title.cjs')) {
      $p = Join-Path $agyDir $f
      if (Test-Path -LiteralPath $p) {
        Write-Host "[5/6] 移除 $p"
        if (-not $DryRun) { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }
      }
    }
    if (Test-Path -LiteralPath $agySettings) {
      try {
        $agyJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $agySettings)
        $agyChanged = $false
        if ($agyJson.statusLine -and (Test-IsAuroraAgyCmd ([string]$agyJson.statusLine.command) $agyStatusPath 'statusline.cjs')) {
          $agyJson.PSObject.Properties.Remove('statusLine')
          $agyChanged = $true
        }
        if ($agyJson.title -and (Test-IsAuroraAgyCmd ([string]$agyJson.title.command) $agyTitlePath 'title.cjs')) {
          $agyJson.PSObject.Properties.Remove('title')
          $agyChanged = $true
        }
        if ($agyChanged) {
          Write-Host "  从 $agySettings 摘除 Aurora statusLine/title"
          if (-not $DryRun) {
            Backup-Once $agySettings
            Write-Utf8NoBom $agySettings (ConvertTo-CleanJson $agyJson 32)
          }
        }
      } catch {
        Write-Host "  [WARN] 跳过解析失败的 agy 配置 ($agySettings): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  }

  # 6. Clean local aurora CLI, PATH (always clean PATH even if dir already removed), standalone prefs, and user fonts
  Write-Host "[6/6] 清理本地 aurora CLI ($auroraInstallDir) 及用户 PATH 项"
  if (-not $DryRun) {
    Update-UserPath $auroraBinDir $true
    if (Test-Path -LiteralPath $auroraInstallDir) {
      Remove-Item -LiteralPath $auroraInstallDir -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
  if (-not $KeepPrefs) {
    $xdgPrefs = Join-Path $UserHome '.config\aurora-statusline\prefs.json'
    if (Test-Path -LiteralPath $xdgPrefs) {
      Write-Host "  移除 $xdgPrefs"
      if (-not $DryRun) { Remove-Item -LiteralPath $xdgPrefs -Force -ErrorAction SilentlyContinue }
    }
  }
  Write-Host "  移除用户目录补丁字体与注册表项"
  foreach ($fn in @('ScienceLabBar', 'SciencePixelBar', 'DNAHelixBar', 'AuroraMono-Regular', 'AuroraMono-Bold')) {
    $targets = New-Object System.Collections.Generic.HashSet[string]([System.StringComparer]::OrdinalIgnoreCase)
    $regVal = (Get-ItemProperty -Path $FontRegKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue)."$fn (TrueType)"
    $resolvedFont = Resolve-RegFontPath $regVal
    if ($resolvedFont -and (Test-Path -LiteralPath $resolvedFont)) { [void]$targets.Add($resolvedFont) }
    if (Test-Path -LiteralPath $userFontsDir) {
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
      Remove-ItemProperty -Path $FontRegKey -Name "$fn (TrueType)" -ErrorAction SilentlyContinue
    }
  }

  Write-Host "`n卸载完成。" -ForegroundColor Cyan
  return
}

$hasPreset = $BoundParams.ContainsKey('Pixel') -or $BoundParams.ContainsKey('Vector') -or
             ($Preset -ne '') -or ($Palette -ne '') -or $BoundParams.ContainsKey('BarMode') -or
             ($Bar -ne '') -or ($Badge -ne '') -or ($BadgePos -ne '') -or ($TpsMeter -ne '') -or
             $BoundParams.ContainsKey('NoLowRed') -or $BoundParams.ContainsKey('Doppler') -or
             $BoundParams.ContainsKey('PhaseShift') -or $BoundParams.ContainsKey('Cycle')

function Write-AuroraPrefs {
  $prefsPath = Resolve-PrefsPath
  $prefs = [ordered]@{
    bar        = 'pcb'
    badge      = 'atom'
    badgePos   = 'mid'
    tpsMeter   = 'ecg'
    pixel      = $false
    palette    = 'aurora'
    barMode    = 'drain'
    lowRed     = $true
    doppler    = $false
    phaseShift = $false
    cycle      = $false
    telemetry  = $true
    taskbar    = $false
    saved      = [pscustomobject]@{}
  }
  if (Test-Path -LiteralPath $prefsPath) {
    try {
      $old = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $prefsPath)
      foreach ($prop in $old.PSObject.Properties) {
        if ($null -ne $prop.Value) {
          $prefs[$prop.Name] = $prop.Value
        }
      }
    } catch {}
  }

  # Apply preset booleans first (if -Preset was given), then let explicit CLI flags override
  foreach ($pkName in $PresetSetKeys.Keys) {
    $prefs[$pkName] = [bool]$PresetSetKeys[$pkName]
  }
  if ($Bar -ne '')      { $prefs['bar'] = $Bar }
  if ($Badge -ne '')    { $prefs['badge'] = $Badge }
  if ($BadgePos -ne '') { $prefs['badgePos'] = $BadgePos }
  if ($TpsMeter -ne '') { $prefs['tpsMeter'] = $TpsMeter }
  if ($Palette -ne '')  { $prefs['palette'] = $Palette }
  if ($BoundParams.ContainsKey('BarMode') -and $BarMode -ne '') { $prefs['barMode'] = $BarMode }

  if ($BoundParams.ContainsKey('Pixel'))      { $prefs['pixel'] = [bool]$Pixel }
  if ($BoundParams.ContainsKey('Vector'))     { if ($Vector) { $prefs['pixel'] = $false } }
  if ($BoundParams.ContainsKey('NoLowRed'))   { $prefs['lowRed'] = -not [bool]$NoLowRed }
  if ($BoundParams.ContainsKey('Doppler'))    { $prefs['doppler'] = [bool]$Doppler }
  if ($BoundParams.ContainsKey('PhaseShift')) { $prefs['phaseShift'] = [bool]$PhaseShift }
  if ($BoundParams.ContainsKey('Cycle'))      { $prefs['cycle'] = [bool]$Cycle }

  Write-Host "`n[套装] 应用皮肤配置 -> $prefsPath" -ForegroundColor Green
  Write-Host "  style=$(if ($prefs['pixel']) { 'pixel' } else { 'vector' }) · palette=$($prefs['palette']) · barMode=$($prefs['barMode']) · bar=$($prefs['bar']) · badge=$($prefs['badge'])/$($prefs['badgePos']) · tps=$($prefs['tpsMeter']) · lowRed=$($prefs['lowRed']) · doppler=$($prefs['doppler']) · phase=$($prefs['phaseShift']) · cycle=$($prefs['cycle'])"
  if (-not $DryRun) {
    Write-Utf8NoBom $prefsPath (ConvertTo-CleanJson $prefs 6)
  }
}

if ($PresetOnly) {
  Write-Host "=== Aurora Science CLI Statusline $Version · 快速切换套装 ===" -ForegroundColor Cyan
  if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }
  Write-AuroraPrefs
  Write-Host "`n已写入 prefs.json：Claude Code 执行 /reload-plugins（或新开会话），Codex CLI / agy CLI 自动热生效！" -ForegroundColor Cyan
  return
}

# ---------------------------------------------------------------------------
# Install mode
# ---------------------------------------------------------------------------
$selectedClis = @()
if ($WantClaude) { $selectedClis += 'claude' }
if ($WantCodex)  { $selectedClis += 'codex' }
if ($WantAgy)    { $selectedClis += 'agy' }
Write-Host "=== Aurora Science CLI Statusline $Version Installer ===" -ForegroundColor Cyan
Write-Host "目标终端集成: $($selectedClis -join ', ')（其余端随时可用 aurora on claude|codex|agy 启用）"
if (-not $IsRemote) { Write-Host "仓库目录: $RepoRoot" }
if ($DryRun) { Write-Host "[DryRun] 仅预览，不写入文件" -ForegroundColor Yellow }

try {
$prep = Prepare-RemoteRepo ([bool]$IsRemote) ([bool]$DryRun) ([bool]$WantClaude) ([bool]$WantCodex) ([bool]$WantAgy)
$RepoRoot = $prep.RepoRoot
$TmpRepo = $prep.TmpRepo

# 1. Install ScienceLabBar.ttf + cleanup stale timestamped font files
$fontSrc = Join-Path $RepoRoot "font\$FontFile"
$fontDst = Join-Path $userFontsDir $FontFile
Write-Host "`n[1/6] 安装双字库补丁字体 $FontFile -> $fontDst" -ForegroundColor Green
if (-not $DryRun) {
  if (-not (Test-TtfMagic $fontSrc)) {
    throw "源字体文件无效或损坏（未通过 TTF 魔数校验）：$fontSrc"
  }
  New-Item -ItemType Directory -Force -Path $userFontsDir | Out-Null
  if (-not (Test-Path -LiteralPath $FontRegKey)) {
    New-Item -Path $FontRegKey -Force | Out-Null
  }
  $oldRegPath = Resolve-RegFontPath ((Get-ItemProperty -Path $FontRegKey -Name "$FontName (TrueType)" -ErrorAction SilentlyContinue)."$FontName (TrueType)")
  try {
    Copy-Item -LiteralPath $fontSrc -Destination $fontDst -Force -ErrorAction Stop
  } catch {
    $stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $fontDst = Join-Path $userFontsDir "${FontName}_${stamp}.ttf"
    Write-Host "  原字体文件被运行中的终端占用，改写为新版文件 -> $fontDst" -ForegroundColor Yellow
    Copy-Item -LiteralPath $fontSrc -Destination $fontDst -Force
  }
  if ($oldRegPath -and ($oldRegPath -ne $fontDst)) {
    Broadcast-FontChange $oldRegPath $true
  }
  Set-ItemProperty -Path $FontRegKey -Name "$FontName (TrueType)" -Value $fontDst
  Broadcast-FontChange $fontDst $false

  # Best-effort cleanup of stale timestamped ScienceLabBar_*.ttf files
  Get-ChildItem -Path $userFontsDir -Filter "${FontName}_*.ttf" -File -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.FullName -ne $fontDst) {
      Broadcast-FontChange $_.FullName $true
      Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue
    }
  }
}

# 2. Configure Windows Terminal (controlled by -SkipWT) and VS Code / Cursor / Windsurf (controlled by -SkipEditors)
if (-not $SkipWT) {
  $wtList = Find-AllWTSettings
  if ($wtList.Count -gt 0) {
    foreach ($wtSettings in $wtList) {
      Write-Host "`n[2/6] 配置 Windows Terminal 回退字体: $wtSettings" -ForegroundColor Green
      try {
        $wtJson = ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $wtSettings)
        Ensure-JsonObject $wtJson 'profiles'
        Ensure-JsonObject $wtJson.profiles 'defaults'
        Ensure-JsonObject $wtJson.profiles.defaults 'font'
        $wtChanged = $false

        $curFace = [string]$wtJson.profiles.defaults.font.face
        if (-not ($curFace -match 'AuroraMono')) {
          $newFace = Merge-FontList $curFace $FontName 'Consolas'
          if ($curFace -ne $newFace) {
            Write-Host "  defaults.font.face: `"$curFace`" -> `"$newFace`""
            $wtJson.profiles.defaults.font | Add-Member -NotePropertyName 'face' -NotePropertyValue $newFace -Force
            $wtChanged = $true
          } else {
            Write-Host "  defaults.font.face 已是 `"$newFace`"，跳过。"
          }
        }

        if ($wtJson.profiles.list) {
          foreach ($prof in $wtJson.profiles.list) {
            if ($prof.font -and $prof.font.face) {
              $pfCur = [string]$prof.font.face
              if (-not ($pfCur -match 'AuroraMono')) {
                $pfNew = Merge-FontList $pfCur $FontName ''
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
          Write-Utf8NoBom $wtSettings (ConvertTo-CleanJson $wtJson 32)
        }
      } catch {
        Write-Host "  [WARN] 跳过解析失败的 Windows Terminal 配置 ($wtSettings): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  } else {
    Write-Host "`n[2/6] 未检测到 Windows Terminal settings.json，跳过 WT 配置。" -ForegroundColor Yellow
  }
}

if (-not $SkipEditors) {
  $script:PatchedEditors = @()
  foreach ($ed in (Find-EditorSettings)) {
    try {
      $hasFile = Test-Path -LiteralPath $ed.Path
      $rawEd = if ($hasFile) { Get-Content -Raw -Encoding UTF8 -LiteralPath $ed.Path } else { '' }
      $edJson = if ($hasFile) { ConvertFrom-JsonC $rawEd } else { [pscustomobject]@{} }
      $ff = if ($edJson.PSObject.Properties.Name -contains 'terminal.integrated.fontFamily') {
        [string]$edJson.'terminal.integrated.fontFamily'
      } else { '' }
      if ($ff -match 'AuroraMono') { continue }
      $newFf = Merge-FontList $ff "'ScienceLabBar'" 'Consolas'
      if ($ff.Trim() -ne $newFf) {
        $actionLabel = if ([string]::IsNullOrWhiteSpace($ff)) { "写入默认回退字体 -> $newFf" } else { "更新回退字体: $ff -> $newFf" }
        Write-Host "  [$($ed.Name)] $actionLabel"
        $script:PatchedEditors += $ed.Name
        if (-not $DryRun) {
          if ($hasFile) { Backup-Once $ed.Path }
          $patched = if ($hasFile) { Set-JsonCStringProperty $rawEd 'terminal.integrated.fontFamily' $newFf $false } else { $null }
          if ($null -ne $patched) {
            Write-Utf8NoBom $ed.Path $patched
          } else {
            $edJson | Add-Member -NotePropertyName 'terminal.integrated.fontFamily' -NotePropertyValue $newFf -Force
            Write-Utf8NoBom $ed.Path (ConvertTo-CleanJson $edJson 32)
          }
        }
      }
    } catch {
      Write-Host "  [WARN] 跳过解析失败的 $($ed.Name) 配置 ($($ed.Path)): $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }
}

$pyExe = Resolve-RealPython
$nodeExe = Resolve-RealNode

# 3. Claude Code statusline.py + aurora-statusline plugin (strict whitelist copy)
if ($WantClaude) {
  $ccDir = Join-Path $UserHome '.claude'
  $ccPluginDir = Join-Path $ccDir 'plugins\local\aurora-statusline'
  $ccScriptDst = Join-Path $ccDir 'statusline.py'
  $ccSettingsPath = Join-Path $ccDir 'settings.json'

  Write-Host "`n[3/6] 安装 Claude Code 状态栏与 aurora-statusline 插件 -> $ccPluginDir" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $ccPluginDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'claude-code\statusline.py') -Destination $ccScriptDst -Force

    # Whitelist copy only runtime plugin files (never copy *.test.tsx or dev artifacts)
    $pluginFiles = @(
      '.claude-plugin\plugin.json',
      '.claude-plugin\icon.png',
      'hooks\hooks.json',
      'hooks\register.tsx',
      'fonts\ScienceLabBar.ttf'
    )
    foreach ($rel in $pluginFiles) {
      $srcFile = Join-Path $RepoRoot ("claude-code\aurora-statusline\$rel")
      if (Test-Path -LiteralPath $srcFile) {
        $dstFile = Join-Path $ccPluginDir $rel
        $dstParent = Split-Path -Parent $dstFile
        if ($dstParent -and -not (Test-Path -LiteralPath $dstParent)) {
          New-Item -ItemType Directory -Force -Path $dstParent | Out-Null
        }
        Copy-Item -LiteralPath $srcFile -Destination $dstFile -Force
      }
    }

    try {
      $ccJson = if (Test-Path -LiteralPath $ccSettingsPath) {
        ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $ccSettingsPath)
      } else {
        [pscustomobject]@{}
      }
      Backup-Once $ccSettingsPath
      Ensure-JsonObject $ccJson 'env'
      $pluginDirFwd = ($ccPluginDir -replace '\\', '/')
      $normTarget = Normalize-PathKey $pluginDirFwd
      $curDirsRaw = [string]$ccJson.env.CLAUDE_CODE_PLUGIN_DIRS
      $dedupList = New-Object System.Collections.Generic.List[string]
      $seenKeys = New-Object System.Collections.Generic.HashSet[string]
      if (-not [string]::IsNullOrWhiteSpace($curDirsRaw)) {
        foreach ($entry in ($curDirsRaw -split ';')) {
          $trimmed = $entry.Trim()
          if (-not $trimmed) { continue }
          $nk = Normalize-PathKey $trimmed
          if ($seenKeys.Add($nk)) { $dedupList.Add($trimmed) }
        }
      }
      if ($seenKeys.Add($normTarget)) { $dedupList.Add($pluginDirFwd) }
      $ccJson.env | Add-Member -NotePropertyName 'CLAUDE_CODE_PLUGIN_DIRS' -NotePropertyValue ($dedupList -join ';') -Force

      if ($pyExe) {
        $pyFwd = Quote-CmdArg ($pyExe -replace '\\', '/')
        $scriptFwd = Quote-CmdArg ($ccScriptDst -replace '\\', '/')
        $ccJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
          type = 'command'
          command = "$pyFwd -B -X utf8 $scriptFwd"
        }) -Force
      } else {
        Write-Host "  [提示] 未检测到可用的 Python 3.7+（已跳过 WindowsApps 占位符），仅配置了插件目录。" -ForegroundColor Yellow
      }
      Write-Utf8NoBom $ccSettingsPath (ConvertTo-CleanJson $ccJson 32)
    } catch {
      Write-Host "  [WARN] 更新 Claude Code settings.json 失败 ($ccSettingsPath): $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }
}

# 4. Codex CLI statusline MCP script + automatic safe config.toml merge
if ($WantCodex) {
  $codexDir = Join-Path $UserHome '.codex'
  $codexDst = Join-Path $codexDir 'aurora-statusline.py'
  $codexCfg = Join-Path $codexDir 'config.toml'
  Write-Host "`n[4/6] 安装并自动合并 Codex CLI 状态栏 -> $codexCfg" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $codexDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'codex-cli\statusline.py') -Destination $codexDst -Force
    if (-not $pyExe) {
      Write-Host "  [WARN] 未检测到可用的 Python 3.7+（已跳过 WindowsApps 占位符），跳过写入 Codex [mcp_servers.aurora] 配置（请安装 Python 3 后运行 aurora on codex）。" -ForegroundColor Yellow
    } else {
      $rawToml = if (Test-Path -LiteralPath $codexCfg) { Get-Content -Raw -Encoding UTF8 -LiteralPath $codexCfg } else { '' }
      $mergedToml = Merge-CodexToml $rawToml $pyExe $codexDst
      if ($mergedToml -ne $rawToml) {
        Backup-Once $codexCfg
        Write-Utf8NoBom $codexCfg $mergedToml
      }
    }
  }
}

# 5. Antigravity CLI (agy) statusline + terminal title (with --no-warnings)
if ($WantAgy) {
  $agyDir = Join-Path $UserHome '.gemini\antigravity-cli'
  $agyStatusDst = Join-Path $agyDir 'statusline.cjs'
  $agyTitleDst = Join-Path $agyDir 'title.cjs'
  $agySettingsPath = Join-Path $agyDir 'settings.json'

  Write-Host "`n[5/6] 安装 agy CLI 状态栏与终端标题脚本 -> $agyDir" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $agyDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'agy-cli\statusline.cjs') -Destination $agyStatusDst -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'agy-cli\title.cjs') -Destination $agyTitleDst -Force

    try {
      $agyJson = if (Test-Path -LiteralPath $agySettingsPath) {
        ConvertFrom-JsonC (Get-Content -Raw -Encoding UTF8 -LiteralPath $agySettingsPath)
      } else {
        [pscustomobject]@{}
      }
      Backup-Once $agySettingsPath
      $nodeArg = Quote-CmdArg $(if ($nodeExe) { $nodeExe } else { 'node' })
      $agyJson | Add-Member -NotePropertyName 'statusLine' -NotePropertyValue ([pscustomobject]@{
        type = 'command'
        command = "$nodeArg --no-warnings $(Quote-CmdArg $agyStatusDst)"
        enabled = $true
      }) -Force
      $agyJson | Add-Member -NotePropertyName 'title' -NotePropertyValue ([pscustomobject]@{
        type = 'command'
        command = "$nodeArg --no-warnings $(Quote-CmdArg $agyTitleDst)"
        enabled = $true
      }) -Force
      Write-Utf8NoBom $agySettingsPath (ConvertTo-CleanJson $agyJson 32)
    } catch {
      Write-Host "  [WARN] 更新 agy settings.json 失败 ($agySettingsPath): $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }
}

# 6. Install local `aurora` CLI command into %LOCALAPPDATA%\aurora-statusline\bin
$cliSrc = Join-Path $RepoRoot 'cli\aurora.cjs'
if ((Test-Path -LiteralPath $cliSrc) -or $DryRun) {
  $cliDst = Join-Path $auroraInstallDir 'aurora.cjs'
  $cmdDst = Join-Path $auroraBinDir 'aurora.cmd'
  Write-Host "`n[6/6] 安装本地短命令 aurora -> $cmdDst" -ForegroundColor Green
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $auroraBinDir | Out-Null
    Copy-Item -LiteralPath $cliSrc -Destination $cliDst -Force
    $nodeBin = if ($nodeExe -and ($nodeExe -notmatch '[^\x00-\x7F]')) {
      "`"$($nodeExe.Replace('%', '%%'))`""
    } else {
      'node'
    }
    $cmdBody = "@echo off`r`nsetlocal`r`n$nodeBin `"%~dp0..\aurora.cjs`" %*`r`n"
    Write-Utf8NoBom $cmdDst $cmdBody
    Update-UserPath $auroraBinDir $false
  }
}

if ($hasPreset) {
  Write-AuroraPrefs
}

} finally {
  if ($TmpRepo -and (Test-Path -LiteralPath $TmpRepo)) {
    Remove-Item -LiteralPath $TmpRepo -Recurse -Force -ErrorAction SilentlyContinue
  }
}

$wtRunning = @(Get-Process -Name 'WindowsTerminal' -ErrorAction SilentlyContinue)
$edRunning = @(Get-Process -Name 'Code', 'Code - Insiders', 'Cursor', 'Windsurf' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty ProcessName -Unique)
Write-Host "`n=== 安装完成 ($Version) ===" -ForegroundColor Cyan
if ($wtRunning.Count -gt 0) {
  Write-Host "第 1 步（必做）：检测到 $($wtRunning.Count) 个运行中的 Windows Terminal 窗口，请全部关闭后重新打开一次（刷新字体缓存）。" -ForegroundColor Yellow
} else {
  Write-Host "第 1 步（必做）：重开终端窗口使新字体与 aurora PATH 生效。"
}
if ($edRunning.Count -gt 0) {
  Write-Host "  [VS Code / Cursor 提醒] 检测到运行中的编辑器 ($($edRunning -join ', '))：必须完全退出所有窗口再重开，Chromium 字体栈才能识别刚注册的 ScienceLabBar。" -ForegroundColor Yellow
}
Write-Host "第 2 步：运行 aurora doctor 验真双字库；输入 aurora pixel / aurora preset cyber 随时换肤（Claude Code 内支持 /bar 实时展板）。"
