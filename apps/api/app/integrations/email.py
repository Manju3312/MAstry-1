"""Transactional email delivery adapter (Resend HTTPS API and SMTP).

Production features:
- Delivery logging to `email_logs` (never stores OTPs, passwords, or tokens)
- Idempotency keys to prevent duplicate sends
- One automatic retry for transient provider failures
- Per-user notification preference checks
- Sanitized errors only — no secrets in logs or DB
"""
from __future__ import annotations

import logging
import smtplib
import threading
import time
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.entities import EmailLog, NotificationPreference, Profile

logger = logging.getLogger("mastry.email")

# Categories that bypass user preferences (legally/operationally required)
ESSENTIAL_CATEGORIES = {"verification", "security", "password_reset"}

# Map email categories -> NotificationPreference columns
PREFERENCE_MAP = {
    "application": "application_updates",
    "application_update": "application_updates",
    "candidate_application": "recruiter_notifications",
    "interview": "interview_notifications",
    "job_alert": "job_alerts",
    "announcement": "announcements",
    "recruiter": "recruiter_notifications",
}

MAX_RETRIES = 2  # initial attempt + 1 retry
RETRY_BACKOFF_SECONDS = 1.5


def email_configured() -> bool:
    return bool(
        settings.resend_api_key
        or settings.brevo_api_key
        or (settings.smtp_host and settings.smtp_user and settings.smtp_password)
    )


def get_preference(db: Session, user_id: str) -> NotificationPreference:
    pref = db.get(NotificationPreference, user_id)
    if not pref:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        db.flush()
    return pref


def email_allowed(db: Session, user_id: str | None, category: str) -> bool:
    """Return True if the user permits this email category."""
    if category in ESSENTIAL_CATEGORIES or not user_id:
        return True
    pref = db.get(NotificationPreference, user_id)
    if not pref:
        return True  # no preferences saved -> defaults allow
    if not pref.email_enabled:
        return False
    col = PREFERENCE_MAP.get(category)
    if col and not getattr(pref, col, True):
        return False
    return True


def _parse_sender(email_from: str) -> tuple[str, str]:
    """Parse 'Display Name <addr@example.com>' or bare 'addr@example.com'."""
    raw = (email_from or "noreply@mastry.in").strip()
    if "<" in raw and ">" in raw:
        name = raw.split("<", 1)[0].strip().strip('"') or "MHAstry"
        addr = raw.split("<", 1)[1].split(">", 1)[0].strip()
        return name, addr
    return "MHAstry", raw


def _active_provider_name() -> str:
    if settings.resend_api_key:
        return "resend"
    if settings.brevo_api_key:
        return "brevo"
    return "smtp"


def _deliver(to_email: str, subject: str, html_body: str, text_body: str) -> dict:
    """Single delivery attempt via HTTPS API (Resend / Brevo) or SMTP."""
    if settings.resend_api_key:
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.resend_api_key}", "Content-Type": "application/json"},
            json={
                "from": settings.email_from,
                "to": [to_email],
                "subject": subject,
                "html": html_body,
                "text": text_body,
            },
            timeout=10.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Resend HTTP {resp.status_code}: {resp.text[:250]}")
        return {"sent": True, "provider": "resend", "id": resp.json().get("id")}

    if settings.brevo_api_key:
        sender_name, sender_email = _parse_sender(settings.email_from)
        resp = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": settings.brevo_api_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={
                "sender": {"name": sender_name, "email": sender_email},
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_body,
                "textContent": text_body,
            },
            timeout=10.0,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Brevo HTTP {resp.status_code}: {resp.text[:250]}")
        return {"sent": True, "provider": "brevo", "id": resp.json().get("messageId")}

    if settings.smtp_host and settings.smtp_user and settings.smtp_password:
        import socket

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.email_from
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
        # Prefer IPv4 address to avoid Errno 101 on hosts without outbound IPv6 routing.
        target_host = settings.smtp_host
        try:
            infos = socket.getaddrinfo(settings.smtp_host, settings.smtp_port, socket.AF_INET, socket.SOCK_STREAM)
            if infos:
                target_host = infos[0][4][0]
        except OSError:
            pass
        with smtplib.SMTP(timeout=10) as smtp:
            smtp._host = settings.smtp_host  # Preserve original hostname for STARTTLS certificate validation
            smtp.connect(target_host, settings.smtp_port)
            if settings.smtp_starttls:
                smtp.starttls()
            smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
        return {"sent": True, "provider": "smtp"}

    return {"sent": False, "provider": "unconfigured"}


def _sanitize_error(exc: Exception) -> str:
    """Strip anything that could contain credentials from error text."""
    msg = str(exc)
    for secret in (settings.smtp_password, settings.resend_api_key, settings.brevo_api_key):
        if secret:
            msg = msg.replace(secret, "***")
    return msg[:500]


def send_transactional_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    *,
    db: Session | None = None,
    user_id: str | None = None,
    category: str = "transactional",
    idempotency_key: str | None = None,
    background: bool = False,
) -> dict:
    """Send an email with logging, idempotency, and one retry.

    If `db` is provided, a row is written to `email_logs` and the user's
    notification preferences are honored (essential categories always send).
    If `background` is True, delivery happens on a daemon thread with its own
    DB session so the caller's request is not blocked by SMTP latency.
    """
    idem = idempotency_key or str(uuid.uuid4())

    if db is not None:
        existing = db.query(EmailLog).filter_by(idempotency_key=idem).first()
        if existing and existing.status == "sent":
            return {"sent": True, "provider": existing.provider or "unknown", "id": existing.provider_message_id, "duplicate": True}
        if existing:
            # Reuse failed/skipped record so retry does not hit unique constraint on idempotency_key
            idem = f"{idem}-retry-{uuid.uuid4().hex[:6]}"
        if not email_allowed(db, user_id, category):
            log = EmailLog(user_id=user_id, to_email=to_email, category=category, subject=subject, status="skipped", idempotency_key=idem, error="user preference disabled")
            db.add(log)
            db.flush()
            return {"sent": False, "provider": "skipped", "reason": "preference_disabled"}

    if background:
        def _job() -> None:
            try:
                with SessionLocal() as s:
                    send_transactional_email(
                        to_email, subject, html_body, text_body,
                        db=s, user_id=user_id, category=category,
                        idempotency_key=idem, background=False,
                    )
                    s.commit()
            except Exception as exc:  # noqa: BLE001 - never crash the worker thread
                logger.warning("Background email send failed (%s): %s", category, _sanitize_error(exc))

        threading.Thread(target=_job, daemon=True).start()
        return {"sent": True, "provider": "queued", "queued": True}

    if not email_configured():
        result = {"sent": False, "provider": "unconfigured"}
    else:
        result = {"sent": False, "provider": "unknown"}
        last_exc: Exception | None = None
        for attempt in range(MAX_RETRIES):
            try:
                result = _deliver(to_email, subject, html_body, text_body)
                break
            except Exception as exc:  # noqa: BLE001 - boundary for provider failures
                last_exc = exc
                result = {"sent": False, "provider": _active_provider_name(), "error": _sanitize_error(exc)}
                if attempt < MAX_RETRIES - 1:
                    time.sleep(RETRY_BACKOFF_SECONDS)
        if last_exc and not result.get("sent"):
            logger.warning("Email delivery failed to %s (%s): %s", to_email, category, _sanitize_error(last_exc))

    if db is not None:
        log = EmailLog(
            user_id=user_id,
            to_email=to_email,
            category=category,
            subject=subject,
            status="sent" if result.get("sent") else "failed",
            provider=result.get("provider"),
            provider_message_id=result.get("id"),
            error=result.get("error"),
            retry_count=MAX_RETRIES - 1 if not result.get("sent") and email_configured() else 0,
            idempotency_key=idem,
            sent_at=datetime.now(timezone.utc) if result.get("sent") else None,
        )
        db.add(log)
        db.flush()

    return result
