# ClimateGuard AI - Start Software LoRa Station Client (Laptop 1)
# Uses only Python 3 stdlib (zero pip installs required).
param(
    [string]$Server = "http://localhost:9001",
    [string]$Node = "node-shiradi-01",
    [ValidateSet("normal", "rain", "slip")]
    [string]$Mode = "normal"
)

$ScriptPath = Join-Path $PSScriptRoot "..\simulator\lora_node.py"
python $ScriptPath --server $Server --node $Node --mode $Mode
