<#
.SYNOPSIS
    Builds the solution, runs every check and stores the real results under Evidence\<timestamp>\.
.DESCRIPTION
    Steps (each writes its raw output to a text file in the evidence folder):
      1. dotnet build (warnings are errors)
      2. unit, integration (real PostgreSQL, database refactoriq_test) and architecture tests
      3. frontend lint (ESLint + EN/TR translation keys) and production build
      4. secret scan of every file tracked by git
      5. Playwright end-to-end tests in Chrome against the real application
         (own API instance on port 5081, connected to the TEST database - the demo data is never used)

    summary.txt lists every step with PASS, FAIL or NOT RUN and the real test counts.
    A step that did not run is never reported as passed. The exit code is 1 if anything failed.
#>
[CmdletBinding()]
param(
    [switch]$SkipBackend,
    [switch]$SkipFrontend,
    [switch]$SkipE2E,
    # Extra arguments for "npx playwright test", for example a single file: -E2EArguments 'e2e/auth.spec.ts'
    [string]$E2EArguments = ''
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

$evidence = Join-Path $script:RepoRoot ("Evidence\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $evidence | Out-Null
$results = New-Object 'System.Collections.Generic.List[object]'

function Add-Result([string]$Step, [string]$Status, [string]$Details) {
    $results.Add([pscustomobject]@{ Step = $Step; Status = $Status; Details = $Details })
    $color = switch ($Status) { 'PASS' { 'Green' } 'FAIL' { 'Red' } default { 'Yellow' } }
    Write-Host ("    {0,-8} {1}  {2}" -f $Status, $Step, $Details) -ForegroundColor $color
}

function Invoke-Logged([string]$CommandLine, [string]$LogName, [string]$WorkingDirectory) {
    # cmd.exe writes the complete output (stdout + stderr) to the evidence file; returns the exit code.
    $log = Join-Path $evidence $LogName
    Push-Location $WorkingDirectory
    try {
        & $env:ComSpec /d /c "$CommandLine > `"$log`" 2>&1"
        return $LASTEXITCODE
    }
    finally { Pop-Location }
}

function Invoke-SimpleStep([string]$Step, [string]$CommandLine, [string]$LogName, [string]$WorkingDirectory) {
    $exitCode = Invoke-Logged $CommandLine $LogName $WorkingDirectory
    if ($exitCode -eq 0) { Add-Result $Step 'PASS' "see $LogName" } else { Add-Result $Step 'FAIL' "exit code $exitCode, see $LogName" }
    return ($exitCode -eq 0)
}

function Invoke-TestCategory([string]$Category) {
    $trx = Join-Path $evidence "$Category.trx"
    $command = "dotnet test RefactorIQ.Tests --no-build --nologo --filter `"Category=$Category`" --logger `"trx;LogFileName=$Category.trx`" --results-directory `"$evidence`""
    $exitCode = Invoke-Logged $command "test-$($Category.ToLowerInvariant()).txt" $script:RepoRoot
    if (-not (Test-Path $trx)) { Add-Result "$Category tests" 'FAIL' "no result file (exit code $exitCode)"; return }

    # The numbers come from the test runner's own result file, not from this script.
    $counters = ([xml](Get-Content -Raw -Path $trx)).TestRun.ResultSummary.Counters
    $skipped = [int]$counters.total - [int]$counters.executed
    $details = "passed $($counters.passed), failed $($counters.failed), skipped $skipped, total $($counters.total)"
    $ok = $exitCode -eq 0 -and [int]$counters.failed -eq 0 -and [int]$counters.total -gt 0
    Add-Result "$Category tests" $(if ($ok) { 'PASS' } else { 'FAIL' }) $details
}

function Invoke-SecretScan {
    # 1. No value from the local secret store may appear in a tracked file.
    # 2. No tracked file may contain something that looks like a credential.
    $secrets = Read-Secrets
    $values = @()
    foreach ($key in $secrets.Keys) {
        $value = [string]$secrets[$key]
        if ($key -like 'ConnectionStrings:*') { $value = Get-ConnectionStringValue $value 'Password' }
        if ($value -and $value.Length -ge 8) { $values += $value }
    }
    $patterns = [ordered]@{
        'connection-string password' = '(?i)(?<![A-Za-z])(password|pwd)=[A-Za-z0-9]{8,}'
        'private key'                = '-----BEGIN [A-Z ]*PRIVATE KEY-----'
        'JSON web token'             = 'eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.'
    }
    $forbiddenNames = @('secrets.json', '.env', 'pgpass.conf', 'postgres-admin.secret')
    $binary = @('.png', '.jpg', '.ico', '.woff', '.woff2', '.ttf', '.pptx', '.pdf', '.zip')

    $findings = @()
    $files = @(& git -C $script:RepoRoot ls-files)
    if ($LASTEXITCODE -ne 0 -or $files.Count -eq 0) {
        # Nothing was scanned, so this step must not be reported as passed.
        Add-Result 'Secret scan' 'FAIL' "git ls-files failed or listed no files (exit code $LASTEXITCODE) - nothing was scanned"
        return
    }
    foreach ($file in $files) {
        $name = Split-Path -Leaf $file
        if ($forbiddenNames -contains $name) { $findings += "${file}: a secret file is tracked by git"; continue }
        if ($binary -contains [IO.Path]::GetExtension($file).ToLowerInvariant()) { continue }
        $path = Join-Path $script:RepoRoot $file
        if (-not (Test-Path -LiteralPath $path)) { continue }
        $text = [IO.File]::ReadAllText($path)
        foreach ($value in $values) {
            if ($text.Contains($value)) { $findings += "${file}: contains a value from the local secret store"; break }
        }
        foreach ($label in $patterns.Keys) {
            if ($text -cmatch $patterns[$label]) { $findings += "${file}: looks like a $label" }
        }
    }

    $report = @("Files scanned: $($files.Count)", "Secret values checked: $($values.Count) (values are never written to this report)", '')
    $report += $(if ($findings.Count -eq 0) { 'No findings.' } else { $findings })
    Write-TextFileNoBom (Join-Path $evidence 'secret-scan.txt') ($report -join [Environment]::NewLine)
    if ($findings.Count -eq 0) { Add-Result 'Secret scan' 'PASS' "$($files.Count) tracked files, no findings" }
    else { Add-Result 'Secret scan' 'FAIL' "$($findings.Count) finding(s), see secret-scan.txt" }
}

function Invoke-EndToEnd {
    $secrets = Assert-Secrets @('ConnectionStrings:Test')
    $testConnection = $secrets['ConnectionStrings:Test']
    $database = Get-ConnectionStringValue $testConnection 'Database'
    if (-not $database.EndsWith('_test', [StringComparison]::Ordinal)) { throw "Refusing to run end-to-end tests on database '$database'." }

    Stop-OwnProcess 'e2e-api' | Out-Null
    $port = ([Uri]$script:E2EApiUrl).Port
    if (Test-PortInUse $port) { throw "Port $port is used by another program." }

    # A fresh, empty test database with throw-away secrets that exist only for this run.
    Invoke-Psql $testConnection @('-f', (Join-Path $PSScriptRoot 'sql\20-reset-test-schema.sql'))
    $adminPassword = (New-RandomSecret 14) + '!7a'
    $environment = @{
        'ConnectionStrings__Default'  = $testConnection
        'ConnectionStrings__Migrator' = $testConnection
        'Jwt__SigningKey'             = New-RandomSecret 64
        'Seed__AdminPassword'         = $adminPassword
        'Seed__DemoPassword'          = (New-RandomSecret 14) + '!7a'
        'Urls'                        = $script:E2EApiUrl
        'ASPNETCORE_ENVIRONMENT'      = 'Production'
    }
    Invoke-ApiMigration 'Debug' $environment | Out-Null
    Publish-Spa -SkipBuild
    Start-Api 'e2e-api' 'Debug' $script:E2EApiUrl $environment

    $report = Join-Path $evidence 'e2e-report.json'
    $env:E2E_BASE_URL = $script:E2EApiUrl
    $env:E2E_ADMIN_PASSWORD = $adminPassword
    $env:E2E_REPORT_FILE = $report
    $env:E2E_OUTPUT_DIR = Join-Path $evidence 'e2e-artifacts'
    try { $exitCode = Invoke-Logged "npx playwright test $E2EArguments" 'e2e.txt' $script:Presentation }
    finally {
        Remove-Item Env:E2E_BASE_URL, Env:E2E_ADMIN_PASSWORD, Env:E2E_REPORT_FILE, Env:E2E_OUTPUT_DIR -ErrorAction SilentlyContinue
        Stop-OwnProcess 'e2e-api' | Out-Null
        Copy-Item -Path (Join-Path $script:RunDir 'e2e-api.log') -Destination (Join-Path $evidence 'e2e-api-log.txt') -ErrorAction SilentlyContinue
    }

    if (-not (Test-Path $report)) { Add-Result 'End-to-end tests' 'FAIL' "no report (exit code $exitCode), see e2e.txt"; return }
    $stats = (Get-Content -Raw -Path $report | ConvertFrom-Json).stats
    $total = [int]$stats.expected + [int]$stats.unexpected + [int]$stats.flaky + [int]$stats.skipped
    $details = "passed $($stats.expected), failed $($stats.unexpected), flaky $($stats.flaky), skipped $($stats.skipped), total $total"
    $ok = $exitCode -eq 0 -and [int]$stats.unexpected -eq 0 -and [int]$stats.expected -gt 0
    Add-Result 'End-to-end tests' $(if ($ok) { 'PASS' } else { 'FAIL' }) $details
}

# ---------------------------------------------------------------- run
Write-Step "Running checks - evidence folder: $evidence"
Assert-Tools
Start-Cluster

$built = $false
if ($SkipBackend) {
    'Build', 'Unit tests', 'Integration tests', 'Architecture tests' | ForEach-Object { Add-Result $_ 'NOT RUN' 'skipped by parameter' }
}
else {
    $built = Invoke-SimpleStep 'Build' 'dotnet build RefactorIQ.sln --nologo -v q' 'build.txt' $script:RepoRoot
    foreach ($category in 'Unit', 'Integration', 'Architecture') {
        if ($built) { Invoke-TestCategory $category } else { Add-Result "$category tests" 'NOT RUN' 'the build failed' }
    }
}

if ($SkipFrontend) {
    'Frontend lint', 'Frontend build' | ForEach-Object { Add-Result $_ 'NOT RUN' 'skipped by parameter' }
}
else {
    Invoke-SimpleStep 'Frontend lint' 'npm run lint' 'frontend-lint.txt' $script:Presentation | Out-Null
    Invoke-SimpleStep 'Frontend build' 'npm run build' 'frontend-build.txt' $script:Presentation | Out-Null
}

try { Invoke-SecretScan }
catch { Add-Result 'Secret scan' 'FAIL' $_.Exception.Message }

if ($SkipE2E) { Add-Result 'End-to-end tests' 'NOT RUN' 'skipped by parameter' }
elseif (-not $SkipBackend -and -not $built) { Add-Result 'End-to-end tests' 'NOT RUN' 'the build failed' }
else {
    try { Invoke-EndToEnd }
    catch { Add-Result 'End-to-end tests' 'FAIL' $_.Exception.Message }
}

# ---------------------------------------------------------------- summary
$failed = @($results | Where-Object { $_.Status -eq 'FAIL' })
$notRun = @($results | Where-Object { $_.Status -eq 'NOT RUN' })
$lines = @(
    "RefactorIQ - test run $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
    "Machine culture: $([Globalization.CultureInfo]::CurrentCulture.Name) | .NET SDK $(& dotnet --version) | Node $(& node --version)",
    ''
)
$lines += $results | ForEach-Object { '{0,-8} {1,-20} {2}' -f $_.Status, $_.Step, $_.Details }
$lines += ''
$lines += "Overall: $(if ($failed.Count -gt 0) { 'FAILED' } elseif ($notRun.Count -gt 0) { 'PASSED (some steps were NOT RUN)' } else { 'PASSED' })"
Write-TextFileNoBom (Join-Path $evidence 'summary.txt') ($lines -join [Environment]::NewLine)

Write-Host ''
Write-Host "Summary: $(Join-Path $evidence 'summary.txt')"
if ($failed.Count -gt 0) { Write-Host 'FAILED' -ForegroundColor Red; exit 1 }
Write-Host $(if ($notRun.Count -gt 0) { 'PASSED (some steps were not run)' } else { 'PASSED' }) -ForegroundColor Green
exit 0
