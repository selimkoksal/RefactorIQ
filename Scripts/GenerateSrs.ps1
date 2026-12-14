# Regenerates the Software Requirements Specification in Documentation\SRS from its sources:
#
#   1. renders the Mermaid diagrams of Documentation\SRS\Diagrams (skipped with -SkipDiagrams),
#   2. builds RefactorIQ_SRS.md and RefactorIQ_SRS.docx and checks every requirement, use case, test and
#      source reference (Scripts\DocTools\srs\build-srs.js; a broken reference stops the script),
#   3. lets Microsoft Word update the table of contents and export RefactorIQ_SRS.pdf
#      (Scripts\DocTools\srs\Export-SrsPdf.ps1; skipped with -SkipPdf, which still updates the document).
#
# The screenshots (RefactorIQ.Presentation\e2e\screenshots\srs.shots.ts) and the database catalogue
# (Scripts\DocTools\srs\Export-DatabaseSchema.ps1) need the running application and are not repeated here.
[CmdletBinding()]
param(
    [switch]$SkipDiagrams,
    [switch]$SkipPdf
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$tools = Join-Path $root 'Scripts\DocTools'

if (-not (Test-Path (Join-Path $tools 'node_modules'))) {
    Push-Location $tools
    try { npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed in Scripts\DocTools.' } } finally { Pop-Location }
}

if (-not $SkipDiagrams) {
    node (Join-Path $tools 'srs\usecase-diagram.js')
    if ($LASTEXITCODE -ne 0) { throw 'The use case diagram could not be generated.' }
    node (Join-Path $tools 'render-diagrams.mjs') 2 'Documentation/SRS/Diagrams'
    if ($LASTEXITCODE -ne 0) { throw 'The diagrams could not be rendered.' }
}

node (Join-Path $tools 'srs\build-srs.js')
if ($LASTEXITCODE -ne 0) { throw 'The document was not built: see the messages above.' }

$export = Join-Path $tools 'srs\Export-SrsPdf.ps1'
if ($SkipPdf) { & $export -SkipPdf } else { & $export }
exit $LASTEXITCODE
