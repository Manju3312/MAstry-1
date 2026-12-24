# PowerShell script to start free Redis alternatives for MAstry platform
# Requires Docker Desktop or Docker to be installed

param(
    [ValidateSet("redis", "keydb", "dragonfly")]
    [string]$Type = "redis",
    [switch]$Stop
)

$ErrorActionPreference = "Stop"

$ComposeFile = "infrastructure\deployment\docker-compose-redis.yml"

if ($Stop) {
    Write-Host "[Redis] Stopping container..." -ForegroundColor Yellow
    docker-compose -f $ComposeFile down
    Write-Host "[Redis] Stopped successfully." -ForegroundColor Green
    exit 0
}

# Check if Docker is running
try {
    docker ps > $null 2>&1
} catch {
    Write-Host "[Redis] ERROR: Docker is not running or not installed." -ForegroundColor Red
    Write-Host "[Redis] Please install Docker Desktop from https://www.docker.com/products/docker-desktop" -ForegroundColor Yellow
    exit 1
}

# Update docker-compose to use selected type
Write-Host "[Redis] Starting $Type..." -ForegroundColor Cyan

# Temporarily modify docker-compose to enable selected service
$Content = Get-Content $ComposeFile -Raw

# Disable all services first
$Content = $Content -replace '^\s{2}redis:', '  # redis:'
$Content = $Content -replace '^\s{2}keydb:', '  # keydb:'
$Content = $Content -replace '^\s{2}dragonfly:', '  # dragonfly:'

# Enable selected service
$Content = $Content -replace "# $Type:", "$Type:"

# Disable all volumes first
$Content = $Content -replace '^\s{2}redis_data:', '  # redis_data:'
$Content = $Content -replace '^\s{2}keydb_data:', '  # keydb_data:'
$Content = $Content -replace '^\s{2}dragonfly_data:', '  # dragonfly_data:'

# Enable selected volume
$VolumeName = "${Type}_data"
$Content = $Content -replace "# $VolumeName:", "$VolumeName:"

$Content | Set-Content $ComposeFile -NoNewline

# Start the service
Write-Host "[Redis] Starting Docker container..." -ForegroundColor Cyan
docker-compose -f $ComposeFile up -d

# Wait for Redis to be ready
Write-Host "[Redis] Waiting for $Type to be ready..." -ForegroundColor Cyan
$MaxAttempts = 30
$Attempt = 0

while ($Attempt -lt $MaxAttempts) {
    try {
        $Result = docker exec mastry-$Type redis-cli ping 2>$null
        if ($Result -eq "PONG") {
            Write-Host "[Redis] $Type is ready!" -ForegroundColor Green
            Write-Host "[Redis] Connection: redis://localhost:6379" -ForegroundColor Cyan
            Write-Host "[Redis] Add to .env: REDIS_URL=redis://localhost:6379" -ForegroundColor Yellow
            exit 0
        }
    } catch {
        # Ignore errors during startup
    }
    $Attempt++
    Start-Sleep -Seconds 1
}

Write-Host "[Redis] ERROR: $Type failed to start within $MaxAttempts seconds." -ForegroundColor Red
Write-Host "[Redis] Check logs with: docker-compose -f $ComposeFile logs" -ForegroundColor Yellow
exit 1
