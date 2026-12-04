"""Seed CSV collocations into PTE_DATABASE_URL without replacing existing entries.

Run from backend: python -m app.seed_pte_collocations [--csv PATH] [--dry-run].
Apply the PTE migrations first with python -m app.migrate --pte.
"""

import argparse
import csv
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import Engine
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import SQLAlchemyError

from app.core.pte_database import get_pte_engine
from app.core.text import normalise_word
from app.models.pte_collocation import PteCollocation
from app.services.errors import CommonGenerationUnavailable

DEFAULT_CSV = (
    Path(__file__).resolve().parents[2] / "docs/pte/pte_academic_collocations.csv"
)
FIELDS = (
    "collocation",
    "component_1",
    "component_1_pos",
    "component_2",
    "component_2_pos",
)


def read_collocations(path: Path) -> tuple[list[dict[str, str]], int]:
    """Validate the entire CSV before writing; collapse identical phrase duplicates."""
    entries: dict[str, dict[str, str]] = {}
    duplicates = 0
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source, strict=True)
        if reader.fieldnames is None or not set(FIELDS).issubset(reader.fieldnames):
            raise ValueError(f"CSV must contain columns: {', '.join(FIELDS)}")
        for row in reader:
            line = reader.line_num
            if None in row or any(row.get(field) is None for field in FIELDS):
                raise ValueError(f"Malformed CSV row at line {line}")
            entry = {field: row[field].strip() for field in FIELDS}
            if any(not value for value in entry.values()):
                raise ValueError(f"Empty collocation field at line {line}")
            if any(
                len(entry[field]) > 32 for field in FIELDS if field.endswith("_pos")
            ):
                raise ValueError(f"Part of speech exceeds 32 characters at line {line}")
            key = normalise_word(entry["collocation"])
            if not key:
                raise ValueError(f"Empty normalized collocation at line {line}")
            entry["normalised_collocation"] = key
            if key in entries:
                if any(
                    normalise_word(entry[field]) != normalise_word(entries[key][field])
                    for field in FIELDS
                ):
                    raise ValueError(
                        f"Conflicting duplicate collocation at line {line}"
                    )
                duplicates += 1
            else:
                entries[key] = entry
    if not entries:
        raise ValueError("CSV contains no collocations")
    return list(entries.values()), duplicates


def seed_collocations(engine: Engine, entries: list[dict[str, str]]) -> int:
    """Insert missing phrases in one transaction; retries preserve existing data."""
    dialect = engine.dialect.name
    if dialect not in {"postgresql", "sqlite"}:
        raise ValueError("Collocation seeding supports PostgreSQL and SQLite")
    insert = postgres_insert if dialect == "postgresql" else sqlite_insert
    inserted = 0
    with engine.begin() as connection:
        for entry in entries:
            statement = (
                insert(PteCollocation)
                .values(
                    **entry,
                    id=uuid5(
                        NAMESPACE_URL,
                        "wordrecall/pte-bank/collocation/"
                        + entry["normalised_collocation"],
                    ),
                )
                .on_conflict_do_nothing(index_elements=["normalised_collocation"])
                .returning(PteCollocation.id)
            )
            if connection.scalar(statement) is not None:
                inserted += 1
    return inserted


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV, help="Source CSV path")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate CSV without connecting to a database",
    )
    args = parser.parse_args()
    try:
        entries, duplicates = read_collocations(args.csv)
    except (OSError, UnicodeError, csv.Error, ValueError) as error:
        raise SystemExit(f"CSV validation failed: {error}") from None
    print(
        f"Validated {len(entries)} unique collocations; {duplicates} CSV duplicates skipped."
    )
    if args.dry_run:
        return
    engine = None
    try:
        engine = get_pte_engine()
        inserted = seed_collocations(engine, entries)
        print(
            f"Inserted {inserted} collocations; {len(entries) - inserted} already existed."
        )
    except ValueError:
        raise SystemExit(
            "Invalid backend settings. Check the private backend environment."
        ) from None
    except CommonGenerationUnavailable:
        raise SystemExit(
            "Set PTE_DATABASE_URL in the private backend environment."
        ) from None
    except SQLAlchemyError:
        raise SystemExit(
            "Database operation failed; seed transaction rolled back. Check PTE_DATABASE_URL "
            "and run python -m app.migrate --pte before retrying."
        ) from None
    finally:
        if engine is not None:
            engine.dispose()


if __name__ == "__main__":
    main()
