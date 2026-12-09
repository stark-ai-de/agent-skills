import fs from "node:fs";
import path from "node:path";

export const skillName = "freshness-skill";

export const caseText = (index) => `# Case ${index}

## Should Trigger

Yes.

## Prompt

Prepare freshness case ${index}.

## Expected Behavior

- Preserve current proof
  across a wrapped bullet line.

## Deterministic Assertions

- contains: freshness
  marker
${index === 0 ? "\n## Visual Assertions\n\n- artifact_exists: result.png\n" : ""}`;

export const negativeCaseText = (index) => `# Negative case ${index}

## Should Trigger

No

## Prompt

Prepare unrelated negative case ${index}.

## Expected Behavior

- Do not activate the skill.

## Deterministic Assertions

- contains: unrelated
`;

export const skillText = `---
name: ${skillName}
description: Temporary freshness skill used only by the SkillOpt validator.
---

# Freshness Skill
`;

export const seedRepository = ({
  tempRepo,
  skillPath,
  casesDir,
  assetRoot,
  writeFile,
  prepare,
}) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(skillPath, skillText);

  for (let index = 0; index < 8; index += 1) {
    writeFile(path.join(casesDir, `case-${index}.md`), caseText(index));
  }

  for (let index = 0; index < 2; index += 1) {
    writeFile(path.join(casesDir, `negative-${index}.md`), negativeCaseText(index));
  }

  prepare();

  const config = fs
    .readFileSync(path.join(assetRoot, "config.codex-cli-all.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "exploratory")
    .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/data`)
    .replaceAll("<visual-eval-policy>", "full");

  writeFile(
    path.join(
      tempRepo,
      ".agents/skillopt-work",
      skillName,
      "configs/agent-skills.codex-cli-all.yaml",
    ),
    config,
  );
};
