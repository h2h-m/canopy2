Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot "..\icons" | Resolve-Path
function Save-CanopyPng {
  param([int]$Size, [string]$Path)
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(232, 245, 233))
  $leaf = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(165, 214, 167))
  $leaf2 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(129, 199, 132))
  $brown = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(141, 110, 99))
  $pw = [Math]::Max(2, [int]($Size / 40))
  $rootPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(102, 187, 106), $pw)
  $w = [int]($Size * 0.52)
  $cx = $Size / 2.0
  $g.FillEllipse($leaf, [int]($cx - $w / 2), [int]($Size * 0.14), $w, [int]($Size * 0.36))
  $g.FillEllipse($leaf2, [int]($cx - $w * 0.42), [int]($Size * 0.28), [int]($w * 0.55), [int]($Size * 0.28))
  $g.FillEllipse($leaf2, [int]($cx - $w * 0.13), [int]($Size * 0.28), [int]($w * 0.55), [int]($Size * 0.28))
  $tw = [Math]::Max(8, [int]($Size * 0.1))
  $g.FillRectangle($brown, [int]($cx - $tw / 2), [int]($Size * 0.46), $tw, [int]($Size * 0.34))
  $g.DrawArc($rootPen, [int]($cx - $Size * 0.22), [int]($Size * 0.76), [int]($Size * 0.2), [int]($Size * 0.12), 20, 140)
  $g.DrawArc($rootPen, [int]($cx + $Size * 0.02), [int]($Size * 0.76), [int]($Size * 0.2), [int]($Size * 0.12), 20, 140)
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}
Save-CanopyPng -Size 192 -Path (Join-Path $dir "icon-192.png")
Save-CanopyPng -Size 512 -Path (Join-Path $dir "icon-512.png")
Write-Output "Wrote icon-192.png and icon-512.png"
