<#
.SYNOPSIS
    Regenerates the generated delivery documents from their real inputs.
.DESCRIPTION
    Produces, in this order:
      1. the diagram images (SVG + PNG) from Documentation\diagrams\*.mmd
      2. Documentation\13_TEST_REPORT.md from an evidence folder written by Scripts\Test.ps1
      3. Documentation\RefactorIQ_Sunum.pptx (the test numbers on the slides come from the same folder)

    Test numbers are never typed by hand: both generators read the evidence folder and refuse a run
    that did not pass completely.

    Needs Node.js (already required by the front end). The diagrams also need Google Chrome and the
    front end's npm packages (Playwright). The first run installs the tool packages into
    Scripts\DocTools\node_modules, which needs the network once; the application itself never uses them.
.EXAMPLE
    Scripts\GenerateDocs.ps1
.EXAMPLE
    Scripts\GenerateDocs.ps1 -Evidence 20261213-192110 -SkipDiagrams
#>
[CmdletBinding()]
param(
    # Evidence folder name under Evidence\. Default: the newest run in which every step passed.
    [string]$Evidence,
    [switch]$SkipDiagrams,
    [switch]$SkipTestReport,
    [switch]$SkipDeck,
    # Also exports every slide as a PNG into this folder (needs Microsoft PowerPoint), to check the deck by eye.
    [string]$PreviewFolder
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

$tools = Join-Path $PSScriptRoot 'DocTools'
$evidenceRoot = Join-Path $script:RepoRoot 'Evidence'

function Test-PassedCompletely([string]$Folder) {
    $summary = Join-Path $Folder 'summary.txt'
    if (-not (Test-Path $summary)) { return $false }
    return (Get-Content $summary -Raw).Trim().EndsWith('Overall: PASSED')
}

function Get-EvidenceName {
    if ($Evidence) {
        if (-not (Test-PassedCompletely (Join-Path $evidenceRoot $Evidence))) {
            throw "Evidence\$Evidence is not a run in which every step passed. Run Scripts\Test.ps1 without skipping steps."
        }
        return $Evidence
    }
    $runs = Get-ChildItem $evidenceRoot -Directory |
        Where-Object { $_.Name -match '^\d{8}-\d{6}$' -and (Test-PassedCompletely $_.FullName) } |
        Sort-Object Name
    if (-not $runs) { throw 'No evidence run in which every step passed. Run Scripts\Test.ps1 first.' }
    return ($runs | Select-Object -Last 1).Name
}

Push-Location $tools
try {
    if (-not (Test-Path (Join-Path $tools 'node_modules'))) {
        Write-Step 'Installing the documentation tools (first run only)'
        Invoke-Native 'npm ci' { npm ci --no-audit --no-fund }
    }

    if (-not $SkipDiagrams) {
        if (-not (Test-Path (Join-Path $script:Presentation 'node_modules\@playwright\test'))) {
            throw 'The diagrams are rendered with the front end''s Playwright. Run Scripts\Setup.ps1 first (it restores the npm packages).'
        }
        Write-Step 'Rendering the diagrams'
        Invoke-Native 'Diagram rendering' { node render-diagrams.mjs }
    }

    if (-not ($SkipTestReport -and $SkipDeck)) {
        $name = Get-EvidenceName
        Write-Ok "Evidence folder: Evidence\$name"

        if (-not $SkipTestReport) {
            Write-Step 'Writing the test report'
            Invoke-Native 'Test report' { node test-report.js $name }
        }

        if (-not $SkipDeck) {
            Write-Step 'Building the presentation'
            Invoke-Native 'Presentation' { node build-deck.js $name }
            if ($PreviewFolder) {
                Write-Step 'Exporting the slides as images'
                & (Join-Path $tools 'Export-DeckPreview.ps1') `
                    -Deck (Join-Path $script:RepoRoot 'Documentation\RefactorIQ_Sunum.pptx') -OutDir $PreviewFolder
            }
        }
    }
}
finally { Pop-Location }

Write-Host ''
Write-Host 'Done. Review the changes with: git status' -ForegroundColor Green
