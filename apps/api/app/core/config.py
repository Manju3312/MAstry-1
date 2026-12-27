from __future__ import annotations

import secrets
from pathlib import Path
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(_ROOT_ENV), extra="ignore")

    app_env: str = "development"
    app_name: str = "MHAstry API"
    api_prefix: str = "/api/v1"
    num_workers: int = 1

    database_url: str = "sqlite:///./data/mastry.db"
    direct_url: str = ""
    database_read_replica_url: str = ""  # Optional read replica for horizontal scaling

    jwt_secret: str = secrets.token_urlsafe(32)
    jwt_issuer: str = "mastry-platform"
    jwt_expire_minutes: int = 720
    expose_dev_otp: bool = False

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_jwks_url: str = ""
    supabase_storage_bucket: str = "resumes"

    web_origin: str = "http://localhost:3000"
    upload_dir: str = "./data/uploads"
    max_upload_mb: int = 10

    redis_url: str = ""
    llm_base_url: str = ""
    llm_model: str = ""
    llm_api_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = ""
    gemini_embedding_model: str = ""
    groq_api_key: str = ""
    groq_model: str = ""
    cohere_api_key: str = ""
    cohere_model: str = "command-a-plus-05-2026"
    cohere_rerank_model: str = "rerank-v4.0-fast"
    self_hosted_llm_base_url: str = ""
    self_hosted_llm_model: str = "Qwen/Qwen2.5-14B-Instruct"
    self_hosted_llm_api_key: str = ""
    ai_primary_provider: str = "groq"  # self_hosted | groq | cohere | gemini (auto-fails over)

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    email_from: str = "noreply@mastry.in"
    resend_api_key: str = ""
    brevo_api_key: str = ""

    demo_seed: bool = False
    demo_password: str = ""
    enable_background_reminders: bool = True
    reminder_interval_seconds: int = 900

    @property
    def primary_web_origin(self) -> str:
        """Return the first configured web origin (safe when WEB_ORIGIN is comma-separated for CORS)."""
        for part in (self.web_origin or "").split(","):
            clean = part.strip().rstrip("/")
            if clean:
                return clean
        return "http://localhost:3002"

    @model_validator(mode="after")
    def _production_guards(self) -> "Settings":
        if self.app_env.lower() != "production":
            return self
        if len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET must be a strong random secret (>=32 chars) when APP_ENV=production")
        if self.expose_dev_otp:
            raise ValueError("EXPOSE_DEV_OTP must be false when APP_ENV=production")
        if self.demo_seed:
            raise ValueError("DEMO_SEED must be false when APP_ENV=production")
        if self.demo_password:
            raise ValueError("DEMO_PASSWORD must not be set when APP_ENV=production")
        if "localhost" in self.web_origin or "127.0.0.1" in self.web_origin:
            raise ValueError("WEB_ORIGIN must be the public app URL when APP_ENV=production")
        if not (self.resend_api_key or self.brevo_api_key or (self.smtp_host and self.smtp_user and self.smtp_password)):
            raise ValueError("Email delivery (RESEND_API_KEY, BREVO_API_KEY, or SMTP_*) is required when APP_ENV=production")
        return self


settings = Settings()
