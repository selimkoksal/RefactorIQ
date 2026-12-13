# Shared settings and helpers for the RefactorIQ scripts. Dot-source this file; do not run it directly.
# All scripts are written for Windows PowerShell 5.1 and need no administrator rights.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$script:RepoRoot      = Split-Path -Parent $PSScriptRoot
$script:AppDataRoot   = Join-Path $env:LOCALAPPDATA 'RefactorIQ'
$script:PgDataDir     = Join-Path $script:AppDataRoot 'pgdata'
$script:PgLogFile     = Join-Path $script:AppDataRoot 'postgres.log'
$script:AdminSecret   = Join-Path $script:AppDataRoot 'postgres-admin.secret'
$script:RunDir        = Join-Path $script:AppDataRoot 'run'
$script:PgPort        = 5433
$script:ApiUrl        = 'http://localhost:5080'
$script:MainDatabase  = 'refactoriq'
$script:TestDatabase  = 'refactoriq_test'
$script:WebApiProject = Join-Path $script:RepoRoot 'RefactorIQ.WebApi'
$script:Presentation  = Join-Path $script:RepoRoot 'RefactorIQ.Presentation'
$script:UserSecretsId = 'refactoriq-webapi-7d1c2f0e'
$script:SecretsFile   = Join-Path $env:APPDATA "Microsoft\UserSecrets\$($script:UserSecretsId)\secrets.json"

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message)   { Write-Host "    $Message" -ForegroundColor Green }

function Get-PgBin {
    # The PostgreSQL binaries are reused; only the data directory is our own.
    $candidates = @($env:REFACTORIQ_PG_BIN, 'C:\Program Files\PostgreSQL\18\bin') | Where-Object { $_ }
    foreach ($candidate in $candidates) {
        if (Test-Path (Join-Path $candidate 'pg_ctl.exe')) { return $candidate }
    }
    throw "PostgreSQL 18 binaries not found. Install PostgreSQL 18 or set REFACTORIQ_PG_BIN to its 'bin' folder."
}

function Assert-OwnCluster {
    # Safety net: these scripts must never touch another PostgreSQL installation.
    $full = [IO.Path]::GetFullPath($script:PgDataDir)
    $root = [IO.Path]::GetFullPath($script:AppDataRoot)
    if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to continue: data directory '$full' is outside '$root'."
    }
    if ($full -like 'C:\pgdata*') { throw "Refusing to continue: '$full' belongs to another PostgreSQL cluster." }
    if ($script:PgPort -eq 5432)  { throw 'Refusing to continue: port 5432 belongs to another PostgreSQL cluster.' }
}

function Test-ClusterRunning {
    $pgCtl = Join-Path (Get-PgBin) 'pg_ctl.exe'
    # Windows PowerShell 5.1 turns redirected stderr of a native program into an error; relax that here.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & $pgCtl status -D $script:PgDataDir 2>&1 | Out-Null }
    finally { $ErrorActionPreference = $previous }
    return ($LASTEXITCODE -eq 0)
}

function Start-Cluster {
    Assert-OwnCluster
    if (Test-ClusterRunning) { Write-Ok "PostgreSQL cluster already running on port $($script:PgPort)."; return }
    $pgCtl = Join-Path (Get-PgBin) 'pg_ctl.exe'
    # Started without inherited console handles: the server keeps running after this script ends,
    # and a pipe inherited by it would make the caller wait forever.
    $arguments = "start -D `"$($script:PgDataDir)`" -l `"$($script:PgLogFile)`" -w -t 60 -s"
    $process = Start-Process -FilePath $pgCtl -ArgumentList $arguments -WindowStyle Hidden -PassThru
    $process.WaitForExit()
    if ($process.ExitCode -ne 0 -or -not (Test-ClusterRunning)) { throw "PostgreSQL did not start. See $($script:PgLogFile)." }
    Write-Ok "PostgreSQL cluster started on port $($script:PgPort)."
}

function Stop-Cluster {
    Assert-OwnCluster
    if (-not (Test-Path (Join-Path $script:PgDataDir 'PG_VERSION'))) { return }
    if (-not (Test-ClusterRunning)) { Write-Ok 'PostgreSQL cluster is not running.'; return }
    $pgCtl = Join-Path (Get-PgBin) 'pg_ctl.exe'
    & $pgCtl stop -D $script:PgDataDir -m fast -w -s
    Write-Ok 'PostgreSQL cluster stopped.'
}

function New-RandomSecret([int]$Length = 40) {
    # Letters and digits only, so the value needs no escaping in connection strings or SQL.
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $bytes = New-Object byte[] $Length
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return -join ($bytes | ForEach-Object { $alphabet[$_ % $alphabet.Length] })
}

function Write-TextFileNoBom([string]$Path, [string]$Content) {
    [IO.File]::WriteAllText($Path, $Content, (New-Object Text.UTF8Encoding($false)))
}

function Read-Secrets {
    # .NET User Secrets: a JSON file in the user profile, outside the repository.
    $secrets = @{}
    if (Test-Path $script:SecretsFile) {
        $json = Get-Content -Raw -Path $script:SecretsFile | ConvertFrom-Json
        foreach ($property in $json.PSObject.Properties) { $secrets[$property.Name] = $property.Value }
    }
    return $secrets
}

function Save-Secrets([hashtable]$Secrets) {
    $directory = Split-Path -Parent $script:SecretsFile
    if (-not (Test-Path $directory)) { New-Item -ItemType Directory -Force -Path $directory | Out-Null }
    $ordered = [ordered]@{}
    foreach ($key in ($Secrets.Keys | Sort-Object)) { $ordered[$key] = $Secrets[$key] }
    Write-TextFileNoBom $script:SecretsFile ($ordered | ConvertTo-Json)
}

function Get-PasswordFromConnectionString([string]$ConnectionString) {
    foreach ($part in $ConnectionString.Split(';')) {
        $pair = $part.Split('=', 2)
        if ($pair.Length -eq 2 -and $pair[0].Trim() -eq 'Password') { return $pair[1] }
    }
    return $null
}

function Invoke-Native([string]$Description, [scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Description failed (exit code $LASTEXITCODE)." }
}
