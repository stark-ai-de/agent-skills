import importlib.util
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch


SOURCE = Path(__file__).resolve().parents[2] / "skills/engineering-workflows/grepai-repo-setup/scripts/standalone.py"
spec = importlib.util.spec_from_file_location("standalone", SOURCE)
standalone = importlib.util.module_from_spec(spec)
spec.loader.exec_module(standalone)


class StandaloneTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "project"
        subprocess.run(["git", "init", "-q", str(self.repo)], check=True)
        self.workspace = self.root / "workspace.yaml"

    def prepare(self, **kwargs):
        return standalone.prepare(self.repo, workspace_file=self.workspace, **kwargs)

    def test_preview_never_initializes_or_contacts_a_model(self):
        plan = self.prepare(executable="missing-binary")
        self.assertEqual(plan["status"], "planned")
        self.assertEqual(plan["repository"], str(self.repo))
        self.assertEqual(plan["initialization"]["command"][0], "missing-binary")
        self.assertEqual(plan["initialization"]["cwd"], "private temporary directory under repository")
        self.assertEqual(plan["publication"], {
            "config": str(self.repo / ".grepai/config.yaml"), "replaceExisting": False,
        })
        self.assertNotIn("cwd", plan)
        self.assertFalse((self.repo / ".grepai").exists())
        self.assertEqual(list(self.repo.glob(".grepai-setup-*")), [])

    def test_preview_skips_native_excluded_rule_subtrees(self):
        for directory in ("node_modules", "vendor", ".venv", ".aws", ".pi"):
            rule = self.repo / directory / "dependency/.grepaiignore"
            rule.parent.mkdir(parents=True)
            rule.write_text("!README.md\n")
        unreadable = self.repo / "dist/.grepaiignore"
        unreadable.parent.mkdir()
        unreadable.write_bytes(b"\xff")

        self.assertEqual(self.prepare(executable="must-not-run")["status"], "planned")
        self.assertFalse((self.repo / ".grepai").exists())

    @unittest.skipUnless(shutil.which("grepai"), "native GrepAI installation is needed")
    def test_apply_skips_rules_pruned_by_native_configuration(self):
        rule = self.repo / "node_modules/dependency/.grepaiignore"
        rule.parent.mkdir(parents=True)
        original = b"!README.md\n"
        rule.write_bytes(original)

        self.assertEqual(self.prepare(apply=True)["status"], "prepared")
        config = standalone.yaml.safe_load((self.repo / ".grepai/config.yaml").read_text())
        self.assertTrue(set(standalone.NATIVE_IGNORED_DIRECTORIES) <= set(config["ignore"]))
        self.assertEqual(rule.read_bytes(), original)

    def test_apply_rechecks_actual_native_exclusions(self):
        rule = self.repo / "node_modules/dependency/.grepaiignore"
        rule.parent.mkdir(parents=True)
        rule.write_text("!README.md\n")
        run = subprocess.run

        def init_with_different_defaults(command, *args, **kwargs):
            if command[:2] != ["grepai", "init"]:
                return run(command, *args, **kwargs)
            directory = Path(kwargs["cwd"]) / ".grepai"
            directory.mkdir()
            (directory / "config.yaml").write_text(
                "embedder: {provider: ollama, model: bge-m3}\nstore: {backend: gob}\nignore: []\n"
            )
            return subprocess.CompletedProcess(command, 0)

        with patch.object(standalone.subprocess, "run", side_effect=init_with_different_defaults) as native:
            with self.assertRaisesRegex(ValueError, "node_modules/dependency/.grepaiignore"):
                self.prepare(apply=True)
        self.assertTrue(any(call.args[0][:2] == ["grepai", "init"] for call in native.call_args_list))
        self.assertFalse((self.repo / ".grepai").exists())
        self.assertEqual(list(self.repo.glob(".grepai-setup-*")), [])

    @unittest.skipUnless(shutil.which("grepai"), "native GrepAI installation is needed")
    def test_native_initialization_and_repeat_preserve_existing_configuration(self):
        self.assertEqual(self.prepare(apply=True)["status"], "prepared")
        file = self.repo / ".grepai/config.yaml"
        contents = file.read_bytes()
        config = standalone.yaml.safe_load(contents)
        self.assertEqual(config["embedder"]["dimensions"], 1024)
        self.assertEqual(config["store"]["backend"], "gob")
        self.assertIn(".env.*", config["ignore"])
        self.assertIn(".pi", config["ignore"])
        self.assertEqual(file.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.prepare(apply=True)["status"], "existing")
        self.assertEqual(file.read_bytes(), contents)

    def test_apply_preserves_configuration_created_during_native_init(self):
        directory = self.repo / ".grepai"
        competing = (
            b"embedder: {provider: ollama, model: bge-m3, dimensions: 512}\n"
            b"store: {backend: gob}\n"
        )
        run = subprocess.run

        def run_with_competing_init(command, *args, **kwargs):
            if command[:2] != ["grepai", "init"]:
                return run(command, *args, **kwargs)

            directory.mkdir()
            (directory / "config.yaml").write_bytes(competing)

            native_directory = Path(kwargs["cwd"]) / ".grepai"
            if native_directory != directory:
                native_directory.mkdir()
                (native_directory / "config.yaml").write_bytes(competing)
                (native_directory / ".gitignore").write_text("*\n")
            return subprocess.CompletedProcess(command, 0)

        with patch.object(standalone.subprocess, "run", side_effect=run_with_competing_init):
            with self.assertRaisesRegex(ValueError, "appeared during setup"):
                self.prepare(apply=True)

        self.assertEqual((directory / "config.yaml").read_bytes(), competing)
        self.assertEqual(list(self.repo.glob(".grepai-setup-*")), [])

    def test_shared_owner_and_symlink_configuration_are_preserved(self):
        self.workspace.write_text(standalone.yaml.safe_dump({"workspaces": {"shared": {"projects": [{"name": "fixture", "path": str(self.repo)}]}}}))
        with self.assertRaisesRegex(ValueError, "shared workspace"):
            self.prepare(apply=True)
        self.workspace.unlink()
        (self.repo / ".grepai").symlink_to(self.root)
        with self.assertRaisesRegex(ValueError, "symlink"):
            self.prepare(apply=True)

    def test_nested_negation_blocks_preview_and_apply(self):
        ignore = self.repo / "nested/.grepaiignore"
        ignore.parent.mkdir()
        original = b"# existing scope\n!.env.private.py\n"
        ignore.write_bytes(original)
        (self.repo / ".gitignore").write_text("nested/\n")

        for apply in (False, True):
            with self.subTest(apply=apply):
                with self.assertRaisesRegex(ValueError, r"nested/\.grepaiignore"):
                    self.prepare(apply=apply, executable="must-not-run")

        self.assertEqual(ignore.read_bytes(), original)
        self.assertFalse((self.repo / ".grepai").exists())

    @unittest.skipUnless(shutil.which("grepai"), "native GrepAI installation is needed")
    def test_apply_rechecks_ignores_after_native_init(self):
        ignore = self.repo / "nested/.grepaiignore"
        run = subprocess.run

        def run_with_new_rule(command, *args, **kwargs):
            result = run(command, *args, **kwargs)
            if command[:2] == ["grepai", "init"]:
                ignore.parent.mkdir()
                ignore.write_text("!.env.private.py\n")
            return result

        with patch.object(standalone.subprocess, "run", side_effect=run_with_new_rule):
            with self.assertRaisesRegex(ValueError, r"nested/\.grepaiignore"):
                self.prepare(apply=True)

        self.assertTrue(ignore.exists())
        self.assertFalse((self.repo / ".grepai").exists())
        self.assertEqual(list(self.repo.glob(".grepai-setup-*")), [])

    def test_linked_directory_is_outside_scan_and_linked_ignore_requires_review(self):
        outside = self.root / "outside"
        outside.mkdir()
        ignore = outside / ".grepaiignore"
        ignore.write_text("!.env.private.py\n")
        (self.repo / "linked").symlink_to(outside, target_is_directory=True)
        self.assertEqual(self.prepare()["status"], "planned")

        (self.repo / ".grepaiignore").symlink_to(ignore)
        with self.assertRaisesRegex(ValueError, r"inspect.*\.grepaiignore"):
            self.prepare()

    def test_negations_and_orphan_index_are_not_overwritten(self):
        (self.repo / ".grepaiignore").write_text("!.env.private.py\n")
        with self.assertRaisesRegex(ValueError, "negations"):
            self.prepare(apply=True)
        (self.repo / ".grepaiignore").unlink()
        (self.repo / ".grepai").mkdir()
        with self.assertRaisesRegex(ValueError, "Existing GrepAI state"):
            self.prepare(apply=True)


if __name__ == "__main__":
    unittest.main()
