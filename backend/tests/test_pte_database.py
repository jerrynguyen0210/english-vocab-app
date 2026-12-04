"""PTE bank setup never silently falls back to the account database."""

import pytest
from sqlalchemy import inspect

from app.core.config import get_settings
from app.core.pte_database import get_pte_engine
from app.migrate import upgrade_database
from app.services.errors import CommonGenerationUnavailable


@pytest.fixture(autouse=True)
def engines():
    get_pte_engine.cache_clear()
    get_settings.cache_clear()
    yield
    get_pte_engine.cache_clear()
    get_settings.cache_clear()


def test_missing_configuration_fails_without_fallback(monkeypatch):
    monkeypatch.delenv("PTE_DATABASE_URL", raising=False)
    with pytest.raises(CommonGenerationUnavailable):
        get_pte_engine()


def test_same_database_is_rejected(monkeypatch):
    monkeypatch.setenv("PTE_DATABASE_URL", get_settings().database_url)
    get_settings.cache_clear()
    with pytest.raises(ValueError, match="separate database"):
        get_pte_engine()


def test_pte_migrations_are_separate_and_repeatable(tmp_path, monkeypatch):
    monkeypatch.setenv("PTE_DATABASE_URL", f"sqlite:///{tmp_path}/bank.db")
    upgrade_database(pte=True)
    upgrade_database(pte=True)
    engine = get_pte_engine()
    try:
        assert set(inspect(engine).get_table_names()) == {
            "alembic_version",
            "pte_words",
            "pte_collocations",
        }
    finally:
        engine.dispose()
