"""CSV imports are validated, atomic, repeatable, and isolated to the PTE bank."""

import csv
from unittest.mock import Mock

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError

from app import seed_pte_collocations as cli
from app.models.pte_collocation import PteCollocation


def write_csv(tmp_path, rows):
    path = tmp_path / "collocations.csv"
    with path.open("w", encoding="utf-8-sig", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["id", *cli.FIELDS])
        writer.writerows(rows)
    return path


@pytest.fixture
def bank(api_database_url):
    engine = create_engine(api_database_url)
    PteCollocation.__table__.create(engine)
    yield engine
    engine.dispose()


def test_source_csv_has_2468_unique_collocations():
    entries, duplicates = cli.read_collocations(cli.DEFAULT_CSV)
    assert len(entries) == 2468
    assert duplicates == 1
    assert entries[0] == {
        "collocation": "abstract concept",
        "normalised_collocation": "abstract concept",
        "component_1": "abstract",
        "component_1_pos": "adj",
        "component_2": "concept",
        "component_2_pos": "n",
    }


def test_repeat_import_preserves_existing_fields_and_ids(bank, tmp_path):
    path = write_csv(
        tmp_path,
        [
            [1, "Abstract concept", "abstract", "adj", "concept", "n"],
            [2, "abstract  concept", "abstract", "adj", "concept", "n"],
        ],
    )
    entries, duplicates = cli.read_collocations(path)
    assert duplicates == 1
    assert cli.seed_collocations(bank, entries) == 1
    with bank.begin() as connection:
        original_id = connection.scalar(select(PteCollocation.id))
        connection.execute(
            PteCollocation.__table__.update().values(component_1_pos="edited")
        )
    assert cli.seed_collocations(bank, entries) == 0
    with bank.connect() as connection:
        rows = connection.execute(select(PteCollocation.__table__)).mappings().all()
    assert len(rows) == 1
    assert rows[0]["id"] == original_id
    assert rows[0]["component_1_pos"] == "edited"
    assert rows[0]["component_2"] == "concept"


def test_failure_rolls_back_entire_seed(bank, tmp_path):
    entries, _ = cli.read_collocations(
        write_csv(
            tmp_path,
            [
                [1, "abstract concept", "abstract", "adj", "concept", "n"],
                [2, "academic career", "academic", "adj", "career", "n"],
            ],
        )
    )
    entries[1]["component_2"] = ""
    with pytest.raises(IntegrityError):
        cli.seed_collocations(bank, entries)
    with bank.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(PteCollocation)) == 0


@pytest.mark.parametrize(
    "rows, message",
    [
        ([], "no collocations"),
        ([[1, "phrase", "", "adj", "concept", "n"]], "Empty collocation"),
        ([[1, "phrase", "abstract", "adj"]], "Malformed CSV"),
        (
            [
                [1, "phrase", "abstract", "adj", "concept", "n"],
                [2, "phrase", "different", "adj", "concept", "n"],
            ],
            "Conflicting duplicate",
        ),
    ],
)
def test_invalid_csv_is_rejected(tmp_path, rows, message):
    with pytest.raises(ValueError, match=message):
        cli.read_collocations(write_csv(tmp_path, rows))


def test_dry_run_never_connects_to_database(monkeypatch, capsys):
    engine = Mock()
    monkeypatch.setattr(cli, "get_pte_engine", engine)
    monkeypatch.setattr("sys.argv", ["seed_pte_collocations", "--dry-run"])
    cli.main()
    engine.assert_not_called()
    assert (
        "2468 unique collocations; 1 CSV duplicates skipped" in capsys.readouterr().out
    )


def test_invalid_csv_never_connects_to_database(tmp_path, monkeypatch):
    engine = Mock()
    monkeypatch.setattr(cli, "get_pte_engine", engine)
    path = write_csv(tmp_path, [[1, "phrase", "abstract", "adj"]])
    monkeypatch.setattr("sys.argv", ["seed_pte_collocations", "--csv", str(path)])
    with pytest.raises(SystemExit, match="Malformed CSV"):
        cli.main()
    engine.assert_not_called()
