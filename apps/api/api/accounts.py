"""Customer accounts (BR-28): a customer signs up, or signs in again, with the tax code of their
business and a one-time code.

The tax code only finds the case; it is never stored, logged or sent to a model. The sandbox has no
SMS or email, so the code comes back in the response marked as a demo code; a deployment would send
it to the contact the bank holds for the business instead. A code lasts CODE_TTL, allows MAX_TRIES
wrong guesses, and works once. Challenges live in memory, like the case cache: a single API process.
"""

from __future__ import annotations

import hmac
import secrets
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from engine import DataStore
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from . import cases
from .users import DemoUser, check_access_code, customer

CODE_TTL = timedelta(minutes=10)
MAX_TRIES = 5

router = APIRouter(prefix="/api/accounts", tags=["session"])


@dataclass
class _Challenge:
    sme_id: str
    code: str
    expires_at: datetime
    tries: int = 0


_challenges: dict[str, _Challenge] = {}
_lock = threading.Lock()


class CodeRequest(BaseModel):
    tax_code: str = Field(min_length=1, max_length=32)
    access_code: str | None = None  # required when the server sets DEMO_ACCESS_CODE


class CodeSent(BaseModel):
    challenge_id: str
    expires_at: str
    demo_code: str  # the sandbox shows the code; a deployment would text or email it instead


class CodeCheck(BaseModel):
    challenge_id: str
    code: str = Field(min_length=1, max_length=12)


class SignedUp(BaseModel):
    user: DemoUser
    created: bool  # the account was made now, not on an earlier sign-in


@router.post("/code")
def request_code(body: CodeRequest) -> CodeSent:
    """Starts a sign-up or sign-in: finds the case by tax code and issues a one-time code. A tax code
    with no case gets no account; the customer contacts an RM, who opens cases."""
    check_access_code(body.access_code)
    store = DataStore()
    try:
        sme_id = store.sme_id_for_tax_code(body.tax_code)
    finally:
        store.close()
    if sme_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no case has this tax code; contact an RM")
    challenge_id, now = secrets.token_urlsafe(16), datetime.now(UTC)
    challenge = _Challenge(sme_id, f"{secrets.randbelow(10**6):06d}", now + CODE_TTL)
    with _lock:
        for key in [k for k, c in _challenges.items() if c.expires_at <= now]:
            del _challenges[key]
        _challenges[challenge_id] = challenge
    return CodeSent(challenge_id=challenge_id, expires_at=challenge.expires_at.isoformat(), demo_code=challenge.code)


@router.post("/verify")
def verify_code(body: CodeCheck, request: Request) -> SignedUp:
    """Checks the one-time code. The first success makes the customer's account; each success signs them in."""
    with _lock:
        challenge = _challenges.get(body.challenge_id)
        if challenge is None or challenge.expires_at <= datetime.now(UTC):
            _challenges.pop(body.challenge_id, None)
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "the code has expired; ask for a new one")
        if not hmac.compare_digest(body.code.strip().encode(), challenge.code.encode()):
            challenge.tries += 1
            if challenge.tries >= MAX_TRIES:
                del _challenges[body.challenge_id]
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "wrong code")
        del _challenges[body.challenge_id]
    created = cases.case_store().add_account(challenge.sme_id, datetime.now(UTC).isoformat())
    request.session.clear()
    request.session["account_sme_id"] = challenge.sme_id
    return SignedUp(user=customer(challenge.sme_id), created=created)
