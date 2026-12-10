import { bullets, section, shouldTrigger } from "./eval-markdown.mjs";
import { walk } from "./file-inputs.mjs";
import fs from "node:fs";
import path from "node:path";

import { visualAssertionBullets } from "./readiness-eval-markdown.mjs";

import { canonicalFixturePath } from "./readiness-fixture-paths.mjs";
import { sha256 } from "./readiness-adapter-manifest.mjs";

export const duplicateExpectedIds = function duplicateExpectedIds(items) {
  const counts = new Map();

  for (const item of items) {
    counts.set(item.id, (counts.get(item.id) || 0) + 1);
  }

  return counts
    .entries()
    .filter(([, count]) => count > 1)
    .map(([id]) => id)
    .toArray();
};

export const expectedSplitFamily = (text, caseFile, fixtures) => {
  const explicit = section(text, "Split Family").trim();

  if (explicit) {
    return explicit;
  }

  return fixtures.length
    ? `fixture:${fixtures.join("|")}`
    : `case:${path.basename(caseFile, ".md")}`;
};

export const expectedArtifactPaths = (root, text, skillName) => {
  const explicit = [
    ...bullets(section(text, "Expected Artifact")),
    ...bullets(section(text, "Expected Artifacts")),
  ];

  if (explicit.length) {
    return explicit;
  }

  return walk(path.join(root, "skill-evals", skillName, "expected"), (file) =>
    fs.statSync(file).isFile(),
  )
    .map((file) => path.relative(root, file).replaceAll("\\", "/"))
    .toSorted();
};

const hasBullets = (text, heading) => bullets(section(text, heading)).length > 0;

const countPositiveCase = (counts, text) => {
  counts.positive += 1;

  if (hasBullets(text, "Deterministic Assertions")) {
    counts.positive_with_deterministic_assertions += 1;
  }

  if (visualAssertionBullets(section(text, "Visual Assertions")).length > 0) {
    counts.positive_with_visual_assertions += 1;
  }

  if (hasBullets(text, "Fixture") || hasBullets(text, "Fixtures")) {
    counts.positive_with_fixtures += 1;
  }

  if (hasBullets(text, "Expected Artifact") || hasBullets(text, "Expected Artifacts")) {
    counts.positive_with_expected_artifacts += 1;
  }
};

export const evalCaseCounts = (evalDir) => {
  const counts = {
    positive: 0,
    negative: 0,
    total: 0,
    positive_with_deterministic_assertions: 0,
    positive_with_visual_assertions: 0,
    positive_with_fixtures: 0,
    positive_with_expected_artifacts: 0,
  };

  if (!evalDir || !fs.existsSync(evalDir)) {
    return counts;
  }

  for (const file of walk(path.join(evalDir, "cases"), (caseFile) => caseFile.endsWith(".md"))) {
    const text = fs.readFileSync(file, "utf-8");

    counts.total += 1;

    if (shouldTrigger(text)) {
      countPositiveCase(counts, text);
    } else {
      counts.negative += 1;
    }
  }

  return counts;
};

const canonicalFixturePaths = (text) => {
  const fixtures = [...bullets(section(text, "Fixture")), ...bullets(section(text, "Fixtures"))];
  const canonical = fixtures.map(canonicalFixturePath);

  return canonical.every(Boolean) ? [...new Set(canonical)].toSorted() : null;
};

export const expectedCases = function expectedCases(root, skillName, expectedTextOnly) {
  const casesDir = path.join(root, "skill-evals", skillName, "cases");
  const expected = [];
  const expectedActivation = [];

  const rubricPath = fs.existsSync(path.join(root, "skill-evals", skillName, "rubric.md"))
    ? `skill-evals/${skillName}/rubric.md`
    : null;

  for (const caseFile of walk(casesDir, (file) => file.endsWith(".md")).toSorted()) {
    const text = fs.readFileSync(caseFile, "utf-8");
    const fixtures = canonicalFixturePaths(text);
    const visualAssertions = visualAssertionBullets(section(text, "Visual Assertions"));
    const positive = shouldTrigger(text);

    const category = positive
      ? { items: expected, tags: ["positive"] }
      : { items: expectedActivation, tags: ["negative", "activation"] };

    const item = {
      id: `${skillName}/${path.basename(caseFile, ".md")}`,
      skill_name: skillName,
      case_path: path.relative(root, caseFile).replaceAll("\\", "/"),
      source_hash: `sha256:${sha256(text)}`,
      fixtures,
      split_family: fixtures ? expectedSplitFamily(text, caseFile, fixtures) : null,
      prompt: section(text, "Prompt"),
      expected_behavior: bullets(section(text, "Expected Behavior")),
      deterministic_assertions: bullets(section(text, "Deterministic Assertions")),
      visual_assertions: visualAssertions,
      expected_artifacts: expectedArtifactPaths(root, text, skillName),
      rubric_path: rubricPath,
      tags: category.tags,
      should_trigger: positive,
      workspace_policy: visualAssertions.length ? "isolated-artifact-write" : "text-only",
    };

    category.items.push(item);
  }

  return {
    expected: expectedTextOnly
      ? expected.filter((item) => !item.visual_assertions.length)
      : expected,
    expectedActivation,
  };
};
