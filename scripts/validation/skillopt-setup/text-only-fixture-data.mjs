import path from "node:path";

export const writeNonVisualCases = (tempRepo, skillName, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary non-visual skill used only by the SkillOpt validator.
---

# No Visual Skill
`,
  );

  for (let index = 0; index < 4; index += 1) {
    writeFile(
      path.join(tempRepo, "skill-evals", skillName, "cases", `case-${index}.md`),
      `# Case ${index}

## Should Trigger

Yes.

## Prompt

Prepare a non-visual SkillOpt setup.

## Deterministic Assertions

- contains: SkillOpt

## Visual Assertions

- None.
`,
    );
  }
};

const writeTrainer = (skillOptPath, writeFile) => {
  writeFile(
    path.join(skillOptPath, "skillopt/engine/trainer.py"),
    [
      "import math",
      "",
      "def _resolve_train_size(cfg, dataloader):",
      "    return 10",
      "",
      "def train(cfg, dataloader):",
      "    num_epochs = 1",
      "    batch_size = 1",
      "    accumulation = 1",
      "        train_size = _resolve_train_size(cfg, dataloader)",
      "        steps_per_epoch = math.ceil(train_size / (batch_size * accumulation))",
      "        batches_per_epoch = steps_per_epoch * accumulation",
      "        total_steps = num_epochs * steps_per_epoch",
      '        print(f"\\n  [config] epochs={num_epochs} steps/epoch={steps_per_epoch} "',
      '              f"(auto) accum={accumulation} batch_size={batch_size}")',
      "        return total_steps, batches_per_epoch",
      "",
    ].join("\n"),
  );
};

export const writeUpstreamStub = (skillOptPath, writeFile) => {
  writeFile(path.join(skillOptPath, "configs/_base_/default.yaml"), "{}\n");

  const registrySource = [
    "def _register_builtins():",
    "    pass",
    "",
    "",
    "def get_adapter(cfg):",
    "    return None",
    "",
  ].join("\n");

  writeFile(path.join(skillOptPath, "scripts/train.py"), registrySource);
  writeFile(path.join(skillOptPath, "scripts/eval_only.py"), registrySource);
  writeFile(
    path.join(skillOptPath, "skillopt/config.py"),
    [
      "import os",
      "from typing import Any",
      "import yaml",
      "",
      "_STRUCTURED_SECTIONS = frozenset({",
      "})",
      "_ENV_PLACEHOLDER_ALLOWLIST = frozenset()",
      "",
      "# ── YAML loading with _base_ inheritance",
      "def load_config(abs_path):",
      "    with open(abs_path) as f:",
      "        cfg = yaml.safe_load(f) or {}",
      "    return cfg",
      "",
    ].join("\n"),
  );
  writeTrainer(skillOptPath, writeFile);
};

export const writeVisualCase = (tempRepo, skillName, writeFile) => {
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/visual.md"),
    `# Visual Case

## Should Trigger

Yes.

## Prompt

Create a visual result.

## Expected Behavior

- Produce a diagram.

## Deterministic Assertions

- contains: diagram

## Visual Assertions

- artifact_exists: *.png
`,
  );
};
