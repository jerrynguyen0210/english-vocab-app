"""Make learned collocations due immediately until their first practice answer."""

import sqlalchemy as sa
from alembic import op

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    learned = sa.table(
        "user_pte_collocation_learned",
        sa.column("user_id", sa.Uuid()),
        sa.column("collocation_id", sa.Uuid()),
        sa.column("learned_at", sa.DateTime(timezone=True)),
        sa.column("last_reviewed_at", sa.DateTime(timezone=True)),
        sa.column("due_at", sa.DateTime(timezone=True)),
        sa.column("repetitions", sa.Integer()),
        sa.column("interval_days", sa.Integer()),
    )
    questions = sa.table(
        "pte_collocation_questions",
        sa.column("user_id", sa.Uuid()),
        sa.column("collocation_id", sa.Uuid()),
        sa.column("practice_method", sa.String(16)),
        sa.column("answered_at", sa.DateTime(timezone=True)),
    )
    practiced = sa.exists(
        sa.select(1)
        .select_from(questions)
        .where(
            questions.c.user_id == learned.c.user_id,
            questions.c.collocation_id == learned.c.collocation_id,
            questions.c.practice_method.is_not(None),
            questions.c.answered_at.is_not(None),
        )
    )
    op.get_bind().execute(
        learned.update()
        .where(
            learned.c.repetitions == 1,
            learned.c.interval_days == 1,
            sa.or_(
                learned.c.last_reviewed_at == learned.c.learned_at,
                learned.c.last_reviewed_at.is_(None),
            ),
            ~practiced,
        )
        .values(
            repetitions=0,
            interval_days=0,
            due_at=learned.c.learned_at,
            last_reviewed_at=None,
        )
    )
    with op.batch_alter_table("user_pte_collocation_learned") as batch:
        batch.alter_column(
            "repetitions", existing_type=sa.Integer(), server_default="0"
        )
        batch.alter_column(
            "interval_days", existing_type=sa.Integer(), server_default="0"
        )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
