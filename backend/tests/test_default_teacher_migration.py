"""The new teacher default applies only to newly created accounts."""

import uuid

from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData, Table, Uuid, create_engine, null
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import User


def test_migration_preserves_existing_choices_and_sets_database_default(
    api_database_url, monkeypatch
):
    monkeypatch.setenv("DATABASE_URL", api_database_url)
    get_settings.cache_clear()
    engine = create_engine(api_database_url)
    try:
        config = Config("alembic.ini")
        command.upgrade(config, "0031")
        legacy_id, selected_id, new_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
        with engine.begin() as connection:
            for user_id, email, teacher in [
                (legacy_id, "legacy@example.test", null()),
                (selected_id, "selected@example.test", "teacher-02"),
            ]:
                connection.execute(
                    User.__table__.insert().values(
                        id=user_id,
                        email=email,
                        password_hash="placeholder",
                        selected_teacher_id=teacher,
                    )
                )
        command.upgrade(config, "head")
        command.upgrade(config, "head")
        # Reflection has no ORM insert default, so this checks the database default.
        users = Table("users", MetaData(), autoload_with=engine)
        users.c.id.type = Uuid()
        with engine.begin() as connection:
            connection.execute(
                users.insert().values(
                    id=new_id, email="new@example.test", password_hash="placeholder"
                )
            )
        with Session(engine) as db:
            assert db.get(User, legacy_id).selected_teacher_id is None
            assert db.get(User, selected_id).selected_teacher_id == "teacher-02"
            assert db.get(User, new_id).selected_teacher_id == "teacher-01"
    finally:
        engine.dispose()
        get_settings.cache_clear()
