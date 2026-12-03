"""Physically separate, shared PTE vocabulary database (no account data)."""

from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings
from app.services.errors import CommonGenerationUnavailable


class PteBankBase(DeclarativeBase):
    pass


@lru_cache
def get_pte_engine() -> Engine:
    settings = get_settings()
    if not settings.pte_database_url:
        raise CommonGenerationUnavailable("PTE words are not configured yet.")
    bank_url = make_url(settings.pte_database_url)
    app_url = make_url(settings.database_url)
    if (bank_url.host, bank_url.port, bank_url.database) == (
        app_url.host,
        app_url.port,
        app_url.database,
    ):
        raise ValueError("PTE_DATABASE_URL must identify a separate database")
    return create_engine(settings.pte_database_url, pool_pre_ping=True)
