"""CI permits new revisions and rejects edits/deletions in either shipped history."""

import subprocess
import sys
from pathlib import Path

import pytest

CHECKER = Path(__file__).resolve().parents[1] / "scripts/check_migration_history.py"
HISTORIES = ("backend/migrations/versions", "backend/pte_migrations/versions")


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()


@pytest.fixture(params=[".", "backend"])
def repository(tmp_path, request):
    git(tmp_path, "init", "--quiet")
    git(tmp_path, "config", "user.name", "Migration test")
    git(tmp_path, "config", "user.email", "migration@example.invalid")
    for history in HISTORIES:
        directory = tmp_path / history
        directory.mkdir(parents=True)
        (directory / "0001.py").write_text("# Shipped revision\n")
    git(tmp_path, "add", ".")
    git(tmp_path, "commit", "--quiet", "-m", "Shipped histories")
    return tmp_path, git(tmp_path, "rev-parse", "HEAD"), tmp_path / request.param


def check(repo, base, working_directory):
    git(repo, "add", ".")
    git(repo, "commit", "--quiet", "-m", "Candidate change")
    return subprocess.run(
        [sys.executable, str(CHECKER), base],
        check=False,
        cwd=working_directory,
        capture_output=True,
        text=True,
    )


def test_new_revisions_in_both_histories_pass(repository):
    repo, base, working_directory = repository
    for history in HISTORIES:
        (repo / history / "0002.py").write_text("# New revision\n")
    assert check(repo, base, working_directory).returncode == 0


@pytest.mark.parametrize("history", HISTORIES)
@pytest.mark.parametrize("operation", ["edit", "delete"])
def test_shipped_migrations_cannot_be_edited_or_deleted(repository, history, operation):
    repo, base, working_directory = repository
    path = repo / history / "0001.py"
    if operation == "edit":
        path.write_text("# Changed shipped revision\n")
    else:
        path.unlink()
    result = check(repo, base, working_directory)
    assert result.returncode != 0
    assert "immutable" in result.stderr
    assert str(path.relative_to(repo)) in result.stderr
