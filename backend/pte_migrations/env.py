from alembic import context

from app.core.config import get_settings
from app.core.pte_database import PteBankBase
from app.models.pte_collocation import PteCollocation  # noqa: F401
from app.models.pte_word import PteWord  # noqa: F401

if get_settings().app_environment in {
    "preview",
    "production",
} and not context.config.attributes.get("backup_verified"):
    raise RuntimeError(
        "Use python -m app.migrate --pte: a pre-migration backup is required"
    )

connection = context.config.attributes.get("connection")
if connection is None:
    raise RuntimeError("Use python -m app.migrate --pte")
context.configure(
    connection=connection, target_metadata=PteBankBase.metadata, compare_type=True
)
with context.begin_transaction():
    context.run_migrations()
