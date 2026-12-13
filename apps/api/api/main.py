import os

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.sessions import SessionMiddleware

from engine.workflow import Rejected

from . import cases, users

app = FastAPI(
    title="H4B Working Capital Advisory API",
    version="0.1.0",
    # Operation ids become the generated client's function names: list_cases -> listCases.
    generate_unique_id_function=lambda route: route.name,
)
app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ.get("H4B_SESSION_SECRET", "dev-only-not-a-secret"),
    session_cookie="h4b_session",
    same_site="lax",
)
app.include_router(users.router)
app.include_router(cases.router)


@app.exception_handler(Rejected)
def rejected(_: Request, exc: Rejected) -> JSONResponse:
    """A workflow event the state machine refused; it is already in the case's audit log."""
    return JSONResponse(
        {"type": "about:blank", "title": "Event rejected", "status": 409, "detail": str(exc)},
        status_code=409,
        media_type="application/problem+json",
    )
