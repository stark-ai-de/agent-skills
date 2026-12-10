export const validateTimeoutOutcome = function validateTimeoutOutcome(outcome, context) {
  const { stdout, taskMarker, skillMarker, resourceMarker, fail } = context;

  if (outcome.returncode !== 124 || !outcome.timeout) {
    fail(`partial prompt echo did not exercise rollout timeout: ${stdout}`);
  }

  if (outcome.response !== "[redacted-prompt]" || outcome.stdout !== "[redacted-prompt]") {
    fail(`rollout timeout retained captured stdout: ${stdout}`);
  }

  if (!outcome.stderr.includes("[redacted-prompt]")) {
    fail(`rollout timeout omitted redaction evidence: ${stdout}`);
  }

  const serialized = JSON.stringify({
    response: outcome.response,
    stdout: outcome.stdout,
    stderr: outcome.stderr,
  });

  for (const fragment of [
    taskMarker.slice(0, 1),
    skillMarker.slice(0, 5),
    resourceMarker.slice(3, 10),
  ]) {
    if (serialized.includes(fragment)) {
      fail(`rollout timeout leaked partial prompt fragment ${JSON.stringify(fragment)}`);
    }
  }
};

export const timeoutCodexScript = ({
  taskMarker,
  skillMarker,
  resourceMarker,
}) => `#!/usr/bin/env python3
import sys
import time

prompt = sys.stdin.read()
for marker in (${JSON.stringify(taskMarker)}, ${JSON.stringify(skillMarker)}, ${JSON.stringify(resourceMarker)}):
    assert marker in prompt, marker
sys.stdout.write("stdout-diagnostic:" + ${JSON.stringify(taskMarker)}[:1] + ":" + ${JSON.stringify(skillMarker)}[:5])
sys.stdout.flush()
sys.stderr.write("stderr-diagnostic:" + ${JSON.stringify(resourceMarker)}[3:10])
sys.stderr.flush()
time.sleep(3600)
`;

export const timeoutRolloutScript = ({ taskMarker, skillMarker, resourceMarker }) => `
import json
import os
import runpy
import shutil
from pathlib import Path

module = runpy.run_path(os.environ["ROLLOUT_TEMPLATE"])
rollout_globals = module["AgentSkillsRollout"].run.__globals__
rollout_globals["seed_workspace"] = lambda workspace, case, skill_name: "seeded helper note"
rollout_globals["provider_resource_snapshot"] = lambda workspace: ${JSON.stringify(resourceMarker)} + " resource snapshot body"
rollout = module["AgentSkillsRollout"]({
    "codex_exec_path": os.environ["FAKE_CODEX"],
    "exec_timeout": 1,
    "tool_rollout_for_visual_assertions": False,
})
outcome = rollout.run(
    {
        "id": "timeout-partial-echo",
        "skill_name": "test-skill",
        "prompt": ${JSON.stringify(taskMarker)} + " task body",
        "fixtures": [],
        "visual_assertions": [],
    },
    "# Skill\\n\\n" + ${JSON.stringify(skillMarker)} + " skill body",
)
preserved = outcome.get("workspace_preserved")
if preserved and Path(preserved).is_dir():
    shutil.rmtree(preserved)
print(json.dumps(outcome))
`;
