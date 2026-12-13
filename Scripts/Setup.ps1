<#
.SYNOPSIS
    One-time (and repeatable) setup of the RefactorIQ development environment.
.DESCRIPTION
    - checks the required tools,
    - creates a dedicated PostgreSQL cluster in %LOCALAPPDATA%\RefactorIQ\pgdata on port 5433
      (localhost only, scram-sha-256); the cluster in C:\pgdata\18 / port 5432 is never touched,
    - creates three least-privilege roles and two databases,
    - generates random passwords and the JWT key and stores them ONLY in .NET User Secrets,
    - restores NuGet and npm packages and applies the database migrations.
    The script is idempotent: running it again keeps existing data and secrets.
    No administrator rights are required.
#>
[CmdletBinding()]
param(
    # Print the demo accounts (user names and passwords) stored in User Secrets and exit.
    [switch]$ShowDemoAccounts,
    # Skip package restore (useful offline when packages are already restored).
    [switch]$SkipRestore,
    # Skip applying the EF Core migrations (Start.ps1 applies them as well).
    [switch]$SkipMigrations
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

if ($ShowDemoAccounts) {
    $secrets = Read-Secrets
    if (-not $secrets.ContainsKey('Seed:AdminPassword')) { throw 'No demo accounts yet. Run Scripts\Setup.ps1 first.' }
    Write-Host 'Demo accounts (stored in .NET User Secrets, never in the repository):'
    Write-Host ("  admin  /  {0}   (role: Admin)" -f $secrets['Seed:AdminPassword'])
    Write-Host ("  demo   /  {0}   (role: User)"  -f $secrets['Seed:DemoPassword'])
    return
}

# ---------------------------------------------------------------- 1. tools
Write-Step 'Checking tools'
$sdks = & dotnet --list-sdks
if (-not ($sdks | Where-Object { $_ -like '10.*' })) { throw '.NET 10 SDK not found. Install it with: winget install Microsoft.DotNet.SDK.10' }
$nodeVersion = (& node --version).TrimStart('v')
if ([version]$nodeVersion -lt [version]'22.12.0') { throw "Node.js 22.12 or newer is required (found $nodeVersion)." }
$pgBin = Get-PgBin
Assert-OwnCluster
Write-Ok ".NET SDK 10, Node $nodeVersion, PostgreSQL binaries at $pgBin"

# ---------------------------------------------------------------- 2. cluster
New-Item -ItemType Directory -Force -Path $script:AppDataRoot, $script:RunDir | Out-Null
$psql = Join-Path $pgBin 'psql.exe'

if (-not (Test-Path (Join-Path $script:PgDataDir 'PG_VERSION'))) {
    Write-Step "Creating PostgreSQL cluster in $($script:PgDataDir)"
    $adminPassword = New-RandomSecret
    $passwordFile = Join-Path $script:AppDataRoot 'initdb.pw'
    Write-TextFileNoBom $passwordFile $adminPassword
    try {
        Invoke-Native 'initdb' {
            & (Join-Path $pgBin 'initdb.exe') -D $script:PgDataDir -U postgres -A scram-sha-256 "--pwfile=$passwordFile" -E UTF8 --locale=C | Out-Null
        }
    }
    finally {
        Remove-Item -Force $passwordFile -ErrorAction SilentlyContinue
    }

    # The superuser password is needed only by this script. It is kept encrypted for the current
    # Windows user (DPAPI) outside the repository and is never given to the application.
    ConvertTo-SecureString $adminPassword -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Path $script:AdminSecret -Encoding ASCII

    Add-Content -Path (Join-Path $script:PgDataDir 'postgresql.conf') -Encoding ASCII -Value @(
        '',
        '# --- RefactorIQ ---',
        "port = $($script:PgPort)",
        "listen_addresses = 'localhost'",
        "password_encryption = 'scram-sha-256'"
    )
    Write-Ok 'Cluster created (localhost only, scram-sha-256).'
}
else {
    Write-Step 'PostgreSQL cluster already exists - keeping it'
}

if (-not (Test-Path $script:AdminSecret)) { throw "Missing $($script:AdminSecret). The cluster was not created by this script." }
Start-Cluster

# ---------------------------------------------------------------- 3. secrets
Write-Step 'Preparing secrets (.NET User Secrets)'
$secrets = Read-Secrets

function Get-OrCreateRolePassword([string]$ConnectionKey) {
    if ($secrets.ContainsKey($ConnectionKey)) {
        $existing = Get-PasswordFromConnectionString $secrets[$ConnectionKey]
        if ($existing) { return $existing }
    }
    return New-RandomSecret
}

$appPassword      = Get-OrCreateRolePassword 'ConnectionStrings:Default'
$migratorPassword = Get-OrCreateRolePassword 'ConnectionStrings:Migrator'
$testPassword     = Get-OrCreateRolePassword 'ConnectionStrings:Test'
$server = "Host=localhost;Port=$($script:PgPort)"

$secrets['ConnectionStrings:Default']  = "$server;Database=$($script:MainDatabase);Username=refactoriq_app;Password=$appPassword"
$secrets['ConnectionStrings:Migrator'] = "$server;Database=$($script:MainDatabase);Username=refactoriq_migrator;Password=$migratorPassword"
$secrets['ConnectionStrings:Test']     = "$server;Database=$($script:TestDatabase);Username=refactoriq_test;Password=$testPassword"
if (-not $secrets.ContainsKey('Jwt:SigningKey'))     { $secrets['Jwt:SigningKey']     = New-RandomSecret 64 }
if (-not $secrets.ContainsKey('Seed:AdminPassword')) { $secrets['Seed:AdminPassword'] = (New-RandomSecret 14) + '!7a' }
if (-not $secrets.ContainsKey('Seed:DemoPassword'))  { $secrets['Seed:DemoPassword']  = (New-RandomSecret 14) + '!7a' }
Save-Secrets $secrets
Write-Ok 'Connection strings, JWT key and demo passwords are stored outside the repository.'

# ---------------------------------------------------------------- 4. roles and databases
Write-Step 'Creating roles and databases'
$adminPlain = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR((Get-Content $script:AdminSecret | ConvertTo-SecureString)))

# Passwords travel through environment variables of this process only - never on a command line.
$env:PGPASSWORD = $adminPlain
$env:RIQ_APP_PW = $appPassword
$env:RIQ_MIGRATOR_PW = $migratorPassword
$env:RIQ_TEST_PW = $testPassword
try {
    $common = @('-h', 'localhost', '-p', $script:PgPort, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-X')
    Invoke-Native 'Role setup' { & $psql @common -d postgres -f (Join-Path $PSScriptRoot 'sql\01-roles-and-databases.sql') }
    Invoke-Native 'Main database privileges' { & $psql @common -d $script:MainDatabase -f (Join-Path $PSScriptRoot 'sql\02-main-database-privileges.sql') }
    Invoke-Native 'Test database privileges' { & $psql @common -d $script:TestDatabase -f (Join-Path $PSScriptRoot 'sql\03-test-database-privileges.sql') }
}
finally {
    Remove-Item Env:PGPASSWORD, Env:RIQ_APP_PW, Env:RIQ_MIGRATOR_PW, Env:RIQ_TEST_PW -ErrorAction SilentlyContinue
    $adminPlain = $null
}
Write-Ok 'Roles: refactoriq_migrator (schema owner), refactoriq_app (data only), refactoriq_test (test database only).'

# ---------------------------------------------------------------- 5. packages
if (-not $SkipRestore) {
    Write-Step 'Restoring .NET tools and packages'
    Push-Location $script:RepoRoot
    try {
        Invoke-Native 'dotnet tool restore' { & dotnet tool restore | Out-Null }
        Invoke-Native 'dotnet restore' { & dotnet restore RefactorIQ.sln --nologo -v q }
    }
    finally { Pop-Location }

    if (Test-Path (Join-Path $script:Presentation 'package-lock.json')) {
        Write-Step 'Restoring npm packages'
        Push-Location $script:Presentation
        try { Invoke-Native 'npm ci' { & npm.cmd ci --no-audit --no-fund } }
        finally { Pop-Location }
    }
}

# ---------------------------------------------------------------- 6. migrations
if (-not $SkipMigrations) {
    Write-Step 'Applying database migrations (as refactoriq_migrator)'
    Push-Location $script:RepoRoot
    try { Invoke-Native 'Database migration' { & dotnet run --project $script:WebApiProject --no-launch-profile -- --migrate } }
    finally { Pop-Location }
}

Write-Host ''
Write-Host 'Setup finished. Next: Scripts\Start.ps1' -ForegroundColor Green
Write-Host 'Demo accounts: Scripts\Setup.ps1 -ShowDemoAccounts'
