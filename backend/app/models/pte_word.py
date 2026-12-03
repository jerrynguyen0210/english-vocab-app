"""Shared PTE vocabulary, per-user learning, and owned practice questions."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.pte_database import PteBankBase
from app.core.time import UTCDateTime


class PteWord(PteBankBase):
    __tablename__ = "pte_words"
    __table_args__ = (
        CheckConstraint("length(trim(word)) > 0", name="ck_pte_bank_word"),
        CheckConstraint(
            "length(trim(normalised_word)) > 0", name="ck_pte_bank_normalised"
        ),
        CheckConstraint(
            "length(trim(english_explanation)) > 0", name="ck_pte_bank_meaning"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    word: Mapped[str] = mapped_column(Text)
    normalised_word: Mapped[str] = mapped_column(Text, unique=True)
    ipa: Mapped[str | None] = mapped_column(String(120))
    part_of_speech: Mapped[str] = mapped_column(String(32))
    english_explanation: Mapped[str] = mapped_column(Text)
    example_sentence: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), server_default=func.now()
    )
