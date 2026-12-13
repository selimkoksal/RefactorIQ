<#
.SYNOPSIS
    Starts RefactorIQ with one command.
.DESCRIPTION
    Presentation mode (default): the React application is built and served by the Web API itself,
    so there is one process and one address: http://localhost:5080

      1. checks the tools and the configuration (secrets come from .NET User Secrets),
      2. starts the dedicated PostgreSQL cluster (port 5433) if it is not running,
      3. builds the Web API,
      4. applies pending database migrations (as the schema-owner role),
      5. builds the user interface and copies it into the API,
      6. starts the API in the background, waits until it is healthy and opens the browser.

    Development mode (-Dev): the API runs in the Development environment and the Vite dev server
    (hot reload) runs on http://localhost:5173.

    Only processes started by this script are recorded; Scripts\Stop.ps1 stops exactly those.
#>
[CmdletBinding()]
param(
    # Development mode: API + Vite dev server with hot reload.
    [switch]$Dev,
    # Do not open the browser.
    [switch]$NoBrowser,
    # Reuse the existing frontend build (faster restart when the user interface did not change).
    [switch]$SkipFrontendBuild,
    # Keep showing the API log after start-up (Ctrl+C stops showing it; the application keeps running).
    [switch]$Follow
)

. (Join-Path $PSScriptRoot 'RefactorIQ.Common.ps1')

$configuration = if ($Dev) { 'Debug' } else { 'Release' }
$address = if ($Dev) { 'http://localhost:5173' } else { $script:ApiUrl }
$apiLog = Join-Path $script:RunDir 'api.log'

function Show-Summary {
    Write-Host ''
    Write-Host 'RefactorIQ is running.' -ForegroundColor Green
    Write-Host "  Application : $address"
    Write-Host "  API docs    : $($script:ApiUrl)/swagger"
    Write-Host "  Health      : $($script:ApiUrl)/health"
    Write-Host "  API log     : $apiLog"
    Write-Host '  Demo users  : Scripts\Setup.ps1 -ShowDemoAccounts'
    Write-Host '  Stop        : Scripts\Stop.ps1'
    if (-not $NoBrowser) { Start-Process $address }
    if ($Follow) { Get-Content -Path $apiLog -Wait -Tail 20 }
}

# ---------------------------------------------------------------- 1. environment
Write-Step 'Checking the environment'
Assert-Tools
Assert-Secrets @('ConnectionStrings:Default', 'ConnectionStrings:Migrator', 'Jwt:SigningKey') | Out-Null
Write-Ok 'Tools and configuration are in place.'

if (Get-OwnProcess 'api') {
    if ($Dev.IsPresent -ne [bool](Get-OwnProcess 'web')) {
        throw 'RefactorIQ is already running in the other mode (or only half started). Run Scripts\Stop.ps1 first.'
    }
    Write-Ok 'The API is already running (started earlier by this script).'
    Show-Summary
    return
}
if (Test-PortInUse 5080) { throw 'Port 5080 is used by another program. Close it (or run Scripts\Stop.ps1 if it is an older RefactorIQ instance).' }

# ---------------------------------------------------------------- 2. database server
Write-Step 'Starting PostgreSQL'
Start-Cluster

# ---------------------------------------------------------------- 3. build
Write-Step "Building the Web API ($configuration)"
Push-Location $script:RepoRoot
try { Invoke-Native 'dotnet build' { & dotnet build $script:WebApiProject -c $configuration --nologo -v q -clp:NoSummary } }
finally { Pop-Location }
Write-Ok 'Build succeeded.'

# ---------------------------------------------------------------- 4. migrations
Write-Step 'Checking database migrations (as refactoriq_migrator)'
Invoke-ApiMigration $configuration

# ---------------------------------------------------------------- 5. user interface
if (-not $Dev) {
    Write-Step 'Building the user interface'
    Publish-Spa -SkipBuild:$SkipFrontendBuild
    Write-Ok 'User interface copied into the API (wwwroot).'
}

# ---------------------------------------------------------------- 6. start
Write-Step 'Starting the API'
$environment = @{ ASPNETCORE_ENVIRONMENT = $(if ($Dev) { 'Development' } else { 'Production' }) }
Start-Api 'api' $configuration $script:ApiUrl $environment
Write-Ok "API is healthy at $($script:ApiUrl)."

if ($Dev) {
    Write-Step 'Starting the Vite dev server'
    if (Test-PortInUse 5173) { throw 'Port 5173 is used by another program.' }
    $web = Start-LoggedProcess 'web' 'npm run dev' $script:Presentation
    Wait-ForUrl 'http://localhost:5173' $web 'web'
    Write-Ok 'Vite dev server is ready at http://localhost:5173.'
}

Show-Summary
