"""Shared PTE vocabulary, per-user learning, and owned practice questions."""

import uuid
from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.time import UTCDateTime


class UserPteWordProgress(Base):
    __tablename__ = "user_pte_word_progress"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    pte_word_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    last_presented_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    learned_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class PtePracticeQuestion(Base):
    __tablename__ = "pte_practice_questions"
    __table_args__ = (
        CheckConstraint(
            "correct_index BETWEEN 0 AND 3", name="ck_pte_practice_correct"
        ),
        CheckConstraint(
            "selected_index IS NULL OR selected_index BETWEEN 0 AND 3",
            name="ck_pte_practice_selected",
        ),
        CheckConstraint(
            "(selected_index IS NULL AND answered_at IS NULL) OR (selected_index IS NOT NULL AND answered_at IS NOT NULL)",
            name="ck_pte_practice_answer_pair",
        ),
        Index("ix_pte_practice_user", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    pte_word_id: Mapped[uuid.UUID] = mapped_column()
    question: Mapped[str] = mapped_column(Text)
    choices: Mapped[list[str]] = mapped_column(JSON)
    correct_index: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), server_default=func.now()
    )
    selected_index: Mapped[int | None]
    answered_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
