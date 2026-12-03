"""Independent PTE vocabulary bank, populated only by the operator script."""

import sqlalchemy as sa
from alembic import op

revision = "pte_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "pte_words",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("word", sa.Text(), nullable=False),
        sa.Column("normalised_word", sa.Text(), nullable=False, unique=True),
        sa.Column("ipa", sa.String(120)),
        sa.Column("part_of_speech", sa.String(32), nullable=False),
        sa.Column("english_explanation", sa.Text(), nullable=False),
        sa.Column("example_sentence", sa.Text()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("length(trim(word)) > 0", name="ck_pte_bank_word"),
        sa.CheckConstraint(
            "length(trim(normalised_word)) > 0", name="ck_pte_bank_normalised"
        ),
        sa.CheckConstraint(
            "length(trim(english_explanation)) > 0", name="ck_pte_bank_meaning"
        ),
    )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
