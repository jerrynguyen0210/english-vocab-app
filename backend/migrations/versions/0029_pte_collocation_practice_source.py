"""Distinguish bank learning from practice of the account's learned collocations."""

import sqlalchemy as sa
from alembic import op

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("pte_collocation_batches") as batch:
        batch.add_column(
            sa.Column("source", sa.String(16), nullable=False, server_default="bank")
        )
        batch.create_check_constraint(
            "ck_pte_collocation_source", "source IN ('bank', 'learned')"
        )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
