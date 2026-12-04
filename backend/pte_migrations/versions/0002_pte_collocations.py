"""Add academic collocations to the separate PTE bank."""

import sqlalchemy as sa
from alembic import op

revision = "pte_0002"
down_revision = "pte_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    fields = (
        "collocation",
        "normalised_collocation",
        "component_1",
        "component_1_pos",
        "component_2",
        "component_2_pos",
    )
    op.create_table(
        "pte_collocations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        *(
            sa.Column(
                field,
                sa.String(32) if field.endswith("_pos") else sa.Text(),
                nullable=False,
            )
            for field in fields
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("normalised_collocation"),
        *(
            sa.CheckConstraint(
                f"length(trim({field})) > 0", name=f"ck_pte_collocation_{field}"
            )
            for field in fields
        ),
    )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
