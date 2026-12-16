"""Prepare a new native GrepAI standalone configuration; preview by default."""

import argparse
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile

import yaml


MODEL = "bge-m3"
MODEL_DIGEST = "7907646426070047a77226ac3e684fbbe8410524f7b4a74d02837e43f2146bab"
EXCLUSIONS = [".env", ".env.*", "*.pem", "*.key", "id_rsa", "id_ed25519", ".codegraph", ".local", ".codex", ".pi", ".aws"]
# Pinned GrepAI 1.1.0 defaults let preview run without invoking the CLI.
# Apply rechecks the generated configuration before publishing it.
NATIVE_IGNORED_DIRECTORIES = (
    ".git", ".grepai", "node_modules", "vendor", "bin", "dist", "__pycache__",
    ".venv", "venv", ".idea", ".vscode", "target", ".zig-cache", "zig-out", "qdrant_storage",
)


class ConfigurationCollision(ValueError):
    """Another setup created the destination before installation."""



class IgnoreReviewRequired(ValueError):
    """The setup cannot confirm the repository's ignore rules."""


def review_ignore_rules(repo, ignore_patterns, staging=None):
    is_junction = getattr(os.path, "isjunction", lambda path: False)
    open_flags = getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    # Native rule discovery prunes exact directory basenames, not Git globs.
    ignored_names = set(ignore_patterns)

    def report_walk_error(error):
        directory = Path(error.filename).relative_to(repo)
        raise IgnoreReviewRequired(
            f"Could not inspect .grepaiignore rules under {directory.as_posix()}."
        ) from error

    for directory, children, files in os.walk(repo, followlinks=False, onerror=report_walk_error):
        root = Path(directory)
        rule = root / ".grepaiignore"
        has_rule = rule.name in files or rule.name in children
        children[:] = [
            name for name in sorted(children)
            if name not in ignored_names and root / name != staging and not is_junction(root / name)
        ]
        if not has_rule:
            continue

        relative = rule.relative_to(repo).as_posix()
        try:
            if not stat.S_ISREG(rule.lstat().st_mode):
                raise OSError("Expected a regular ignore file")
            with open(rule, encoding="utf-8", opener=lambda name, flags: os.open(name, flags | open_flags)) as stream:
                if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
                    raise OSError("Expected a regular ignore file")
                has_negation = any(line.strip().startswith("!") for line in stream)
        except (OSError, UnicodeError) as error:
            raise IgnoreReviewRequired(f"Could not inspect {relative} as a regular ignore file.") from error
        if has_negation:
            raise IgnoreReviewRequired(f"Review {relative} negations before enforcing exclusions.")

def prepare(repo, apply=False, executable="grepai", workspace_file=None):
    repo = Path(repo).resolve(strict=True)
    git = ["git", "-c", "core.fsmonitor=false", "-C", str(repo)]
    root = subprocess.check_output([*git, "rev-parse", "--show-toplevel"], text=True).strip()
    if repo != Path(root).resolve():
        raise ValueError("Select the exact Git root")
    gitdir = subprocess.check_output([*git, "rev-parse", "--path-format=absolute", "--git-dir"], text=True).strip()
    common = subprocess.check_output([*git, "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True).strip()
    if gitdir != common:
        raise ValueError("Linked worktrees need an explicit owner/inheritance decision")
    workspace_file = Path(workspace_file) if workspace_file else Path.home() / ".grepai/workspace.yaml"
    if workspace_file.exists():
        shared = yaml.safe_load(workspace_file.read_text()) or {}
        for workspace in shared.get("workspaces", {}).values():
            for project in workspace.get("projects", []):
                if Path(project["path"]).expanduser().resolve() == repo:
                    raise ValueError("This exact root already has a shared workspace owner")
    directory = repo / ".grepai"
    target = directory / "config.yaml"
    if directory.is_symlink() or target.is_symlink():
        raise ValueError("Refusing a symlink configuration")
    if target.exists():
        return {"status": "existing", "reason": "Existing configuration preserved; use its owner to qualify it."}
    if directory.exists():
        raise ValueError("Existing GrepAI state has no configuration; recover it through its owner")
    review_ignore_rules(repo, [*NATIVE_IGNORED_DIRECTORIES, *EXCLUSIONS])
    command = [executable, "init", "--provider", "ollama", "--model", MODEL, "--backend", "gob", "--yes"]
    if not apply:
        return {"status": "planned", "repository": str(repo),
                "initialization": {"command": command, "cwd": "private temporary directory under repository"},
                "publication": {"config": str(target), "replaceExisting": False},
                "modelDigest": MODEL_DIGEST, "dimensions": 1024, "indexing": "not started"}
    with tempfile.TemporaryDirectory(prefix=".grepai-setup-", dir=repo) as temporary:
        stage = Path(temporary)
        result = subprocess.run(command, cwd=stage, capture_output=True, timeout=30)
        if result.returncode:
            raise ValueError("Native initialization failed in the temporary directory")

        staged_directory = stage / ".grepai"
        staged_config = staged_directory / "config.yaml"
        config = yaml.safe_load(staged_config.read_text())
        if config["embedder"]["provider"] != "ollama" or config["embedder"]["model"] != MODEL or config["store"]["backend"] != "gob":
            raise ValueError("Native initialization produced an unexpected configuration")
        config["embedder"]["dimensions"] = 1024
        config["ignore"] = list(dict.fromkeys([*config.get("ignore", []), *EXCLUSIONS]))
        staged_directory.chmod(0o700)
        staged_config.write_text(yaml.safe_dump(config, sort_keys=False))
        staged_config.chmod(0o600)
        (staged_directory / ".gitignore").write_text("*\n")

        review_ignore_rules(repo, config["ignore"], staging=stage)
        move = subprocess.run(
            ["mv", "-T", "--no-clobber", "--", str(staged_directory), str(directory)],
            capture_output=True,
            timeout=30,
        )
        if staged_directory.exists() and (directory.exists() or directory.is_symlink()):
            raise ConfigurationCollision(".grepai appeared during setup. Existing state was preserved.")
        if move.returncode or staged_directory.exists():
            raise ValueError("Could not install the new configuration")

    return {"status": "prepared", "config": str(target), "indexing": "not started",
            "next": "Verify the pinned model, dimensions and exclusion scope before starting the native watcher."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        print(json.dumps(prepare(args.repo, args.apply)))
        return 0
    except (ConfigurationCollision, IgnoreReviewRequired) as error:
        print(json.dumps({"status": "attention", "reason": str(error)}))
        return 1
    except (OSError, ValueError, TypeError, KeyError, AttributeError, yaml.YAMLError, subprocess.SubprocessError):
        print(json.dumps({"status": "attention", "reason": "Exact root, existing owner, ignore rules or native configuration needs review."}))
        return 1


if __name__ == "__main__":
    sys.exit(main())
