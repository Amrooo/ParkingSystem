#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements-server.txt
fi

export ANPR_TOKEN="${ANPR_ENGINE_TOKEN:-${ANPR_TOKEN:-}}"
exec .venv/bin/python -m uvicorn server:app --host 0.0.0.0 --port "${ANPR_PORT:-8600}"
