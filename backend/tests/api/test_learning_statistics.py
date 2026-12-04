"""Daily learning uses first-learned timestamps and account-local day boundaries."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.models import (
    CommonWord,
    ReviewAttempt,
    User,
    UserCommonWordProgress,
    UserPteCollocationLearned,
    UserPteWordProgress,
    Word,
)
from app.services.reviews.queries import learning_totals


def test_learned_today_uses_local_day_and_total_deduplicates_saved_words(api):
    _, db, *_ = api
    owner = db.scalar(select(User).where(User.email == "owner@example.com"))
    other = db.scalar(select(User).where(User.id != owner.id))
    owner.timezone = "Australia/Sydney"
    now = datetime(2026, 12, 4, 2, tzinfo=UTC)
    start = datetime(2026, 12, 3, 13, tzinfo=UTC)
    end = start + timedelta(days=1)
    for index, (user, learned_at) in enumerate(
        [
            (owner, start),
            (owner, start - timedelta(microseconds=1)),
            (owner, end),
            (owner, now),
            (owner, None),
            (other, now),
        ]
    ):
        word = CommonWord(
            word=f"term {index}",
            normalised_word=f"term {index}",
            part_of_speech="noun",
            english_explanation="A test meaning.",
        )
        db.add(word)
        db.flush()
        db.add(
            UserCommonWordProgress(
                user_id=user.id, common_word_id=word.id, learned_at=learned_at
            )
        )
    db.add_all(
        [
            Word(
                user_id=owner.id,
                word="term 0",
                english_explanation="A saved duplicate.",
            ),
            Word(
                user_id=owner.id, word="saved only", english_explanation="A saved word."
            ),
        ]
    )
    db.commit()
    assert learning_totals(db, owner, now) == {
        "learned_today_count": 2,
        "learned_count": 4,
        "total_count": 5,
    }
    assert learning_totals(db, other, now) == {
        "learned_today_count": 1,
        "learned_count": 1,
        "total_count": 1,
    }


def test_daily_counts_cover_all_modes_and_ignore_repeat_answers_and_other_users(api):
    _, db, *_ = api
    owner = db.scalar(select(User).where(User.email == "owner@example.com"))
    other = db.scalar(select(User).where(User.id != owner.id))
    owner.timezone = "UTC"
    now = datetime(2026, 12, 4, 12, tzinfo=UTC)
    yesterday = now - timedelta(days=1)
    for word, learned_at in [("common old", yesterday), ("shared term", now)]:
        common = CommonWord(
            word=word,
            normalised_word=word,
            part_of_speech="noun",
            english_explanation="Meaning.",
        )
        db.add(common)
        db.flush()
        db.add(
            UserCommonWordProgress(
                user_id=owner.id, common_word_id=common.id, learned_at=learned_at
            )
        )
    for user_id, word, learned_at in [
        (owner.id, "academic career", now),
        (owner.id, "abstract concept", yesterday),
        (owner.id, " Shared   TERM ", now),
        (other.id, "other collocation", now),
    ]:
        db.add(
            UserPteCollocationLearned(
                user_id=user_id,
                collocation_id=uuid.uuid4(),
                word=word,
                ipa="/test/",
                part_of_speech="noun phrase",
                example="An example.",
                explanation="Meaning.",
                learned_at=learned_at,
            )
        )
    for user_id, learned_at in [
        (owner.id, now),
        (owner.id, yesterday),
        (owner.id, None),
        (other.id, now),
    ]:
        db.add(
            UserPteWordProgress(
                user_id=user_id, pte_word_id=uuid.uuid4(), learned_at=learned_at
            )
        )
    for text, results in [
        ("saved new", [(now, "correct"), (now + timedelta(minutes=1), "correct")]),
        ("saved old", [(yesterday, "correct"), (now, "correct")]),
        ("wrong only", [(now, "incorrect")]),
        ("shared term", [(now, "correct")]),
    ]:
        word = Word(user_id=owner.id, word=text, english_explanation="Meaning.")
        db.add(word)
        db.flush()
        for reviewed_at, result in results:
            db.add(
                ReviewAttempt(
                    user_id=owner.id,
                    word_id=word.id,
                    typed_answer=text,
                    result=result,
                    reviewed_at=reviewed_at,
                    time_taken_ms=1,
                )
            )
    db.commit()
    totals = learning_totals(db, owner, now)
    assert totals["learned_today_count"] == 4
    assert totals["total_count"] == 9
    assert learning_totals(db, other, now)["learned_today_count"] == 2
