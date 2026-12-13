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
$script:E2EApiUrl     = 'http://localhost:5081'   # separate instance on the test database, used by Test.ps1 only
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
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL did not stop. See $($script:PgLogFile)." }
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

# ---------------------------------------------------------------- configuration

function Get-ConnectionStringValue([string]$ConnectionString, [string]$Key) {
    foreach ($part in $ConnectionString.Split(';')) {
        $pair = $part.Split('=', 2)
        if ($pair.Length -eq 2 -and $pair[0].Trim() -eq $Key) { return $pair[1] }
    }
    return $null
}

function Assert-Secrets([string[]]$Keys) {
    $secrets = Read-Secrets
    $missing = @($Keys | Where-Object { -not $secrets.ContainsKey($_) -or [string]::IsNullOrWhiteSpace($secrets[$_]) })
    if ($missing.Count -gt 0) { throw "Missing configuration ($($missing -join ', ')). Run Scripts\Setup.ps1 first." }
    return $secrets
}

function Assert-Tools {
    if (-not (& dotnet --list-sdks | Where-Object { $_ -like '10.*' })) { throw '.NET 10 SDK not found. Run Scripts\Setup.ps1 for instructions.' }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js not found.' }
    if (-not (Test-Path (Join-Path $script:Presentation 'node_modules'))) { throw 'npm packages are not restored. Run Scripts\Setup.ps1 first.' }
    Assert-OwnCluster
    if (-not (Test-Path (Join-Path $script:PgDataDir 'PG_VERSION'))) { throw 'The RefactorIQ PostgreSQL cluster does not exist. Run Scripts\Setup.ps1 first.' }
}

function Invoke-Psql([string]$ConnectionString, [string[]]$Arguments) {
    # Always our own cluster (localhost, port 5433). The password travels in an environment variable
    # of this process only - never on a command line.
    $psql = Join-Path (Get-PgBin) 'psql.exe'
    $env:PGPASSWORD = Get-ConnectionStringValue $ConnectionString 'Password'
    try {
        & $psql -h localhost -p $script:PgPort -U (Get-ConnectionStringValue $ConnectionString 'Username') `
            -d (Get-ConnectionStringValue $ConnectionString 'Database') -v ON_ERROR_STOP=1 -q -X @Arguments
        if ($LASTEXITCODE -ne 0) { throw "psql failed (exit code $LASTEXITCODE)." }
    }
    finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}

# ---------------------------------------------------------------- processes started by these scripts

function Test-PortInUse([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Get-ProcessRecordFile([string]$Name) { return Join-Path $script:RunDir "$Name.pid.json" }

function Save-ProcessRecord([string]$Name, [Diagnostics.Process]$Process) {
    $record = @{ Id = $Process.Id; StartTicks = $Process.StartTime.ToUniversalTime().Ticks } | ConvertTo-Json
    Write-TextFileNoBom (Get-ProcessRecordFile $Name) $record
}

function Get-OwnProcess([string]$Name) {
    # Returns the process these scripts started under this name, or $null.
    # A process id alone is not trusted: Windows reuses ids, so the start time must match as well.
    # StartTime is empty for a protected system process that reuses the id - and that is never our process.
    $file = Get-ProcessRecordFile $Name
    if (-not (Test-Path $file)) { return $null }
    $record = Get-Content -Raw -Path $file | ConvertFrom-Json
    $process = Get-Process -Id $record.Id -ErrorAction SilentlyContinue
    if ($process -and $process.StartTime -and -not $process.HasExited -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.StartTicks) { return $process }
    Remove-Item -Force $file
    return $null
}

function Stop-OwnProcess([string]$Name) {
    $process = Get-OwnProcess $Name
    if (-not $process) { return $false }
    # /T ends the process together with the children it started (cmd -> dotnet, cmd -> npm -> node).
    # Nothing outside that tree is touched.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & taskkill.exe /PID $process.Id /T /F 2>&1 | Out-Null }
    finally { $ErrorActionPreference = $previous }
    $process.WaitForExit(10000) | Out-Null
    Remove-Item -Force (Get-ProcessRecordFile $Name) -ErrorAction SilentlyContinue
    return $true
}

function Start-LoggedProcess([string]$Name, [string]$CommandLine, [string]$WorkingDirectory, [hashtable]$Environment = @{}) {
    # The program runs hidden under cmd.exe, which writes its output to a log file with real file handles;
    # it keeps running (and logging) after this script has ended. Returns the cmd.exe process.
    New-Item -ItemType Directory -Force -Path $script:RunDir | Out-Null
    $log = Join-Path $script:RunDir "$Name.log"
    $saved = @{}
    foreach ($key in $Environment.Keys) {
        $saved[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key, $Environment[$key])
    }
    try {
        $process = Start-Process -FilePath $env:ComSpec -ArgumentList "/d /c `"$CommandLine > `"$log`" 2>&1`"" `
            -WorkingDirectory $WorkingDirectory -WindowStyle Hidden -PassThru
    }
    finally {
        # The variables (they may hold secrets) are only inherited by the child; this process forgets them again.
        foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable($key, $saved[$key]) }
    }
    Save-ProcessRecord $Name $process
    return $process
}

function Wait-ForUrl([string]$Url, [Diagnostics.Process]$Process, [string]$Name, [int]$TimeoutSeconds = 90) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if ($Process.HasExited) { break }
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) { return }
        }
        catch { Start-Sleep -Milliseconds 400 }
    }
    $log = Join-Path $script:RunDir "$Name.log"
    $tail = if (Test-Path $log) { (Get-Content -Path $log -Tail 20) -join [Environment]::NewLine } else { '(no log)' }
    Stop-OwnProcess $Name | Out-Null
    throw "$Name did not answer at $Url. Last log lines:$([Environment]::NewLine)$tail"
}

function Get-ApiAssembly([string]$Configuration) {
    $dll = Join-Path $script:WebApiProject "bin\$Configuration\net10.0\RefactorIQ.WebApi.dll"
    if (-not (Test-Path $dll)) { throw "$dll not found. Build the solution first." }
    return $dll
}

function Start-Api([string]$Name, [string]$Configuration, [string]$Url, [hashtable]$Environment = @{}) {
    # The working directory is the project folder: that is where the API finds wwwroot (the built user interface).
    $dll = Get-ApiAssembly $Configuration
    $process = Start-LoggedProcess $Name "dotnet `"$dll`"" $script:WebApiProject $Environment
    Wait-ForUrl "$Url/health" $process $Name
}

function Invoke-ApiMigration([string]$Configuration, [hashtable]$Environment = @{}) {
    # "--migrate" applies the EF Core migrations with the schema-owner connection and exits.
    $dll = Get-ApiAssembly $Configuration
    $saved = @{}
    foreach ($key in $Environment.Keys) {
        $saved[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key, $Environment[$key])
    }
    Push-Location $script:WebApiProject
    try { Invoke-Native 'Database migration' { & dotnet $dll --migrate } }
    finally {
        Pop-Location
        foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable($key, $saved[$key]) }
    }
}

function Publish-Spa([switch]$SkipBuild) {
    # Builds the React application and copies it into the API's wwwroot, so one process serves everything.
    $dist = Join-Path $script:Presentation 'dist'
    if (-not $SkipBuild -or -not (Test-Path (Join-Path $dist 'index.html'))) {
        Push-Location $script:Presentation
        try { Invoke-Native 'Frontend build' { & npm.cmd run build --silent | Out-Null } }
        finally { Pop-Location }
    }
    # wwwroot is generated output (ignored by git): it is replaced as a whole.
    $webRoot = Join-Path $script:WebApiProject 'wwwroot'
    if (Test-Path $webRoot) { Remove-Item -Recurse -Force $webRoot }
    Copy-Item -Recurse -Path $dist -Destination $webRoot
}
