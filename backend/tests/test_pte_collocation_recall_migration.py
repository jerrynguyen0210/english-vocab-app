"""Forward migration preserves learned content and initializes its recall schedule."""

import uuid
from datetime import UTC, datetime, timedelta

from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData, Table, Uuid, create_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import (
    PteCollocationBatch,
    PteCollocationQuestion,
    UserPteCollocationLearned,
)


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
        command.upgrade(config, "0030")
        practiced_id = uuid.uuid4()
        with Session(engine) as db:
            db.add(
                UserPteCollocationLearned(
                    user_id=user_id,
                    collocation_id=practiced_id,
                    word="abstract concept",
                    ipa="/test/",
                    part_of_speech="noun phrase",
                    example="An abstract concept.",
                    explanation="An idea.",
                    learned_at=learned_at,
                    last_reviewed_at=learned_at,
                    repetitions=1,
                    interval_days=1,
                    ease_factor=2.5,
                    due_at=learned_at + timedelta(days=1),
                )
            )
            db.add(
                PteCollocationQuestion(
                    user_id=user_id,
                    collocation_id=practiced_id,
                    word="abstract concept",
                    ipa="/test/",
                    part_of_speech="noun phrase",
                    example="An abstract concept.",
                    explanation="An idea.",
                    question="Choose the meaning.",
                    choices=["a", "b", "c", "d"],
                    correct_index=0,
                    selected_index=0,
                    answered_at=learned_at,
                    practice_method="sm2",
                )
            )
            db.commit()
        command.upgrade(config, "head")
        command.upgrade(config, "head")
        with Session(engine) as db:
            record = db.get(UserPteCollocationLearned, (user_id, collocation_id))
            assert record.word == "academic career"
            assert record.learned_at == learned_at
            assert record.last_reviewed_at is None
            assert record.due_at == learned_at
            assert record.repetitions == 0 and record.interval_days == 0
            assert record.ease_factor == 2.5
            practiced = db.get(UserPteCollocationLearned, (user_id, practiced_id))
            assert practiced.repetitions == 1 and practiced.interval_days == 1
            assert practiced.due_at == learned_at + timedelta(days=1)
            assert practiced.last_reviewed_at == learned_at
            batch = db.get(PteCollocationBatch, user_id)
            assert batch.id == batch_id and batch.recall_method == "yesterday"
    finally:
        engine.dispose()
        get_settings.cache_clear()
