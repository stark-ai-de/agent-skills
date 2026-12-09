import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const validateProviderPrompt = function validateProviderPrompt(parsed, { secret, fail }) {
  const providerPrompt = parsed.calls[0]?.user || "";

  for (const expected of [
    "provider-rule.md",
    "Use fixture evidence",
    "fixtures/input.txt",
    "fixture evidence is present",
  ]) {
    if (!providerPrompt.includes(expected)) {
      fail(`provider target prompt omitted bounded resource content ${expected}`);
    }
  }

  if (providerPrompt.includes(secret) || !providerPrompt.includes("[redacted-token]")) {
    fail("provider target resource snapshot did not redact a secret-like value");
  }
};

const validateProviderResponse = function validateProviderResponse(parsed, { secret, fail }) {
  if (
    parsed.text.returncode !== 0 ||
    parsed.text.response !== "provider response" ||
    parsed.text.target_backend !== "openai_chat"
  ) {
    fail(`provider target did not use chat_target: ${JSON.stringify(parsed.text)}`);
  }

  validateProviderPrompt(parsed, { secret, fail });

  if (parsed.visual.returncode !== 126 || !parsed.visual.visual_rollout_blocker) {
    fail("provider target did not fail closed for active visual assertions");
  }
};

const validateJudgeFailure = function validateJudgeFailure(parsed, { errorSecret, fail }) {
  if (
    parsed.semantic_failed.hard !== 0 ||
    parsed.semantic_failed.judge_reason.includes(errorSecret) ||
    !parsed.semantic_failed.judge_reason.includes("[redacted-token]")
  ) {
    fail("provider semantic judge failure diagnostics leaked a secret-like value");
  }
};

const validateProviderJudge = function validateProviderJudge(parsed, { errorSecret, fail }) {
  if (parsed.semantic.hard !== 1 || parsed.semantic.judge_backend !== "provider") {
    fail(
      `provider semantic judge did not score a paraphrased response: ${JSON.stringify(parsed.semantic)}`,
    );
  }

  if (
    parsed.unsafe_semantic.hard !== 0 ||
    parsed.unsafe_semantic.judge_backend !== "provider" ||
    !parsed.unsafe_semantic.judge_reason.includes("does not support optimizer_backend") ||
    !parsed.unsafe_semantic.assertion_results?.some(
      (item) => item.text === "Provider semantic judge completed",
    )
  ) {
    fail("provider semantic judge accepted an unsafe local optimizer backend");
  }

  validateJudgeFailure(parsed, { errorSecret, fail });
};

const validateProviderFailure = function validateProviderFailure(parsed, { errorSecret, fail }) {
  if (
    parsed.oversized.returncode !== 127 ||
    parsed.binary.returncode !== 127 ||
    !parsed.oversized.resource_snapshot_blocker ||
    !parsed.binary.resource_snapshot_blocker
  ) {
    fail("provider target accepted oversized or binary fixture context");
  }

  if (
    parsed.failed.returncode !== 1 ||
    parsed.failed.stderr.includes(errorSecret) ||
    !parsed.failed.stderr.includes("[redacted-token]")
  ) {
    fail("provider target failure diagnostics leaked a secret-like value");
  }
};

export const validateProviderRolloutResult = function validateProviderRolloutResult(
  parsed,
  context,
) {
  validateProviderResponse(parsed, context);
  validateProviderJudge(parsed, context);
  validateProviderFailure(parsed, context);
};

const providerRolloutProgram = `
import json
import runpy
import sys
import types

calls = []
model = types.ModuleType("skillopt.model")
def chat_target(**kwargs):
    calls.append(kwargs)
    return "provider response", {"prompt_tokens": 4, "completion_tokens": 2}
model.chat_target = chat_target
def chat_optimizer(**kwargs):
    return json.dumps({"passed": True, "score": 1.0, "reason": "semantic pass", "assertions": []}), {"prompt_tokens": 3, "completion_tokens": 2}
model.chat_optimizer = chat_optimizer
skillopt = types.ModuleType("skillopt")
skillopt.model = model
sys.modules["skillopt"] = skillopt
sys.modules["skillopt.model"] = model

module = runpy.run_path(sys.argv[1])
evaluator_module = runpy.run_path(sys.argv[2])
rollout = module["AgentSkillsRollout"]({"target_backend": "openai_chat", "exec_timeout": 10})
base = {
    "id": "provider-text",
    "skill_name": __QUALITY_SKILLNAME__,
    "prompt": "Use the provider resources.",
    "fixtures": [__QUALITY_FIXTURE__],
    "visual_assertions": [],
}
text = rollout.run(base, "# Test Skill")
visual = rollout.run({**base, "id": "provider-visual", "visual_assertions": ["artifact_exists: *.png"]}, "# Test Skill")
oversized = rollout.run({**base, "id": "provider-oversized", "fixtures": [__QUALITY_OVERSIZED__]}, "# Test Skill")
binary = rollout.run({**base, "id": "provider-binary", "fixtures": [__QUALITY_BINARY__]}, "# Test Skill")

evaluator = evaluator_module["AgentSkillsEvaluator"]({"judge_backend": "provider"})
semantic = evaluator.score(
    {
        "id": "provider-semantic-judge",
        "skill_name": __QUALITY_SKILLNAME__,
        "expected_behavior": ["Preserve architecture boundaries exactly"],
    },
    {
        "returncode": 0,
        "response": "The module separation remains intact.",
        "artifacts": [],
    },
)
unsafe_evaluator = evaluator_module["AgentSkillsEvaluator"]({
    "judge_backend": "provider",
    "optimizer_backend": "claude_chat",
})
unsafe_semantic = unsafe_evaluator.score(
    {
        "id": "provider-unsafe-optimizer",
        "skill_name": __QUALITY_SKILLNAME__,
        "expected_behavior": ["semantic requirement"],
    },
    {"returncode": 0, "response": "candidate response", "artifacts": []},
)
def failing_chat_optimizer(**kwargs):
    raise RuntimeError(__QUALITY_ERRORSECRET__)
model.chat_optimizer = failing_chat_optimizer
semantic_failed = evaluator.score(
    {
        "id": "provider-semantic-error",
        "skill_name": __QUALITY_SKILLNAME__,
        "expected_behavior": ["semantic requirement"],
    },
    {"returncode": 0, "response": "candidate response", "artifacts": []},
)

def failing_chat_target(**kwargs):
    raise RuntimeError(__QUALITY_ERRORSECRET__)
model.chat_target = failing_chat_target
failed = rollout.run({**base, "id": "provider-failed"}, "# Test Skill")
print(json.dumps({
    "text": text,
    "visual": visual,
    "oversized": oversized,
    "binary": binary,
    "semantic": semantic,
    "unsafe_semantic": unsafe_semantic,
    "semantic_failed": semantic_failed,
    "failed": failed,
    "calls": calls,
}))
`;

const createProviderFixture = function createProviderFixture(
  tempRepo,
  skillName,
  secret,
  writeFile,
) {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, "AGENTS.md"), "# Test repo\n");
  writeFile(
    path.join(tempRepo, "skills/engineering-workflows", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary provider rollout skill used only by the SkillOpt validator.
---

# Provider Rollout Skill
`,
  );
  writeFile(
    path.join(tempRepo, "skills/engineering-workflows", skillName, "references/provider-rule.md"),
    `# Provider rule\n\nUse fixture evidence. Synthetic token that must be redacted: ${secret}\n`,
  );
  const fixture = `skill-evals/${skillName}/fixtures/input.txt`;
  const oversized = `skill-evals/${skillName}/fixtures/oversized.txt`;
  const binary = `skill-evals/${skillName}/fixtures/binary.dat`;
  writeFile(path.join(tempRepo, fixture), "fixture evidence is present\n");
  writeFile(path.join(tempRepo, oversized), "x".repeat(64 * 1024 + 1));
  fs.writeFileSync(path.join(tempRepo, binary), Buffer.from([0, 1, 2, 3]));

  return { fixture, oversized, binary };
};

export const validateProviderTargetRollout = function validateProviderTargetRollout({
  hasPython3,
  assetRoot,
  writeFile,
  fail,
}) {
  if (!hasPython3()) {
    console.warn("python3 unavailable; skipping provider target rollout smoke");

    return;
  }

  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-provider-rollout-"));
  const skillName = "provider-rollout-skill";
  const secret = `sk-provider${"7".repeat(24)}`;
  const errorSecret = `sk-error${"8".repeat(24)}`;
  const template = path.join(assetRoot, "rollout.py.template");

  try {
    const { fixture, oversized, binary } = createProviderFixture(
      tempRepo,
      skillName,
      secret,
      writeFile,
    );

    const python = providerRolloutProgram
      .replaceAll("__QUALITY_SKILLNAME__", JSON.stringify(skillName))
      .replaceAll("__QUALITY_FIXTURE__", JSON.stringify(fixture))
      .replaceAll("__QUALITY_OVERSIZED__", JSON.stringify(oversized))
      .replaceAll("__QUALITY_BINARY__", JSON.stringify(binary))
      .replaceAll("__QUALITY_ERRORSECRET__", JSON.stringify(errorSecret));

    const smoke = spawnSync(
      "python3",
      ["-c", python, template, path.join(assetRoot, "evaluator.py.template")],
      {
        cwd: tempRepo,
        encoding: "utf-8",
        timeout: 30_000,
      },
    );

    if (smoke.status !== 0) {
      fail(
        `provider target rollout smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
      );
    }

    const parsed = JSON.parse(smoke.stdout);

    validateProviderRolloutResult(parsed, { secret, errorSecret, fail });
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};
