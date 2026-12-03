"""Interactive backend menu for inspecting and managing the shared PTE word bank."""

import argparse

from pydantic import ValidationError
from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import Settings, get_settings
from app.core.pte_database import get_pte_engine
from app.llm.openrouter_review import ReviewError
from app.services.errors import CommonGenerationUnavailable
from app.services.pte_word_bank import BankGenerationStopped, populate_bank
from app.services.pte_word_management import (
    BankEntry,
    BankInspection,
    all_word_ids,
    bank_summary,
    browse_words,
    delete_bank_words,
    find_word,
    inspect_bank,
    latest_words,
)
from app.services.pte_word_repair import repair_bank

MENU = """
PTE word database
  1. Show bank counts
  2. View latest 10 words
  3. Browse / search words
  4. View word details
  5. Generate new words with LLM
  6. Delete one word
  7. Clear the PTE word bank
  8. Inspect words for duplicates and missing values
  9. Configure OpenRouter model and providers for this session
  0. Exit
"""


def provider_list(value: str) -> list[str]:
    """Parse ordered routing slugs; auto clears the provider restriction."""
    if value.strip().casefold() == "auto":
        return []
    providers = [item.strip() for item in value.split(",")]
    if any(not item or any(char.isspace() for char in item) for item in providers):
        raise argparse.ArgumentTypeError("Use comma-separated provider slugs or auto")
    return list(dict.fromkeys(providers))


def model_id(value: str) -> str:
    value = value.strip()
    if not value or any(char.isspace() for char in value):
        raise argparse.ArgumentTypeError("Enter an OpenRouter model ID without spaces")
    return value


def show_openrouter(settings: Settings) -> None:
    print(f"OpenRouter model: {settings.openrouter_model}")
    print(
        f"Providers: {', '.join(settings.openrouter_providers) or 'auto (discovered)'}"
    )


def show_words(words: list[BankEntry]) -> None:
    if not words:
        print("No PTE words found.")
        return
    for word in words:
        print(
            f"\n{word.word} ({word.part_of_speech})\n  ID: {word.id}\n  Meaning: {word.meaning}\n  Created: {word.created_at.isoformat()}"
        )


def show_details(word: BankEntry) -> None:
    show_words([word])
    print(
        f"  Example: {word.example or 'Not provided'}\n  IPA: {word.ipa or 'Not provided'}"
    )


def positive_integer(
    prompt: str, default: int | None = None, maximum: int | None = None
) -> int:
    raw = input(prompt).strip()
    if not raw and default is not None:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise ValueError("Enter a positive whole number") from None
    if value < 1 or (maximum is not None and value > maximum):
        raise ValueError(
            f"Enter a number from 1 to {maximum}"
            if maximum
            else "Enter a positive whole number"
        )
    return value


def show_inspection(report: BankInspection) -> None:
    print(f"Inspected {report.words} PTE words (read only).")
    print("Duplicate counts are groups; other counts are affected rows.")
    print("Example sentences and IPA are optional database fields.")
    if not report.counts:
        print("No duplicates, missing values, or normalization issues found.")
    for category, count in report.counts.items():
        print(f"\n{category}: {count}")
        for sample in report.samples[category]:
            print(f"  {sample}")
        if count > len(report.samples[category]):
            print("  Additional findings omitted; showing first 10.")


def run_menu(engine: Engine, settings: Settings) -> None:
    settings = settings.model_copy(deep=True)
    show_openrouter(settings)
    while True:
        print(MENU)
        choice = input("Choose an option: ").strip()
        try:
            if choice == "0":
                return
            if choice == "1":
                counts = bank_summary(engine)
                print(
                    f"PTE words: {counts['words']}\nPractice questions: {counts['questions']}\nUser progress records: {counts['progress']}\nLearned user/word pairs: {counts['learned']}"
                )
            elif choice == "2":
                show_words(latest_words(engine))
            elif choice == "3":
                search = input("Search word text (Enter to browse all): ").strip()
                cursor = None
                while True:
                    words, cursor = browse_words(engine, search, cursor)
                    show_words(words)
                    if (
                        cursor is None
                        or input("Next page? [y/N]: ").strip().casefold() != "y"
                    ):
                        break
            elif choice == "4":
                word = find_word(engine, input("Word or UUID: "))
                if word is None:
                    print("PTE word not found.")
                else:
                    show_details(word)
            elif choice == "5":
                count = positive_integer("Number of NEW words to generate: ")
                batch_size = positive_integer(
                    "Words per LLM batch [20]: ", default=20, maximum=50
                )
                populate_bank(
                    engine,
                    count,
                    settings,
                    batch_size=batch_size,
                    progress=lambda saved, total: print(
                        f"Saved {saved}/{total} new PTE words.", flush=True
                    ),
                )
            elif choice == "9":
                show_openrouter(settings)
                try:
                    model = input("OpenRouter model ID (Enter to keep): ").strip()
                    model = model_id(model) if model else settings.openrouter_model
                    raw = input(
                        "Provider slugs in order, comma-separated (Enter to keep, auto to reset): "
                    ).strip()
                    providers = (
                        provider_list(raw) if raw else settings.openrouter_providers
                    )
                except argparse.ArgumentTypeError as error:
                    print(f"Invalid OpenRouter configuration: {error}")
                    continue
                settings.openrouter_model = model
                settings.openrouter_providers = providers
                print("OpenRouter configuration updated for this session.")
                show_openrouter(settings)
            elif choice == "8":
                report = inspect_bank(engine)
                show_inspection(report)
                if report.counts:
                    print(
                        "LLM repair fills missing or invalid vocabulary fields, including IPA. "
                        "Duplicates, word identity, normalization and timestamps need manual review."
                    )
                    if input(
                        "Repair affected content with the LLM? [y/N]: "
                    ).strip().casefold() in {"y", "yes"}:
                        try:
                            repaired = repair_bank(
                                engine,
                                settings,
                                progress=lambda saved, total: print(
                                    f"Repaired {saved}/{total} PTE words.",
                                    flush=True,
                                ),
                            )
                            print(f"Saved repairs for {repaired} PTE words.")
                        except (ReviewError, ValueError):
                            print(
                                "LLM repair failed or returned invalid content. Check private "
                                "OPENROUTER settings and retry option 8. Completed repair batches remain saved."
                            )
                        except SQLAlchemyError:
                            print(
                                "Repair database operation failed. Completed batches remain saved; retry option 8."
                            )
                        print(
                            "Inspection after repair; any remaining findings need retry or manual review:"
                        )
                        show_inspection(inspect_bank(engine))
                    else:
                        print("Repair cancelled. No changes made.")
            elif choice in {"6", "7"}:
                if choice == "6":
                    word = find_word(engine, input("Word or UUID to delete: "))
                    if word is None:
                        print("PTE word not found.")
                        continue
                    show_details(word)
                    ids = [word.id]
                    confirmation = f"DELETE {word.word}"
                else:
                    ids = all_word_ids(engine)
                    if not ids:
                        print("The PTE bank is already empty.")
                        continue
                    print(f"Selected {len(ids)} PTE words for deletion.")
                    confirmation = f"DELETE ALL {len(ids)}"
                print(
                    "This also deletes PTE practice questions and user learning progress for the selected words. Saved recall words are kept. The databases commit separately; if deletion fails, words are retained and practice cleanup may already be committed."
                )
                if (
                    input(
                        f'Type "{confirmation}" to confirm, or Enter to cancel: '
                    ).strip()
                    != confirmation
                ):
                    print("Deletion cancelled.")
                    continue
                result = delete_bank_words(engine, ids)
                print(
                    f"Deleted {result.words} PTE words, {result.questions} questions and {result.progress} progress records."
                )
            else:
                print("Unknown option. Choose 0-9.")
        except BankGenerationStopped as error:
            print(
                f"{error}\nCompleted batches remain saved. Choose Generate and enter the remaining count to retry."
            )
        except SQLAlchemyError:
            print(
                "Database operation failed. Check configuration and apply both migrations with python -m app.migrate and python -m app.migrate --pte. Uncommitted changes were rolled back."
            )
        except ValueError:
            print(
                "Invalid input or generation configuration. Use positive whole numbers; batch size must be 1-50. Generation requires private OPENROUTER settings."
            )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--model",
        type=model_id,
        help="OpenRouter model ID (overrides OPENROUTER_MODEL)",
    )
    parser.add_argument(
        "--providers",
        type=provider_list,
        help="Comma-separated provider slugs in priority order, or auto; overrides OPENROUTER_PROVIDERS",
    )
    args = parser.parse_args()
    engine = None
    try:
        settings = get_settings().model_copy(deep=True)
        if args.model is not None:
            settings.openrouter_model = args.model
        if args.providers is not None:
            settings.openrouter_providers = args.providers
        engine = get_pte_engine()
        run_menu(engine, settings)
    except CommonGenerationUnavailable:
        raise SystemExit(
            "PTE_DATABASE_URL is missing. Set it in backend/.env to the separate PTE "
            "database connection URL (see backend/.env.example). For the local Docker "
            "stack, start pte-db; its default host port is 5433 and database is vocab_pte. "
            "Then run python -m app.migrate --pte from backend before opening this menu. "
            "Inside Docker, use docker compose exec api python -m app.manage_pte_words."
        ) from None
    except ValidationError as error:
        fields = sorted(
            {str(item["loc"][0]).upper() for item in error.errors(include_input=False)}
        )
        raise SystemExit(
            f"Invalid backend settings: {', '.join(fields)}. Check backend/.env; "
            "see backend/.env.example for the expected settings."
        ) from None
    except ValueError:
        raise SystemExit(
            "Invalid backend configuration. Check PTE_DATABASE_URL, DATABASE_URL, SECRET_KEY and private OPENROUTER settings."
        ) from None
    except SQLAlchemyError:
        raise SystemExit(
            "Database unavailable. Check backend database configuration and apply migrations before retrying."
        ) from None
    except (EOFError, KeyboardInterrupt):
        print("\nMenu closed. Any completed generation batches remain saved.")
    finally:
        if engine is not None:
            engine.dispose()


if __name__ == "__main__":
    main()
