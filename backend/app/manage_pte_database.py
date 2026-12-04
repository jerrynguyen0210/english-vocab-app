"""Interactive PTE database manager with file selection from docs/pte."""

import argparse
import csv
from pathlib import Path

from sqlalchemy import Engine, func, select
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.core.pte_database import get_pte_engine
from app.manage_pte_words import run_menu as run_word_menu
from app.models.pte_collocation import PteCollocation
from app.models.pte_word import PteWord
from app.seed_pte_collocations import DEFAULT_CSV, read_collocations, seed_collocations
from app.services.errors import CommonGenerationUnavailable

PTE_DOCS = DEFAULT_CSV.parent
MENU = """
PTE database management
  1. Show word and collocation counts
  2. Validate a file from docs/pte
  3. Seed values from a file in docs/pte
  4. Open PTE word management
  0. Exit
"""


def select_file(directory: Path) -> Path | None:
    """Offer supported local files in a stable order, with a cancel option."""
    if not directory.is_dir():
        print(f"PTE source folder not found: {directory}")
        return None
    files = sorted(
        (
            path
            for path in directory.iterdir()
            if path.is_file()
            and path.suffix.casefold() == ".csv"
            and path.resolve().parent == directory.resolve()
        ),
        key=lambda path: path.name,
    )
    if not files:
        print(f"No CSV files found in {directory}.")
        return None
    print(f"\nSource folder: {directory}")
    print("Supported format: collocation CSV (both components and parts of speech).")
    for index, path in enumerate(files, 1):
        print(f"  {index}. {path.name}")
    print("  0. Cancel")
    while True:
        choice = input("Select a file: ").strip()
        if choice == "0":
            return None
        if choice.isascii() and choice.isdecimal() and 1 <= int(choice) <= len(files):
            return files[int(choice) - 1]
        print(f"Choose a file number from 1 to {len(files)}, or 0 to cancel.")


def run_menu(engine: Engine, directory: Path = PTE_DOCS) -> None:
    while True:
        print(MENU)
        choice = input("Choose an option: ").strip()
        try:
            if choice == "0":
                return
            if choice == "1":
                with engine.connect() as connection:
                    words = connection.scalar(select(func.count()).select_from(PteWord))
                    collocations = connection.scalar(
                        select(func.count()).select_from(PteCollocation)
                    )
                print(f"PTE words: {words}\nPTE collocations: {collocations}")
            elif choice in {"2", "3"}:
                path = select_file(directory)
                if path is None:
                    continue
                try:
                    entries, duplicates = read_collocations(path)
                except (OSError, UnicodeError, csv.Error, ValueError) as error:
                    print(f"CSV validation failed: {error}")
                    continue
                print(
                    f"{path.name}: {len(entries)} unique collocations; "
                    f"{duplicates} CSV duplicates skipped."
                )
                if choice == "2":
                    print("Validation complete.")
                    continue
                inserted = seed_collocations(engine, entries)
                print(
                    f"Inserted {inserted} collocations; "
                    f"{len(entries) - inserted} already existed."
                )
            elif choice == "4":
                run_word_menu(engine, get_settings())
            else:
                print("Unknown option. Choose 0-4.")
        except SQLAlchemyError:
            print(
                "Database operation failed. Uncommitted seed changes were rolled back. "
                "Check PTE_DATABASE_URL and run python -m app.migrate --pte before retrying."
            )
        except ValueError:
            print(
                "Invalid backend configuration. Check the private backend environment."
            )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--docs-dir",
        type=Path,
        default=PTE_DOCS,
        help="PTE CSV folder (defaults to the repository's docs/pte)",
    )
    args = parser.parse_args()
    engine = None
    try:
        engine = get_pte_engine()
        run_menu(engine, args.docs_dir.resolve())
    except CommonGenerationUnavailable:
        raise SystemExit(
            "Set PTE_DATABASE_URL in backend/.env to the separate PTE database. "
            "Run python -m app.migrate --pte before using this manager."
        ) from None
    except ValueError:
        raise SystemExit(
            "Invalid backend configuration. Check the private backend environment."
        ) from None
    except SQLAlchemyError:
        raise SystemExit(
            "PTE database unavailable. Check backend configuration."
        ) from None
    except (EOFError, KeyboardInterrupt):
        print("\nPTE database manager closed. Completed imports remain saved.")
    finally:
        if engine is not None:
            engine.dispose()


if __name__ == "__main__":
    main()
