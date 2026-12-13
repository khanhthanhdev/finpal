"""Every setting the API reads, typed and checked once at start. Values come from the environment
or from a .env file at the repository root; .env.example lists them."""

from __future__ import annotations

from functools import cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
DEV_SECRET = "dev-only-not-a-secret"


class Settings(BaseSettings):
    # Empty values, as in a copied .env.example, keep the defaults.
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore", env_ignore_empty=True)

    h4b_env: Literal["dev", "prod"] = "dev"
    h4b_session_secret: SecretStr = SecretStr(DEV_SECRET)
    # Cases and their audit log. On a Box, set it under AMP_DEPLOYMENT_DATA_DIRECTORY.
    h4b_app_db: Path = REPO_ROOT / "var" / "app.sqlite"
    # Built web app the API serves in production; absent in development, where Vite serves it.
    h4b_web_dist: Path = REPO_ROOT / "apps" / "web" / "dist"

    h4b_llm: Literal["mock", "openai"] = "mock"
    llm_base_url: str | None = None
    llm_api_key: SecretStr | None = None
    llm_model: str | None = None
    llm_output_mode: Literal["tool", "native", "prompted"] = "tool"
    llm_temperature: float = 0.2

    # Phoenix or any OTLP/HTTP collector, such as http://localhost:6006/v1/traces. Unset: no tracing.
    h4b_otlp_endpoint: str | None = None

    @model_validator(mode="after")
    def _checks(self) -> Settings:
        if self.h4b_env == "prod" and self.h4b_session_secret.get_secret_value() == DEV_SECRET:
            raise ValueError("H4B_SESSION_SECRET must be set in prod")
        if self.h4b_llm == "openai" and not self.llm_model:
            raise ValueError("LLM_MODEL must be set when H4B_LLM=openai")
        return self


@cache
def settings() -> Settings:
    return Settings()
