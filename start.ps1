param(
    [int]$ApiPort = 8000,
    [int]$WebPort = 3001,
    [switch]$Prod
)
$ErrorActionPreference = "Stop"
$argsList = @("infrastructure/scripts/run_local.py", "--api-port", $ApiPort, "--web-port", $WebPort)
if ($Prod) { $argsList += "--prod" }
python @argsList
exit $LASTEXITCODE
