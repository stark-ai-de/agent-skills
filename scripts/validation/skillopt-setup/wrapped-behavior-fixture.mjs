import { seedSkillFixture } from "./fixtures.mjs";
import path from "node:path";

import { withPreparedSplit } from "./prepared-split.mjs";

const writeFixture = (tempRepo, skillName, writeFile) => {
  seedSkillFixture(tempRepo, writeFile, {
    name: skillName,
    description: "Temporary wrapped behavior skill used only by the SkillOpt validator.",
    title: "Wrapped Behavior Skill",
  });
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/wrapped.md"),
    `# Wrapped Behavior

## Should Trigger

Yes.

## Prompt

Prepare a wrapped expected-behavior split.

## Expected Behavior

- Preserve the first line and fold
  the wrapped safety qualifier.
- Keep the second behavior intact.

## Deterministic Assertions

- contains: wrapped
`,
  );
};

const expectedBehavior = [
  "Preserve the first line and fold the wrapped safety qualifier.",
  "Keep the second behavior intact.",
];

export const validateWrappedExpectedBehaviorSplit = (context) => {
  withPreparedSplit(context, {
    prefix: "skillopt-wrapped-behavior-",
    skillName: "wrapped-behavior-skill",
    label: "wrapped behavior split",
    writeFixture,
    check({ loadSplits }) {
      const [item] = Object.values(loadSplits("data")).flat();
      const actual = JSON.stringify(item?.expected_behavior);

      if (actual !== JSON.stringify(expectedBehavior)) {
        throw new Error(`wrapped expected behavior was truncated: ${actual}`);
      }
    },
  });
};
