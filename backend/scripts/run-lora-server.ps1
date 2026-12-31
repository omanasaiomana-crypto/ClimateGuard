# ClimateGuard AI - Start Software LoRa Gateway Server (Laptop 2)
$ErrorActionPreference = "Stop"

$VenvPython = Join-Path $PSScriptRoot "..\.venv\Scripts\python.exe"
$UvPython = Join-Path $env:APPDATA "uv\python\cpython-3.12.15-windows-x86_64-none\python.exe"
$SitePackages = Join-Path $PSScriptRoot "..\.venv\Lib\site-packages"

if ((Test-Path $UvPython) -and (Test-Path $SitePackages)) {
    $env:PYTHONPATH = $SitePackages
    & $UvPython (Join-Path $PSScriptRoot "..\simulator\lora_server.py") @args
} elseif (Test-Path $VenvPython) {
    & $VenvPython (Join-Path $PSScriptRoot "..\simulator\lora_server.py") @args
} else {
    python (Join-Path $PSScriptRoot "..\simulator\lora_server.py") @args
}
