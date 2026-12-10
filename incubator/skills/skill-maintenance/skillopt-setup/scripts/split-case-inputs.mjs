import { bullets, section, shouldTrigger } from "./eval-markdown.mjs";
import { walk } from "./file-inputs.mjs";
import fs from "node:fs";
import path from "node:path";
import { fail } from "./split-arguments.mjs";
import { sha256 } from "./readiness-adapter-manifest.mjs";

import { visualAssertionBullets } from "./readiness-eval-markdown.mjs";
import { disallowedPath } from "./readiness-fixture-paths.mjs";

const fixturePaths = function fixturePaths(text) {
  return [...bullets(section(text, "Fixture")), ...bullets(section(text, "Fixtures"))];
};

export const normalizedFixtureIdentity = function normalizedFixtureIdentity(value) {
  const raw = String(value || "");

  if (!raw || raw !== raw.trim() || disallowedPath(raw)) {
    fail("Fixture paths must be trimmed, relative, repository-local POSIX paths without pipes");
  }

  const normalized = path.posix.normalize(raw);

  if (normalized === "." || normalized === ".." || normalized.startsWith("../")) {
    fail("Fixture paths must stay inside the repository");
  }

  return normalized;
};

const explicitSplitFamily = function explicitSplitFamily(text, caseFile, root) {
  const value = section(text, "Split Family").trim();

  if (!value) {
    return null;
  }

  if (!/^[a-z0-9][a-z0-9-]{0,79}$/u.test(value)) {
    fail(
      `${path.relative(root, caseFile)}: Split Family must be a lowercase kebab-case identifier`,
    );
  }

  return value;
};

const listExpectedArtifacts = function listExpectedArtifacts(root, skillName) {
  const expectedDir = path.join(root, "skill-evals", skillName, "expected");

  return walk(expectedDir, (file) => fs.statSync(file).isFile())
    .map((file) => path.relative(root, file).replaceAll("\\", "/"))
    .toSorted();
};

const expectedArtifactPaths = function expectedArtifactPaths(text, root, skillName) {
  const explicit = [
    ...bullets(section(text, "Expected Artifact")),
    ...bullets(section(text, "Expected Artifacts")),
  ];

  return explicit.length ? explicit : listExpectedArtifacts(root, skillName);
};

export const validateSplitCases = function validateSplitCases({ root, casesDir, skillName }) {
  const caseFiles = walk(casesDir, (file) => file.endsWith(".md")).toSorted();
  const casePathById = new Map();

  for (const caseFile of caseFiles) {
    const slug = path.basename(caseFile, ".md");

    if (!/^[a-z0-9][a-z0-9-]{0,127}$/u.test(slug)) {
      fail(`${path.relative(root, caseFile)}: Eval case basenames must be lowercase kebab-case`);
    }

    const id = `${skillName}/${slug}`;
    const previous = casePathById.get(id);

    if (previous) {
      fail(
        `Duplicate eval case ID ${id}: ${path.relative(root, previous)} and ${path.relative(root, caseFile)}. Case basenames must be unique within one skill.`,
      );
    }

    casePathById.set(id, caseFile);
    const text = fs.readFileSync(caseFile, "utf-8");

    for (const fixture of fixturePaths(text)) {
      normalizedFixtureIdentity(fixture);
    }

    explicitSplitFamily(text, caseFile, root);
  }

  return caseFiles;
};

const readCase = function readCase(caseFile, { root, skillName, rubricPath }) {
  const text = fs.readFileSync(caseFile, "utf-8");
  const trigger = shouldTrigger(text);
  const relCasePath = path.relative(root, caseFile).replaceAll("\\", "/");
  const fixtures = fixturePaths(text);

  const normalizedFixtures = [
    ...new Set(fixtures.map(normalizedFixtureIdentity).filter(Boolean)),
  ].toSorted();

  const splitFamily =
    explicitSplitFamily(text, caseFile, root) ||
    (normalizedFixtures.length
      ? `fixture:${normalizedFixtures.join("|")}`
      : `case:${path.basename(caseFile, ".md")}`);

  const expectedArtifacts = expectedArtifactPaths(text, root, skillName);
  const deterministic = bullets(section(text, "Deterministic Assertions"));
  const visual = visualAssertionBullets(section(text, "Visual Assertions"));

  return {
    id: `${skillName}/${path.basename(caseFile, ".md")}`,
    skill_name: skillName,
    case_path: relCasePath,
    prompt: section(text, "Prompt"),
    expected_behavior: bullets(section(text, "Expected Behavior")),
    rubric_path: rubricPath,
    fixtures: normalizedFixtures,
    split_family: splitFamily,
    expected_artifacts: expectedArtifacts,
    deterministic_assertions: deterministic,
    visual_assertions: visual,
    tags: trigger ? ["positive"] : ["negative", "activation"],
    should_trigger: trigger,
    workspace_policy: visual.length > 0 ? "isolated-artifact-write" : "text-only",
    source_hash: `sha256:${sha256(text)}`,
  };
};

export const readSplitCases = function readSplitCases(caseFiles, context) {
  const trainingItems = [];
  const activationNegativeCases = [];

  const qualityCounters = {
    positive_with_deterministic_assertions: 0,
    positive_with_visual_assertions: 0,
    positive_with_fixtures: 0,
    positive_with_expected_artifacts: 0,
  };

  for (const caseFile of caseFiles) {
    const item = readCase(caseFile, context);

    if (!item.should_trigger) {
      activationNegativeCases.push(item);
      continue;
    }

    for (const [field, entries] of [
      ["positive_with_deterministic_assertions", item.deterministic_assertions],
      ["positive_with_visual_assertions", item.visual_assertions],
      ["positive_with_fixtures", item.fixtures],
      ["positive_with_expected_artifacts", item.expected_artifacts],
    ]) {
      if (entries.length) {
        qualityCounters[field] += 1;
      }
    }

    trainingItems.push(item);
  }

  return { trainingItems, activationNegativeCases, qualityCounters };
};
