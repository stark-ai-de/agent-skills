import fs from "node:fs";
import path from "node:path";

export const skillName = "active-split-skill";

const workPath = `.agents/skillopt-work/${skillName}`;
const textOnlyPath = `${workPath}/data-text-only`;

const visualSection = `
## Visual Assertions

- artifact_exists: *.png
`;

const caseMarkdown = (index) => `# Case ${index}

## Should Trigger

Yes.

## Prompt

Prepare SkillOpt case ${index}.

## Deterministic Assertions

- contains: SkillOpt
${index < 10 ? visualSection : ""}`;

export const makeItem = (index, visual = false) => ({
  id: `${skillName}/case-${index}`,
  skill_name: skillName,
  case_path: `skill-evals/${skillName}/cases/case-${index}.md`,
  prompt: `Prepare SkillOpt case ${index}.`,
  deterministic_assertions: ["contains: SkillOpt"],
  visual_assertions: visual ? ["artifact_exists: *.png"] : [],
  expected_behavior: ["uses SkillOpt"],
  rubric_path: null,
  fixtures: [],
  split_family: `case:case-${index}`,
  split_group: `sha256:test-group-${index}`,
  tags: ["positive"],
  should_trigger: true,
  workspace_policy: visual ? "isolated-artifact-write" : "text-only",
  source_hash: `test-source-${index}`,
});

const writeCases = (directory, writeFile) => {
  writeFile(path.join(directory, "package.json"), "{}\n");
  writeFile(path.join(directory, "AGENTS.md"), "# Agent Instructions\n");
  writeFile(path.join(directory, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(directory, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the SkillOpt validator.
---

# Active Split Skill
`,
  );

  for (let index = 0; index < 25; index += 1) {
    writeFile(
      path.join(directory, "skill-evals", skillName, "cases", `case-${index}.md`),
      caseMarkdown(index),
    );
  }
};

const writeSplits = (work, writeFile) => {
  const writeItems = (data, split, items) => {
    writeFile(path.join(work, data, split, "items.json"), `${JSON.stringify(items, null, 2)}\n`);
  };

  const splits = [
    { split: "train", count: 13, offset: 0, visual: 5, text: 10 },
    { split: "val", count: 6, offset: 13, visual: 3, text: 11 },
    { split: "test", count: 6, offset: 19, visual: 2, text: 12 },
  ];

  for (const { split, count, offset, visual } of splits) {
    const items = Array.from({ length: count }, (_, index) =>
      makeItem(index + offset, index < visual),
    );

    writeItems("data", split, items);
  }

  for (const { split, text } of splits) {
    writeItems("data-text-only", split, [makeItem(text)]);
  }

  return (split, items) => writeItems("data-text-only", split, items);
};

export const createActiveSplitFixture = (directory, { assetRoot, writeFile }) => {
  writeCases(directory, writeFile);

  const work = path.join(directory, workPath);
  const writeTextOnlyItems = writeSplits(work, writeFile);
  writeFile(path.join(work, "activation/negative-cases.json"), "[]\n");

  const config = fs
    .readFileSync(path.join(assetRoot, "config.hybrid-codex-target.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "official-parity")
    .replaceAll("<split-dir>", textOnlyPath)
    .replaceAll("<visual-eval-policy>", "text-only");

  const configPath = path.join(work, "configs/agent-skills.hybrid-codex-target.yaml");

  writeFile(configPath, config);

  return {
    writeTextOnlyItems,
    setMissingSplit() {
      writeFile(configPath, config.replaceAll(textOnlyPath, `${workPath}/missing-data`));
    },
  };
};
