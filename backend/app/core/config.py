from functools import lru_cache
import json
from pathlib import Path
from typing import Annotated, List

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "தமிழ் TNPSC Academy"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = "dev-insecure-secret-key-change-in-production-min-32-chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    ADMIN_SEED_PASSWORD: str = ""
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15

    CORS_ORIGINS: Annotated[List[str], NoDecode] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    DATABASE_URL: str = ""

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    STORAGE_ROOT: str = str(BASE_DIR.parent / "storage")
    FRONTEND_DIST_DIR: str = str(BASE_DIR.parent / "frontend" / "dist")
    MAX_UPLOAD_SIZE_MB: int = 50
    ALLOWED_UPLOAD_EXTENSIONS: Annotated[List[str], NoDecode] = [".pdf"]

    RATE_LIMIT_DEFAULT: str = "120/minute"
    RATE_LIMIT_AUTH: str = "10/minute"
    RATE_LIMIT_LOGIN: str = "5/minute"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value):
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith("["):
                return [str(item).strip().rstrip("/") for item in json.loads(raw) if str(item).strip()]
            return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
        return value

    @field_validator("ALLOWED_UPLOAD_EXTENSIONS", mode="before")
    @classmethod
    def parse_extensions(cls, value):
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith("["):
                return [str(item).strip().lower() for item in json.loads(raw) if str(item).strip()]
            return [item.strip().lower() for item in raw.split(",") if item.strip()]
        return value

    @property
    def resolved_storage_root(self) -> Path:
        path = Path(self.STORAGE_ROOT)
        if not path.is_absolute():
            path = (BASE_DIR / path).resolve()
        return path

    @property
    def resolved_database_url(self) -> str:
        if self.DATABASE_URL and self.DATABASE_URL.strip():
            url = self.DATABASE_URL.strip()
            if url.startswith("postgres://"):
                return url.replace("postgres://", "postgresql+psycopg://", 1)
            if url.startswith("postgresql://") and "+" not in url.split("://", 1)[0]:
                return url.replace("postgresql://", "postgresql+psycopg://", 1)
            return url
        db_path = self.resolved_storage_root / "tamil_tnpsc.db"
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{db_path.as_posix()}"

    @property
    def is_sqlite(self) -> bool:
        return self.resolved_database_url.startswith("sqlite")

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() == "production"

    def validate_production_security(self) -> None:
        """Reject insecure default configuration when running in production."""
        if not self.is_production:
            return
        insecure_keys = {
            "dev-insecure-secret-key-change-in-production-min-32-chars",
            "change-me-to-a-long-random-secret-key-at-least-32-chars",
            "",
        }
        if self.SECRET_KEY.strip() in insecure_keys or len(self.SECRET_KEY.strip()) < 32:
            raise RuntimeError("Refusing to start in production with an insecure or short SECRET_KEY.")
        if "*" in self.CORS_ORIGINS:
            raise RuntimeError("Refusing to start in production with wildcard '*' in CORS_ORIGINS.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
