"""Owned collocation sessions and question snapshots in the account database."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import JSON, CheckConstraint, Float, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.time import UTCDateTime


class PteCollocationBatch(Base):
    __tablename__ = "pte_collocation_batches"
    __table_args__ = (
        CheckConstraint("count BETWEEN 1 AND 50", name="ck_pte_collocation_count"),
        CheckConstraint(
            "source IN ('bank', 'learned')", name="ck_pte_collocation_source"
        ),
        CheckConstraint(
            "recall_method IN ('yesterday', 'sm2')", name="ck_pte_recall_method"
        ),
        CheckConstraint(
            "status IN ('pending', 'generating', 'ready', 'complete', 'failed')",
            name="ck_pte_collocation_status",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    id: Mapped[uuid.UUID] = mapped_column(unique=True, default=uuid.uuid4)
    count: Mapped[int]
    recall_method: Mapped[str] = mapped_column(
        String(16), default="yesterday", server_default="yesterday"
    )
    source: Mapped[str] = mapped_column(
        String(16), default="bank", server_default="bank"
    )
    status: Mapped[str] = mapped_column(String(16), default="pending")
    question_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    available_at: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)


class PteCollocationQuestion(Base):
    __tablename__ = "pte_collocation_questions"
    __table_args__ = (
        CheckConstraint(
            "practice_method IS NULL OR practice_method IN ('yesterday', 'sm2')",
            name="ck_pte_question_method",
        ),
        CheckConstraint("correct_index BETWEEN 0 AND 3", name="ck_pte_cq_correct"),
        CheckConstraint(
            "selected_index IS NULL OR selected_index BETWEEN 0 AND 3",
            name="ck_pte_cq_selected",
        ),
        CheckConstraint(
            "(selected_index IS NULL AND answered_at IS NULL) OR "
            "(selected_index IS NOT NULL AND answered_at IS NOT NULL)",
            name="ck_pte_cq_answer_pair",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    collocation_id: Mapped[uuid.UUID]
    practice_method: Mapped[str | None] = mapped_column(String(16))
    word: Mapped[str] = mapped_column(Text)
    ipa: Mapped[str] = mapped_column(String(120))
    part_of_speech: Mapped[str] = mapped_column(String(80))
    example: Mapped[str] = mapped_column(Text)
    explanation: Mapped[str] = mapped_column(Text)
    question: Mapped[str] = mapped_column(Text)
    choices: Mapped[list[str]] = mapped_column(JSON)
    correct_index: Mapped[int]
    selected_index: Mapped[int | None]
    answered_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), server_default=func.now()
    )


class UserPteCollocationLearned(Base):
    __tablename__ = "user_pte_collocation_learned"
    __table_args__ = (
        CheckConstraint(
            "repetitions >= 0 AND interval_days >= 0 AND ease_factor >= 1.3",
            name="ck_pte_recall_schedule",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    collocation_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    word: Mapped[str] = mapped_column(Text)
    ipa: Mapped[str] = mapped_column(String(120))
    part_of_speech: Mapped[str] = mapped_column(String(80))
    example: Mapped[str] = mapped_column(Text)
    explanation: Mapped[str] = mapped_column(Text)
    learned_at: Mapped[datetime] = mapped_column(UTCDateTime())
    repetitions: Mapped[int] = mapped_column(default=1, server_default="1")
    interval_days: Mapped[int] = mapped_column(default=1, server_default="1")
    ease_factor: Mapped[float] = mapped_column(Float, default=2.5, server_default="2.5")
    due_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), default=lambda: datetime.now(UTC) + timedelta(days=1), index=True
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
