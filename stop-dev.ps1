$root = $PSScriptRoot
$stateFile = Join-Path $root ".dev-processes.json"


Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "     Stopping Finance360 Servers" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path $stateFile)) {
Write-Host "No tracked development servers found." -ForegroundColor Yellow
exit 0
}

$servers = Get-Content $stateFile -Raw | ConvertFrom-Json
$remaining = @()

foreach ($server in $servers) {

$process = Get-Process -Id $server.Id -ErrorAction SilentlyContinue

if (-not $process) {
Write-Host "$($server.Name) is already stopped." -ForegroundColor Yellow
continue
}

# Verify this is still the original process
$currentStart = $process.StartTime.ToUniversalTime().ToString("o")

if ($currentStart -ne $server.StartTime) {
Write-Host "Skipping unrelated process." -ForegroundColor Yellow
continue
}

Write-Host "Stopping $($server.Name)..." -ForegroundColor Yellow

# Stop the server and its child processes
taskkill.exe /PID $server.Id /T /F

if ($LASTEXITCODE -eq 0) {
Write-Host "$($server.Name) stopped." -ForegroundColor Green
}
else {
$remaining += $server
}
}

if ($remaining.Count -eq 0) {
Remove-Item $stateFile -Force
Write-Host ""
Write-Host "All tracked Finance360 servers stopped." -ForegroundColor Green
}
else {
ConvertTo-Json -InputObject $remaining | Set-Content $stateFile
Write-Host "Some processes could not be stopped. Please check them." -ForegroundColor Red
}