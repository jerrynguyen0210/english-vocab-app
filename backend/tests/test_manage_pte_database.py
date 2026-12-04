"""PTE database management seeds the selected file and rejects invalid sources."""

import csv
from unittest.mock import Mock

import pytest
from sqlalchemy import create_engine, select

from app import manage_pte_database as menu
from app.models.pte_collocation import PteCollocation
from app.models.pte_word import PteWord
from app.seed_pte_collocations import FIELDS


@pytest.fixture
def bank(api_database_url):
    engine = create_engine(api_database_url)
    PteWord.__table__.create(engine)
    PteCollocation.__table__.create(engine)
    yield engine
    engine.dispose()


def enter(monkeypatch, values):
    answers = iter(values)
    monkeypatch.setattr("builtins.input", lambda prompt: next(answers))


def source(directory, name, phrase):
    path = directory / name
    with path.open("w", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["id", *FIELDS])
        first, second = phrase.split()
        writer.writerow([1, phrase, first, "adj", second, "n"])
    return path


def test_selected_file_is_seeded_and_repeat_is_skipped(
    bank, tmp_path, monkeypatch, capsys
):
    source(tmp_path, "a.csv", "abstract concept")
    source(tmp_path, "b.csv", "academic career")
    enter(monkeypatch, ["3", "2", "3", "2", "1", "0"])
    menu.run_menu(bank, tmp_path)
    with bank.connect() as connection:
        assert list(connection.scalars(select(PteCollocation.collocation))) == [
            "academic career"
        ]
    output = capsys.readouterr().out
    assert "Inserted 1 collocations; 0 already existed" in output
    assert "Inserted 0 collocations; 1 already existed" in output
    assert "PTE words: 0\nPTE collocations: 1" in output


def test_validate_cancel_and_invalid_csv_do_not_write(
    bank, tmp_path, monkeypatch, capsys
):
    source(tmp_path, "a.csv", "abstract concept")
    (tmp_path / "b.csv").write_text("unsupported,columns\n1,2\n")
    enter(monkeypatch, ["2", "1", "3", "0", "3", "2", "0"])
    menu.run_menu(bank, tmp_path)
    with bank.connect() as connection:
        assert list(connection.scalars(select(PteCollocation.id))) == []
    output = capsys.readouterr().out
    assert "Validation complete" in output
    assert "CSV validation failed" in output


def test_file_selection_retries_and_filters_unsupported_files(tmp_path, monkeypatch):
    path = source(tmp_path, "a.csv", "abstract concept")
    (tmp_path / "notes.txt").write_text("notes")
    (tmp_path / "folder.csv").mkdir()
    enter(monkeypatch, ["a.csv", "-1", "99", "1"])
    assert menu.select_file(tmp_path) == path


def test_missing_and_empty_folder_return_to_menu(tmp_path, capsys):
    assert menu.select_file(tmp_path / "missing") is None
    assert menu.select_file(tmp_path) is None
    output = capsys.readouterr().out
    assert "folder not found" in output
    assert "No CSV files" in output


def test_main_uses_pte_engine_and_selected_directory(tmp_path, monkeypatch):
    engine, run = Mock(), Mock()
    monkeypatch.setattr(menu, "get_pte_engine", lambda: engine)
    monkeypatch.setattr(menu, "run_menu", run)
    monkeypatch.setattr(
        "sys.argv", ["manage_pte_database", "--docs-dir", str(tmp_path)]
    )
    menu.main()
    run.assert_called_once_with(engine, tmp_path.resolve())
    engine.dispose.assert_called_once()
