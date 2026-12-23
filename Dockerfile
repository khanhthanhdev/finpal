# syntax=docker/dockerfile:1
# One image: the API serves the built web app on port 8000. Cases live in /data (a volume).
# Base images are pinned by digest so a rebuild gets the same bytes; bump tag and digest together.

# --- Web app. The output is plain JS and CSS, so it builds once on the build machine's
# platform even for a multi-arch image. The API client is committed, so no Python here.
FROM --platform=$BUILDPLATFORM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS web
WORKDIR /src
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/api-client/package.json packages/api-client/
COPY packages/engine/package.json packages/engine/
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile
COPY packages/api-client packages/api-client
COPY apps/web apps/web
COPY packages/engine/engine/terms.vi.json packages/engine/engine/terms.en.json packages/engine/engine/
RUN cd apps/web && bunx --bun vite build

# --- Python environment. uv and its cache stay in this stage.
FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64 AS python
COPY --from=ghcr.io/astral-sh/uv:0.13.0@sha256:cdc6093146eb3ff6a40107b38f008b789e050e77ad87865e381d9917da55a168 /uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
# Dependencies first, so a code change reuses this layer.
COPY pyproject.toml uv.lock ./
COPY packages/engine/pyproject.toml packages/engine/
COPY apps/api/pyproject.toml apps/api/
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --package h4b-api --no-install-workspace
# Editable installs keep the source at /app, where the engine finds data/ and the API its prompt.
COPY packages/engine/engine packages/engine/engine
COPY apps/api/api apps/api/api
COPY apps/api/prompts apps/api/prompts
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --package h4b-api

# --- Runtime: the same Python base, with the environment and source at the same paths.
FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64
RUN groupadd --system --gid 10001 h4b \
    && useradd --system --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin h4b \
    && mkdir /data && chown 10001:10001 /data
WORKDIR /app
COPY --from=python /app /app
COPY data/working_capital.sqlite data/
COPY --from=web /src/apps/web/dist apps/web/dist

# Bytecode is compiled at build time and the code is owned by root, so nothing writes .pyc at run time.
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONFAULTHANDLER=1 \
    H4B_ENV=prod \
    H4B_APP_DB=/data/app.sqlite
USER 10001:10001
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"]
# Cases computed under another rule set refuse to replay, so the log is moved aside before the API opens it.
CMD ["sh", "-c", "python -m api.seed reset --if-stale && exec uvicorn api.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips '*'"]

# Last, so a new commit changes only this layer.
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.title="h4b" \
      org.opencontainers.image.description="Working-capital advisory: rule engine, API and web app" \
      org.opencontainers.image.source="https://github.com/khanhthanhdev/h4b" \
      org.opencontainers.image.revision="${GIT_COMMIT}"
