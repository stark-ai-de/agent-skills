import hashlib
import json
import os
import runpy
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
prompt_marker = "__PROMPT__"
unicode_suffix = "Gr\u00fc\u00dfe \U0001f44b"
artifact_workspace = Path(os.environ["TEST_ROOT"]) / "artifact-workspace"
artifact_workspace.mkdir()
(artifact_workspace / "genuine.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg"><text>safe</text></svg>',
    encoding="utf-8",
)
outside = Path(os.environ["TEST_ROOT"]) / "outside.svg"
outside.write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>outside</text></svg>', encoding="utf-8")
(artifact_workspace / "leak.svg").symlink_to(outside)

rollout = module["AgentSkillsRollout"]({
    "codex_exec_path": os.environ["FAKE_CODEX"],
    "tool_rollout_for_visual_assertions": True,
    "require_drawio_cli_for_visual_rollouts": True,
    "visual_exec_timeout": 10,
})
rollout_globals = rollout.run.__globals__
real_process_io = rollout_globals["BoundedProcessIO"]
transport = {}

class RecordingProcessIO(real_process_io):
    def __init__(self, process, prompt, *args, **kwargs):
        encoded = str(prompt or "").encode("utf-8", errors="replace")
        transport["stdin_bytes"] = len(encoded)
        transport["stdin_sha256"] = hashlib.sha256(encoded).hexdigest()
        super().__init__(process, prompt, *args, **kwargs)

rollout_globals["BoundedProcessIO"] = RecordingProcessIO
try:
    outcome = rollout.run(
        {
            "id": "visual-isolation-smoke",
            "skill_name": "missing-test-skill",
            "prompt": prompt_marker + ":" + unicode_suffix + ":" + ("r" * (140 * 1024)),
            "fixtures": [],
            "visual_assertions": ["artifact_exists: *.svg"],
        },
        "# Test Skill",
    )
finally:
    rollout_globals["BoundedProcessIO"] = real_process_io
print(json.dumps({
    "outcome": outcome,
    "transport": transport,
    "artifact_paths": [item["path"] for item in module["collect_artifacts"](artifact_workspace)],
}))
