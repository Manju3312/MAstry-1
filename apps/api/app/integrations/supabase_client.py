"""Official Supabase Python SDK adapter for Auth Admin sync and Storage."""
from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any, cast
import httpx
from supabase import Client, create_client
from app.core.config import settings

logger = logging.getLogger("mastry.supabase")


def _server_secret() -> str:
    return (settings.supabase_secret_key or settings.supabase_service_role_key or "").strip()


def _public_key() -> str:
    return (
        settings.supabase_publishable_key
        or settings.supabase_anon_key
        or _server_secret()
    ).strip()


def storage_configured() -> bool:
    return bool(settings.supabase_url.strip() and _server_secret())


def supabase_admin_configured() -> bool:
    return storage_configured()


@lru_cache(maxsize=4)
def _cached_admin_client(url: str, secret: str) -> Client:
    return create_client(url, secret)


def get_supabase_admin() -> Client | None:
    url = settings.supabase_url.strip()
    secret = _server_secret()
    if not (url and secret):
        return None
    return _cached_admin_client(url, secret)


def create_supabase_auth_user(
    email: str,
    password: str,
    full_name: str,
    account_type: str,
    email_confirm: bool = False,
    user_id: str | None = None,
    requested_role: str | None = None,
) -> str | None:
    client = get_supabase_admin()
    if not client:
        return None
    meta: dict[str, Any] = {"full_name": full_name, "account_type": "student"}
    if requested_role and requested_role in {"recruiter", "employer_admin", "institution_admin"}:
        meta["requested_role"] = requested_role
    elif account_type in {"recruiter", "employer", "institution"}:
        meta["requested_role"] = {
            "recruiter": "recruiter",
            "employer": "employer_admin",
            "institution": "institution_admin",
        }[account_type]
    payload: dict[str, Any] = {
        "email": email,
        "password": password,
        "email_confirm": email_confirm,
        "user_metadata": meta,
    }
    if user_id:
        payload["id"] = user_id
    try:
        res = client.auth.admin.create_user(cast(Any, payload))
        return res.user.id if res and res.user else None
    except Exception as exc:
        logger.warning("Supabase Auth admin create_user note (%s): %s", email, exc)
        return None


def confirm_supabase_auth_email(user_id: str) -> None:
    client = get_supabase_admin()
    if not client:
        return
    try:
        client.auth.admin.update_user_by_id(user_id, {"email_confirm": True})
    except Exception as exc:
        logger.warning("Supabase Auth email_confirm update skipped: %s", exc)


def update_supabase_auth_password(user_id: str, new_password: str) -> None:
    client = get_supabase_admin()
    if not client:
        return
    try:
        client.auth.admin.update_user_by_id(user_id, {"password": new_password})
    except Exception as exc:
        logger.warning("Supabase Auth password update skipped: %s", exc)


def sign_in_supabase_with_password(email: str, password: str) -> dict[str, str] | None:
    """Authenticate against Supabase GoTrue so auth.users.last_sign_in_at and auth.sessions update."""
    url = settings.supabase_url.strip().rstrip("/")
    apikey = _public_key()
    if not (url and apikey):
        return None
    try:
        res = httpx.post(
            f"{url}/auth/v1/token?grant_type=password",
            headers={"apikey": apikey, "Content-Type": "application/json"},
            json={"email": email.lower().strip(), "password": password},
            timeout=8.0,
        )
        if res.status_code != 200:
            logger.info("Supabase password grant returned %s for %s", res.status_code, email)
            return None
        data = res.json()
        access_token = data.get("access_token")
        refresh_token = data.get("refresh_token")
        user_obj = data.get("user") or {}
        if not (access_token and refresh_token):
            return None
        return {
            "access_token": str(access_token),
            "refresh_token": str(refresh_token),
            "user_id": str(user_obj.get("id") or ""),
        }
    except Exception as exc:
        logger.warning("Supabase password sign-in failed for %s: %s", email, exc)
        return None


def verify_supabase_access_token(access_token: str) -> dict[str, Any] | None:
    client = get_supabase_admin()
    if not client:
        return None
    try:
        res = client.auth.get_user(access_token)
        if not res or not res.user or not res.user.email:
            return None
        meta = res.user.user_metadata or {}
        return {
            "id": str(res.user.id),
            "email": res.user.email.lower().strip(),
            "full_name": str(meta.get("full_name") or meta.get("name") or res.user.email.split("@")[0]).strip(),
            "email_confirmed": bool(res.user.email_confirmed_at),
        }
    except Exception as exc:
        logger.warning("Supabase access token verification failed: %s", exc)
        return None


def delete_supabase_auth_user(user_id: str) -> None:
    client = get_supabase_admin()
    if not client:
        return
    try:
        client.auth.admin.delete_user(user_id)
    except Exception as exc:
        logger.warning("Supabase Auth cleanup skipped: %s", exc)


def upload_private_object(bucket: str, object_path: str, content: bytes, content_type: str) -> dict:
    client = get_supabase_admin()
    clean_bucket = bucket.strip()
    if not client:
        return {"uploaded": False, "provider": "local", "bucket": clean_bucket, "path": object_path}
    try:
        client.storage.from_(clean_bucket).upload(
            path=object_path,
            file=content,
            file_options={"content-type": content_type or "application/octet-stream", "upsert": "true"},
        )
        return {"uploaded": True, "provider": "supabase", "bucket": clean_bucket, "path": object_path}
    except Exception as exc:
        logger.warning("Supabase Storage upload failed for bucket %s: %s", clean_bucket, exc)
        return {"uploaded": False, "provider": "local", "bucket": clean_bucket, "path": object_path, "error": str(exc)}


def create_signed_private_url(bucket: str, object_path: str, expires_in: int = 300) -> str | None:
    client = get_supabase_admin()
    if not client or not object_path:
        return None
    try:
        res = client.storage.from_(bucket.strip()).create_signed_url(object_path, expires_in)
        if isinstance(res, dict):
            return res.get("signedURL") or res.get("signedUrl")
        return None
    except Exception as exc:
        logger.warning("Failed to sign URL for %s/%s: %s", bucket, object_path, exc)
        return None


def sync_supabase_trusted_role(user_id: str, account_type: str) -> None:
    """Persist server-verified role claim into app_metadata (never user_metadata)."""
    client = get_supabase_admin()
    if not client:
        return
    try:
        client.auth.admin.update_user_by_id(user_id, {"app_metadata": {"account_type": account_type}})
    except Exception as exc:
        logger.warning("Supabase app_metadata sync skipped: %s", exc)


def upload_resume_object(object_path: str, content: bytes, content_type: str) -> dict:
    return upload_private_object(settings.supabase_storage_bucket or "resumes", object_path, content, content_type)


def create_signed_resume_url(object_path: str, expires_in: int = 3600) -> str | None:
    return create_signed_private_url(settings.supabase_storage_bucket or "resumes", object_path, expires_in)


def delete_private_object(bucket: str, object_path: str) -> None:
    client = get_supabase_admin()
    if not client or not object_path:
        return
    try:
        client.storage.from_(bucket.strip()).remove([object_path])
    except Exception as exc:
        logger.warning("Supabase Storage delete skipped for %s/%s: %s", bucket, object_path, exc)
