#!/bin/sh
set -eu
# Failure exits the container before the API can serve against an old schema.
python -m app.migrate
if [ -n "${PTE_DATABASE_URL:-}" ]; then
    python -m app.migrate --pte
fi
exec "$@"
