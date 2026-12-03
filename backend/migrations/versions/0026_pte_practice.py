"""PTE practice state; vocabulary lives in a physically separate database."""

import sqlalchemy as sa
from alembic import op

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_pte_word_progress",
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "pte_word_id",
            sa.Uuid(),
            primary_key=True,
        ),
        sa.Column("last_presented_at", sa.DateTime(timezone=True)),
        sa.Column("learned_at", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "pte_practice_questions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "pte_word_id",
            sa.Uuid(),
            nullable=False,
        ),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("choices", sa.JSON(), nullable=False),
        sa.Column("correct_index", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("selected_index", sa.Integer()),
        sa.Column("answered_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "correct_index BETWEEN 0 AND 3", name="ck_pte_practice_correct"
        ),
        sa.CheckConstraint(
            "selected_index IS NULL OR selected_index BETWEEN 0 AND 3",
            name="ck_pte_practice_selected",
        ),
        sa.CheckConstraint(
            "(selected_index IS NULL AND answered_at IS NULL) OR (selected_index IS NOT NULL AND answered_at IS NOT NULL)",
            name="ck_pte_practice_answer_pair",
        ),
    )
    op.create_index("ix_pte_practice_user", "pte_practice_questions", ["user_id"])
    op.create_table(
        "pte_practice_batches",
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("id", sa.Uuid(), nullable=False, unique=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("question_ids", sa.JSON(), nullable=False),
        sa.Column("available_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'generating', 'ready', 'complete', 'failed')",
            name="ck_pte_batch_status",
        ),
    )
    op.create_index(
        "ix_pte_practice_batches_available_at",
        "pte_practice_batches",
        ["available_at"],
    )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
