#!/usr/bin/env bash
set -euo pipefail

# Usage: ./devops/manage_pte_database.sh [--docs-dir /path/to/pte/csvs]
BACKEND_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../backend" && pwd)
cd -- "$BACKEND_DIR"
if [[ -x .venv/bin/python ]]; then
    exec .venv/bin/python -m app.manage_pte_database "$@"
fi
exec python3 -m app.manage_pte_database "$@"
