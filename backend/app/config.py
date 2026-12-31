"""Configuration settings for ClimateGuard AI."""
from functools import lru_cache
from pathlib import Path
from typing import List, Union

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Backend application settings."""

    DATABASE_URL: str = "sqlite:///./climateguard.db"
    DATA_FILE: Path = Path("data/Karnataka_Ghats_Climate_Model_3.xlsx")
    DEMO_AS_OF: str = "2024-07-31"
    CORS_ORIGINS: Union[str, List[str]] = "http://localhost:5173"
    MQTT_ENABLED: bool = False
    MQTT_HOST: str = "localhost"
    MQTT_PORT: int = 1883
    COMMAND_HMAC_SECRET: str = "change-me"
    ANTHROPIC_API_KEY: str = ""
    LLM_MODEL: str = ""
    SARVAM_API_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=(str(BACKEND_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("DATABASE_URL", mode="after")
    @classmethod
    def resolve_database_url(cls, v: str) -> str:
        if v.startswith("sqlite:///") and not v.startswith("sqlite:////"):
            rel_path = v[len("sqlite:///"):]
            p = Path(rel_path)
            if not p.is_absolute():
                abs_path = (BACKEND_DIR / p).resolve()
                return f"sqlite:///{abs_path.as_posix()}"
        return v

    @field_validator("DATA_FILE", mode="after")
    @classmethod
    def resolve_data_file(cls, v: Union[Path, str]) -> Path:
        p = Path(v)
        if not p.is_absolute():
            return (BACKEND_DIR / p).resolve()
        return p.resolve()

    @property
    def cors_origins_list(self) -> List[str]:
        if isinstance(self.CORS_ORIGINS, list):
            return self.CORS_ORIGINS
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache()
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
