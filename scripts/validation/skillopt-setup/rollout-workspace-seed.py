
import json
import os
import runpy
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
workspace = Path(os.environ["ROLLOUT_WORKSPACE"])
workspace.mkdir(parents=True, exist_ok=True)
note = module["seed_workspace"](
    workspace,
    {"fixtures": ["skill-evals/codex-spec-interviewer/fixtures/input.md"]},
    "codex-spec-interviewer",
)
print(json.dumps({
    "note": note,
    "files": sorted(str(path.relative_to(workspace)) for path in workspace.rglob("*") if path.is_file()),
}))
