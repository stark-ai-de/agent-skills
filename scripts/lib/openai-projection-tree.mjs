import fs from "node:fs";
import path from "node:path";
import { compareTrees } from "./projection-tree-comparison.mjs";

const driftVerbs = {
  unexpected: "unexpected",
  missing: "missing",
  changed: "changed",
  mode: "mode mismatch for",
};

const describeDrift = (name, drift) => {
  const directoryMode = /^directory mode (?<relative>.+)$/u.exec(drift);

  if (directoryMode) {
    return `mode mismatch for OpenAI directory ${name}/${directoryMode.groups.relative}`;
  }

  const match = /^(?<kind>unexpected|missing|changed|mode) (?:directory )?(?<relative>.+)$/u.exec(
    drift,
  );

  if (!match) {
    return `OpenAI tree drift for ${name}: ${drift}`;
  }

  const { kind, relative } = match.groups;
  const noun = /^(?:unexpected|missing) directory /u.test(drift) ? "directory" : "file";

  return `${driftVerbs[kind]} OpenAI ${noun} ${name}/${relative}`;
};

const checkSkillRoots = (skills, targetRoot, errors) => {
  const expected = new Set(skills.map((entry) => `skills/${entry.name}`));

  const actual = new Set(
    fs
      .readdirSync(path.join(targetRoot, "skills"), { withFileTypes: true })
      .map((entry) => `skills/${entry.name}`),
  );

  for (const name of expected) {
    if (!actual.has(name)) {
      errors.push(`missing OpenAI skill root ${name}/`);
    }
  }

  for (const name of actual) {
    if (!expected.has(name)) {
      errors.push(`unexpected OpenAI skill root ${name}/`);
    }
  }
};

export const addTreeErrors = (root, targetRoot, bundle, errors) => {
  checkSkillRoots(bundle.skills, targetRoot, errors);

  for (const entry of bundle.skills) {
    const sourceRoot = path.join(root, entry.source);
    const targetSkillRoot = path.join(targetRoot, "skills", entry.name);

    if (fs.existsSync(targetSkillRoot)) {
      const differences = compareTrees(sourceRoot, targetSkillRoot, {
        excludeGeneratedCaches: true,
      });

      errors.push(...differences.map((drift) => describeDrift(entry.name, drift)));
    }
  }
};
