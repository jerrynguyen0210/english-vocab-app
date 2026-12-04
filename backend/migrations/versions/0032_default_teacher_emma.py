"""Default new users to Emma Wilson without changing existing preferences."""

import sqlalchemy as sa
from alembic import op

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()
    sqlite = connection.dialect.name == "sqlite"
    legacy_alter = None
    if sqlite:
        # Batch replacement briefly removes users. Keep existing review-history
        # triggers intact while renaming its replacement back to the same name.
        legacy_alter = connection.exec_driver_sql("PRAGMA legacy_alter_table").scalar()
        connection.exec_driver_sql("PRAGMA legacy_alter_table=ON")
    try:
        with op.batch_alter_table("users") as batch:
            batch.alter_column(
                "selected_teacher_id",
                existing_type=sa.String(128),
                server_default="teacher-01",
            )
    finally:
        if sqlite:
            connection.exec_driver_sql(
                f"PRAGMA legacy_alter_table={int(legacy_alter or 0)}"
            )


def downgrade() -> None:
    raise RuntimeError("Deployment migrations are forward-only")
