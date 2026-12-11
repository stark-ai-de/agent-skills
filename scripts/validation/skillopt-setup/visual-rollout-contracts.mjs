import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const filePaths = {
  skill: "SKILL.md",
  "rollout template": "assets/agent-skills-benchmark/rollout.py.template",
  "adapter template": "assets/agent-skills-benchmark/adapter.py.template",
  "readiness script": "scripts/check-skillopt-readiness.mjs",
  "readiness eval sources": "scripts/readiness-eval-sources.mjs",
  "readiness execution": "scripts/readiness-execution.mjs",
  "split script": "scripts/prepare-skillopt-split.mjs",
  "split case inputs": "scripts/split-case-inputs.mjs",
  "setup script": "scripts/setup-skillopt-local.mjs",
  "setup readiness": "scripts/setup-readiness.mjs",
  "setup visual policy": "scripts/setup-visual-policy.mjs",
  "adapter preparer": "scripts/prepare-local-skillopt-adapter.mjs",
  "codex runner reference": "references/codex-cli-runner.md",
  "adapter contract": "references/adapter-contract.md",
  "troubleshooting reference": "references/troubleshooting.md",
};

const documentsMentioningVisualTools = [
  "skill",
  "rollout template",
  "adapter template",
  "readiness execution",
  "codex runner reference",
  "adapter contract",
  "troubleshooting reference",
  "visual rollout eval",
];

const expectedContent = [
  [
    "rollout template",
    [
      "def find_drawio_cli",
      "visual_rollout_blocker",
      "Browser tools",
      "tool_rollout_enabled",
      "process_alive_after_kill",
      "VISUAL_ROLLOUT_PERMISSION_PROFILE",
      "def codex_runtime_read_path",
      "default_permissions=",
      '":minimal"="read"',
      '"."="write"',
      "ROLLOUT_CONTROL_DIR",
      "network.enabled=false",
      "if path.is_symlink()",
    ],
  ],
  ["adapter template", ["require_drawio_cli_for_visual_rollouts"]],
  ["readiness script", ["function readExistingCodexProbe", "expectedCases", "detectDrawioCli"]],
  ["readiness eval sources", ["visualAssertionBullets", "expectedTextOnly", "visual_assertions"]],
  [
    "readiness execution",
    [
      "function visualArtifactReadiness",
      "activePositiveCases",
      "missing_drawio_cli",
      "text_only_ready",
    ],
  ],
  ["split script", ["data-text-only", "companion data-text-only split"]],
  ["split case inputs", ["visual_assertions", "visualAssertionBullets"]],
  ["setup script", ["--visual-eval-policy", "trainingSplitDir"]],
  ["setup readiness", ["passed using existing ignored readiness diagnostics"]],
  ["setup visual policy", ["Visual Assertions", "visualAssertionBullets"]],
  [
    "adapter preparer",
    [
      "selectVisualPolicy({",
      "effective_policy: effectivePolicy",
      "<split-dir>",
      "<visual-eval-policy>",
      "either the target is provider-backed or draw.io Desktop CLI is unavailable",
    ],
  ],
  [
    "skill",
    [
      "Every active Codex target, judge, or reflection role still requires strict isolation",
      "data-text-only",
    ],
  ],
  ["codex runner reference", ["fast-fail with `visual_rollout_blocker`"]],
  [
    "troubleshooting reference",
    ["Visual Artifact Rollouts Fail", "Strict readiness can reuse an existing successful probe"],
  ],
];

export const validateVisualArtifactRolloutContract = (root, skillRoot, assertIncludes) => {
  const documents = new Map(
    Object.entries(filePaths).map(([name, file]) => [
      name,
      fs.readFileSync(path.join(skillRoot, file), "utf-8"),
    ]),
  );

  const evalCase = path.join(
    root,
    "skill-evals/skillopt-setup/cases/visual-rollout-tool-boundary.md",
  );

  documents.set("visual rollout eval", fs.readFileSync(evalCase, "utf-8"));

  for (const name of documentsMentioningVisualTools) {
    const text = documents.get(name);
    assertIncludes(name, text, "visual_assertions");
    assertIncludes(name, text, "tool_rollout_for_visual_assertions");
  }

  for (const [name, needles] of expectedContent) {
    for (const needle of needles) {
      assertIncludes(name, documents.get(name), needle);
    }
  }
};

export const validateRolloutArtifactPolicy = function validateRolloutArtifactPolicy({
  root,
  assetRoot,
  hasPython3,
  run,
  assertNotIncludes,
}) {
  if (!hasPython3()) {
    console.warn("python3 unavailable; skipping SkillOpt rollout artifact-policy smoke");

    return;
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-artifact-policy-"));
  const template = path.join(assetRoot, "rollout.py.template");
  const templateText = fs.readFileSync(template, "utf-8");
  assertNotIncludes("rollout-owned artifact validation", templateText, "runpy");
  assertNotIncludes(
    "rollout-owned artifact validation",
    templateText,
    "prepare_trusted_drawio_validator",
  );
  assertNotIncludes("rollout-owned artifact validation", templateText, "drawio_validator");

  const python = fs.readFileSync(new URL("rollout-artifact-policy.py", import.meta.url), "utf-8");

  try {
    run("SkillOpt rollout artifact-policy smoke", "python3", ["-c", python], {
      env: {
        ...process.env,
        ROLLOUT_TEMPLATE: template,
        PUBLIC_DRAWIO_VALIDATOR: path.join(
          root,
          "skills/engineering-workflows/drawio-diagrams/scripts/validate_drawio.py",
        ),
        TEST_ROOT: tempDir,
      },
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};
