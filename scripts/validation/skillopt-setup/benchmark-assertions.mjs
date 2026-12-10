import fs from "node:fs";
import path from "node:path";
import { section } from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/eval-markdown.mjs";

const minimumCases = 20;

const shouldTrigger = (text) => {
  const [first] = section(text, "Should Trigger").split(/\s+/u);
  const value = first?.replaceAll(".", "").toLowerCase();

  return value !== "no" && value !== "false";
};

const hasDeterministicAssertion = (text) =>
  section(text, "Deterministic Assertions")
    .split(/\r?\n/u)
    .some((line) => {
      const match = /^\s*[-*]\s+(?<body>.+)$/u.exec(line);

      return Boolean(match?.groups.body.trim());
    });

export const validateBenchmarkAssertions = (root, { walk, assertFile }) => {
  const directory = path.join(root, "skill-evals/skillopt-setup");
  assertFile(path.join(directory, "rubric.md"));
  const cases = walk(path.join(directory, "cases")).filter((file) => file.endsWith(".md"));
  const positive = cases.map((file) => fs.readFileSync(file, "utf-8")).filter(shouldTrigger);
  const deterministic = positive.filter(hasDeterministicAssertion).length;

  if (positive.length < minimumCases) {
    throw new Error(
      `skillopt-setup benchmark has only ${positive.length} positive cases; expected at least ${minimumCases}`,
    );
  }

  if (deterministic < minimumCases) {
    throw new Error(
      `skillopt-setup benchmark has only ${deterministic} positive cases with deterministic assertions; expected at least ${minimumCases}`,
    );
  }
};
