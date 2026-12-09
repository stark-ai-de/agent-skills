import path from "node:path";

const writeGroupCases = ({ tempRepo, skillName, writeFile }, groupIndex, groupSize) => {
  for (let caseIndex = 0; caseIndex < groupSize; caseIndex += 1) {
    const visual = groupSize === 4;

    writeFile(
      path.join(
        tempRepo,
        "skill-evals",
        skillName,
        "cases",
        `group-${groupIndex}-case-${caseIndex}.md`,
      ),
      `# Group ${groupIndex} case ${caseIndex}

## Prompt

Prepare the grouped result.

## Should Trigger

Yes

## Split Family

floor-group-${groupIndex}

## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
${visual ? "\n## Visual Assertions\n\n- artifact_exists: grouped.png\n" : ""}`,
    );
  }
};

export const writeGroupedFixture = ({ tempRepo, skillName, writeFile }) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the group floor SkillOpt validator.
---

# Group Floor Skill
`,
  );

  for (const [groupIndex, groupSize] of [6, 6, 4, 4].entries()) {
    writeGroupCases({ tempRepo, skillName, writeFile }, groupIndex, groupSize);
  }
};

export const writeRedistributionFixture = ({ tempRepo, skillName, writeFile }) => {
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the visual DP split validator.
---

# Visual DP Adversary Skill
`,
  );

  const adversaryGroups = [
    { family: "one-visual", size: 1, visual: true },
    { family: "one-nonvisual", size: 1, visual: false },
    { family: "three-visual", size: 3, visual: true },
    { family: "five-nonvisual", size: 5, visual: false },
  ];

  for (const group of adversaryGroups) {
    for (let index = 0; index < group.size; index += 1) {
      writeFile(
        path.join(tempRepo, "skill-evals", skillName, "cases", `${group.family}-${index}.md`),
        `# ${group.family} ${index}

## Prompt

Prepare ${group.family} case ${index}.

## Should Trigger

Yes

## Split Family

${group.family}

## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
${group.visual ? "\n## Visual Assertions\n\n- artifact_exists: result.png\n" : ""}`,
      );
    }
  }
};

export const writeSingleVisualFixture = ({ tempRepo, skillName, writeFile }) => {
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary skill used only by the single visual group validator.
---

# Single Visual Group Skill
`,
  );

  for (let index = 0; index < 10; index += 1) {
    writeFile(
      path.join(tempRepo, "skill-evals", skillName, "cases", `case-${index}.md`),
      `# Case ${index}

## Prompt

Prepare case ${index}.

## Should Trigger

Yes

## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
${index === 0 ? "\n## Visual Assertions\n\n- artifact_exists: result.png\n" : ""}`,
    );
  }
};
