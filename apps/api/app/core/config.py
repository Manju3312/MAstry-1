from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(_ROOT_ENV), extra="ignore")

    app_env: str = "development"
    app_name: str = "MAstry API"
    api_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./data/mastry.db"
    direct_url: str = ""

    jwt_secret: str = "mastry-local-development-secret-change-in-production-32chars"
    jwt_issuer: str = "mastry-platform"
    jwt_expire_minutes: int = 720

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

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    email_from: str = "noreply@mastry.in"
    resend_api_key: str = ""

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    demo_seed: bool = False
    enable_background_reminders: bool = True
    reminder_interval_seconds: int = 900


settings = Settings()
