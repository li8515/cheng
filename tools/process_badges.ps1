$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$src = "C:\Users\abc81\Desktop"
# find the badge folder without relying on console encoding: pick dir containing 12 png files
$dir = Get-ChildItem $src -Directory | Where-Object { (Get-ChildItem $_.FullName -Filter "*.png" -File).Count -eq 12 } | Select-Object -First 1
if (-not $dir) { throw "badge folder not found" }
$dst = Join-Path (Split-Path $PSScriptRoot -Parent) "assets\\badges"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$ids = @('zel','guju','dushu','xinlv','huazhong','suwan','liulaozhuang','cheqiao','huanghuatang','lianshui','guantianpei','gongcheng')
$files = Get-ChildItem $dir.FullName -Filter "*.png" -File | Sort-Object Name
if ($files.Count -ne 12) { throw "expected 12 badges, got $($files.Count)" }
$S = 256
for ($i = 0; $i -lt 12; $i++) {
  $img = [System.Drawing.Image]::FromFile($files[$i].FullName)
  $bmp = New-Object System.Drawing.Bitmap($S, $S, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  # draw source scaled to fit
  $g.DrawImage($img, 0, 0, $S, $S)
  $img.Dispose()
  # circular alpha mask, radius slightly inside the badge rim
  $cx = ($S - 1) / 2.0; $cy = $cx
  $r = $S * 0.455; $feather = $S * 0.012
  for ($y = 0; $y -lt $S; $y++) {
    for ($x = 0; $x -lt $S; $x++) {
      $dx = $x - $cx; $dy = $y - $cy
      $d = [Math]::Sqrt($dx * $dx + $dy * $dy)
      if ($d -le ($r - $feather)) { continue }
      $a = 0
      if ($d -lt $r) { $a = [int](255 * (($r - $d) / $feather)) }
      $c = $bmp.GetPixel($x, $y)
      $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, $c.R, $c.G, $c.B))
    }
  }
  $out = Join-Path $dst ($ids[$i] + ".png")
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output ($ids[$i] + " <- " + $files[$i].Name + " " + [int]((Get-Item $out).Length / 1024) + "KB")
}


