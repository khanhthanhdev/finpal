import os

# Tests never call a real model, whatever a local .env sets. The environment outranks .env, and
# this runs before anything reads the settings (the agents read the output mode on import).
os.environ["H4B_LLM"] = "mock"
os.environ["LLM_OUTPUT_MODE"] = "tool"

import pytest
from api.settings import settings


@pytest.fixture(autouse=True)
def no_access_code(monkeypatch):
    """Tests sign in without the access code a local .env may set; the gate's own tests set one."""
    monkeypatch.setattr(settings(), "demo_access_code", None)
