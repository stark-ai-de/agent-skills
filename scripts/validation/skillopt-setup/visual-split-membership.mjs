import path from "node:path";

import { readJson, withPreparedSplit } from "./prepared-split.mjs";

const writeFixture = (tempRepo, skillName, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the SkillOpt validator.
---

# None Visual Skill
`,
  );
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/text-only.md"),
    `# Text Only

## Should Trigger

Yes.

## Prompt

Prepare a text-only SkillOpt setup.

## Deterministic Assertions

- contains: SkillOpt

## Visual Assertions

- None.
`,
  );
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/actual-visual.md"),
    `# Actual Visual

## Should Trigger

Yes.

## Prompt

Prepare a visual SkillOpt setup.

## Deterministic Assertions

- contains: SkillOpt

## Visual Assertions

- artifact_exists: *.png
`,
  );
};

const checkTextOnly = (textOnlyItems) => {
  const item = textOnlyItems.find(({ id }) => id.endsWith("/text-only"));

  if (!item) {
    throw new Error(
      "None visual assertion sentinel case was incorrectly excluded from data-text-only",
    );
  }

  if (item.visual_assertions.length !== 0) {
    throw new Error(
      `None visual assertion sentinel was persisted as a visual assertion: ${item.visual_assertions.join(", ")}`,
    );
  }

  if (item.workspace_policy !== "text-only") {
    throw new Error(`text-only case advertised unsafe workspace policy ${item.workspace_policy}`);
  }
};

const checkVisual = (fullItems) => {
  const item = fullItems.find(({ id }) => id.endsWith("/actual-visual"));

  if (item?.workspace_policy !== "isolated-artifact-write") {
    throw new Error(
      `visual case did not declare isolated artifact writes: ${item?.workspace_policy}`,
    );
  }

  if (fullItems.some(({ workspace_policy: policy }) => policy === "workspace-write")) {
    throw new Error("generated split retained legacy broad workspace-write metadata");
  }
};

export const validateNoneVisualAssertionsIgnored = (context) => {
  withPreparedSplit(context, {
    prefix: "skillopt-none-visual-",
    skillName: "none-visual-skill",
    label: "none visual split",
    writeFixture,
    check({ work, loadSplits }) {
      const metadata = readJson(work, "dataset-metadata.json");

      if (metadata.positive_with_visual_assertions !== 1) {
        throw new Error(
          `None visual assertion sentinel should not count as visual; got ${metadata.positive_with_visual_assertions}`,
        );
      }

      checkTextOnly(Object.values(loadSplits("data-text-only")).flat());
      checkVisual(Object.values(loadSplits("data")).flat());
    },
  });
};
