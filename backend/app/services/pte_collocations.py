"""Durable random collocation selection, LLM preparation and owned answer grading."""

import logging
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal, cast

from sqlalchemy import Engine, func, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.pte_database import get_pte_engine
from app.llm.openrouter_collocations import generate_collocation_questions
from app.llm.openrouter_pte import generate_pte_questions
from app.llm.openrouter_review import ReviewError
from app.models import (
    PteCollocation,
    PteCollocationBatch,
    PteCollocationQuestion,
    User,
    UserPteCollocationLearned,
)
from app.schemas.common_words import (
    BankWord,
    CommonAnswerResult,
    CommonBatchStatus,
    CommonQuestion,
    GeneratedCommonBatch,
)
from app.schemas.pte_collocations import (
    BankCollocation,
    GeneratedCollocationBatch,
    GeneratedCollocationQuestion,
)
from app.services.accounts import lock_account, lock_account_by_id
from app.services.errors import (
    CommonGenerationUnavailable,
    CommonQuestionNotFound,
    ReviewConflict,
    ServiceError,
)
from app.services.pte_collocation_recall import eligible_collocations, schedule_recall
from app.services.teachers import generation_model

logger = logging.getLogger(__name__)


def expire_jobs(db: Session, user_id: uuid.UUID | None = None) -> None:
    statement = update(PteCollocationBatch).where(
        PteCollocationBatch.status == "generating",
        PteCollocationBatch.available_at <= datetime.now(UTC),
    )
    if user_id is not None:
        statement = statement.where(PteCollocationBatch.user_id == user_id)
    db.execute(statement.values(status="failed"))


def batch_status(db: Session, batch: PteCollocationBatch) -> CommonBatchStatus:
    questions = []
    if batch.status == "ready":
        records = db.scalars(
            select(PteCollocationQuestion).where(
                PteCollocationQuestion.id.in_(
                    [uuid.UUID(value) for value in batch.question_ids]
                ),
                PteCollocationQuestion.user_id == batch.user_id,
                PteCollocationQuestion.answered_at.is_(None),
            )
        )
        eligible_ids = None
        if batch.source == "learned":
            eligible_ids = {
                row.collocation_id
                for row in db.scalars(
                    eligible_collocations(
                        batch.user_id, batch.recall_method, datetime.now(UTC)
                    )
                )
            }
        by_id = {
            str(record.id): CommonQuestion(
                id=record.id,
                word=record.word,
                ipa=record.ipa,
                partOfSpeech=record.part_of_speech,
                example=record.example,
                explanation="Choose the meaning of the collocation.",
                question=record.question,
                choices=record.choices,
            )
            for record in records
            if eligible_ids is None or record.collocation_id in eligible_ids
        }
        questions = [by_id[value] for value in batch.question_ids if value in by_id]
    status = batch.status
    if status == "ready" and not questions:
        status = "complete"
    return CommonBatchStatus(
        id=batch.id,
        status=cast(
            Literal["pending", "generating", "ready", "complete", "failed"], status
        ),
        questions=questions,
    )


def start_batch(
    db: Session,
    user: User,
    count: int,
    *,
    source: Literal["bank", "learned"] = "bank",
    method: Literal["yesterday", "sm2"] = "yesterday",
) -> CommonBatchStatus:
    if source == "bank":
        get_pte_engine()
    lock_account(db, user)
    expire_jobs(db, user.id)
    batch = db.get(PteCollocationBatch, user.id, populate_existing=True)
    if (
        batch is not None
        and batch.count == count
        and batch.source == source
        and batch.recall_method == method
    ):
        result = batch_status(db, batch)
        if result.status in {"pending", "generating", "ready"}:
            db.commit()
            return result
    if batch is None:
        batch = PteCollocationBatch(user_id=user.id)
        db.add(batch)
    batch.id = uuid.uuid4()
    batch.count = count
    batch.source = source
    batch.recall_method = method
    batch.status = "pending"
    batch.question_ids = []
    batch.available_at = datetime.now(UTC)
    db.commit()
    return batch_status(db, batch)


def read_batch(db: Session, user: User, batch_id: uuid.UUID) -> CommonBatchStatus:
    batch = db.scalar(
        select(PteCollocationBatch).where(
            PteCollocationBatch.user_id == user.id,
            PteCollocationBatch.id == batch_id,
        )
    )
    if batch is None:
        raise CommonQuestionNotFound("Collocation batch not found")
    expire_jobs(db, user.id)
    db.refresh(batch)
    if batch.id != batch_id:
        raise CommonQuestionNotFound("Collocation batch not found")
    result = batch_status(db, batch)
    db.commit()
    return result


def generate_batch(db: Session, user_id: uuid.UUID, batch_id: uuid.UUID) -> None:
    batch = db.scalar(
        select(PteCollocationBatch).where(PteCollocationBatch.id == batch_id)
    )
    user = db.get(User, user_id)
    if batch is None or user is None or batch.status != "generating":
        return
    count, teacher_id = batch.count, user.selected_teacher_id
    model = generation_model(user)
    settings = get_settings()
    deadline = time.monotonic() + settings.common_words_timeout_seconds
    if batch.source == "learned":
        words = [
            BankWord(
                id=row.collocation_id,
                word=row.word,
                ipa=row.ipa,
                part_of_speech=row.part_of_speech,
                english_explanation=row.explanation,
                example_sentence=row.example,
            )
            for row in db.scalars(
                eligible_collocations(user_id, batch.recall_method, datetime.now(UTC))
                .order_by(
                    UserPteCollocationLearned.due_at
                    if batch.recall_method == "sm2"
                    else func.random()
                )
                .limit(count)
            )
        ]
        db.commit()
        prepared = prepare_learned_questions(words, model=model, deadline=deadline)
        selected = {word.id: word.word for word in words}
    else:
        prepared, selected = prepare_bank_questions(
            db, count, model=model, deadline=deadline
        )
    lock_account_by_id(db, user_id)
    db.refresh(user)
    batch = db.scalar(
        select(PteCollocationBatch)
        .where(PteCollocationBatch.user_id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if (
        batch is None
        or batch.id != batch_id
        or batch.status != "generating"
        or batch.available_at <= datetime.now(UTC)
        or user.selected_teacher_id != teacher_id
    ):
        raise CommonGenerationUnavailable(
            "This collocation session changed. Please retry."
        )
    by_id = {question.collocation_id: question for question in prepared}
    if batch.source == "learned":
        eligible_ids = {
            row.collocation_id
            for row in db.scalars(
                eligible_collocations(user_id, batch.recall_method, datetime.now(UTC))
            )
        }
        selected = {key: word for key, word in selected.items() if key in eligible_ids}
    ids = []
    for collocation_id, word in selected.items():
        generated_question = by_id[collocation_id]
        record = PteCollocationQuestion(
            user_id=user_id,
            collocation_id=collocation_id,
            word=word,
            practice_method=batch.recall_method if batch.source == "learned" else None,
            **generated_question.model_dump(exclude={"collocation_id"}),
        )
        db.add(record)
        db.flush()
        ids.append(str(record.id))
    batch.question_ids = ids
    batch.status = "ready" if ids else "complete"
    db.commit()


def prepare_learned_questions(
    words: list[BankWord], *, model: str, deadline: float
) -> list[GeneratedCollocationQuestion]:
    settings = get_settings()
    prepared = []
    for offset in range(0, len(words), 10):
        chunk = words[offset : offset + 10]
        generated = generate_pte_questions(
            chunk,
            model=model,
            api_key=settings.openrouter_api_key.get_secret_value(),
            base_url=settings.openrouter_url,
            timeout=deadline - time.monotonic(),
        )
        questions = GeneratedCommonBatch(questions=generated).questions
        if len(questions) != len(chunk) or {q.common_word_id for q in questions} != {
            word.id for word in chunk
        }:
            raise ValueError("Incomplete learned collocation batch")
        by_id = {word.id: word for word in chunk}
        for question in questions:
            word = by_id[question.common_word_id]
            prepared.append(
                GeneratedCollocationQuestion(
                    collocation_id=word.id,
                    ipa=word.ipa,
                    part_of_speech=word.part_of_speech,
                    example=word.example_sentence,
                    explanation=word.english_explanation,
                    question="Choose the meaning of the collocation.",
                    choices=question.choices,
                    correct_index=question.correct_index,
                )
            )
    return prepared


def prepare_bank_questions(
    db: Session, count: int, *, model: str, deadline: float
) -> tuple[list[GeneratedCollocationQuestion], dict[uuid.UUID, str]]:
    settings = get_settings()
    # Sample distinct bank rows; never ask the LLM to invent or select vocabulary.
    with Session(get_pte_engine()) as bank_db:
        collocations = [
            BankCollocation.model_validate(row)
            for row in bank_db.scalars(
                select(PteCollocation).order_by(func.random()).limit(count)
            )
        ]
    db.commit()  # No account transaction/lock during provider I/O.
    if not collocations:
        raise CommonGenerationUnavailable(
            "No collocations available. Seed the PTE bank first."
        )
    prepared = []
    for offset in range(0, len(collocations), 10):
        chunk = collocations[offset : offset + 10]
        generated = generate_collocation_questions(
            chunk,
            model=model,
            api_key=settings.openrouter_api_key.get_secret_value(),
            base_url=settings.openrouter_url,
            timeout=deadline - time.monotonic(),
        )
        questions = GeneratedCollocationBatch(questions=generated).questions
        if len(questions) != len(chunk) or {q.collocation_id for q in questions} != {
            item.id for item in chunk
        }:
            raise ValueError("Incomplete collocation batch")
        prepared.extend(questions)
    return prepared, {item.id: item.collocation for item in collocations}


def process_one(engine: Engine) -> bool:
    now = datetime.now(UTC)
    with Session(engine) as db, db.begin():
        expire_jobs(db)
        batch = db.scalar(
            select(PteCollocationBatch)
            .where(
                PteCollocationBatch.status == "pending",
            )
            .order_by(PteCollocationBatch.available_at)
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        if batch is None:
            return False
        batch_id, user_id = batch.id, batch.user_id
        claimed = db.execute(
            update(PteCollocationBatch)
            .where(
                PteCollocationBatch.id == batch_id,
                PteCollocationBatch.status == "pending",
            )
            .values(
                status="generating",
                available_at=now
                + timedelta(
                    seconds=get_settings().common_words_timeout_seconds + 60,
                ),
            )
            .returning(PteCollocationBatch.id)
        ).scalar_one_or_none()
        if claimed is None:
            return False
    try:
        with Session(engine) as db:
            generate_batch(db, user_id, batch_id)
    except (ServiceError, ReviewError, ValueError):
        logger.warning("PTE collocation generation failed")
        with Session(engine) as db, db.begin():
            db.execute(
                update(PteCollocationBatch)
                .where(
                    PteCollocationBatch.id == batch_id,
                    PteCollocationBatch.status == "generating",
                )
                .values(status="failed")
            )
    return True


def answer_question(
    db: Session, user: User, question_id: uuid.UUID, selected_index: int
) -> CommonAnswerResult:
    lock_account(db, user)
    question = db.scalar(
        select(PteCollocationQuestion)
        .where(
            PteCollocationQuestion.id == question_id,
            PteCollocationQuestion.user_id == user.id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if question is None:
        raise CommonQuestionNotFound("Collocation question not found")
    if (
        question.selected_index is not None
        and question.selected_index != selected_index
    ):
        raise ReviewConflict("This question has already been answered")
    if question.answered_at is None:
        question.selected_index = selected_index
        question.answered_at = datetime.now(UTC)
        if selected_index == question.correct_index:
            learned = db.get(
                UserPteCollocationLearned, (user.id, question.collocation_id)
            )
            if learned is None:
                db.add(
                    UserPteCollocationLearned(
                        user_id=user.id,
                        collocation_id=question.collocation_id,
                        word=question.word,
                        ipa=question.ipa,
                        part_of_speech=question.part_of_speech,
                        example=question.example,
                        explanation=question.explanation,
                        learned_at=question.answered_at,
                        due_at=question.answered_at + timedelta(days=1),
                        last_reviewed_at=question.answered_at,
                    )
                )
        if question.practice_method is not None:
            learned = db.get(
                UserPteCollocationLearned, (user.id, question.collocation_id)
            )
            if learned is not None:
                schedule_recall(
                    learned,
                    selected_index == question.correct_index,
                    question.answered_at,
                )
    result = CommonAnswerResult(
        result="correct" if selected_index == question.correct_index else "incorrect",
        correctIndex=question.correct_index,
        explanation=question.explanation,
    )
    db.commit()
    return result
