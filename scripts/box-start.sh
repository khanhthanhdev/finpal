#!/bin/sh
# Starts the API, which also serves the web app, on a Box. The release is read-only, so Python
# and the locked packages go to HOME; the first start downloads them, later starts reuse them.
set -eu
cd "$(dirname "$0")"

export UV_CACHE_DIR="$HOME/.cache/uv"
export UV_PYTHON_INSTALL_DIR="$HOME/.local/share/uv/python"
export UV_PROJECT_ENVIRONMENT="$HOME/venv"
export H4B_APP_DB="${H4B_APP_DB:-$AMP_DEPLOYMENT_DATA_DIRECTORY/app.sqlite}"

bin/uv sync --frozen --no-dev --package h4b-api
exec "$UV_PROJECT_ENVIRONMENT/bin/uvicorn" api.main:app --host 0.0.0.0 --port "$PORT"
