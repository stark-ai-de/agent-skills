
import json
import os
import runpy
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
repo = Path.cwd()
fixtures = [
    str(repo / "skill-evals/codex-spec-interviewer/fixtures/input.md"),
    "../outside.md",
    "skill-evals/codex-spec-interviewer/fixtures/symlink.md",
]
rejected = []
for fixture in fixtures:
    try:
        module["fixture_source"](repo, fixture)
    except ValueError:
        rejected.append(fixture)
print(json.dumps(rejected))
