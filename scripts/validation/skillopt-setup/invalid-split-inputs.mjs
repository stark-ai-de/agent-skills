import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const duplicateCase = (label) => `# ${label}

## Prompt

Prepare ${label}.

## Should Trigger

Yes

## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
`;

const runSplit = (tempRepo, splitScript, skill) =>
  spawnSync(process.execPath, [splitScript, "--skill", skill, "--seed", "42", "--json"], {
    cwd: tempRepo,
    encoding: "utf-8",
    timeout: 30_000,
  });

const checkDuplicateCase = ({ tempRepo, splitScript, writeFile }) => {
  const duplicateSkill = "duplicate-case-id-skill";
  writeFile(
    path.join(tempRepo, "incubator/skills", duplicateSkill, "SKILL.md"),
    `---
name: ${duplicateSkill}
description: Temporary skill used only by the duplicate case ID validator.
---

# Duplicate Case ID Skill
`,
  );
  writeFile(
    path.join(tempRepo, "skill-evals", duplicateSkill, "cases/a/duplicate.md"),
    duplicateCase("A"),
  );
  writeFile(
    path.join(tempRepo, "skill-evals", duplicateSkill, "cases/b/duplicate.md"),
    duplicateCase("B"),
  );
  const duplicateSplit = runSplit(tempRepo, splitScript, duplicateSkill);

  if (duplicateSplit.status !== 2 || !duplicateSplit.stderr.includes("Duplicate eval case ID")) {
    throw new Error("split preparation accepted recursive duplicate case basenames");
  }

  if (fs.existsSync(path.join(tempRepo, ".agents/skillopt-work", duplicateSkill))) {
    throw new Error(
      "duplicate case ID validation mutated the SkillOpt work directory before failing",
    );
  }
};

const checkInvalidCaseName = ({ tempRepo, splitScript, writeFile }) => {
  const invalidCaseNameSkill = "invalid-case-name-skill";
  writeFile(
    path.join(tempRepo, "incubator/skills", invalidCaseNameSkill, "SKILL.md"),
    `---
name: ${invalidCaseNameSkill}
description: Temporary skill used only by the case filename validator.
---

# Invalid Case Name Skill
`,
  );
  writeFile(
    path.join(tempRepo, "skill-evals", invalidCaseNameSkill, "cases/under_score.md"),
    duplicateCase("Invalid basename"),
  );
  const invalidCaseName = runSplit(tempRepo, splitScript, invalidCaseNameSkill);

  if (
    invalidCaseName.status !== 2 ||
    !invalidCaseName.stderr.includes("lowercase kebab-case") ||
    fs.existsSync(path.join(tempRepo, ".agents/skillopt-work", invalidCaseNameSkill))
  ) {
    throw new Error(
      "split preparation accepted a non-kebab eval case basename or wrote partial output",
    );
  }
};

const checkInvalidFixtures = ({ tempRepo, splitScript, writeFile }) => {
  for (const [index, fixture] of [
    "C:/private.svg",
    "https://example.invalid/icon.svg",
    "../outside.svg",
    "fixtures\\icon.svg",
    "fixtures/a|b.svg",
  ].entries()) {
    const invalidFixtureSkill = `invalid-fixture-${index}-skill`;
    writeFile(
      path.join(tempRepo, "incubator/skills", invalidFixtureSkill, "SKILL.md"),
      `---
name: ${invalidFixtureSkill}
description: Temporary skill used only by the fixture path validator.
---

# Invalid Fixture Skill
`,
    );
    writeFile(
      path.join(tempRepo, "skill-evals", invalidFixtureSkill, "cases/case-one.md"),
      `${duplicateCase("Invalid fixture")}
## Fixtures

- ${fixture}
`,
    );
    const invalidFixture = runSplit(tempRepo, splitScript, invalidFixtureSkill);

    if (
      invalidFixture.status !== 2 ||
      !invalidFixture.stderr.includes("Fixture paths must") ||
      fs.existsSync(path.join(tempRepo, ".agents/skillopt-work", invalidFixtureSkill))
    ) {
      throw new Error(
        `split preparation accepted invalid fixture class ${index} or wrote partial output`,
      );
    }
  }
};

export const validateInvalidSplitInputs = (context) => {
  checkDuplicateCase(context);
  checkInvalidCaseName(context);
  checkInvalidFixtures(context);
};
