<#
.SYNOPSIS
    Stops RefactorIQ.
.DESCRIPTION
    Stops only what the RefactorIQ scripts started:
      - the API and (in development mode) the Vite dev server, identified by the process id AND start time
        recorded by Scripts\Start.ps1 (a reused process id of an unrelated program is never touched),
      - the dedicated PostgreSQL cluster in %LOCALAPPDATA%\RefactorIQ\pgdata (port 5433).
    Any other PostgreSQL installation (for example C:\pgdata\18 on port 5432) and all other programs stay untouched.
#>
[CmdletBinding()]
param(
    # Leave the PostgreSQL cluster running (useful while developing or running tests).
    [switch]$KeepDatabase
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

Write-Step 'Stopping RefactorIQ processes'
$names = [ordered]@{ web = 'Vite dev server'; api = 'API'; 'e2e-api' = 'End-to-end test API' }
foreach ($name in $names.Keys) {
    if (Stop-OwnProcess $name) { Write-Ok "$($names[$name]) stopped." }
}
if (Test-PortInUse 5080) {
    Write-Host '    Port 5080 is still in use by a program that was not started by Scripts\Start.ps1 - it was left alone.' -ForegroundColor Yellow
}

if (-not $KeepDatabase) {
    Write-Step 'Stopping the RefactorIQ PostgreSQL cluster'
    Stop-Cluster
}

Write-Host 'Done.' -ForegroundColor Green
