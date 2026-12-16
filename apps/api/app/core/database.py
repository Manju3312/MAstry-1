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
engine = create_engine(sqlalchemy_url, pool_pre_ping=True, connect_args=connect_args)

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


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
