from engine import RULE_SET_VERSION
from engine.workflow import Rejected
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from starlette.middleware.sessions import SessionMiddleware

from . import accounts, agent, cases, discovery, users
from .settings import settings

s = settings()
if s.h4b_otlp_endpoint:
    agent.enable_tracing(s.h4b_otlp_endpoint, s.h4b_otlp_api_key)

app = FastAPI(
    title="H4B Working Capital Advisory API",
    version="0.1.0",
    # Operation ids become the generated client's function names: list_cases -> listCases.
    generate_unique_id_function=lambda route: route.name,
)
app.add_middleware(
    SessionMiddleware,
    secret_key=s.h4b_session_secret.get_secret_value(),
    session_cookie="h4b_session",
    same_site="lax",
    https_only=s.h4b_env == "prod" if s.h4b_cookie_secure is None else s.h4b_cookie_secure,
)
app.include_router(users.router)
app.include_router(accounts.router)
app.include_router(cases.router)
app.include_router(discovery.router)
app.middleware("http")(discovery.negotiate_markdown)
app.middleware("http")(discovery.add_link_headers)


class Health(BaseModel):
    status: str
    rule_set_version: str
    llm: str
    prompt_version: str


@app.get("/api/health", tags=["health"])
def health() -> Health:
    return Health(status="ok", rule_set_version=RULE_SET_VERSION, llm=s.h4b_llm, prompt_version=agent.PROMPT_VERSION)


@app.exception_handler(Rejected)
def rejected(_: Request, exc: Rejected) -> JSONResponse:
    """A workflow event the state machine refused; it is already in the case's audit log."""
    return JSONResponse(
        {"type": "about:blank", "title": "Event rejected", "status": 409, "detail": str(exc)},
        status_code=409,
        media_type="application/problem+json",
    )


# In production the API serves the built web app too, so one process listens on one port.
dist = s.h4b_web_dist.resolve()
if (dist / "index.html").is_file():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def web_app(path: str) -> FileResponse:
        if path.startswith("api/"):
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        file = (dist / path).resolve()
        if path and file.is_file() and file.is_relative_to(dist):
            return FileResponse(file)
        return FileResponse(dist / "index.html")  # client-side routes such as /cases/SME0009
