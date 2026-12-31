# ClimateGuard AI - Start Backend Server
# Activates Python virtual environment and starts Uvicorn server on port 8000

$ErrorActionPreference = "Stop"

Write-Host "Starting ClimateGuard AI Backend on http://localhost:8000..." -ForegroundColor Cyan

# Resolve virtual environment python or activate
$VenvPython = Join-Path $PSScriptRoot "..\.venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    $VenvPython = "python"
}

& $VenvPython -m uvicorn app.main:app --reload --port 8000
