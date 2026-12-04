"""Owned collocation learning batches and question snapshots."""

import sqlalchemy as sa
from alembic import op

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "pte_collocation_batches",
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("id", sa.Uuid(), nullable=False, unique=True),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("question_ids", sa.JSON(), nullable=False),
        sa.Column("available_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("count BETWEEN 1 AND 50", name="ck_pte_collocation_count"),
        sa.CheckConstraint(
            "status IN ('pending', 'generating', 'ready', 'complete', 'failed')",
            name="ck_pte_collocation_status",
        ),
    )
    op.create_index(
        "ix_pte_collocation_batches_available_at",
        "pte_collocation_batches",
        ["available_at"],
    )
    op.create_table(
        "pte_collocation_questions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("collocation_id", sa.Uuid(), nullable=False),
        sa.Column("word", sa.Text(), nullable=False),
        sa.Column("ipa", sa.String(120), nullable=False),
        sa.Column("part_of_speech", sa.String(80), nullable=False),
        sa.Column("example", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("choices", sa.JSON(), nullable=False),
        sa.Column("correct_index", sa.Integer(), nullable=False),
        sa.Column("selected_index", sa.Integer()),
        sa.Column("answered_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("correct_index BETWEEN 0 AND 3", name="ck_pte_cq_correct"),
        sa.CheckConstraint(
            "selected_index IS NULL OR selected_index BETWEEN 0 AND 3",
            name="ck_pte_cq_selected",
        ),
        sa.CheckConstraint(
            "(selected_index IS NULL AND answered_at IS NULL) OR (selected_index IS NOT NULL AND answered_at IS NOT NULL)",
            name="ck_pte_cq_answer_pair",
        ),
    )
    op.create_index(
        "ix_pte_collocation_questions_user_id", "pte_collocation_questions", ["user_id"]
    )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
