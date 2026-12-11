
$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$stateFile = Join-Path $root ".dev-processes.json"

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "     Finance360 Development Server" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Prevent duplicate server instances
if (Test-Path $stateFile) {
    Write-Host "Run .\stop-dev.ps1 before starting again." -ForegroundColor Yellow
    exit 1
}

# Verify the local environment
$requiredPaths = @(
    "$backend\.venv\Scripts\python.exe",
    "$backend\.env",
    "$frontend\.env.local",
    "$frontend\node_modules"
)

foreach ($path in $requiredPaths) {
    if (-not (Test-Path $path)) {
        Write-Host "Missing: $path" -ForegroundColor Red
        exit 1
    }
}

# Check whether the required ports are available
foreach ($port in @(8000, 3000)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Write-Host "Port $port is already in use." -ForegroundColor Red
        exit 1
    }
}

# Start a server in a separate PowerShell window
function Start-DevServer {
    param($Name, $Directory, $Command)

    $encoded = [Convert]::ToBase64String(
        [System.Text.Encoding]::Unicode.GetBytes($Command)
    )

    $process = Start-Process powershell.exe `
        -WorkingDirectory $Directory `
        -ArgumentList "-NoProfile", "-NoExit", "-EncodedCommand", $encoded `
        -PassThru

    return [PSCustomObject]@{
        Name = $Name
        Id = $process.Id
        StartTime = $process.StartTime.ToUniversalTime().ToString("o")
    }
}

# Start backend
Write-Host "[1/2] Starting FastAPI backend..." -ForegroundColor Yellow

$servers = @()

$servers += Start-DevServer `
    -Name "Backend" `
    -Directory $backend `
    -Command '$Host.UI.RawUI.WindowTitle = "Finance360 - Backend"; & .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000'

ConvertTo-Json -InputObject $servers | Set-Content $stateFile

# Start frontend
Write-Host "[2/2] Starting Next.js frontend..." -ForegroundColor Yellow

$servers += Start-DevServer `
    -Name "Frontend" `
    -Directory $frontend `
    -Command '$Host.UI.RawUI.WindowTitle = "Finance360 - Frontend"; npm.cmd run dev -- --hostname 127.0.0.1 --port 3000'

ConvertTo-Json -InputObject $servers | Set-Content $stateFile

Write-Host ""
Write-Host "Development servers launched!" -ForegroundColor Green
Write-Host ""
Write-Host "Frontend:     http://localhost:3000"
Write-Host "Backend:      http://localhost:8000"
Write-Host "Health Check: http://localhost:8000/health"
Write-Host "API Docs:     http://localhost:8000/docs"
Write-Host ""
Write-Host "Check both server windows for startup errors."
Write-Host "To stop: .\stop-dev.ps1" -ForegroundColor Cyan
