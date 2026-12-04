"""Forward migration preserves learned content and initializes its recall schedule."""

import uuid
from datetime import UTC, datetime, timedelta

from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData, Table, Uuid, create_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import PteCollocationBatch, UserPteCollocationLearned


def test_existing_learned_rows_get_due_dates_without_resetting_content(
    api_database_url, monkeypatch
):
    monkeypatch.setenv("DATABASE_URL", api_database_url)
    get_settings.cache_clear()
    engine = create_engine(api_database_url)
    try:
        config = Config("alembic.ini")
        command.upgrade(config, "0029")
        metadata = MetaData()
        users = Table("users", metadata, autoload_with=engine)
        learned = Table("user_pte_collocation_learned", metadata, autoload_with=engine)
        batches = Table("pte_collocation_batches", metadata, autoload_with=engine)
        # SQLite reflects UUID storage as CHAR; keep typed UUID binds in this test.
        for table in (users, learned, batches):
            for column in table.c:
                if column.name in {"id", "user_id", "collocation_id"}:
                    column.type = Uuid()
        user_id, collocation_id, batch_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
        learned_at = datetime(2026, 12, 1, 10, tzinfo=UTC)
        with engine.begin() as connection:
            connection.execute(
                users.insert().values(
                    id=user_id,
                    email="migration@example.test",
                    password_hash="placeholder",
                    timezone="UTC",
                )
            )
            connection.execute(
                learned.insert().values(
                    user_id=user_id,
                    collocation_id=collocation_id,
                    word="academic career",
                    ipa="/test/",
                    part_of_speech="noun phrase",
                    example="Her academic career began.",
                    explanation="A working life in education.",
                    learned_at=learned_at,
                )
            )
            connection.execute(
                batches.insert().values(
                    user_id=user_id,
                    id=batch_id,
                    count=3,
                    source="learned",
                    status="pending",
                    question_ids=[],
                    available_at=learned_at,
                )
            )
        command.upgrade(config, "head")
        command.upgrade(config, "head")
        with Session(engine) as db:
            record = db.get(UserPteCollocationLearned, (user_id, collocation_id))
            assert record.word == "academic career"
            assert record.learned_at == learned_at
            assert record.last_reviewed_at == learned_at
            assert record.due_at == learned_at + timedelta(days=1)
            assert record.repetitions == 1 and record.interval_days == 1
            assert record.ease_factor == 2.5
            batch = db.get(PteCollocationBatch, user_id)
            assert batch.id == batch_id and batch.recall_method == "yesterday"
    finally:
        engine.dispose()
        get_settings.cache_clear()
