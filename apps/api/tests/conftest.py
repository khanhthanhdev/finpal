import pytest
from api.settings import settings


@pytest.fixture(autouse=True)
def no_access_code(monkeypatch):
    """Tests sign in without the access code a local .env may set; the gate's own tests set one."""
    monkeypatch.setattr(settings(), "demo_access_code", None)
