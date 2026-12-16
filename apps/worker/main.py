"""Native Python Celery worker for MAstry™ (uses managed Upstash/Redis Cloud URL)."""
from __future__ import annotations

import os
import sys
from pathlib import Path
from celery import Celery

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "apps" / "api"))

from app.core.config import settings  # noqa: E402
from app.services.tasks import queue_pending_application_reminders  # noqa: E402

broker_url = settings.redis_url or os.environ.get("REDIS_URL") or "redis://localhost:6379/0"
celery = Celery("mastry", broker=broker_url, backend=broker_url)
celery.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Kolkata",
    enable_utc=True,
    beat_schedule={
        "queue-72h-application-reminders": {
            "task": "mastry.queue_reminders",
            "schedule": float(settings.reminder_interval_seconds),
        }
    },
)


@celery.task(name="mastry.queue_reminders")
def queue_reminders_task() -> int:
    return queue_pending_application_reminders()
