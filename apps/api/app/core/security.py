from __future__ import annotations

import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import jwt
from app.core.config import settings


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 240_000)
    return base64.b64encode(salt + digest).decode("ascii")


def verify_password(password: str, encoded: str) -> bool:
    try:
        raw = base64.b64decode(encoded.encode("ascii"))
        salt, expected = raw[:16], raw[16:]
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 240_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(user_id: str, account_type: str = "student") -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "role": account_type,
        "iss": settings.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    secrets_to_try: list[tuple[str, str | None]] = [(settings.jwt_secret, settings.jwt_issuer)]
    if settings.supabase_jwt_secret:
        secrets_to_try.append((settings.supabase_jwt_secret, None))
    last_err: Exception | None = None
    for secret, issuer in secrets_to_try:
        try:
            if issuer:
                return jwt.decode(token, secret, algorithms=["HS256"], issuer=issuer, options={"verify_aud": False})
            return jwt.decode(token, secret, algorithms=["HS256"], options={"verify_aud": False})
        except jwt.PyJWTError as exc:
            last_err = exc
    if settings.supabase_jwks_url:
        try:
            signing_key = _jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256"],
                options={"verify_aud": False},
            )
        except jwt.PyJWTError as exc:
            last_err = exc
    raise last_err or jwt.InvalidTokenError("Invalid token")
