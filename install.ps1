<#
Install Redpen on Windows (Herdr without WSL), a Herdr desktop mod for marking
up files and agent replies and sending the notes back to an agent.

  irm https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.ps1 | iex

With options:

  & ([scriptblock]::Create((irm https://raw.githubusercontent.com/ECaxala/herdr-redpen/main/install.ps1))) -NoPi

Options:
  -Ref <tag>          install that release (default: the latest)
  -Key <key>          shortcut for agent replies (default: ctrl-shift-a)
  -FilesKey <key>     shortcut for files (default: alt-shift-a; ctrl-alt-a is AltGr on Windows)
  -QuickKey <key>     shortcut for the quick annotation overlay (default: ctrl-shift-.)
  -NoKey              don't touch keys.json
  -NoPi               don't install Redpen's Pi extension (installed by default when
                      Pi is on this machine: it tells Redpen which session file each
                      Pi process writes)
  -Uninstall          remove the mods, the shortcuts and the Pi extension

Run it again to update. Writes mods\redpen*\ in your Herdr home
($env:HERDR_APP_HOME, else ~\.config\herdr-app) and, if the shortcuts are free,
three lines in keys.json (backed up first). Never replaces another key.
$env:REDPEN_SRC = <checkout> installs a local checkout (built with cargo).
With Herdr in WSL, run install.sh in the distro instead.
#>
[CmdletBinding()]
param(
  [string]$Ref = "",
  [string]$Key = "",
  [string]$FilesKey = "",
  [string]$QuickKey = "ctrl-shift-.",
  [switch]$NoKey,
  [switch]$Pi,
  [switch]$NoPi,
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# Joins path parts given with "/" using this system's separator.
function J([string]$base, [string]$rest) {
  [IO.Path]::Combine([string[]](@($base) + ($rest -split "/")))
}
function Say([string]$tag, [string]$text) { Write-Host ("{0,-6} {1}" -f $tag, $text) }
function Fail([string]$text) { throw $text }

$Repo = "ECaxala/herdr-redpen"
$OnWindows = ($PSVersionTable.PSEdition -eq "Desktop") -or $IsWindows
$OnMac = (-not $OnWindows) -and $IsMacOS
if (-not $Key) { $Key = if ($OnMac) { "cmd-shift-a" } else { "ctrl-shift-a" } }
if (-not $FilesKey) {
  $FilesKey = if ($OnMac) { "cmd-alt-a" } elseif ($OnWindows) { "alt-shift-a" } else { "ctrl-alt-a" }
}
$Exe = if ($OnWindows) { "redpen.exe" } else { "redpen" }
$UserHome = if ($env:USERPROFILE) { $env:USERPROFILE } else { $HOME }

$HomeDir = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { J $UserHome ".config/herdr-app" }
$PiDir = if ($env:PI_CODING_AGENT_DIR) { $env:PI_CODING_AGENT_DIR } else { J $UserHome ".pi/agent" }
$KeysFile = Join-Path $HomeDir "keys.json"
$PiExt = J $PiDir "extensions/redpen-pi.ts"
$Utf8 = New-Object System.Text.UTF8Encoding $false


if (-not (Test-Path -LiteralPath $HomeDir -PathType Container)) {
  Fail "Herdr home not found: $HomeDir (start the Herdr app once, or set HERDR_APP_HOME)."
}

# A folder is Redpen's when its mod.json names this repo; someone else's stays.
function Test-RedpenFolder([string]$dir) {
  if (-not (Test-Path -LiteralPath $dir)) { return $true }
  $json = Join-Path $dir "mod.json"
  if (-not (Test-Path -LiteralPath $json)) { return $false }
  return (Get-Content -LiteralPath $json -Raw) -match ('"homepage":\s*"https://github.com/' + [regex]::Escape($Repo) + '"')
}

function Get-RedpenMod {
  $mods = Join-Path $HomeDir "mods"
  if (-not (Test-Path -LiteralPath $mods)) { return @() }
  @(Get-ChildItem -LiteralPath $mods -Directory |
    Where-Object { ($_.Name -eq "redpen" -or $_.Name -like "redpen-*") -and (Test-RedpenFolder $_.FullName) } |
    ForEach-Object { $_.FullName })
}

# keys.json's "global" section: Sync binds each free key to its launcher and drops
# Redpen's other bindings; Remove drops all of Redpen's. Never touches a key someone
# else uses. Key names are compared exactly (PowerShell's own lookups ignore case).
function Get-Prop($obj, [string]$name) {
  if ($null -eq $obj -or $obj.PSObject.BaseObject -isnot [System.Management.Automation.PSCustomObject]) { return $null }
  $obj.PSObject.Properties | Where-Object { $_.Name -ceq $name } | Select-Object -First 1
}

function Invoke-KeyEdit([string]$action, [string[]]$pairs) {
  if ($NoKey) { return }
  if (-not (Test-Path -LiteralPath $KeysFile)) {
    if ($action -eq "sync") { Say "keys" "no $KeysFile; bind `"$($pairs[0])`": `"mod.open:$($pairs[1])`" yourself" }
    return
  }
  $data = Get-Content -LiteralPath $KeysFile -Raw -Encoding UTF8 | ConvertFrom-Json
  $want = [ordered]@{}
  for ($i = 0; $i -lt $pairs.Count; $i += 2) { $want[$pairs[$i]] = "mod.open:" + $pairs[$i + 1] }
  $global = (Get-Prop $data "global")
  if (-not $global) {
    $data | Add-Member -NotePropertyName "global" -NotePropertyValue ([pscustomobject]@{})
    $global = Get-Prop $data "global"
  }
  $g = $global.Value
  $isOurs = { param($v) ($v -is [string]) -and ($v -ceq "mod.open:redpen" -or $v.StartsWith("mod.open:redpen-")) }
  $notes = New-Object System.Collections.Generic.List[string]
  $changed = $false
  foreach ($p in @($g.PSObject.Properties)) {
    $wanted = if ($want.Contains($p.Name)) { $want[$p.Name] } else { $null }
    if ((& $isOurs $p.Value) -and $wanted -cne $p.Value) {
      $g.PSObject.Properties.Remove($p.Name); $changed = $true; $notes.Add("keys   removed $($p.Name)")
    }
  }
  foreach ($k in $want.Keys) {
    $value = $want[$k]
    $current = $null
    foreach ($section in $data.PSObject.Properties) {
      $hit = Get-Prop $section.Value $k
      if ($hit) { $current = $hit.Value; break }
    }
    if ($current -ceq $value) {
      $notes.Add("keys   $k opens $($value.Substring(9))")
    } elseif ($null -ne $current) {
      $notes.Add("keys   $k is taken ($current); choose another, or use the palette")
    } else {
      $g | Add-Member -NotePropertyName $k -NotePropertyValue $value; $changed = $true
      $notes.Add("keys   $k opens $($value.Substring(9))")
    }
  }
  if ($changed) {
    Copy-Item -LiteralPath $KeysFile -Destination ("$KeysFile.bak-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
    $tmp = "$KeysFile.tmp.redpen"
    [IO.File]::WriteAllText($tmp, ($data | ConvertTo-Json -Depth 20) + "`n", $Utf8)
    Move-Item -LiteralPath $tmp -Destination $KeysFile -Force
    $notes.Add("keys   keys.json backed up first")
  }
  $notes | ForEach-Object { Write-Host $_ }
}

if ($Uninstall) {
  foreach ($d in Get-RedpenMod) { Remove-Item -LiteralPath $d -Recurse -Force; Say "remove" $d }
  if ((Test-Path -LiteralPath $PiExt) -and ((Get-Content -LiteralPath $PiExt -Raw) -match "redpen")) {
    Remove-Item -LiteralPath $PiExt -Force; Say "remove" $PiExt
  }
  Invoke-KeyEdit "remove" @()
  return
}

$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("redpen-" + [guid]::NewGuid().ToString("n"))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  if ($env:REDPEN_SRC) {
    # Development: a local checkout, built here.
    $Src = $env:REDPEN_SRC
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { Fail "cargo not found (https://rustup.rs); needed to build $Src" }
    Say "build" "$Src (cargo build --release)"
    Push-Location $Src
    try { cargo build --release --quiet; if ($LASTEXITCODE) { Fail "cargo build failed" } } finally { Pop-Location }
    $Bin = J $Src "target/release/$Exe"
  } else {
    if (-not $OnWindows) { Fail "install.ps1 installs the Windows build; use install.sh here, or set REDPEN_SRC" }
    # Windows on ARM runs the x64 build.
    $Target = "x86_64-pc-windows-msvc"
    $Url = if ($Ref) { "https://github.com/$Repo/releases/download/$Ref/redpen-$Target.zip" }
           else { "https://github.com/$Repo/releases/latest/download/redpen-$Target.zip" }
    Say "fetch" $Url
    $zip = Join-Path $Tmp "redpen.zip"
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $zip
    $sum = $null
    try { $sum = (Invoke-WebRequest -UseBasicParsing -Uri "$Url.sha256").Content }
    catch { Write-Verbose "no checksum file: $_" }  # older releases have none
    if ($sum) {
      if ($sum -is [byte[]]) { $sum = $Utf8.GetString($sum) }
      $want = ($sum.Trim() -split "\s+")[0]
      $got = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
      if ($want -ne $got) { Fail "checksum mismatch for $Url" }
    }
    $Src = Join-Path $Tmp "bundle"
    Expand-Archive -LiteralPath $zip -DestinationPath $Src
    $Bin = J $Src "bin/$Exe"
  }
  if (-not (Test-Path -LiteralPath $Bin)) { Fail "no redpen binary at $Bin" }

  $Sources = @(Get-ChildItem -LiteralPath (Join-Path $Src "mods") -Directory | Where-Object { $_.Name -eq "redpen" -or $_.Name -like "redpen-*" })
  foreach ($s in $Sources) {
    $dest = J $HomeDir "mods/$($s.Name)"
    if (-not (Test-RedpenFolder $dest)) { Fail "$dest exists and isn't Redpen; move it aside first." }
  }

  New-Item -ItemType Directory -Force -Path (Join-Path $HomeDir "mods") | Out-Null
  # Stage outside mods\: Herdr docks any new folder it sees there into the layout.
  $Stage = Join-Path $HomeDir ".redpen-install"
  if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force }
  New-Item -ItemType Directory -Path $Stage | Out-Null
  foreach ($s in $Sources) {
    $dest = J $HomeDir "mods/$($s.Name)"
    $new = Join-Path $Stage $s.Name
    Copy-Item -LiteralPath $s.FullName -Destination $new -Recurse
    # Links between the mods (launch.js, ui.js) as real files: a checkout without
    # symlinks has them as one-line text files naming the target.
    foreach ($f in Get-ChildItem -LiteralPath $s.FullName -File) {
      $item = Get-Item -LiteralPath $f.FullName
      $target = $null
      if ($item.PSObject.Properties["LinkType"] -and $item.LinkType -eq "SymbolicLink") { $target = @($item.Target)[0] }
      elseif ($f.Length -lt 200) {
        $text = (Get-Content -LiteralPath $f.FullName -Raw)
        if ($text -and $text.Trim() -match '^\.\./[\w./-]+$') { $target = $text.Trim() }
      }
      if ($target) {
        $real = Join-Path $s.FullName $target
        if (Test-Path -LiteralPath $real -PathType Leaf) {
          $copy = Join-Path $new $f.Name
          Remove-Item -LiteralPath $copy -Force
          Copy-Item -LiteralPath $real -Destination $copy
        }
      }
    }
    Get-ChildItem -LiteralPath $new -File | Where-Object { $_.Name -eq "jsconfig.json" -or $_.Name -like "*.d.ts" } | Remove-Item -Force
    if ($s.Name -eq "redpen") {
      $binDir = Join-Path $new "bin"
      New-Item -ItemType Directory -Force -Path $binDir | Out-Null
      Copy-Item -LiteralPath $Bin -Destination (Join-Path $binDir $Exe) -Force
      # The app runs the binary without a PATH: record where hc and herdr-app are.
      $hc = Get-Command hc -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
      $app = Get-Command herdr-app -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
      $config = [ordered]@{
        hc = if ($hc) { $hc.Source } else { $null }
        herdr_app = if ($app) { $app.Source } else { $null }
      }
      [IO.File]::WriteAllText((Join-Path $new "config.json"), ($config | ConvertTo-Json) + "`n", $Utf8)
    }
    if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force }
    Move-Item -LiteralPath $new -Destination $dest
    Say "copy" $dest
  }
  Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue
  # Mods an earlier version had and this one doesn't.
  foreach ($d in Get-RedpenMod) {
    $name = Split-Path $d -Leaf
    if (-not ($Sources | Where-Object { $_.Name -eq $name })) {
      Remove-Item -LiteralPath $d -Recurse -Force; Say "remove" "$d (no longer part of Redpen)"
    }
  }
  $engine = J $HomeDir "mods/redpen/bin/$Exe"
  Say "engine" ((& $engine --version) -join " ")

  Invoke-KeyEdit "sync" @($Key, "redpen-messages", $FilesKey, "redpen-files", $QuickKey, "redpen-quick")

  # Pi: when it is on this machine (or asked for with -Pi), Redpen's extension
  # records which session file each Pi process writes, so replies are exact.
  $installPi = if ($NoPi) { $false } elseif ($Pi) { $true } else {
    [bool](Get-Command pi -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath $PiDir)
  }
  if ($installPi) {
    $fresh = -not (Test-Path -LiteralPath $PiExt)
    New-Item -ItemType Directory -Force -Path (Split-Path $PiExt) | Out-Null
    Copy-Item -LiteralPath (J $Src "pi/redpen-pi.ts") -Destination $PiExt -Force
    if ($fresh) { Say "pi" "${PiExt}: tells Redpen which session each Pi writes (run /reload in running Pi sessions; -NoPi skips it)" }
    else { Say "pi" "$PiExt updated" }
  }

  $herdrApp = Get-Command herdr-app -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($herdrApp) {
    foreach ($d in Get-RedpenMod) { & $herdrApp.Source check $d }
  } else {
    Say "note" "herdr-app not on PATH; run: herdr-app check $(J $HomeDir 'mods/redpen')"
  }
  Write-Host "Done. ${Key}: annotate an agent's replies - ${FilesKey}: annotate files - ${QuickKey}: quick annotation - or `"Redpen`" in the command palette."
} finally {
  Remove-Item -LiteralPath $Tmp -Recurse -Force -ErrorAction SilentlyContinue
}
