<#
.SYNOPSIS
    Removes the analyses of the demo accounts so that a demonstration starts from a clean state.
.DESCRIPTION
    Targets ONLY rows that belong to accounts marked as demo accounts ("Users"."IsDemoAccount" = true,
    i.e. "admin" and "demo"). Ordinary users and their data are never touched, accounts are not deleted,
    no table is truncated and the schema is not changed.

    Safety:
      - works only on the database "refactoriq" of the dedicated cluster (port 5433); the name is checked
        here and again inside the SQL transaction,
      - shows what would be removed and asks for confirmation (type RESET),
      - one transaction: either everything is removed or nothing.
#>
[CmdletBinding()]
param(
    # Also remove the audit-log entries written by the demo accounts.
    [switch]$IncludeAuditLogs,
    # Do not ask for confirmation (for scripted use).
    [switch]$Force
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

$secrets = Assert-Secrets @('ConnectionStrings:Default')
$connection = $secrets['ConnectionStrings:Default']
$database = Get-ConnectionStringValue $connection 'Database'
$port = Get-ConnectionStringValue $connection 'Port'

if ($database -ne $script:MainDatabase) { throw "Refusing to continue: the configured database is '$database', expected '$($script:MainDatabase)'." }
if ($port -ne "$($script:PgPort)") { throw "Refusing to continue: the configured port is '$port', expected $($script:PgPort)." }
Assert-OwnCluster
if (-not (Test-ClusterRunning)) { throw 'The RefactorIQ PostgreSQL cluster is not running. Start it with Scripts\Start.ps1.' }

Write-Step "Demo data in database '$database'"
$summary = @('-t', '-A', '-f', (Join-Path $PSScriptRoot 'sql\11-demo-data-summary.sql'))
Invoke-Psql $connection $summary | ForEach-Object { Write-Host "    $_" }

$scope = if ($IncludeAuditLogs) { 'the analyses AND the audit-log entries' } else { 'the analyses' }
Write-Host ''
Write-Host "This permanently deletes $scope of the demo accounts. It cannot be undone." -ForegroundColor Yellow
if (-not $Force) {
    $answer = Read-Host 'Type RESET to continue'
    if ($answer -cne 'RESET') { Write-Host 'Cancelled. Nothing was changed.'; return }
}

Write-Step 'Removing demo data'
$includeAudit = if ($IncludeAuditLogs) { '1' } else { '0' }
Invoke-Psql $connection @('-v', "include_audit=$includeAudit", '-f', (Join-Path $PSScriptRoot 'sql\10-reset-demo-data.sql'))
Write-Ok 'Demo data removed.'

Invoke-Psql $connection $summary | ForEach-Object { Write-Host "    $_" }
