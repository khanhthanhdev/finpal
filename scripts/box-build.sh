#!/usr/bin/env bash
# Builds the Box release into release/: the web app, the API and engine source, the case data,
# a start script and a pinned uv. Runs on Linux x64 (an Amp orb), from `amp boxes deploy`.
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf release
mkdir -p release/bin release/apps/web release/packages release/data
curl -LsSf https://astral.sh/uv/0.13.0/install.sh | env UV_UNMANAGED_INSTALL="$PWD/release/bin" sh
export PATH="$PWD/release/bin:$PATH"
if ! command -v bun >/dev/null; then
  curl -fsSL https://bun.sh/install | bash -s bun-v1.4.5
  export PATH="$HOME/.bun/bin:$PATH"
fi

bun install --frozen-lockfile
bun run build # turbo: OpenAPI -> client -> web build

cp pyproject.toml uv.lock release/
cp -r packages/engine release/packages/
cp -r apps/api release/apps/
cp -r apps/web/dist release/apps/web/
cp data/working_capital.sqlite release/data/
cp scripts/box-start.sh release/
find release -name __pycache__ -type d -prune -exec rm -rf {} +
