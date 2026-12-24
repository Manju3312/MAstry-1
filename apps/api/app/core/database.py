from __future__ import annotations

from pathlib import Path
import logging
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from app.core.config import settings


logger = logging.getLogger("mastry.database")


class Base(DeclarativeBase):
    pass


def normalize_db_url(raw_url: str) -> tuple[str, dict, bool]:
    url = (raw_url or "").strip().strip('"').strip("'")
    if url.startswith("sqlite"):
        db_path = url.removeprefix("sqlite:///")
        if db_path and db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        return url, {"check_same_thread": False}, True

    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url.removeprefix("postgres://")
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url.removeprefix("postgresql://")

    parts = urlsplit(url)
    q_pairs = parse_qsl(parts.query, keep_blank_values=True)
    is_pgbouncer = any(k.lower() == "pgbouncer" for k, _ in q_pairs) or parts.port == 6543
    filtered = [(k, v) for k, v in q_pairs if k.lower() != "pgbouncer"]
    if "supabase.co" in (parts.hostname or "") or "supabase.com" in (parts.hostname or ""):
        if not any(k.lower() == "sslmode" for k, _ in filtered):
            filtered.append(("sslmode", "require"))
    clean_url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment))
    connect_args = {"prepare_threshold": None} if is_pgbouncer else {}
    return clean_url, connect_args, False


Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
sqlalchemy_url, connect_args, is_sqlite = normalize_db_url(settings.database_url)

# Configure connection pool for higher concurrency
# Pool size scales with number of workers: 5 connections per worker + overflow
# Formula: pool_size = num_workers * 5, max_overflow = pool_size * 2
is_prod = settings.app_env.lower() == "production"
num_workers = settings.num_workers if is_prod else 1
pool_size = num_workers * 5 if is_prod else 5
max_overflow = pool_size * 2 if is_prod else 10
pool_recycle = 3600  # Recycle connections after 1 hour to prevent stale connections

engine = create_engine(
    sqlalchemy_url,
    pool_size=pool_size,
    max_overflow=max_overflow,
    pool_recycle=pool_recycle,
    pool_pre_ping=True,
    connect_args=connect_args
)

# Read replica engine (optional, for horizontal scaling)
read_replica_engine = None
if settings.database_read_replica_url and not is_sqlite:
    replica_url, replica_args, _ = normalize_db_url(settings.database_read_replica_url)
    read_replica_engine = create_engine(
        replica_url,
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_recycle=pool_recycle,
        pool_pre_ping=True,
        connect_args=replica_args
    )

if is_sqlite and settings.supabase_url.strip():
    logger.warning(
        "Supabase is configured, but DATABASE_URL points to SQLite. "
        "Profile, job, application and other SQLAlchemy records will stay in the local data/mastry.db file, not Supabase PostgreSQL. "
        "Set DATABASE_URL to the Supabase PostgreSQL Session Pooler connection string to persist them in Supabase."
    )

if is_sqlite and settings.app_env.lower() == "production":
    raise RuntimeError("Production requires a PostgreSQL DATABASE_URL. SQLite is supported only for local development.")

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

# Read replica session (if configured)
ReadReplicaSessionLocal = None
if read_replica_engine:
    ReadReplicaSessionLocal = sessionmaker(bind=read_replica_engine, autoflush=False, expire_on_commit=False)


def get_db():
    """Get a database session (primary/replica routing happens via custom session if needed)."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_read_db():
    """Get a read-only database session from replica if configured, otherwise primary."""
    if ReadReplicaSessionLocal:
        db = ReadReplicaSessionLocal()
    else:
        db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
