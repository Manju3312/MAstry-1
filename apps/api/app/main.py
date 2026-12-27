from __future__ import annotations

import asyncio
import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

_REPO_ROOT = str(Path(__file__).resolve().parents[3])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)
from typing import Any, cast
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text
from sqlalchemy.exc import DataError
from fastapi.responses import JSONResponse
from app.api.v1 import (
    admin,
    agent,
    ai,
    ai_suite,
    applications,
    auth,
    community,
    jobs,
    muae,
    organizations,
    platform,
    profiles,
    realtime,
    recruiter,
    resumes,
    users,
    verification,
)
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine, is_sqlite
from app.core.rate_limit import limiter
from app.services.realtime import realtime_hub
from app.services.seed import bootstrap_system_catalog, seed_platform_data
from app.services.tasks import queue_pending_application_reminders

logger = logging.getLogger("mastry.api")


async def _reminder_loop(interval: int):
    while True:
        try:
            await asyncio.sleep(interval)
            await asyncio.to_thread(queue_pending_application_reminders)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Reminder loop error.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    realtime_hub.bind_loop(asyncio.get_running_loop())
    # Production schema changes are applied through versioned Supabase migrations.
    if settings.app_env.lower() != "production":
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if settings.demo_seed:
            seed_platform_data(db)
        else:
            bootstrap_system_catalog(db)
    task: asyncio.Task | None = None
    if settings.enable_background_reminders and settings.reminder_interval_seconds > 0:
        task = asyncio.create_task(_reminder_loop(settings.reminder_interval_seconds))
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="MHAstry™ API",
    version="1.0.0",
    description="BRIDGING TALENT & OPPORTUNITIES — Backend API",
    lifespan=lifespan,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, cast(Any, _rate_limit_exceeded_handler))


@app.exception_handler(DataError)
async def invalid_identifier_handler(_request, exc: DataError):
    msg = str(getattr(exc, "orig", exc)).lower()
    # Malformed UUID/identifier in a path or query param (e.g. a job slug
    # compared against a uuid column) should 404, not 500.
    if "invalid input syntax for type uuid" in msg or "uuid" in msg and "invalid" in msg:
        return JSONResponse(status_code=404, content={"detail": "Resource not found."})
    # Numeric overflow, out-of-range integer, or invalid field data should return 422 with clarity.
    if "numeric field overflow" in msg or "out of range" in msg:
        return JSONResponse(
            status_code=422,
            content={"detail": "One of the numeric values (salary, experience, or CGPA) is out of the allowed range."},
        )
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid input value. Please verify all fields and try again."},
    )

origins: list[str] = []
for raw_origin in (settings.web_origin or "").split(","):
    clean_origin = raw_origin.strip().rstrip("/")
    if clean_origin and clean_origin not in origins:
        origins.append(clean_origin)
    if clean_origin and "localhost" in clean_origin:
        loopback = clean_origin.replace("localhost", "127.0.0.1")
        if loopback not in origins:
            origins.append(loopback)

for prod_origin in (
    "https://mastry-web.vercel.app",
    "https://m-astry-1.vercel.app",
):
    if prod_origin not in origins:
        origins.append(prod_origin)

if settings.app_env.lower() != "production":
    for dev_origin in (
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:3002",
        "http://127.0.0.1:3002",
    ):
        if dev_origin not in origins:
            origins.append(dev_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https://(?:mastry-[a-z0-9-]+-mhastry|m-astry-1(?:-[a-z0-9-]+)?-manju3312)\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

for router in (
    auth.router,
    users.router,
    verification.router,
    organizations.router,
    jobs.router,
    profiles.router,
    resumes.router,
    agent.router,
    applications.router,
    community.router,
    recruiter.router,
    admin.router,
    platform.router,
    realtime.router,
    ai_suite.router,
    ai.router,
    muae.router,
    ai.admin_router,
):
    app.include_router(router, prefix=settings.api_prefix)


@app.get("/health")
def health():
    with SessionLocal() as db:
        if is_sqlite:
            db.execute(text("SELECT 1"))
            database_info = {"connected": True, "backend": "sqlite", "target": "local-file", "schema": "main"}
        else:
            row = db.execute(text("SELECT current_database() AS database_name, current_schema() AS schema_name")).mappings().one()
            database_info = {
                "connected": True,
                "backend": "postgresql",
                "target": "supabase-postgresql" if settings.supabase_url else "postgresql",
                "database_name": row["database_name"],
                "schema": row["schema_name"],
            }
    return {
        "status": "healthy",
        "service": "MHAstry API",
        "database": database_info,
        "supabase_project_configured": bool(settings.supabase_url.strip()),
    }


@app.get("/")
def root():
    return {"brand": "MHAstry™", "tagline": "BRIDGING TALENT & OPPORTUNITIES", "docs": "/docs", "api_prefix": settings.api_prefix}
