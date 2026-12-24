# Free Redis Setup Guide for MAstry Platform

This guide explains how to set up free Redis alternatives for horizontal scaling without paying for managed Redis services.

## Free Redis Options

| Option | Pros | Cons | Best For |
|--------|------|------|----------|
| **Redis (Docker)** | Most compatible, widely used | Standard performance | General use, maximum compatibility |
| **KeyDB** | Faster, multi-threaded, drop-in replacement | Less widely known | High performance needs |
| **DragonflyDB** | Modern, highest performance, efficient | Newer, less battle-tested | Maximum performance |

All options are **100% free** when self-hosted with Docker.

---

## Quick Start (Recommended: Redis with Docker)

### Step 1: Install Docker
- **Windows/Mac:** Download [Docker Desktop](https://www.docker.com/products/docker-desktop)
- **Linux:** Install Docker via package manager

### Step 2: Start Redis

**Windows PowerShell:**
```powershell
# Start standard Redis
.\infrastructure\scripts\start_redis.ps1 -Type redis

# Or start KeyDB (faster)
.\infrastructure\scripts\start_redis.ps1 -Type keydb

# Or start DragonflyDB (fastest)
.\infrastructure\scripts\start_redis.ps1 -Type dragonfly

# Stop Redis
.\infrastructure\scripts\start_redis.ps1 -Stop
```

**Linux/Mac:**
```bash
# Make script executable
chmod +x infrastructure/scripts/start_redis.sh

# Start standard Redis
./infrastructure/scripts/start_redis.sh --type redis

# Or start KeyDB
./infrastructure/scripts/start_redis.sh --type keydb

# Or start DragonflyDB
./infrastructure/scripts/start_redis.sh --type dragonfly

# Stop Redis
./infrastructure/scripts/start_redis.sh --stop
```

### Step 3: Configure Environment

Add to your `.env` file:
```env
REDIS_URL=redis://localhost:6379
APP_ENV=production
NUM_WORKERS=4
```

### Step 4: Test Connection

```bash
uv run python infrastructure/scripts/test_redis.py
```

Expected output:
```
[Redis Test] Starting Redis connection tests...
============================================================
[Redis Test] Redis client created successfully

[Test 1] SET and GET operations...
  ✓ SET/GET successful

[Test 2] INCREMENT operation...
  ✓ INCREMENT successful (1 → 6)

...
[Redis Test] ✓ All tests passed!
```

---

## Manual Docker Setup (Alternative)

If you prefer to use Docker directly:

### Standard Redis
```bash
docker run -d -p 6379:6379 -v redis_data:/data --name mastry-redis redis:7-alpine redis-server --appendonly yes
```

### KeyDB
```bash
docker run -d -p 6379:6379 -v keydb_data:/data --name mastry-keydb eqalpha/keydb:latest keydb-server --appendonly yes
```

### DragonflyDB
```bash
docker run -d -p 6379:6379 -v dragonfly_data:/data --name mastry-dragonfly docker.dragonflydb.io/dragonflydb/dragonfly:latest
```

---

## Comparison of Free Options

### Redis (Standard)
- **Memory usage:** ~50-100MB idle
- **Performance:** ~100K ops/sec
- **Compatibility:** 100% (most tested)
- **Use when:** You want maximum compatibility

### KeyDB
- **Memory usage:** ~50-100MB idle
- **Performance:** ~200K ops/sec (2x faster)
- **Compatibility:** 100% (drop-in replacement)
- **Use when:** You need better performance, same compatibility

### DragonflyDB
- **Memory usage:** ~30-50MB idle (more efficient)
- **Performance:** ~500K ops/sec (5x faster)
- **Compatibility:** 95% (Redis protocol compatible)
- **Use when:** You want maximum performance and efficiency

---

## Production Considerations

### For Development
Any of the three options work perfectly. Start with **Redis** for maximum compatibility.

### For Production (Free Tier)
With self-hosted Redis, you can handle:
- **10,000+ concurrent users** with a single Redis instance
- **50,000+ concurrent users** with proper tuning

### Memory Requirements
| Concurrent Users | RAM Needed |
|------------------|------------|
| 1,000 | 512MB |
| 10,000 | 2GB |
| 50,000 | 8GB |

### Persistence
All three options support:
- **AOF (Append Only File):** Durable, slower writes
- **RDB (Snapshot):** Faster, less durable
- **No persistence:** Fastest, data lost on restart (not recommended)

Default configuration uses AOF for durability.

---

## Monitoring Redis

### Check if Redis is running
```bash
docker ps | grep redis
```

### Check Redis logs
```bash
docker logs mastry-redis
```

### Connect to Redis CLI
```bash
docker exec -it mastry-redis redis-cli
```

Inside Redis CLI:
```bash
# Check if connected
ping

# Get memory usage
INFO memory

# Get statistics
INFO stats

# Get all keys
KEYS *

# Get value of a key
GET your_key

# Delete a key
DEL your_key

# Exit
exit
```

---

## Troubleshooting

### Issue: "Redis connection refused"
**Solution:** Ensure Redis container is running:
```bash
docker ps
docker start mastry-redis
```

### Issue: "Module not found: hiredis"
**Solution:** The hiredis parser is optional. The standard redis library works without it. If you want better performance:
```bash
# Already added to pyproject.toml
# Just run: uv sync
```

### Issue: Redis using too much memory
**Solution:** Set max memory and eviction policy in docker-compose:
```yaml
command: redis-server --maxmemory 512mb --maxmemory-policy allkeys-lru --appendonly yes
```

### Issue: Data lost on restart
**Solution:** Ensure volumes are mounted (already configured in docker-compose):
```yaml
volumes:
  - redis_data:/data
```

---

## Network Configuration

### For Local Development
```env
REDIS_URL=redis://localhost:6379
```

### For Remote Server
```env
REDIS_URL=redis://your-server-ip:6379
```

### For Docker Networks
If your API is also in Docker, use the container name:
```env
REDIS_URL=redis://mastry-redis:6379
```

---

## Security for Production

While this is self-hosted and free, consider:

### 1. Use Password
```yaml
command: redis-server --requirepass your_strong_password --appendonly yes
```

```env
REDIS_URL=redis://:your_strong_password@localhost:6379
```

### 2. Bind to localhost only
```yaml
ports:
  - "127.0.0.1:6379:6379"  # Only accessible from localhost
```

### 3. Use TLS (Advanced)
Set up stunnel or similar for encrypted connections.

---

## Cost Comparison

| Option | Monthly Cost | Setup Time | Scalability |
|--------|-------------|-------------|-------------|
| **Self-hosted Redis** | $0 (your server) | 5 minutes | Depends on your server |
| Upstash Free | $0 | 2 minutes | 10K commands/day limit |
| Redis Cloud Free | $0 | 5 minutes | 30MB storage limit |
| Upstash Paid | $5+ | 2 minutes | Unlimited |

**Recommendation:** Start with self-hosted Redis (this guide). Scale to Upstash/Redis Cloud when you need managed services.

---

## Next Steps

1. Start Redis with `start_redis.ps1` or `start_redis.sh`
2. Add `REDIS_URL=redis://localhost:6379` to `.env`
3. Test with `test_redis.py`
4. Start your API instances with Redis enabled
5. Deploy load balancer for horizontal scaling

See [HORIZONTAL_SCALING.md](HORIZONTAL_SCALING.md) for full scaling guide.
