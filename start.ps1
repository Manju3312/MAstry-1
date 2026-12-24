param(
    [int]$ApiPort = 8002,
    [int]$WebPort = 3002,
    [switch]$Prod,
    [int]$Workers = 1
)
$ErrorActionPreference = "Stop"
$argsList = @("infrastructure/scripts/run_local.py", "--api-port", $ApiPort, "--web-port", $WebPort)
if ($Prod) { $argsList += "--prod" }
if ($Workers -gt 1) { $argsList += "--workers", $Workers }
python @argsList
exit $LASTEXITCODE
