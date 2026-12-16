"""MAstry baseline revision marker (tables managed across PostgreSQL & SQLite)."""
from __future__ import annotations

from app.core.database import Base, engine
import app.models.entities  # noqa: F401

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=engine)


def downgrade() -> None:
    pass
