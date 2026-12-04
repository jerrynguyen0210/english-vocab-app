"""Save collocations learned through correct answers per account."""

import sqlalchemy as sa
from alembic import op

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_pte_collocation_learned",
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("collocation_id", sa.Uuid(), primary_key=True),
        sa.Column("word", sa.Text(), nullable=False),
        sa.Column("ipa", sa.String(120), nullable=False),
        sa.Column("part_of_speech", sa.String(80), nullable=False),
        sa.Column("example", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("learned_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
