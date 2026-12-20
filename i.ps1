& {
  $ErrorActionPreference = 'Stop'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  } catch {}

  $urls = @(
    'https://aschenbath.github.io/aurora-cli-statusline/install.ps1',
    'https://raw.githubusercontent.com/Aschenbath/aurora-cli-statusline/main/install.ps1'
  )

  $code = $null
  $lastErr = $null
  foreach ($u in $urls) {
    $resp = $null
    $sr = $null
    try {
      $req = [System.Net.HttpWebRequest]::Create($u)
      $req.Timeout = 15000
      $req.ReadWriteTimeout = 15000
      $req.UserAgent = 'AuroraStatuslineBootstrap/2.2'
      $resp = $req.GetResponse()
      $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8, $true)
      $raw = $sr.ReadToEnd()
      if ($raw -and $raw.Length -gt 200) {
        $clean = $raw.TrimStart([char]0xFEFF)
        $head = $clean.TrimStart()
        if ($head -match '^(?i)(<!doctype|<html|<head|<body)') {
          $lastErr = "Received HTML instead of PowerShell script from $u"
          continue
        }
        if ($clean -notmatch '(?i)(#\s*Aurora|\bparam\s*\()') {
          $lastErr = "Downloaded content from $u does not look like Aurora install.ps1"
          continue
        }
        $code = $clean
        break
      }
      $lastErr = "Downloaded content from $u was unexpectedly empty"
    } catch {
      $lastErr = $_
    } finally {
      if ($sr) { $sr.Dispose() }
      if ($resp) { $resp.Dispose() }
    }
  }

  if (-not $code) {
    throw "Failed to download install.ps1 from GitHub Pages and raw.githubusercontent.com: $lastErr"
  }

  $sb = [scriptblock]::Create($code)
  if ($args.Count -eq 0) {
    & $sb
  } else {
    $switches = @{}
    if ($sb.Ast -and $sb.Ast.ParamBlock -and $sb.Ast.ParamBlock.Parameters) {
      foreach ($p in $sb.Ast.ParamBlock.Parameters) {
        $pname = $p.Name.VariablePath.UserPath
        if ($p.StaticType -eq [switch]) { $switches[$pname.ToLowerInvariant()] = $pname }
      }
    }
    $named = @{}
    $pos = @()
    for ($i = 0; $i -lt $args.Count; $i++) {
      $a = $args[$i]
      if (($a -is [string]) -and $a.StartsWith('-') -and $a.Length -gt 1) {
        $key = $a.Substring(1)
        $colon = $key.IndexOf(':')
        if ($colon -gt 0) {
          $k = $key.Substring(0, $colon)
          if ($colon -eq ($key.Length - 1)) {
            if (($i + 1) -lt $args.Count) {
              $v = $args[$i + 1]
              $i++
            } else {
              $v = $true
            }
          } else {
            $v = $key.Substring($colon + 1)
          }
          if ($switches.ContainsKey($k.ToLowerInvariant())) {
            if ($v -is [bool]) {
              $named[$k] = $v
            } else {
              $vs = ([string]$v).Trim().ToLowerInvariant()
              $named[$k] = ($vs -notin @('0', 'false', '$false', 'no', 'off'))
            }
          } else {
            $named[$k] = $v
          }
        } elseif ($switches.ContainsKey($key.ToLowerInvariant())) {
          $named[$key] = $true
        } elseif (($i + 1) -lt $args.Count) {
          $named[$key] = $args[$i + 1]
          $i++
        } else {
          $named[$key] = $true
        }
      } else {
        $pos += ,$a
      }
    }
    & $sb @named @pos
  }
} @args
