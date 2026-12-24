#!/bin/bash
# Bash script to start free Redis alternatives for MAstry platform
# Requires Docker to be installed

set -eu

TYPE="${1:-redis}"
STOP=false

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --type)
            TYPE="$2"
            shift 2
            ;;
        --stop)
            STOP=true
            shift
            ;;
        *)
            echo "Unknown option: $1"
            echo "Usage: $0 [--type redis|keydb|dragonfly] [--stop]"
            exit 1
            ;;
    esac
done

# Validate type
if [[ ! "$TYPE" =~ ^(redis|keydb|dragonfly)$ ]]; then
    echo "Error: Type must be redis, keydb, or dragonfly"
    exit 1
fi

COMPOSE_FILE="infrastructure/deployment/docker-compose-redis.yml"

if [ "$STOP" = true ]; then
    echo "[Redis] Stopping container..."
    docker-compose -f "$COMPOSE_FILE" down
    echo "[Redis] Stopped successfully."
    exit 0
fi

# Check if Docker is running
if ! docker ps > /dev/null 2>&1; then
    echo "[Redis] ERROR: Docker is not running or not installed."
    echo "[Redis] Please install Docker from https://www.docker.com/products/docker-desktop"
    exit 1
fi

echo "[Redis] Starting $TYPE..."

# Update docker-compose to use selected type
CONTENT=$(cat "$COMPOSE_FILE")

# Disable all services
CONTENT=$(echo "$CONTENT" | sed 's/^  redis:/  # redis:/')
CONTENT=$(echo "$CONTENT" | sed 's/^  keydb:/  # keydb:/')
CONTENT=$(echo "$CONTENT" | sed 's/^  dragonfly:/  # dragonfly:/')

# Enable selected service
CONTENT=$(echo "$CONTENT" | sed "s/# $Type:/$Type:/")

# Disable all volumes
CONTENT=$(echo "$CONTENT" | sed 's/^  redis_data:/  # redis_data:/')
CONTENT=$(echo "$CONTENT" | sed 's/^  keydb_data:/  # keydb_data:/')
CONTENT=$(echo "$CONTENT" | sed 's/^  dragonfly_data:/  # dragonfly_data:/')

# Enable selected volume
VOLUME_NAME="${TYPE}_data"
CONTENT=$(echo "$CONTENT" | sed "s/# $VOLUME_NAME:/$VOLUME_NAME:/")

echo "$CONTENT" > "$COMPOSE_FILE"

# Start the service
echo "[Redis] Starting Docker container..."
docker-compose -f "$COMPOSE_FILE" up -d

# Wait for Redis to be ready
echo "[Redis] Waiting for $TYPE to be ready..."
MAX_ATTEMPTS=30
ATTEMPT=0

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
    if docker exec "mastry-$TYPE" redis-cli ping > /dev/null 2>&1; then
        echo "[Redis] $TYPE is ready!"
        echo "[Redis] Connection: redis://localhost:6379"
        echo "[Redis] Add to .env: REDIS_URL=redis://localhost:6379"
        exit 0
    fi
    ATTEMPT=$((ATTEMPT + 1))
    sleep 1
done

echo "[Redis] ERROR: $TYPE failed to start within $MAX_ATTEMPTS seconds."
echo "[Redis] Check logs with: docker-compose -f $COMPOSE_FILE logs"
exit 1
