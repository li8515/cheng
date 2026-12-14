# Build the app from app.template.html.
#   .\build.ps1            -> index.html (single file, all assets base64-inlined)
#   .\build.ps1            -> also dist/  (multi file, assets loaded on demand)
#   .\build.ps1 -NoDist    -> only index.html
#   .\build.ps1 -DistOnly  -> only dist/
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File build.ps1
param(
  [switch]$NoDist,
  [switch]$DistOnly
)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$tplPath = Join-Path $root "app.template.html"
$outPath = Join-Path $root "index.html"
$vrDir = Join-Path $root "assets\vr"
$bgDir = Join-Path $root "assets\badges_w"

if (-not (Test-Path $tplPath)) { throw "app.template.html not found" }

$ids = @('zel','guju','dushu','xinlv','huazhong','suwan','liulaozhuang',
         'cheqiao','huanghuatang','lianshui','guantianpei','gongcheng')

$exts = @('.webp', '.jpg', '.jpeg', '.png')
$mimes = @{ '.webp' = 'image/webp'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png' }

# Collect the photo files per site once, reuse for both outputs.
$photoFiles = @{}
foreach ($id in $ids) {
  $files = @(Get-ChildItem $vrDir -File | Where-Object {
      ($_.Name -like ($id + '-*')) -and ($exts -contains $_.Extension.ToLower())
    } | Sort-Object Name)
  if ($files.Count -eq 0) { throw "no photos for $id" }
  $photoFiles[$id] = $files
}

function Join-JsonArray([string[]]$items) {
  return '[' + ($items -join ',') + ']'
}

$introPath = Join-Path $root "assets\intro.mp4"
$posterPath = Join-Path $root "assets\intro_poster.webp"
if (-not (Test-Path $introPath)) { throw "assets\intro.mp4 not found" }
if (-not (Test-Path $posterPath)) { throw "assets\intro_poster.webp not found" }

$kaiPath  = Join-Path $root "assets\fonts\kai-subset.woff2"
$songPath = Join-Path $root "assets\fonts\song-subset.woff2"
if (-not (Test-Path $kaiPath))  { throw "assets\fonts\kai-subset.woff2 not found" }
if (-not (Test-Path $songPath)) { throw "assets\fonts\song-subset.woff2 not found" }

$tpl = [IO.File]::ReadAllText($tplPath, [Text.Encoding]::UTF8)
foreach ($ph in @('__PHOTOS__','__BADGES__','__INTRO_VIDEO__','__INTRO_POSTER__','__FONT_KAI__','__FONT_SONG__')) {
  if ($tpl.IndexOf($ph) -lt 0) { throw "placeholder $ph missing" }
}
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---------------------------------------------------------------
# 1) Single file: everything inlined as base64 data URLs
# ---------------------------------------------------------------
if (-not $DistOnly) {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append("{")
  $firstId = $true
  foreach ($id in $ids) {
    if (-not $firstId) { [void]$sb.Append(",") }
    $firstId = $false
    $items = @()
    foreach ($f in $photoFiles[$id]) {
      $mime = $mimes[$f.Extension.ToLower()]
      $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName))
      $items += '"' + 'data:' + $mime + ';base64,' + $b64 + '"'
    }
    [void]$sb.Append('"' + $id + '":' + (Join-JsonArray $items))
  }
  [void]$sb.Append("}")
  $photos = $sb.ToString()

  $sb2 = New-Object System.Text.StringBuilder
  [void]$sb2.Append("{")
  $firstId = $true
  foreach ($id in $ids) {
    $f = Join-Path $bgDir ($id + ".webp")
    if (-not (Test-Path $f)) { throw "no badge for $id" }
    if (-not $firstId) { [void]$sb2.Append(",") }
    $firstId = $false
    $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f))
    [void]$sb2.Append('"' + $id + '":"data:image/webp;base64,' + $b64 + '"')
  }
  [void]$sb2.Append("}")
  $badges = $sb2.ToString()

  $introB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($introPath))
  $posterB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($posterPath))

  $out = $tpl.Replace("__PHOTOS__", $photos).Replace("__BADGES__", $badges)
  $out = $out.Replace("__INTRO_VIDEO__", "data:video/mp4;base64," + $introB64)
  $out = $out.Replace("__INTRO_POSTER__", "data:image/webp;base64," + $posterB64)
  $out = $out.Replace("__FONT_KAI__",  "data:font/woff2;base64," + [Convert]::ToBase64String([IO.File]::ReadAllBytes($kaiPath)))
  $out = $out.Replace("__FONT_SONG__", "data:font/woff2;base64," + [Convert]::ToBase64String([IO.File]::ReadAllBytes($songPath)))
  [IO.File]::WriteAllText($outPath, $out, $utf8)
  Write-Output ("index.html written: " + [int]((Get-Item $outPath).Length / 1024) + " KB")
}

# ---------------------------------------------------------------
# 2) dist/: assets stay as separate files, loaded on demand
# ---------------------------------------------------------------
if (-not $NoDist) {
  $dist = Join-Path $root "dist"
  $distVr = Join-Path $dist "assets\vr"
  $distBg = Join-Path $dist "assets\badges_w"
  New-Item -ItemType Directory -Force -Path $distVr | Out-Null
  New-Item -ItemType Directory -Force -Path $distBg | Out-Null

  $sbR = New-Object System.Text.StringBuilder
  [void]$sbR.Append("{")
  $firstId = $true
  foreach ($id in $ids) {
    if (-not $firstId) { [void]$sbR.Append(",") }
    $firstId = $false
    $items = @()
    foreach ($f in $photoFiles[$id]) {
      Copy-Item $f.FullName (Join-Path $distVr $f.Name) -Force
      $items += '"assets/vr/' + $f.Name + '"'
    }
    [void]$sbR.Append('"' + $id + '":' + (Join-JsonArray $items))
  }
  [void]$sbR.Append("}")

  $sbB = New-Object System.Text.StringBuilder
  [void]$sbB.Append("{")
  $firstId = $true
  foreach ($id in $ids) {
    $f = Join-Path $bgDir ($id + ".webp")
    if (-not (Test-Path $f)) { throw "no badge for $id" }
    if (-not $firstId) { [void]$sbB.Append(",") }
    $firstId = $false
    Copy-Item $f (Join-Path $distBg ($id + ".webp")) -Force
    [void]$sbB.Append('"' + $id + '":"assets/badges_w/' + $id + '.webp"')
  }
  [void]$sbB.Append("}")

  Copy-Item $introPath (Join-Path $dist "assets\intro.mp4") -Force
  Copy-Item $posterPath (Join-Path $dist "assets\intro_poster.webp") -Force
  $distFonts = Join-Path $dist "assets\fonts"
  New-Item -ItemType Directory -Force -Path $distFonts | Out-Null
  Copy-Item $kaiPath  (Join-Path $distFonts "kai-subset.woff2") -Force
  Copy-Item $songPath (Join-Path $distFonts "song-subset.woff2") -Force
  Copy-Item (Join-Path $root "assets\fonts\LICENSE-OFL.txt") (Join-Path $distFonts "LICENSE-OFL.txt") -Force

  $outR = $tpl.Replace("__PHOTOS__", $sbR.ToString()).Replace("__BADGES__", $sbB.ToString())
  $outR = $outR.Replace("__INTRO_VIDEO__", "assets/intro.mp4")
  $outR = $outR.Replace("__INTRO_POSTER__", "assets/intro_poster.webp")
  $outR = $outR.Replace("__FONT_KAI__",  "assets/fonts/kai-subset.woff2")
  $outR = $outR.Replace("__FONT_SONG__", "assets/fonts/song-subset.woff2")
  [IO.File]::WriteAllText((Join-Path $dist "index.html"), $outR, $utf8)

  $htmlKb = [int]((Get-Item (Join-Path $dist "index.html")).Length / 1024)
  $assetMb = [math]::Round(((Get-ChildItem (Join-Path $dist "assets") -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
  Write-Output ("dist/ written: index.html " + $htmlKb + " KB, assets " + $assetMb + " MB (loaded on demand)")
}

Write-Output ("sites: " + $ids.Count + ", photos: " + (($photoFiles.Values | ForEach-Object { $_.Count } | Measure-Object -Sum).Sum) + ", badges: " + $ids.Count)
