"""Demo sign-in: a signed session cookie names one demo user, and the server reads the role from it.

There are no passwords; the sandbox has no real identities. What matters is that the client
never states its own role: every route takes the user from the session, so only an RM can fire
RM events and a customer can open their own case only.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel

Role = Literal["rm", "tham_dinh", "khach_hang"]


class DemoUser(BaseModel):
    id: str
    name: str
    role: Role
    sme_id: str | None = None  # the one case a customer may open


DEMO_USERS = {
    u.id: u
    for u in (
        DemoUser(id="rm-01", name="RM Chi nhánh 01", role="rm"),
        DemoUser(id="td-01", name="Chuyên viên thẩm định 01", role="tham_dinh"),
        DemoUser(id="kh-sme0009", name="Khách hàng SME0009", role="khach_hang", sme_id="SME0009"),
        DemoUser(id="kh-sme1091", name="Khách hàng SME1091", role="khach_hang", sme_id="SME1091"),
        DemoUser(id="kh-sme0007", name="Khách hàng SME0007", role="khach_hang", sme_id="SME0007"),
        DemoUser(id="kh-sme0071", name="Khách hàng SME0071", role="khach_hang", sme_id="SME0071"),
    )
}


def current_user(request: Request) -> DemoUser:
    user = DEMO_USERS.get(request.session.get("user_id", ""))
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "sign in first")
    return user


class SignIn(BaseModel):
    user_id: str


router = APIRouter(prefix="/api", tags=["session"])


@router.get("/demo-users")
def list_demo_users() -> list[DemoUser]:
    return list(DEMO_USERS.values())


@router.post("/session")
def sign_in(body: SignIn, request: Request) -> DemoUser:
    user = DEMO_USERS.get(body.user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"unknown demo user {body.user_id}")
    request.session["user_id"] = user.id
    return user


@router.delete("/session", status_code=status.HTTP_204_NO_CONTENT)
def sign_out(request: Request) -> Response:
    request.session.clear()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me")
def get_me(request: Request) -> DemoUser:
    return current_user(request)
