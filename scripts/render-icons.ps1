# H-Toolbelt — render the project's Motion glyph for CEP on Windows.
# Author: Dr. Huoston Rodrigues
# Website: https://huoston.art/
# Email: hello@huoston.art
# Version: 0.2.0
# Created: 2026-12-13
# Modified: 2026-12-13
# License: GPL-3.0-or-later
# SPDX-License-Identifier: GPL-3.0-or-later

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$svg = [xml](Get-Content -Raw -LiteralPath (Join-Path $root 'docs/assets/icons/tab-motion.svg'))
$path = $svg.svg.path
if ($path.d -notmatch '^M(\d+) (\d+)C(\d+) (\d+) (\d+) (\d+) (\d+) (\d+)$') {
    throw 'Expected the single cubic Motion glyph.'
}
$points = $Matches
$weight = [single]::Parse($path.'stroke-width', [Globalization.CultureInfo]::InvariantCulture)
$output = [IO.Directory]::CreateDirectory((Join-Path $root 'src/assets'))
foreach ($variant in 'light','dark') {
    $color = if ($variant -eq 'light') { [Drawing.Color]::White } else { [Drawing.Color]::Black }
    $bitmap = [Drawing.Bitmap]::new(16,16)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $pen = [Drawing.Pen]::new($color,$weight)
    try {
        $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
        $graphics.DrawBezier($pen,[single]$points[1],[single]$points[2],[single]$points[3],[single]$points[4],[single]$points[5],[single]$points[6],[single]$points[7],[single]$points[8])
        $bitmap.Save((Join-Path $output.FullName "$variant-icon.png"),[Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $pen.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}
