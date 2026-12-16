"""Transactional email delivery adapter (Resend HTTPS API and SMTP)."""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage
import httpx
from app.core.config import settings

logger = logging.getLogger("mastry.email")


def email_configured() -> bool:
    return bool(settings.resend_api_key or (settings.smtp_host and settings.smtp_user and settings.smtp_password))


def send_transactional_email(to_email: str, subject: str, html_body: str, text_body: str) -> dict:
    if settings.resend_api_key:
        try:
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
            resp.raise_for_status()
            return {"sent": True, "provider": "resend", "id": resp.json().get("id")}
        except Exception as exc:
            logger.exception("Resend delivery failed: %s", exc)
            return {"sent": False, "provider": "resend", "error": str(exc)}

    if settings.smtp_host and settings.smtp_user and settings.smtp_password:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.email_from
            msg["To"] = to_email
            msg.set_content(text_body)
            msg.add_alternative(html_body, subtype="html")
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                smtp.starttls()
                smtp.login(settings.smtp_user, settings.smtp_password)
                smtp.send_message(msg)
            return {"sent": True, "provider": "smtp"}
        except Exception as exc:
            logger.exception("SMTP delivery failed: %s", exc)
            return {"sent": False, "provider": "smtp", "error": str(exc)}

    return {"sent": False, "provider": "unconfigured"}
