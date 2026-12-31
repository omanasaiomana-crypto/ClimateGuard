# ClimateGuard AI - Demo Reset Script
# Resets SQLite database, retrains ML model, and clears field uploads

$ErrorActionPreference = "Stop"

Write-Host "=== ClimateGuard AI Demo Reset ===" -ForegroundColor Cyan

# Resolve virtual environment python or activate
$VenvPython = Join-Path $PSScriptRoot "..\.venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    $VenvPython = "python"
}

# 1. Reset database and seed fresh dataset
Write-Host "[1/3] Resetting database and seeding from Excel..." -ForegroundColor Yellow
& $VenvPython -m app.seed --reset

# 2. Retrain ML model and regenerate metrics.json
Write-Host "[2/3] Retraining landslide risk model..." -ForegroundColor Yellow
& $VenvPython -m app.ml.train

# 3. Clear uploads folder (preserving .gitkeep)
Write-Host "[3/3] Clearing field report uploads..." -ForegroundColor Yellow
$UploadsDir = Join-Path $PSScriptRoot "..\uploads"
if (Test-Path $UploadsDir) {
    Get-ChildItem -Path $UploadsDir -Exclude ".gitkeep" | Remove-Item -Force -Recurse
}

Write-Host "=== Demo Reset Complete! Ready for fresh run. ===" -ForegroundColor Green
