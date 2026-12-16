from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.entities import Application, Notification


def queue_pending_application_reminders() -> int:
    """Create non-destructive in-app reminders for applications awaiting employer review after 72h."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=72)
    count = 0
    with SessionLocal() as db:
        due = db.query(Application).filter(
            Application.reminder_sent.is_(False),
            Application.submitted_at.is_not(None),
            Application.submitted_at <= cutoff,
            Application.status.in_(["submitted", "under_review"]),
        ).all()
        for app in due:
            db.add(Notification(
                user_id=app.user_id,
                title="Application update reminder",
                body="No new verified employer decision has arrived in 72 hours. This is a status reminder, not a rejection.",
                kind="application",
                action_url=f"/dashboard/applications/{app.id}",
            ))
            app.reminder_sent = True
            count += 1
        db.commit()
    return count


if __name__ == "__main__":
    print(f"Queued {queue_pending_application_reminders()} reminder(s).")
