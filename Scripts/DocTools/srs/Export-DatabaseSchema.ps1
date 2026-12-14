<#
.SYNOPSIS
    Writes the real schema of the RefactorIQ database, read from the PostgreSQL catalogs, into a text file.
.DESCRIPTION
    Read-only: it runs Scripts\sql\30-schema-metadata.sql as the runtime role on the dedicated cluster
    (localhost, port 5433). No row of any application table is read except the migration history.
#>
param([string]$OutFile)

. (Join-Path $PSScriptRoot '..\..\RefactorIQ.Common.ps1')
if (-not $OutFile) { $OutFile = Join-Path $script:RepoRoot 'Documentation\SRS\Sources\database-schema.txt' }

Assert-OwnCluster
if (-not (Test-ClusterRunning)) { throw 'The RefactorIQ PostgreSQL cluster is not running. Start it with Scripts\Start.ps1.' }
$secrets = Read-Secrets
$connection = $secrets['ConnectionStrings:Default']
if ((Get-ConnectionStringValue $connection 'Database') -ne $script:MainDatabase) { throw 'Unexpected database in the configuration.' }

$env:PGCLIENTENCODING = 'UTF8'
try {
    $lines = Invoke-Psql $connection @('-f', (Join-Path $script:RepoRoot 'Scripts\sql\30-schema-metadata.sql'))
}
finally { Remove-Item Env:PGCLIENTENCODING -ErrorAction SilentlyContinue }
[IO.File]::WriteAllLines($OutFile, [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
Write-Host "written $OutFile ($($lines.Count) lines)"
