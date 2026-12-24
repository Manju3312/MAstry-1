# Horizontal Scaling Guide for MAstry Platform

This guide explains how to scale the MAstry platform horizontally to handle tens of thousands of concurrent users by running multiple API instances behind a load balancer.

## Architecture Overview

```
                    ┌─────────────┐
                    │   Users     │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ Load Balancer│ (nginx / Caddy)
                    │  (SSL/TLS)   │
                    └──────┬──────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
    ┌────▼────┐      ┌────▼────┐      ┌────▼────┐
    │ API #1  │      │ API #2  │      │ API #3  │
    │ Port 8000│     │ Port 8001│     │ Port 8002│
    │ 4 workers│     │ 4 workers│     │ 4 workers│
    └────┬────┘      └────┬────┘      └────┬────┘
         │                │                │
         └────────────────┼────────────────┘
                          │
              ┌───────────┴───────────┐
              │                       │
         ┌────▼────┐            ┌────▼────┐
         │  Redis  │            │Database │
         │ (Cache) │            │Primary  │
         └─────────┘            └────┬────┘
                                      │
                               ┌──────▼──────┐
                               │ Read Replica│
                               │ (Optional)  │
                               └─────────────┘
```

## Components Added

### 1. Distributed Cache (`apps/api/app/core/cache.py`)
- Redis-based shared cache across all instances
- Enables:
  - Distributed rate limiting
  - Shared session data
  - Query result caching
  - WebSocket presence coordination

### 2. Distributed Rate Limiting (`apps/api/app/core/distributed_rate_limit.py`)
- Redis-backed sliding window rate limiting
- Works across multiple API instances
- Automatically enabled when `REDIS_URL` is set in production

### 3. Load Balancer Configurations
- **NGINX**: `infrastructure/deployment/nginx.conf`
- **Caddy**: `infrastructure/deployment/Caddyfile`
- Both support:
  - Health checks
  - WebSocket proxying
  - SSL/TLS termination
  - Multiple load balancing strategies

### 4. Database Read Replica Support (`apps/api/app/core/database.py`)
- Optional read replica for offloading read queries
- Configured via `DATABASE_READ_REPLICA_URL`
- Use `get_read_db()` dependency for read-only queries

### 5. Multi-Instance Deployment Script (`infrastructure/scripts/start_cluster.py`)
- Starts multiple API instances on different ports
- Configurable instances and workers per instance
- Ready for load balancer integration

---

## Quick Start

### Option 1: Local Testing with Load Balancer

#### Step 1: Start Redis (required)
```bash
# Using Docker
docker run -d -p 6379:6379 redis:alpine

# Or use Redis Cloud / Upstash
```

#### Step 2: Configure Environment
```env
# .env
REDIS_URL=redis://localhost:6379
APP_ENV=production
NUM_WORKERS=4
```

#### Step 3: Start Multiple API Instances
```bash
# Start 4 instances, each with 2 workers (8 total workers)
python infrastructure/scripts/start_cluster.py --instances 4 --workers-per-instance 2 --start-port 8000
```

This starts:
- API Instance 1: Port 8000, 2 workers
- API Instance 2: Port 8001, 2 workers
- API Instance 3: Port 8002, 2 workers
- API Instance 4: Port 8003, 2 workers

#### Step 4: Start Load Balancer

**Using NGINX:**
```bash
# Edit infrastructure/deployment/nginx.conf to match your ports
nginx -c /path/to/nginx.conf
```

**Using Caddy:**
```bash
# Edit infrastructure/deployment/Caddyfile to match your ports
caddy run --config infrastructure/deployment/Caddyfile
```

#### Step 5: Test
```bash
curl http://localhost/health
curl http://localhost/api/v1/jobs
```

---

### Option 2: Production Deployment (Render, AWS, etc.)

#### Step 1: Deploy Redis
- **Upstash**: Free tier available, excellent for serverless
- **Redis Cloud**: Managed Redis with replication
- **AWS ElastiCache**: For AWS deployments
- **Google Cloud Memorystore**: For GCP deployments

#### Step 2: Configure Each API Instance
```env
# .env (on each instance)
REDIS_URL=redis://your-redis-host:6379
DATABASE_READ_REPLICA_URL=postgresql://replica-host:5432/db  # Optional
APP_ENV=production
NUM_WORKERS=4
```

#### Step 3: Deploy API Instances
- Deploy 2-4 API instances (e.g., on Render, AWS EC2, DigitalOcean)
- Each instance runs: `uv run python infrastructure/scripts/start_production.py`

#### Step 4: Deploy Load Balancer
- Use cloud provider's load balancer (AWS ALB, GCP LB)
- Or deploy nginx/Caddy on a dedicated server
- Configure health checks to `/health`
- Configure WebSocket support

---

## Capacity Estimates

### Single Instance (Vertical Scaling)
| Workers | Concurrent Requests | Database Pool |
|---------|---------------------|---------------|
| 4 | ~400-2,000 | 20/40 |
| 8 | ~800-4,000 | 40/80 |
| 16 | ~1,600-8,000 | 80/160 |

### Horizontal Scaling (Multiple Instances)
| Instances | Workers/Instance | Total Workers | Capacity |
|-----------|------------------|---------------|----------|
| 2 | 4 | 8 | ~800-4,000 |
| 4 | 4 | 16 | ~1,600-8,000 |
| 4 | 8 | 32 | ~3,200-16,000 |
| 8 | 4 | 32 | ~3,200-16,000 |
| 8 | 8 | 64 | ~6,400-32,000 |

**With read replica:** Read-heavy workloads can handle 2-3x more traffic.

---

## Configuration Examples

### Example 1: Medium Load (2,000-5,000 concurrent users)
```env
REDIS_URL=redis://upstash-host:6379
NUM_WORKERS=4
```

Deploy:
- 2 API instances, each with 4 workers = 8 total workers
- Load balancer with health checks
- No read replica needed

### Example 2: High Load (10,000-20,000 concurrent users)
```env
REDIS_URL=redis://redis-cloud-host:6379
DATABASE_READ_REPLICA_URL=postgresql://replica-host:5432/db
NUM_WORKERS=4
```

Deploy:
- 4 API instances, each with 4 workers = 16 total workers
- Load balancer with health checks
- Database read replica for query offloading

### Example 3: Enterprise Load (50,000+ concurrent users)
```env
REDIS_URL=rediss://redis-cluster:6379
DATABASE_READ_REPLICA_URL=postgresql://replica-host:5432/db
NUM_WORKERS=8
```

Deploy:
- 8 API instances, each with 8 workers = 64 total workers
- Load balancer with health checks
- Multiple database read replicas
- Consider CDN for static assets
- Separate WebSocket server for very high connection counts

---

## Load Balancer Configuration

### NGINX Key Settings
```nginx
upstream mastry_api {
    least_conn;  # Least connections balancing
    server 127.0.0.1:8000 max_fails=3 fail_timeout=30s;
    server 127.0.0.1:8001 max_fails=3 fail_timeout=30s;
    # Add more instances...
}

# WebSocket support
location /api/v1/ws {
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_connect_timeout 7d;
    proxy_read_timeout 7d;
}
```

### Caddy Key Settings
```caddy
api.mastry.com {
    reverse_proxy {
        least_conn
        to 127.0.0.1:8000
        to 127.0.0.1:8001
        health_path /health
    }

    @websocket {
        header Upgrade *WebSocket*
    }
    reverse_proxy @websocket {
        # Long timeouts for WebSocket
        transport http {
            response_timeout 604800s  # 7 days
        }
    }
}
```

---

## Database Read Replica Usage

To use the read replica for specific queries:

```python
from app.core.database import get_read_db

@router.get("/jobs")
def list_jobs(db: Session = Depends(get_read_db)):
    # This query goes to the read replica
    return db.query(Job).all()
```

Use `get_read_db()` for:
- Read-only queries (SELECT)
- List endpoints
- Search operations
- Analytics queries

Use `get_db()` for:
- Write operations (INSERT, UPDATE, DELETE)
- Transactions requiring consistency
- User-specific writes

---

## Monitoring

### Health Checks
All instances expose `/health` endpoint:
```bash
curl http://instance1:8000/health
curl http://instance2:8001/health
```

### Redis Connection
```bash
redis-cli ping
redis-cli info stats
```

### Database Connections
```sql
-- PostgreSQL
SELECT count(*) FROM pg_stat_activity WHERE datname = 'your_database';

-- Monitor replica lag (if using read replica)
SELECT pg_last_xact_replay_timestamp();
```

### Load Balancer Metrics
- NGINX: `/usr/local/nginx/sbin/nginx -s status`
- Caddy: Admin API metrics

---

## Troubleshooting

### Issue: Rate limiting not working across instances
**Solution:** Ensure `REDIS_URL` is set and Redis is accessible from all instances.

### Issue: Database connection errors
**Solution:** Increase `NUM_WORKERS` or add database read replicas. Check pool sizing in `database.py`.

### Issue: WebSocket connections dropping
**Solution:** Ensure load balancer has proper WebSocket configuration with long timeouts.

### Issue: Sessions not shared across instances
**Solution:** Use Redis for session storage (ensure `REDIS_URL` is configured).

### Issue: One instance overloaded
**Solution:** Use `least_conn` load balancing strategy instead of round-robin.

---

## Cost Optimization

| Tier | Instances | Workers | Redis | Database | Est. Monthly Cost |
|------|-----------|---------|-------|----------|-------------------|
| Small | 2 | 2 each | Upstash Free | Supabase Free | $0 |
| Medium | 4 | 4 each | Upstash Pro | Supabase Pro | ~$50-100 |
| Large | 8 | 4 each | Redis Cloud | Supabase Pro + Replica | ~$200-500 |
| Enterprise | 8+ | 8 each | Redis Cluster | Managed PostgreSQL | $500+ |

---

## Next Steps

1. **Add CDN:** Deploy static assets to Cloudflare CDN
2. **Separate WebSocket Server:** For very high WebSocket connection counts (>10,000)
3. **Database Sharding:** For write-heavy workloads across multiple databases
4. **Geographic Distribution:** Deploy instances in multiple regions
5. **Auto-scaling:** Configure auto-scaling groups based on CPU/memory metrics
