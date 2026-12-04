"""HTTP polling survives client timeouts and never duplicates generation."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.models import PtePracticeBatch, PtePracticeQuestion, PteWord, User
from app.schemas.common_words import GeneratedCommonQuestion
from app.services.errors import CommonGenerationUnavailable
from app.services.pte_batches import process_one
from app.services.pte_words import get_batch

START = "/api/v1/pte-words/batches"


@pytest.fixture(autouse=True)
def bank(api, tmp_path, monkeypatch):
    from sqlalchemy import inspect
    from sqlalchemy.orm import Session

    from app.core.config import get_settings
    from app.core.pte_database import get_pte_engine
    from app.migrate import upgrade_database

    monkeypatch.setenv("PTE_DATABASE_URL", f"sqlite:///{tmp_path}/pte.db")
    get_settings.cache_clear()
    get_pte_engine.cache_clear()
    upgrade_database(pte=True)
    engine = get_pte_engine()
    assert set(inspect(engine).get_table_names()) == {
        "alembic_version",
        "pte_words",
        "pte_collocations",
    }
    assert "pte_words" not in inspect(api[1].get_bind()).get_table_names()
    with Session(engine) as db:
        db.add_all(
            [
                PteWord(
                    word=f"word{i}",
                    normalised_word=f"word{i}",
                    part_of_speech="noun",
                    english_explanation=f"meaning{i}",
                )
                for i in range(20)
            ]
        )
        db.commit()
    yield engine
    engine.dispose()
    get_pte_engine.cache_clear()
    get_settings.cache_clear()


@pytest.fixture
def generator(monkeypatch):
    calls = []

    def generate(words, **kwargs):
        calls.append(words)
        return [
            GeneratedCommonQuestion(
                common_word_id=w.id,
                question=f"What is {w.word}?",
                choices=[w.english_explanation, "other", "another", "different"],
                correct_index=0,
            )
            for w in words
        ]

    monkeypatch.setattr("app.services.pte_words.generate_pte_questions", generate)
    return calls


def start(api):
    client, _, owner, *_ = api
    response = client.post(START, headers=owner)
    assert response.status_code == 202, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def status(api, batch_id):
    client, _, owner, *_ = api
    return client.get(f"{START}/{batch_id}", headers=owner)


def test_resume_queued_and_ready_batch_without_duplicate_generation(api, generator):
    _, db, *_ = api
    queued = start(api)
    assert queued["status"] == "pending" and queued["questions"] == []
    assert start(api)["id"] == queued["id"]
    assert not generator
    assert process_one(db.get_bind())
    ready = status(api, queued["id"])
    assert ready.status_code == 200
    assert ready.headers["cache-control"] == "no-store"
    assert ready.json()["status"] == "ready"
    assert len(ready.json()["questions"]) == 10
    assert all("correctIndex" not in q for q in ready.json()["questions"])
    assert start(api) == ready.json()
    assert not process_one(db.get_bind())
    assert len(generator) == 1


def test_resume_returns_only_unanswered_questions_and_next_batch_after_answers(
    api, generator
):
    client, db, owner, *_ = api
    queued = start(api)
    process_one(db.get_bind())
    questions = status(api, queued["id"]).json()["questions"]
    for question in questions:
        assert (
            client.post(
                f"/api/v1/pte-words/questions/{question['id']}/answer",
                headers=owner,
                json={"selected_index": 0},
            ).status_code
            == 200
        )
        remaining = start(api)
        if question != questions[-1]:
            assert remaining["id"] == queued["id"]
            assert question["id"] not in [q["id"] for q in remaining["questions"]]
    assert remaining["id"] != queued["id"]
    assert remaining["status"] == "pending"


def test_failed_generation_is_terminal_until_explicit_retry(api, monkeypatch):
    _, db, *_ = api

    def fail(*args, **kwargs):
        raise CommonGenerationUnavailable("Private provider details")

    monkeypatch.setattr("app.services.pte_batches.get_batch", fail)
    queued = start(api)
    process_one(db.get_bind())
    response = status(api, queued["id"])
    assert response.json()["status"] == "failed"
    assert "Private" not in response.text
    assert db.scalar(select(func.count()).select_from(PtePracticeQuestion)) == 0
    assert not process_one(db.get_bind())
    assert start(api)["id"] != queued["id"]


def test_generation_remains_resumable_while_worker_is_running(
    api, generator, monkeypatch
):
    _, db, *_ = api
    queued = start(api)

    def during_generation(session, user, *, batch_id):
        assert status(api, batch_id).json()["status"] == "generating"
        assert start(api)["id"] == str(batch_id)
        return get_batch(session, user, batch_id=batch_id)

    monkeypatch.setattr("app.services.pte_batches.get_batch", during_generation)
    process_one(db.get_bind())
    assert status(api, queued["id"]).json()["status"] == "ready"
    assert len(generator) == 1


def test_expired_worker_cannot_persist_after_retry(api, generator):
    _, db, *_ = api
    queued = start(api)
    batch = db.scalar(select(PtePracticeBatch))
    batch.status = "generating"
    batch.available_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert status(api, queued["id"]).json()["status"] == "failed"
    new_batch = start(api)
    user = db.get(User, batch.user_id)
    with pytest.raises(CommonGenerationUnavailable):
        get_batch(db, user, batch_id=uuid.UUID(queued["id"]))
    db.rollback()
    assert db.scalar(select(func.count()).select_from(PtePracticeQuestion)) == 0
    process_one(db.get_bind())
    assert status(api, new_batch["id"]).json()["status"] == "ready"


def test_polling_is_owned_and_account_erasure_removes_batch(api, generator):
    client, db, owner, other, *_ = api
    queued = start(api)
    assert client.get(f"{START}/{queued['id']}", headers=other).status_code == 404
    assert client.get(f"{START}/{queued['id']}").status_code == 401
    assert client.post(START).status_code == 401
    assert client.delete("/api/v1/account", headers=owner).status_code == 204
    assert not process_one(db.get_bind())
    assert db.scalar(select(func.count()).select_from(PtePracticeBatch)) == 0


def test_late_worker_cannot_overwrite_replacement_batch(api, generator, monkeypatch):
    from app.services import pte_words

    _, db, *_ = api
    queued = start(api)
    generate = pte_words.generate_pte_questions
    replacement = []

    def expire_during_generation(words, **kwargs):
        batch = db.scalar(select(PtePracticeBatch))
        batch.available_at = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()
        replacement.append(start(api))
        return generate(words, **kwargs)

    monkeypatch.setattr(pte_words, "generate_pte_questions", expire_during_generation)
    process_one(db.get_bind())
    assert replacement[0]["id"] != queued["id"]
    assert status(api, replacement[0]["id"]).json()["status"] == "pending"
    assert db.scalar(select(func.count()).select_from(PtePracticeQuestion)) == 0


def test_concurrent_starts_share_one_batch_on_postgres(api, generator):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from sqlalchemy.orm import Session

    from app.services.pte_batches import start_batch

    client, db, owner, *_ = api
    if db.get_bind().dialect.name != "postgresql":
        pytest.skip("Concurrent account locking requires PostgreSQL")
    user_id = uuid.UUID(client.get("/api/v1/auth/me", headers=owner).json()["id"])
    db.commit()
    barrier = Barrier(2)
    engine = db.get_bind()

    def submit():
        with Session(engine) as session:
            user = session.get(User, user_id)
            barrier.wait(timeout=5)
            return start_batch(session, user)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: submit(), range(2)))
    assert results[0].id == results[1].id
    assert not generator


def test_answers_are_owned_idempotent_and_keep_common_progress_separate(api, generator):
    from app.export_user import collect_user_data
    from app.models import UserCommonWordProgress, UserPteWordProgress

    client, db, owner, other, *_ = api
    batch = start(api)
    process_one(db.get_bind())
    question = status(api, batch["id"]).json()["questions"][0]
    path = f"/api/v1/pte-words/questions/{question['id']}/answer"
    assert (
        client.post(path, headers=other, json={"selected_index": 0}).status_code == 404
    )
    assert (
        client.post(path, headers=owner, json={"selected_index": 4}).status_code == 422
    )
    first = client.post(path, headers=owner, json={"selected_index": 0})
    assert first.status_code == 200 and first.json()["result"] == "correct"
    assert (
        client.post(path, headers=owner, json={"selected_index": 0}).json()
        == first.json()
    )
    assert (
        client.post(path, headers=owner, json={"selected_index": 1}).status_code == 409
    )
    assert (
        db.scalar(
            select(func.count())
            .select_from(UserPteWordProgress)
            .where(UserPteWordProgress.learned_at.is_not(None))
        )
        == 1
    )
    assert db.scalar(select(func.count()).select_from(UserCommonWordProgress)) == 0
    user_id = uuid.UUID(client.get("/api/v1/auth/me", headers=owner).json()["id"])
    exported = collect_user_data(db, user_id)
    assert len(exported["pte_practice_questions"]) == 10
    assert client.delete("/api/v1/account", headers=owner).status_code == 204
    assert db.scalar(select(func.count()).select_from(UserPteWordProgress)) == 0
    assert db.scalar(select(func.count()).select_from(PtePracticeQuestion)) == 0


def test_empty_pte_bank_fails_without_generating_new_vocabulary(api, bank, generator):
    from sqlalchemy import delete
    from sqlalchemy.orm import Session

    with Session(bank) as session:
        session.execute(delete(PteWord))
        session.commit()
    queued = start(api)
    process_one(api[1].get_bind())
    assert status(api, queued["id"]).json()["status"] == "failed"
    assert not generator
