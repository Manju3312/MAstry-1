# MAstry Platform Scaling Guide

This document explains how to scale the MAstry platform to handle more concurrent requests.

## Changes Made

### 1. Database Connection Pool Scaling (`apps/api/app/core/database.py`)

**Before:** Default SQLAlchemy pool (5 connections, unlimited overflow)

**After:** Dynamic pool sizing based on worker count:
- **Development:** 5 pool size, 10 max overflow
- **Production:** `num_workers * 5` pool size, `num_workers * 10` max overflow
- **Pool recycle:** 3600 seconds (1 hour) to prevent stale connections

**Example with 4 workers:**
- Pool size: 20 connections
- Max overflow: 40 connections
- Total capacity: ~60 concurrent database operations

### 2. Multi-Worker Support (`infrastructure/scripts/run_local.py`)

Added `--workers` flag to specify number of Uvicorn workers:
```bash
python infrastructure/scripts/run_local.py --workers 4
```

Updated `start.ps1` with `-Workers` parameter:
```powershell
.\start.ps1 -Workers 4 -Prod
```

### 3. Production Startup Script (`infrastructure/scripts/start_production.py`)

New Gunicorn-based production runner with:
- Automatic worker count calculation (or via `NUM_WORKERS` env var)
- Uvicorn worker class for async performance
- Graceful shutdowns and worker restarts
- Memory leak protection (max-requests)
- Optimized timeouts for AI operations

**Usage:**
```bash
# Set NUM_WORKERS in .env or pass as env var
NUM_WORKERS=4 uv run python infrastructure/scripts/start_production.py
```

### 4. Configuration Updates

**`.env.example`** - Added `NUM_WORKERS` setting:
```env
NUM_WORKERS=1  # Recommended: 4-8 for production
```

**`apps/api/app/core/config.py`** - Added `num_workers` config field

**`infrastructure/deployment/render.yaml`** - Updated to use Gunicorn startup script with 4 workers

**`pyproject.toml`** - Added `gunicorn` dependency

---

## How to Use

### Local Development (Single Worker - Default)
```bash
# Default (1 worker)
.\start.ps1

# Or explicitly
.\start.ps1 -Workers 1
```

### Local Development (Multiple Workers)
```bash
# 4 workers for testing concurrent load
.\start.ps1 -Workers 4

# 8 workers for high-load testing
.\start.ps1 -Workers 8
```

### Production Deployment

#### Option 1: Direct Gunicorn (Recommended)
```bash
# Set in .env
NUM_WORKERS=4

# Or pass as environment variable
NUM_WORKERS=4 uv run python infrastructure/scripts/start_production.py
```

#### Option 2: Render Deployment
The `render.yaml` is already configured to use the production script with 4 workers. Adjust `NUM_WORKERS` in the Render dashboard environment variables as needed.

---

## Capacity Estimates

### Before Scaling (1 Worker)
| Component | Capacity |
|-----------|----------|
| HTTP Requests | ~100-500 concurrent |
| Database Pool | 5 connections / 10 overflow |
| WebSocket | ~1,000-5,000 connections |

### After Scaling (4 Workers)
| Component | Capacity |
|-----------|----------|
| HTTP Requests | ~400-2,000 concurrent |
| Database Pool | 20 connections / 40 overflow |
| WebSocket | ~1,000-5,000 connections (unchanged) |

### After Scaling (8 Workers)
| Component | Capacity |
|-----------|----------|
| HTTP Requests | ~800-4,000 concurrent |
| Database Pool | 40 connections / 80 overflow |
| WebSocket | ~1,000-5,000 connections (unchanged) |

---

## Worker Count Recommendations

| Scenario | Workers | Notes |
|----------|---------|-------|
| Development | 1 | Default, auto-reload enabled |
| Small production (< 1000 users) | 2-4 | Balanced cost/performance |
| Medium production (1000-10000 users) | 4-8 | Standard production setup |
| Large production (10000+ users) | 8-16 | Consider horizontal scaling |

**Formula:** `(2 × CPU cores) + 1` is the Gunicorn recommendation.

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NUM_WORKERS` | 1 | Number of worker processes |
| `APP_ENV` | development | Must be `production` for pool scaling |
| `PORT` | 8000 | Port to bind to |

---

## Monitoring

To monitor worker performance:

```bash
# Check current worker count
curl http://localhost:8000/health

# Monitor database connections (PostgreSQL)
SELECT count(*) FROM pg_stat_activity WHERE datname = 'your_database';

# Monitor database pool (add logging in database.py if needed)
```

---

## Troubleshooting

### Issue: "Too many connections" database error
**Solution:** Increase `NUM_WORKERS` or Supabase connection pool size.

### Issue: Workers not using all CPU cores
**Solution:** Gunicorn automatically binds workers to cores. Ensure `NUM_WORKERS` ≤ CPU cores.

### Issue: Memory usage too high
**Solution:** Reduce `NUM_WORKERS` or increase server RAM. Each worker uses ~100-200MB.

### Issue: Slow AI responses with multiple workers
**Solution:** AI requests are rate-limited per user (300/day). This is intentional to control costs.

---

## Next Steps for Further Scaling

For handling **tens of thousands** of concurrent users, see the **Horizontal Scaling Guide**:

1. **Horizontal Scaling:** Deploy multiple instances behind a load balancer
   - See: [HORIZONTAL_SCALING.md](HORIZONTAL_SCALING.md)
2. **Redis Caching:** Enable `REDIS_URL` for distributed caching
   - Added: `apps/api/app/core/cache.py`
3. **Database Read Replicas:** Offload read queries to replicas
   - Added: `DATABASE_READ_REPLICA_URL` configuration
4. **Load Balancer:** NGINX or Caddy configuration
   - See: `infrastructure/deployment/nginx.conf` and `Caddyfile`
5. **Multi-Instance Deployment:** `start_cluster.py` script
   - See: `infrastructure/scripts/start_cluster.py`
