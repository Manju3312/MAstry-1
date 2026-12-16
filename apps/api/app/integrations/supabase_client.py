"""Supabase Storage REST adapter supporting modern sb_secret_ and service_role keys."""
from __future__ import annotations

import logging
import httpx
from app.core.config import settings

logger = logging.getLogger("mastry.supabase")


def _server_secret() -> str:
    return (settings.supabase_secret_key or settings.supabase_service_role_key or "").strip()


def storage_configured() -> bool:
    return bool(settings.supabase_url.strip() and _server_secret())


def upload_resume_object(object_path: str, content: bytes, content_type: str) -> dict:
    secret = _server_secret()
    base = settings.supabase_url.strip().rstrip("/")
    bucket = (settings.supabase_storage_bucket or "resumes").strip()
    if not (base and secret):
        return {"uploaded": False, "provider": "local"}

    url = f"{base}/storage/v1/object/{bucket}/{object_path}"
    try:
        resp = httpx.post(
            url,
            headers={
                "apikey": secret,
                "Authorization": f"Bearer {secret}",
                "Content-Type": content_type or "application/octet-stream",
                "x-upsert": "true",
            },
            content=content,
            timeout=15.0,
        )
        resp.raise_for_status()
        return {"uploaded": True, "provider": "supabase", "bucket": bucket, "path": object_path}
    except Exception as exc:
        logger.warning("Supabase Storage upload failed (falling back to local copy): %s", exc)
        return {"uploaded": False, "provider": "local", "error": str(exc)}


def create_signed_resume_url(object_path: str, expires_in: int = 3600) -> str | None:
    secret = _server_secret()
    base = settings.supabase_url.strip().rstrip("/")
    bucket = (settings.supabase_storage_bucket or "resumes").strip()
    if not (base and secret):
        return None
    try:
        resp = httpx.post(
            f"{base}/storage/v1/object/sign/{bucket}/{object_path}",
            headers={"apikey": secret, "Authorization": f"Bearer {secret}", "Content-Type": "application/json"},
            json={"expiresIn": expires_in},
            timeout=10.0,
        )
        resp.raise_for_status()
        signed = resp.json().get("signedURL")
        if signed:
            return signed if signed.startswith("http") else f"{base}/storage/v1{signed}"
        return None
    except Exception as exc:
        logger.warning("Failed to sign Supabase Storage URL: %s", exc)
        return None
