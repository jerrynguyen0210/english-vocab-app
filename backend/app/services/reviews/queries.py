"""User-scoped review queue queries and totals."""

import uuid
from datetime import datetime

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.text import normalise_word
from app.core.time import as_utc, local_day_bounds
from app.models import (
    CommonWord,
    ReviewAttempt,
    ReviewState,
    User,
    UserCommonWordProgress,
    UserPteCollocationLearned,
    UserPteWordProgress,
    Word,
)


def due_today(user: User, now: datetime) -> Select[ReviewState]:
    """Include overdue and all scheduled reviews before next local midnight."""
    _, end = local_day_bounds(now, user.timezone)
    return (
        select(ReviewState)
        .join(Word, Word.id == ReviewState.word_id)
        .where(Word.user_id == user.id, ReviewState.due_at < end)
        .order_by(ReviewState.due_at, ReviewState.word_id)
    )


def ready_to_review(user_id: uuid.UUID, now: datetime) -> Select[ReviewState]:
    return (
        select(ReviewState)
        .join(Word, Word.id == ReviewState.word_id)
        .where(Word.user_id == user_id, ReviewState.due_at <= as_utc(now))
        .order_by(ReviewState.due_at, ReviewState.word_id)
    )


def review_totals(db: Session, user: User, now: datetime) -> dict[str, int]:
    """Non-sensitive totals distinguish an empty bank and nothing due."""
    return {
        "saved_count": db.scalar(
            select(func.count()).select_from(Word).where(Word.user_id == user.id)
        )
        or 0,
        "due_count": db.scalar(
            select(func.count()).select_from(
                due_today(user, now).order_by(None).subquery()
            )
        )
        or 0,
        # Deprecated compatibility field for older clients; never decreases.
        # Sessions are bounded to 50 items, but daily reviews are unlimited.
        "daily_remaining": 50,
    }


def learning_totals(db: Session, user: User, now: datetime) -> dict[str, int]:
    """Combine first learning across modes; preserve the legacy Common count."""
    learned = (
        select(CommonWord.normalised_word)
        .join(
            UserCommonWordProgress,
            UserCommonWordProgress.common_word_id == CommonWord.id,
        )
        .where(
            UserCommonWordProgress.user_id == user.id,
            UserCommonWordProgress.learned_at.is_not(None),
        )
    )
    saved = select(Word.normalised_word).where(Word.user_id == user.id)
    first_learned: dict[tuple[str, str], datetime] = {}

    def remember(key: tuple[str, str], learned_at: datetime) -> None:
        previous = first_learned.get(key)
        if previous is None or learned_at < previous:
            first_learned[key] = learned_at

    for text, learned_at in db.execute(
        learned.add_columns(UserCommonWordProgress.learned_at)
    ):
        remember(("text", text), learned_at)
    for text, learned_at in db.execute(
        select(
            UserPteCollocationLearned.word, UserPteCollocationLearned.learned_at
        ).where(UserPteCollocationLearned.user_id == user.id)
    ):
        remember(("text", normalise_word(text)), learned_at)
    for word_id, learned_at in db.execute(
        select(UserPteWordProgress.pte_word_id, UserPteWordProgress.learned_at).where(
            UserPteWordProgress.user_id == user.id,
            UserPteWordProgress.learned_at.is_not(None),
        )
    ):
        # PTE word identities live in a separate bank. Summary counts must remain
        # available without connecting to that database.
        if learned_at is not None:
            remember(("pte-word", str(word_id)), learned_at)
    for text, learned_at in db.execute(
        select(Word.normalised_word, func.min(ReviewAttempt.reviewed_at))
        .join(ReviewAttempt, ReviewAttempt.word_id == Word.id)
        .where(
            Word.user_id == user.id,
            ReviewAttempt.user_id == user.id,
            ReviewAttempt.result == "correct",
        )
        .group_by(Word.normalised_word)
    ):
        remember(("text", text), learned_at)
    start, end = local_day_bounds(now, user.timezone)
    all_entries = set(first_learned) | {("text", text) for text in db.scalars(saved)}
    return {
        "learned_today_count": sum(
            start <= learned_at < end for learned_at in first_learned.values()
        ),
        "learned_count": db.scalar(select(func.count()).select_from(learned.subquery()))
        or 0,
        "total_count": len(all_entries),
    }
