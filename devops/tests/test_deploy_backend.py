"""Verify migration/startup gates using mocked Docker, without deploying services."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

DEVOPS = Path(__file__).resolve().parents[1]


class BackendDeploymentTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for name in ("backend", "devops", "docs/pte", "bin"):
            (self.root / name).mkdir(parents=True, exist_ok=True)
        self.script = self.root / "devops/deploy_backend.sh"
        self.script.write_text((DEVOPS / "deploy_backend.sh").read_text())
        (self.root / "devops/manage_pte_database.sh").write_text(
            (DEVOPS / "manage_pte_database.sh").read_text()
        )
        (self.root / "backend/.env").write_text("SECRET_KEY=local-test-placeholder\n")
        self.csv = self.root / "docs/pte/pte_academic_collocations.csv"
        self.csv.write_text("id,collocation,component_1,component_1_pos,component_2,component_2_pos\n1,academic career,academic,adj,career,n\n")
        docker = self.root / "bin/docker"
        docker.write_text('''#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
if args == ['compose', 'version']:
    sys.exit(0)
seed = 'app.seed_pte_collocations' in args
entry = {'args': args, 'input': sys.stdin.read() if 'exec' in args else ''}
with open(os.environ['MOCK_DOCKER_LOG'], 'a') as output:
    output.write(json.dumps(entry) + '\\n')
sys.exit(int(os.environ.get('MOCK_SEED_STATUS', '0')) if seed else 0)
''')
        docker.chmod(0o700)
        self.log = self.root / "docker.jsonl"
        self.env = dict(os.environ, PATH=f"{self.root / 'bin'}:{os.environ['PATH']}",
                        MOCK_DOCKER_LOG=str(self.log))
        self.env.pop("PTE_COLLOCATIONS_CSV", None)
        self.env.pop("BACKEND_COMPOSE_FILE", None)

    def run_action(self, action):
        return subprocess.run(["bash", str(self.script), action], env=self.env,
                              capture_output=True, text=True, input="")

    def commands(self):
        return [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def test_start_seeds_after_readiness_and_before_all_workers(self):
        result = self.run_action("start")
        self.assertEqual(result.returncode, 0, result.stderr)
        commands = self.commands()
        stopped = next(i for i, item in enumerate(commands) if "stop" in item["args"])
        readiness = next(i for i, item in enumerate(commands) if item["input"].startswith("import sys"))
        seeded = next(i for i, item in enumerate(commands) if "app.seed_pte_collocations" in item["args"])
        workers = next(i for i, item in enumerate(commands) if "up" in item["args"] and "pte-worker" in item["args"])
        self.assertLess(stopped, readiness)
        self.assertLess(readiness, seeded)
        self.assertLess(seeded, workers)
        self.assertEqual(commands[seeded]["input"], self.csv.read_text())
        self.assertEqual(commands[seeded]["args"][-2:], ["--csv", "/dev/stdin"])

    def test_seed_failure_leaves_workers_stopped(self):
        self.env["MOCK_SEED_STATUS"] = "23"
        result = self.run_action("start")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("workers remain stopped", result.stderr)
        self.assertFalse(any("up" in item["args"] and "pte-worker" in item["args"] for item in self.commands()))

    def test_missing_csv_fails_before_changing_services(self):
        self.csv.unlink()
        result = self.run_action("start")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing or unreadable", result.stderr)
        self.assertEqual(self.commands(), [])

    def test_explicit_seed_streams_selected_host_file(self):
        custom = self.root / "custom source.csv"
        custom.write_text(self.csv.read_text())
        self.env["PTE_COLLOCATIONS_CSV"] = str(custom)
        result = self.run_action("seed-pte-collocations")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(self.commands()), 1)
        self.assertEqual(self.commands()[0]["input"], custom.read_text())

    def test_docker_manager_mounts_sources_read_only_and_skips_entrypoint_migrations(self):
        result = subprocess.run(["bash", str(self.root / "devops/manage_pte_database.sh"), "--docker"],
                                env=self.env, capture_output=True, text=True, input="")
        self.assertEqual(result.returncode, 0, result.stderr)
        args = self.commands()[0]["args"]
        self.assertIn("--no-deps", args)
        self.assertEqual(args[args.index("--entrypoint") + 1], "python")
        self.assertTrue(args[args.index("--volume") + 1].endswith(":/docs/pte:ro"))
        self.assertIn("app.manage_pte_database", args)


if __name__ == "__main__":
    unittest.main()
