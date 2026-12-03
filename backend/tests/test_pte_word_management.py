"""Operator menu reads the separate bank and scopes cleanup to PTE state."""

from datetime import UTC, datetime
from unittest.mock import Mock

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import manage_pte_words as menu
from app.core.config import Settings
from app.core.database import Base
from app.core.pte_database import PteBankBase
from app.models import (
    CommonWord,
    PtePracticeQuestion,
    PteWord,
    User,
    UserPteWordProgress,
    Word,
)
from app.schemas.common_word_bank import GeneratedBankWord
from app.services.pte_word_management import (
    all_word_ids,
    bank_summary,
    browse_words,
    delete_bank_words,
    find_word,
    inspect_bank,
)


@pytest.fixture
def banks(tmp_path, monkeypatch):
    app_engine = create_engine(f"sqlite:///{tmp_path}/app.db")
    bank_engine = create_engine(f"sqlite:///{tmp_path}/pte.db")
    Base.metadata.create_all(app_engine)
    PteBankBase.metadata.create_all(bank_engine)
    monkeypatch.setattr(
        "app.services.pte_word_management.get_engine", lambda: app_engine
    )
    with Session(bank_engine) as db:
        entries = [
            PteWord(
                word=word,
                normalised_word=word.lower(),
                part_of_speech="noun",
                english_explanation=f"Meaning of {word}",
                example_sentence=f"An example of {word}.",
            )
            for word in ["Analysis", "Hypothesis"]
        ]
        db.add_all(entries)
        db.commit()
        ids = [word.id for word in entries]
    with Session(app_engine) as db:
        user = User(email="pte-menu@example.test", password_hash="placeholder")
        db.add(user)
        db.flush()
        db.add_all(
            [
                PtePracticeQuestion(
                    user_id=user.id,
                    pte_word_id=word_id,
                    question="Choose a meaning.",
                    choices=["a", "b", "c", "d"],
                    correct_index=0,
                )
                for word_id in ids
            ]
        )
        db.add_all(
            [
                UserPteWordProgress(
                    user_id=user.id, pte_word_id=word_id, learned_at=datetime.now(UTC)
                )
                for word_id in ids
            ]
        )
        db.add(
            Word(user_id=user.id, word="Analysis", english_explanation="Saved meaning")
        )
        db.add(
            CommonWord(
                word="Analysis",
                normalised_word="analysis",
                part_of_speech="noun",
                english_explanation="Common meaning",
            )
        )
        db.commit()
    settings = Settings(
        _env_file=None,
        database_url=str(app_engine.url),
        pte_database_url=str(bank_engine.url),
        secret_key="placeholder",
        openrouter_api_key="placeholder",
        openrouter_model="test/model",
    )
    yield bank_engine, app_engine, settings, ids
    bank_engine.dispose()
    app_engine.dispose()


def enter(monkeypatch, values):
    answers = iter(values)
    monkeypatch.setattr("builtins.input", lambda _: next(answers))


def test_counts_search_and_inspection_use_separate_bank(banks):
    bank, _, _, ids = banks
    assert bank_summary(bank) == {
        "words": 2,
        "questions": 2,
        "progress": 2,
        "learned": 2,
    }
    assert find_word(bank, " ANALYSIS ").id == ids[0]
    assert find_word(bank, str(ids[1])).word == "Hypothesis"
    assert [word.word for word in browse_words(bank, "hyp")[0]] == ["Hypothesis"]
    assert inspect_bank(bank).counts == {"Missing optional: ipa": 2}


def test_deletion_cleans_pte_state_and_preserves_common_and_saved_words(banks):
    bank, app, _, ids = banks
    result = delete_bank_words(bank, [ids[0], ids[0]])
    assert (result.words, result.questions, result.progress) == (1, 1, 1)
    assert bank_summary(bank)["words"] == 1
    with Session(app) as db:
        assert db.scalar(select(func.count()).select_from(CommonWord)) == 1
        assert db.scalar(select(func.count()).select_from(Word)) == 1
    assert find_word(bank, str(ids[1])) is not None


def test_cleanup_failure_preserves_bank_and_practice_state(banks, monkeypatch):
    from sqlalchemy.engine import Connection
    from sqlalchemy.sql.dml import Delete

    bank, _, _, ids = banks
    original = Connection.execute

    def execute(connection, statement, *args, **kwargs):
        if (
            isinstance(statement, Delete)
            and statement.table.name == "user_pte_word_progress"
        ):
            raise SQLAlchemyError("Synthetic failure")
        return original(connection, statement, *args, **kwargs)

    monkeypatch.setattr(Connection, "execute", execute)
    with pytest.raises(SQLAlchemyError):
        delete_bank_words(bank, ids)
    assert bank_summary(bank) == {
        "words": 2,
        "questions": 2,
        "progress": 2,
        "learned": 2,
    }


@pytest.mark.parametrize("confirmation,remaining", [("", 2), ("DELETE ALL 2", 0)])
def test_menu_clear_requires_exact_confirmation(
    banks, monkeypatch, confirmation, remaining
):
    bank, _, settings, _ = banks
    enter(monkeypatch, ["7", confirmation, "0"])
    menu.run_menu(bank, settings)
    assert bank_summary(bank)["words"] == remaining


def test_menu_generate_routes_to_pte_expert_generator(banks, monkeypatch, capsys):
    bank, _, settings, _ = banks
    generate = Mock(
        return_value=[
            GeneratedBankWord(
                word="Evaluate",
                part_of_speech="verb",
                english_explanation="To judge something carefully.",
                example_sentence="Evaluate the evidence.",
                ipa="/ɪˈvæljueɪt/",
            )
        ]
    )
    monkeypatch.setattr("app.services.pte_word_bank.generate_bank_words", generate)
    enter(monkeypatch, ["5", "1", "", "0"])
    menu.run_menu(bank, settings)
    assert generate.call_args.args == (1, ["analysis", "hypothesis"])
    assert "Saved 1/1 new PTE words" in capsys.readouterr().out
    assert bank_summary(bank)["words"] == 3


def test_menu_repairs_missing_ipa_without_changing_word_ids_or_progress(
    banks, monkeypatch
):
    bank, _, settings, ids = banks

    def repair(words, **kwargs):
        return [GeneratedBankWord(**{**word, "ipa": "/test/"}) for word in words]

    monkeypatch.setattr("app.services.pte_word_repair.repair_bank_words", repair)
    enter(monkeypatch, ["8", "yes", "0"])
    menu.run_menu(bank, settings)
    assert set(all_word_ids(bank)) == set(ids)
    assert inspect_bank(bank).counts == {}
    assert bank_summary(bank)["learned"] == 2


def test_main_uses_pte_engine_and_session_model_options(banks, monkeypatch):
    bank, _, settings, _ = banks
    run = Mock()
    monkeypatch.setattr(menu, "get_settings", lambda: settings)
    monkeypatch.setattr(menu, "get_pte_engine", lambda: bank)
    monkeypatch.setattr(menu, "run_menu", run)
    monkeypatch.setattr(
        "sys.argv",
        ["manage_pte_words", "--model", "other/model", "--providers", "auto"],
    )
    menu.main()
    assert run.call_args.args[0] is bank
    assert run.call_args.args[1].openrouter_model == "other/model"
    assert settings.openrouter_model == "test/model"


def test_missing_pte_configuration_reports_setup_without_credentials(monkeypatch):
    from app.services.errors import CommonGenerationUnavailable

    settings = Settings(
        _env_file=None, database_url="sqlite:///app.db", secret_key="placeholder"
    )
    monkeypatch.setattr(menu, "get_settings", lambda: settings)
    monkeypatch.setattr("sys.argv", ["manage_pte_words"])

    def missing():
        raise CommonGenerationUnavailable("PTE words are not configured yet.")

    monkeypatch.setattr(menu, "get_pte_engine", missing)
    with pytest.raises(SystemExit, match="PTE_DATABASE_URL is missing") as failure:
        menu.main()
    assert "5433" in str(failure.value)
    assert "app.migrate --pte" in str(failure.value)


def test_invalid_settings_report_field_names_without_values(monkeypatch):

    def invalid():
        return Settings(
            _env_file=None,
            database_url="sqlite:///app.db",
            secret_key="placeholder",
            openrouter_timeout_seconds="private-invalid-value",
        )

    monkeypatch.setattr(menu, "get_settings", invalid)
    monkeypatch.setattr("sys.argv", ["manage_pte_words"])
    with pytest.raises(SystemExit, match="OPENROUTER_TIMEOUT_SECONDS") as failure:
        menu.main()
    assert "private-invalid-value" not in str(failure.value)
