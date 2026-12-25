"""Pytest bootstrap: strictly isolate test runs from live Supabase Auth, Storage, and PostgreSQL."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

_TEST_DB = Path(tempfile.gettempdir()) / f"mastry-pytest-{os.getpid()}.db"
os.environ["APP_ENV"] = "development"
os.environ["EXPOSE_DEV_OTP"] = "true"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ["DIRECT_URL"] = ""
os.environ["JWT_SECRET"] = "test-secret-for-mastry-platform-32-chars-minimum"
os.environ["DEMO_SEED"] = "true"
os.environ["DEMO_PASSWORD"] = "Demo@12345"
os.environ["ENABLE_BACKGROUND_REMINDERS"] = "false"
os.environ["UPLOAD_DIR"] = str(Path(tempfile.gettempdir()) / f"mastry-pytest-uploads-{os.getpid()}")

# Ensure unit/integration tests never call live Supabase Auth or Storage
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_PUBLISHABLE_KEY"] = ""
os.environ["SUPABASE_ANON_KEY"] = ""
os.environ["SUPABASE_SECRET_KEY"] = ""
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = ""
os.environ["SUPABASE_JWKS_URL"] = ""

# Never send real email or call paid AI providers from tests
os.environ["SMTP_HOST"] = ""
os.environ["SMTP_USER"] = ""
os.environ["SMTP_PASSWORD"] = ""
os.environ["RESEND_API_KEY"] = ""
os.environ["BREVO_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["LLM_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["COHERE_API_KEY"] = ""
