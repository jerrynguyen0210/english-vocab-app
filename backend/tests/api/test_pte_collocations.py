"""Collocation learning selects bank data, queues generation and grades owned answers."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.pte_database import get_pte_engine
from app.export_user import collect_user_data
from app.migrate import upgrade_database
from app.models import (
    PteCollocation,
    PteCollocationBatch,
    PteCollocationQuestion,
    UserPteCollocationLearned,
)
from app.schemas.common_words import GeneratedCommonQuestion
from app.schemas.pte_collocations import GeneratedCollocationQuestion
from app.services.pte_collocations import process_one

START = "/api/v1/pte-collocations/batches"
PRACTICE = "/api/v1/pte-collocations/practice/batches"


@pytest.fixture
def practice_generator(monkeypatch):
    calls = []

    def generate(words, **kwargs):
        calls.append(words)
        return [
            GeneratedCommonQuestion(
                common_word_id=word.id,
                question="Choose the meaning of the word.",
                choices=[
                    "An academic expression",
                    "A payment",
                    "A journey",
                    "A weather event",
                ],
                correct_index=0,
            )
            for word in words
        ]

    monkeypatch.setattr(
        "app.services.pte_collocations.generate_pte_questions", generate
    )
    return calls


def practice(api, count=3, headers=None, method="yesterday"):
    response = api[0].post(
        PRACTICE, headers=headers or api[2], json={"count": count, "method": method}
    )
    assert response.status_code == 202, response.text
    return response.json()


def poll(api, batch_id):
    response = api[0].get(f"{START}/{batch_id}", headers=api[2])
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture(autouse=True)
def bank(api, tmp_path, monkeypatch):
    monkeypatch.setenv("PTE_DATABASE_URL", f"sqlite:///{tmp_path}/collocations.db")
    get_settings.cache_clear()
    get_pte_engine.cache_clear()
    upgrade_database(pte=True)
    engine = get_pte_engine()
    with Session(engine) as db:
        db.add_all(
            [
                PteCollocation(
                    collocation=f"academic phrase {index}",
                    normalised_collocation=f"academic phrase {index}",
                    component_1="academic",
                    component_1_pos="adj",
                    component_2=f"phrase {index}",
                    component_2_pos="n",
                )
                for index in range(25)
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

    def generate(items, **kwargs):
        calls.append(items)
        return [
            GeneratedCollocationQuestion(
                collocation_id=item.id,
                ipa="/test/",
                part_of_speech="noun phrase",
                example=f"We use {item.collocation} in research.",
                explanation="An academic expression.",
                question="Choose the meaning of the collocation.",
                choices=[
                    "An academic expression",
                    "A financial payment",
                    "A weather event",
                    "A form of transport",
                ],
                correct_index=0,
            )
            for item in items
        ]

    monkeypatch.setattr(
        "app.services.pte_collocations.generate_collocation_questions", generate
    )
    return calls


def start(api, count=3):
    client, _, owner, *_ = api
    response = client.post(START, headers=owner, json={"count": count})
    assert response.status_code == 202, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def ready(api, count=3):
    queued = start(api, count)
    assert process_one(api[1].get_bind())
    response = api[0].get(f"{START}/{queued['id']}", headers=api[2])
    assert response.status_code == 200, response.text
    return response.json()


def answer(api, question_id, index=0, headers=None):
    return api[0].post(
        f"/api/v1/pte-collocations/questions/{question_id}/answer",
        headers=headers or api[2],
        json={"selected_index": index},
    )


@pytest.mark.parametrize("count", [1, 13, 50])
def test_requested_count_samples_unique_bank_rows_and_resumes(
    api, bank, generator, count
):
    response = ready(api, count)
    questions = response["questions"]
    assert len(questions) == min(count, 25)
    assert all(len(call) <= 10 for call in generator)
    selected = [item.id for call in generator for item in call]
    assert len(set(selected)) == len(selected)
    with Session(bank) as db:
        assert set(selected) <= set(db.scalars(select(PteCollocation.id)))
    assert start(api, count) == response
    for question in questions:
        assert "correctIndex" not in question and "correct_index" not in question
        assert question["explanation"] != "An academic expression."


@pytest.mark.parametrize("count", [0, -1, 51, True, 1.2, "3", None])
def test_invalid_counts_are_rejected_before_queueing(api, count):
    client, db, owner, *_ = api
    assert client.post(START, headers=owner, json={"count": count}).status_code == 422
    assert db.scalar(select(func.count()).select_from(PteCollocationBatch)) == 0


def test_answers_are_owned_idempotent_and_recorded_without_bank_access(
    api, bank, generator
):
    client, db, owner, other, *_ = api
    batch = ready(api, 2)
    first, second = batch["questions"]
    assert answer(api, first["id"], headers=other).status_code == 404
    assert client.get(f"{START}/{batch['id']}", headers=other).status_code == 404
    correct = answer(api, first["id"])
    assert correct.json() == {
        "result": "correct",
        "correctIndex": 0,
        "explanation": "An academic expression.",
    }
    assert answer(api, first["id"]).json() == correct.json()
    assert answer(api, first["id"], 1).status_code == 409
    with Session(bank) as bank_db:
        bank_db.execute(delete(PteCollocation))
        bank_db.commit()
    assert answer(api, second["id"], 2).json()["result"] == "incorrect"
    assert (
        client.get(f"{START}/{batch['id']}", headers=owner).json()["status"]
        == "complete"
    )
    db.expire_all()
    records = list(db.scalars(select(PteCollocationQuestion)))
    assert all(record.answered_at is not None for record in records)


def test_only_correct_answers_save_learned_collocations_once_per_user(api, generator):
    _, db, _, other, *_ = api
    question = ready(api, 1)["questions"][0]
    question_id = question["id"]
    assert answer(api, question_id, 1).json()["result"] == "incorrect"
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 0
    assert answer(api, question_id, 0).status_code == 409
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 0

    original = db.get(PteCollocationQuestion, uuid.UUID(question_id))
    owner_id = original.user_id

    def another_question(user_id):
        record = PteCollocationQuestion(
            user_id=user_id,
            collocation_id=original.collocation_id,
            word=original.word,
            ipa=original.ipa,
            part_of_speech=original.part_of_speech,
            example=original.example,
            explanation="Another explanation.",
            question=original.question,
            choices=original.choices,
            correct_index=0,
        )
        db.add(record)
        db.commit()
        return str(record.id)

    correct_id = another_question(owner_id)
    assert answer(api, correct_id, 0).json()["result"] == "correct"
    learned = db.get(UserPteCollocationLearned, (owner_id, original.collocation_id))
    assert learned.word == original.word
    assert learned.ipa == original.ipa
    assert learned.example == original.example
    assert learned.part_of_speech == original.part_of_speech
    assert learned.explanation == "Another explanation."
    first_learned = learned.learned_at
    assert (
        first_learned
        == db.get(PteCollocationQuestion, uuid.UUID(correct_id)).answered_at
    )
    assert answer(api, correct_id, 0).status_code == 200
    assert answer(api, another_question(owner_id), 2).json()["result"] == "incorrect"
    assert answer(api, another_question(owner_id), 0).json()["result"] == "correct"
    db.refresh(learned)
    assert learned.learned_at == first_learned
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 1

    from app.models import User

    other_user_id = db.scalar(select(User.id).where(User.id != owner_id))
    assert (
        answer(api, another_question(other_user_id), headers=other).status_code == 200
    )
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 2
    assert len(collect_user_data(db, owner_id)["pte_collocation_learned"]) == 1


def test_failures_and_empty_bank_are_terminal_until_retry(
    api, bank, generator, monkeypatch
):
    def fail(*args, **kwargs):
        raise ValueError("private provider contents")

    monkeypatch.setattr(
        "app.services.pte_collocations.generate_collocation_questions", fail
    )
    failed = ready(api)
    assert failed["status"] == "failed"
    assert not process_one(api[1].get_bind())
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0
    with Session(bank) as db:
        db.execute(delete(PteCollocation))
        db.commit()
    retried = ready(api)
    assert retried["id"] != failed["id"] and retried["status"] == "failed"


def test_mismatched_output_never_saves_partial_questions(api, generator, monkeypatch):
    from app.services import pte_collocations

    generate = pte_collocations.generate_collocation_questions

    def mismatch(items, **kwargs):
        results = generate(items, **kwargs)
        results[0].collocation_id = uuid.uuid4()
        return results

    monkeypatch.setattr(pte_collocations, "generate_collocation_questions", mismatch)
    assert ready(api)["status"] == "failed"
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0


def test_later_chunk_failure_discards_the_entire_session(api, generator, monkeypatch):
    from app.services import pte_collocations

    generate = pte_collocations.generate_collocation_questions

    def fail_second_chunk(items, **kwargs):
        if generator:
            raise ValueError("Invalid provider response")
        return generate(items, **kwargs)

    monkeypatch.setattr(
        pte_collocations, "generate_collocation_questions", fail_second_chunk
    )
    assert ready(api, 13)["status"] == "failed"
    assert len(generator) == 1 and len(generator[0]) == 10
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0


def test_erasure_during_generation_prevents_late_question_writes(
    api, generator, monkeypatch
):
    from app.services import pte_collocations

    generate = pte_collocations.generate_collocation_questions

    def erase(items, **kwargs):
        assert api[0].delete("/api/v1/account", headers=api[2]).status_code == 204
        return generate(items, **kwargs)

    monkeypatch.setattr(pte_collocations, "generate_collocation_questions", erase)
    start(api)
    assert process_one(api[1].get_bind())
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0
    assert api[1].scalar(select(func.count()).select_from(PteCollocationBatch)) == 0


def test_late_worker_cannot_write_over_replacement_count(api, generator, monkeypatch):
    from app.services import pte_collocations

    generate = pte_collocations.generate_collocation_questions
    replacements = []

    def replace(items, **kwargs):
        replacements.append(start(api, 4))
        return generate(items, **kwargs)

    monkeypatch.setattr(pte_collocations, "generate_collocation_questions", replace)
    queued = start(api, 3)
    process_one(api[1].get_bind())
    assert replacements[0]["id"] != queued["id"]
    assert replacements[0]["status"] == "pending"
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0


def test_expiry_auth_export_and_account_erasure(api, generator):
    client, db, owner, *_ = api
    assert client.post(START, json={"count": 3}).status_code == 401
    queued = start(api)
    batch = db.scalar(select(PteCollocationBatch))
    batch.status = "generating"
    batch.available_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert (
        client.get(f"{START}/{queued['id']}", headers=owner).json()["status"]
        == "failed"
    )
    prepared = ready(api)
    assert answer(api, prepared["questions"][0]["id"]).status_code == 200
    db.expire_all()
    data = collect_user_data(db, batch.user_id)
    assert len(data["pte_collocation_questions"]) == 3
    assert len(data["pte_collocation_learned"]) == 1
    assert client.delete("/api/v1/account", headers=owner).status_code == 204
    assert db.scalar(select(func.count()).select_from(PteCollocationBatch)) == 0
    assert db.scalar(select(func.count()).select_from(PteCollocationQuestion)) == 0
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 0


def test_practice_selects_only_owned_learned_collocations_without_bank_access(
    api,
    generator,
    practice_generator,
    monkeypatch,
):
    from app.models import User

    client, db, _owner, other, *_ = api
    learning = ready(api, 3)
    assert answer(api, learning["questions"][0]["id"]).status_code == 200
    assert answer(api, learning["questions"][1]["id"], 1).status_code == 200
    learned = db.scalar(select(UserPteCollocationLearned))
    first_learned = learned.learned_at
    other_id = db.scalar(select(User.id).where(User.id != learned.user_id))
    db.add(
        UserPteCollocationLearned(
            user_id=other_id,
            collocation_id=uuid.uuid4(),
            word="other person's phrase",
            ipa="/test/",
            part_of_speech="noun phrase",
            example="Another example.",
            explanation="Another meaning.",
            learned_at=datetime.now(UTC),
        )
    )
    db.commit()

    def no_bank():
        raise AssertionError("Practice must not access the shared PTE bank")

    monkeypatch.setattr("app.services.pte_collocations.get_pte_engine", no_bank)
    queued = practice(api, 3)
    assert queued["id"] != learning["id"]
    assert practice(api, 3)["id"] == queued["id"]
    assert process_one(db.get_bind())
    response = poll(api, queued["id"])
    assert len(response["questions"]) == 1
    assert response["questions"][0]["word"] == learned.word
    assert [word.id for chunk in practice_generator for word in chunk] == [
        learned.collocation_id
    ]
    assert practice(api, 3) == response
    assert client.get(f"{START}/{queued['id']}", headers=other).status_code == 404
    assert (
        answer(api, response["questions"][0]["id"], 1).json()["result"] == "incorrect"
    )
    db.refresh(learned)
    assert learned.learned_at == first_learned
    next_batch = practice(api, 3)
    assert process_one(db.get_bind())
    assert (
        answer(api, poll(api, next_batch["id"])["questions"][0]["id"]).json()["result"]
        == "correct"
    )
    db.refresh(learned)
    assert learned.learned_at == first_learned
    assert db.scalar(select(func.count()).select_from(UserPteCollocationLearned)) == 2


def test_practice_empty_collection_completes_without_llm_or_bank_fallback(
    api, practice_generator
):
    queued = practice(api)
    assert process_one(api[1].get_bind())
    assert poll(api, queued["id"])["status"] == "complete"
    assert poll(api, queued["id"])["questions"] == []
    assert not practice_generator
    assert api[0].post(PRACTICE, json={"count": 3}).status_code == 401


def test_invalid_practice_generation_fails_without_partial_questions(
    api, generator, monkeypatch
):
    learning = ready(api, 1)
    answer(api, learning["questions"][0]["id"])
    monkeypatch.setattr(
        "app.services.pte_collocations.generate_pte_questions",
        lambda *args, **kwargs: [],
    )
    queued = practice(api)
    assert process_one(api[1].get_bind())
    assert poll(api, queued["id"])["status"] == "failed"
    assert api[1].scalar(select(func.count()).select_from(PteCollocationQuestion)) == 1


@pytest.fixture
def recall_clock(monkeypatch):
    from app.services import pte_collocations

    clock = [datetime(2026, 12, 4, 10, tzinfo=UTC)]

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return clock[0] if tz else clock[0].replace(tzinfo=None)

    monkeypatch.setattr(pte_collocations, "datetime", Clock)
    return clock


def test_yesterday_is_rolling_24_hours_and_scoped_to_current_user(
    api, practice_generator, recall_clock
):
    from app.models import User

    db = api[1]
    owner = db.scalar(select(User.id).where(User.email == "owner@example.com"))
    other = db.scalar(select(User.id).where(User.id != owner))
    now = recall_clock[0]
    expected = set()
    for age, user_id in [
        (timedelta(hours=23), owner),
        (timedelta(hours=24), owner),
        (timedelta(hours=24, microseconds=1), owner),
        (timedelta(seconds=-1), owner),
        (timedelta(hours=2), other),
    ]:
        record = UserPteCollocationLearned(
            user_id=user_id,
            collocation_id=uuid.uuid4(),
            word="academic phrase",
            ipa="/test/",
            part_of_speech="noun phrase",
            example="An academic phrase.",
            explanation="An expression.",
            learned_at=now - age,
            due_at=now + timedelta(days=1),
        )
        db.add(record)
        if user_id == owner and timedelta(0) <= age <= timedelta(hours=24):
            expected.add(record.collocation_id)
    db.commit()
    queued = practice(api, count=50)
    assert process_one(db.get_bind())
    assert len(poll(api, queued["id"])["questions"]) == 2
    assert {word.id for chunk in practice_generator for word in chunk} == expected
    recall_clock[0] += timedelta(hours=2)
    assert poll(api, queued["id"])["status"] == "complete"


def test_sm2_recall_due_selection_advancement_failure_and_idempotency(
    api, generator, practice_generator, recall_clock
):
    learning = ready(api, 1)
    answer(api, learning["questions"][0]["id"])
    db = api[1]
    learned = db.scalar(select(UserPteCollocationLearned))
    original_date = learned.learned_at
    assert learned.due_at == original_date
    assert learned.repetitions == 0
    assert learned.interval_days == 0
    assert learned.last_reviewed_at is None
    assert not practice_generator

    for expected_interval in [1, 6, 15]:
        db.refresh(learned)
        recall_clock[0] = learned.due_at
        queued = practice(api, method="sm2")
        assert process_one(db.get_bind())
        question = poll(api, queued["id"])["questions"][0]
        answer(api, question["id"])
        answer(api, question["id"])
        db.refresh(learned)
        assert learned.interval_days == expected_interval
        assert learned.due_at == recall_clock[0] + timedelta(days=expected_interval)
        assert learned.learned_at == original_date
        empty = practice(api, method="sm2")
        assert process_one(db.get_bind())
        assert poll(api, empty["id"])["status"] == "complete"

    recall_clock[0] = learned.due_at
    queued = practice(api, method="sm2")
    process_one(db.get_bind())
    question = poll(api, queued["id"])["questions"][0]
    answer(api, question["id"], 1)
    answer(api, question["id"], 1)
    db.refresh(learned)
    assert learned.repetitions == 0 and learned.interval_days == 0
    assert learned.ease_factor == pytest.approx(1.96)
    assert learned.due_at == recall_clock[0] + timedelta(minutes=10)
    recall_clock[0] = learned.due_at
    queued = practice(api, method="sm2")
    process_one(db.get_bind())
    answer(api, poll(api, queued["id"])["questions"][0]["id"])
    db.refresh(learned)
    assert learned.repetitions == 1 and learned.interval_days == 1
    assert learned.learned_at == original_date


def test_changing_recall_method_starts_new_batch_and_rejects_invalid_method(api):
    yesterday = practice(api)
    assert practice(api)["id"] == yesterday["id"]
    sm2 = practice(api, method="sm2")
    assert sm2["id"] != yesterday["id"]
    assert practice(api, method="sm2")["id"] == sm2["id"]
    assert (
        api[0]
        .post(PRACTICE, headers=api[2], json={"count": 3, "method": "all"})
        .status_code
        == 422
    )
