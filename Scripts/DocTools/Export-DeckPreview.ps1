<#
.SYNOPSIS
    Opens the presentation in Microsoft PowerPoint and exports every slide as a PNG, to check the deck by eye.
.DESCRIPTION
    This is also the real "does the file open in PowerPoint" check. Only files named slide-NN.png are
    written into the output folder; nothing else in it is touched. PowerPoint is closed again only if
    it was not already running.
#>
param(
    [Parameter(Mandatory)][string]$Deck,
    [Parameter(Mandatory)][string]$OutDir
)

$ErrorActionPreference = 'Stop'
$deckPath = (Resolve-Path $Deck).Path
New-Item -ItemType Directory -Force $OutDir | Out-Null
$outPath = (Resolve-Path $OutDir).Path

$alreadyRunning = @(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count -gt 0
$app = New-Object -ComObject PowerPoint.Application
try {
    # read-only, untitled = false, no window
    $presentation = $app.Presentations.Open($deckPath, $true, $false, $false)
    Write-Host "    slides: $($presentation.Slides.Count)"
    foreach ($slide in $presentation.Slides) {
        $slide.Export((Join-Path $outPath ('slide-{0:d2}.png' -f $slide.SlideIndex)), 'PNG', 1600, 900)
    }
    $presentation.Close()
}
finally {
    if (-not $alreadyRunning) { $app.Quit() }
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
