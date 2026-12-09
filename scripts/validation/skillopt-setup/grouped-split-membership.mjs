import path from "node:path";

import { withPreparedSplit } from "./prepared-split.mjs";

const writeFixture = (tempRepo, skillName, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the grouped SkillOpt split validator.
---

# Grouped Split Skill
`,
  );
  const fixture = `skill-evals/${skillName}/fixtures/shared.txt`;
  writeFile(path.join(tempRepo, fixture), "shared fixture\n");

  const writeCase = (name, { family = "", fixturePath = "", visual = false } = {}) => {
    writeFile(
      path.join(tempRepo, "skill-evals", skillName, "cases", `${name}.md`),
      `# ${name}

## Prompt

Prepare ${name}.

## Should Trigger

Yes
${family ? `\n## Split Family\n\n${family}\n` : ""}${fixturePath ? `\n## Fixtures\n\n- ${fixturePath}\n` : ""}
## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
${visual ? `\n## Visual Assertions\n\n- artifact_exists: ${name}.png\n` : ""}`,
    );
  };

  writeCase("family-text", { family: "paired-behavior" });
  writeCase("family-visual", { family: "paired-behavior", visual: true });
  writeCase("fixture-text", { fixturePath: fixture });
  writeCase("fixture-visual", { fixturePath: fixture, visual: true });
  writeCase("transitive-family-a", {
    family: "transitive-alpha",
    fixturePath: fixture,
  });
  writeCase("transitive-bridge", {
    family: "transitive-beta",
    fixturePath: `./${fixture}`,
  });
  writeCase("transitive-family-b", { family: "transitive-beta" });

  for (let index = 0; index < 8; index += 1) {
    writeCase(`independent-${index}`);
  }
};

const membership = (splits, id) => {
  const pair = Object.entries(splits).find(([, items]) =>
    items.some((item) => item.id.endsWith(`/${id}`)),
  );

  const [split] = pair ?? [];

  return split;
};

const checkGrouping = (full) => {
  if (membership(full, "family-text") !== membership(full, "family-visual")) {
    throw new Error("explicit split family crossed a train/validation/test boundary");
  }

  if (membership(full, "fixture-text") !== membership(full, "fixture-visual")) {
    throw new Error("shared fixture cases crossed a train/validation/test boundary");
  }

  const transitiveIds = ["transitive-family-a", "transitive-bridge", "transitive-family-b"];

  if (new Set(transitiveIds.map((id) => membership(full, id))).size !== 1) {
    throw new Error("transitively related family/fixture cases crossed a split boundary");
  }

  const transitiveItems = Object.values(full)
    .flat()
    .filter((item) => transitiveIds.some((id) => item.id.endsWith(`/${id}`)));

  if (new Set(transitiveItems.map((item) => item.split_group)).size !== 1) {
    throw new Error("transitively related family/fixture cases did not share split_group metadata");
  }
};

const checkMetadata = (item) => {
  if (!item.split_family) {
    throw new Error(`text-only case ${item.id} omitted split_family metadata`);
  }

  if (!item.split_group) {
    throw new Error(`text-only case ${item.id} omitted split_group metadata`);
  }
};

const checkTextOnly = (full, textOnly) => {
  for (const [splitName, items] of Object.entries(textOnly)) {
    for (const item of items) {
      if (membership(full, item.id.split("/").at(-1)) !== splitName) {
        throw new Error(`text-only case ${item.id} changed full-split membership`);
      }

      checkMetadata(item);
    }
  }

  if (
    Object.values(textOnly)
      .flat()
      .some((item) => item.id.endsWith("/family-visual") || item.id.endsWith("/fixture-visual"))
  ) {
    throw new Error("text-only split retained a visual assertion case");
  }
};

export const validateGroupedSplitsAndTextOnlyMembership = (context) => {
  withPreparedSplit(context, {
    prefix: "skillopt-grouped-split-",
    skillName: "grouped-split-skill",
    label: "grouped split",
    writeFixture,
    check({ loadSplits }) {
      const full = loadSplits("data");
      const textOnly = loadSplits("data-text-only");

      checkGrouping(full);
      checkTextOnly(full, textOnly);
    },
  });
};
