# syntax=docker/dockerfile:1
# One image: the API serves the built web app on port 8000. Cases live in /data (a volume).

# --- Web app. The API client is committed, so this stage needs no Python.
FROM oven/bun:1.4.5 AS web
WORKDIR /src
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/api-client/package.json packages/api-client/
COPY packages/engine/package.json packages/engine/
RUN bun install --frozen-lockfile
COPY packages/api-client packages/api-client
COPY apps/web apps/web
RUN cd apps/web && bunx --bun vite build

# --- API and engine.
FROM python:3.12-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.13.0 /uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv PATH=/app/.venv/bin:$PATH
WORKDIR /app
# Dependencies first, so a code change reuses this layer.
COPY pyproject.toml uv.lock ./
COPY packages/engine/pyproject.toml packages/engine/
COPY apps/api/pyproject.toml apps/api/
RUN uv sync --frozen --no-dev --package h4b-api --no-install-workspace
# Editable installs keep the source at /app, where the engine finds data/ and the API its prompt.
COPY packages/engine/engine packages/engine/engine
COPY apps/api/api apps/api/api
COPY apps/api/prompts apps/api/prompts
RUN uv sync --frozen --no-dev --package h4b-api
COPY data/working_capital.sqlite data/
COPY --from=web /src/apps/web/dist apps/web/dist

RUN useradd --system --uid 10001 h4b && mkdir /data && chown h4b /data
USER h4b
ENV H4B_ENV=prod H4B_APP_DB=/data/app.sqlite
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
