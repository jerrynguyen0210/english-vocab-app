"""Binary SM-2 recall, matching the app's correct/incorrect review policy."""

from datetime import datetime, timedelta
from math import ceil
from uuid import UUID

from sqlalchemy import Select, select

from app.models import UserPteCollocationLearned


def eligible_collocations(
    user_id: UUID, method: str, now: datetime
) -> Select[UserPteCollocationLearned]:
    statement = select(UserPteCollocationLearned).where(
        UserPteCollocationLearned.user_id == user_id
    )
    if method == "yesterday":
        return statement.where(
            UserPteCollocationLearned.learned_at >= now - timedelta(hours=24),
            UserPteCollocationLearned.learned_at <= now,
        )
    if method == "sm2":
        return statement.where(UserPteCollocationLearned.due_at <= now)
    raise ValueError("Unknown collocation recall method")


def schedule_recall(
    state: UserPteCollocationLearned, correct: bool, now: datetime
) -> None:
    repetitions, interval, ease = (
        state.repetitions,
        state.interval_days,
        state.ease_factor,
    )
    grade = 4 if correct else 1
    state.ease_factor = max(1.3, ease + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
    state.last_reviewed_at = now
    if correct:
        state.interval_days = (
            1
            if repetitions == 0
            else 6
            if repetitions == 1
            else min(36500, ceil(interval * ease))
        )
        state.repetitions = repetitions + 1
        state.due_at = now + timedelta(days=state.interval_days)
    else:
        state.repetitions = 0
        state.interval_days = 0
        state.due_at = now + timedelta(minutes=10)
