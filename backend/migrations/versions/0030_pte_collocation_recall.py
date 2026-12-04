"""Rolling 24-hour practice and per-collocation SM-2 schedules."""

import sqlalchemy as sa
from alembic import op

revision = "0030"
down_revision = "0029"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("pte_collocation_batches") as batch:
        batch.add_column(
            sa.Column(
                "recall_method",
                sa.String(16),
                nullable=False,
                server_default="yesterday",
            )
        )
        batch.create_check_constraint(
            "ck_pte_recall_method", "recall_method IN ('yesterday', 'sm2')"
        )
    with op.batch_alter_table("pte_collocation_questions") as batch:
        batch.add_column(sa.Column("practice_method", sa.String(16)))
        batch.create_check_constraint(
            "ck_pte_question_method",
            "practice_method IS NULL OR practice_method IN ('yesterday', 'sm2')",
        )
    with op.batch_alter_table("user_pte_collocation_learned") as batch:
        batch.add_column(
            sa.Column("repetitions", sa.Integer(), nullable=False, server_default="1")
        )
        batch.add_column(
            sa.Column("interval_days", sa.Integer(), nullable=False, server_default="1")
        )
        batch.add_column(
            sa.Column("ease_factor", sa.Float(), nullable=False, server_default="2.5")
        )
        batch.add_column(sa.Column("due_at", sa.DateTime(timezone=True)))
        batch.add_column(sa.Column("last_reviewed_at", sa.DateTime(timezone=True)))
        batch.create_check_constraint(
            "ck_pte_recall_schedule",
            "repetitions >= 0 AND interval_days >= 0 AND ease_factor >= 1.3",
        )
    learned = sa.table(
        "user_pte_collocation_learned",
        sa.column("learned_at", sa.DateTime(timezone=True)),
        sa.column("due_at", sa.DateTime(timezone=True)),
        sa.column("last_reviewed_at", sa.DateTime(timezone=True)),
    )
    connection = op.get_bind()
    due = (
        sa.func.datetime(learned.c.learned_at, "+1 day")
        if connection.dialect.name == "sqlite"
        else learned.c.learned_at + sa.text("INTERVAL '1 day'")
    )
    connection.execute(
        learned.update().values(due_at=due, last_reviewed_at=learned.c.learned_at)
    )
    with op.batch_alter_table("user_pte_collocation_learned") as batch:
        batch.alter_column(
            "due_at", existing_type=sa.DateTime(timezone=True), nullable=False
        )
        batch.create_index("ix_user_pte_collocation_learned_due_at", ["due_at"])


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
