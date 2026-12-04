"""Academic collocations imported into the separate PTE bank."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.pte_database import PteBankBase
from app.core.time import UTCDateTime


class PteCollocation(PteBankBase):
    __tablename__ = "pte_collocations"
    __table_args__ = tuple(
        CheckConstraint(
            f"length(trim({field})) > 0", name=f"ck_pte_collocation_{field}"
        )
        for field in (
            "collocation",
            "normalised_collocation",
            "component_1",
            "component_1_pos",
            "component_2",
            "component_2_pos",
        )
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    collocation: Mapped[str] = mapped_column(Text)
    normalised_collocation: Mapped[str] = mapped_column(Text, unique=True)
    component_1: Mapped[str] = mapped_column(Text)
    component_1_pos: Mapped[str] = mapped_column(String(32))
    component_2: Mapped[str] = mapped_column(Text)
    component_2_pos: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), server_default=func.now()
    )
