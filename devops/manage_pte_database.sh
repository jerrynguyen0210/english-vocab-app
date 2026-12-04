#!/usr/bin/env bash
set -euo pipefail

# Usage: ./devops/manage_pte_database.sh [--docker] [--docs-dir /path/to/pte/csvs]
BACKEND_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../backend" && pwd)
cd -- "$BACKEND_DIR"
if [[ ${1:-} == --docker ]]; then
    shift
    # A temporary management container shares the configured databases. Only the
    # public source folder is mounted, read-only; migrations must already be applied.
    exec docker compose --project-directory "$BACKEND_DIR" \
        -f "${BACKEND_COMPOSE_FILE:-$BACKEND_DIR/docker-compose.yml}" \
        run --rm --no-deps --entrypoint python \
        --volume "$BACKEND_DIR/../docs/pte:/docs/pte:ro" \
        api -m app.manage_pte_database --docs-dir /docs/pte "$@"
fi
if [[ -x .venv/bin/python ]]; then
    exec .venv/bin/python -m app.manage_pte_database "$@"
fi
exec python3 -m app.manage_pte_database "$@"
