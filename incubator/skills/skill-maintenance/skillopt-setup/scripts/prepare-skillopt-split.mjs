#!/usr/bin/env node
import { resolveSkillFrom } from "./file-inputs.mjs";
import fs from "node:fs";
import path from "node:path";
import { fail, parseSplitArgs } from "./split-arguments.mjs";

import { splitFrontmatter } from "./promotion-frontmatter.mjs";

import { assignSplitGroups } from "./split-group-membership.mjs";

import { buildSplits, hasVisualAssertions } from "./split-allocation.mjs";

import {
  normalizedFixtureIdentity,
  readSplitCases,
  validateSplitCases,
} from "./split-case-inputs.mjs";
import { sha256 } from "./readiness-adapter-manifest.mjs";

const root = process.cwd();
const EXPLORATORY_MIN = { positive: 10, val: 3, test: 3 };
const OFFICIAL_RECOMMENDED = { positive: 20, val: 5, test: 5 };

const writeJson = function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf-8");
};

const writeSplits = function writeSplits(dataDir, splits) {
  for (const [split, items] of Object.entries(splits)) {
    writeJson(path.join(dataDir, split, "items.json"), items);
  }
};

const splitCounts = function splitCounts(splits) {
  return {
    train: splits.train.length,
    val: splits.val.length,
    test: splits.test.length,
  };
};

const splitWarnings = function splitWarnings(items, splits, label) {
  const warnings = [];

  if (items.length < EXPLORATORY_MIN.positive) {
    warnings.push(
      `${label}: ${items.length} positive case(s); ${EXPLORATORY_MIN.positive}+ recommended before treating optimization as more than exploratory.`,
    );
  }

  if (splits.val.length < EXPLORATORY_MIN.val || splits.test.length < EXPLORATORY_MIN.test) {
    warnings.push(
      `${label}: train=${splits.train.length}, val=${splits.val.length}, test=${splits.test.length}; at least ${EXPLORATORY_MIN.val} validation and ${EXPLORATORY_MIN.test} test cases are recommended.`,
    );
  }

  if (
    items.length < OFFICIAL_RECOMMENDED.positive ||
    splits.val.length < OFFICIAL_RECOMMENDED.val ||
    splits.test.length < OFFICIAL_RECOMMENDED.test
  ) {
    warnings.push(
      `${label}: below official-parity recommendation of ${OFFICIAL_RECOMMENDED.positive}+ positive cases with ${OFFICIAL_RECOMMENDED.val}+ validation and ${OFFICIAL_RECOMMENDED.test}+ test cases.`,
    );
  }

  return warnings;
};

const meetsDatasetFloor = function meetsDatasetFloor(items, splits, floor) {
  return (
    items.length >= floor.positive &&
    splits.val.length >= floor.val &&
    splits.test.length >= floor.test
  );
};

const qualityFor = function qualityFor(items, splits, activationNegativeCases, extra = {}) {
  const warnings = splitWarnings(items, splits, extra.label || "dataset");

  return {
    classification:
      warnings.length === 0 && meetsDatasetFloor(items, splits, OFFICIAL_RECOMMENDED)
        ? "official-parity-candidate"
        : "exploratory",
    proofStatus:
      warnings.length === 0 && meetsDatasetFloor(items, splits, OFFICIAL_RECOMMENDED)
        ? "official-parity-candidate"
        : "blocked",
    thresholds: {
      exploratory_minimum: EXPLORATORY_MIN,
      official_recommended: OFFICIAL_RECOMMENDED,
    },
    positive_cases: items.length,
    split_counts: splitCounts(splits),
    activation_negative_cases: activationNegativeCases.length,
    positive_with_visual_assertions: items.filter(hasVisualAssertions).length,
    warnings,
    ...extra,
  };
};

const args = parseSplitArgs(process.argv.slice(2));
const skillPath = resolveSkillFrom(root, args.skill);

if (!skillPath) {
  fail(`Could not find skill: ${args.skill}`);
}

const skillName = path.basename(path.dirname(skillPath));
const evalDir = path.join(root, "skill-evals", skillName);
const casesDir = path.join(evalDir, "cases");

if (!fs.existsSync(casesDir)) {
  fail(`Missing eval cases: ${path.relative(root, casesDir)}`);
}

const caseFiles = validateSplitCases({ root, casesDir, skillName });

const workDir = path.join(root, ".agents/skillopt-work", skillName);
const initialDir = path.join(workDir, "initial");
const dataDir = path.join(workDir, "data");
const activationDir = path.join(workDir, "activation");

const skillText = fs.readFileSync(skillPath, "utf-8");
const { frontmatter, body } = splitFrontmatter(skillText);

fs.mkdirSync(initialDir, { recursive: true });

fs.writeFileSync(path.join(initialDir, "skill-body.md"), body.trimStart(), "utf-8");

fs.writeFileSync(
  path.join(initialDir, "original-frontmatter.yaml"),
  `${(frontmatter ?? "").trim()}\n`,
  "utf-8",
);

fs.writeFileSync(
  path.join(initialDir, "initial-skill.sha256"),
  `sha256:${sha256(skillText)}\n`,
  "utf-8",
);

const rubricPath = fs.existsSync(path.join(evalDir, "rubric.md"))
  ? path.relative(root, path.join(evalDir, "rubric.md")).replaceAll("\\", "/")
  : null;

const { trainingItems, activationNegativeCases, qualityCounters } = readSplitCases(caseFiles, {
  root,
  skillName,
  rubricPath,
});

assignSplitGroups(trainingItems, normalizedFixtureIdentity);

assignSplitGroups(activationNegativeCases, normalizedFixtureIdentity);

const splits = buildSplits(trainingItems, args);

writeSplits(dataDir, splits);

const textOnlyItems = trainingItems.filter((item) => !hasVisualAssertions(item));
const textOnlyDataDir = path.join(workDir, "data-text-only");

const textOnlySplits = Object.fromEntries(
  Object.entries(splits).map(([name, items]) => [
    name,
    items.filter((item) => !hasVisualAssertions(item)),
  ]),
);

writeSplits(textOnlyDataDir, textOnlySplits);

const excludedVisualPositiveCases = trainingItems.length - textOnlyItems.length;

const textOnly = {
  data_dir: path.relative(root, textOnlyDataDir).replaceAll("\\", "/"),
  excluded_visual_positive_cases: excludedVisualPositiveCases,
  counts: splitCounts(textOnlySplits),
  quality: qualityFor(textOnlyItems, textOnlySplits, activationNegativeCases, {
    label: "text-only dataset",
    variant: "text-only",
  }),
};

writeJson(path.join(activationDir, "negative-cases.json"), activationNegativeCases);

const warnings = splitWarnings(trainingItems, splits, "full dataset");

if (excludedVisualPositiveCases > 0) {
  warnings.push(...textOnly.quality.warnings);
}

const quality = {
  ...qualityFor(trainingItems, splits, activationNegativeCases, {
    label: "full dataset",
    variant: "full",
  }),
  ...qualityCounters,
  variants: {
    full: {
      data_dir: path.relative(root, dataDir).replaceAll("\\", "/"),
      counts: splitCounts(splits),
      positive_with_visual_assertions: trainingItems.filter(hasVisualAssertions).length,
    },
    text_only: textOnly,
  },
  notes: [
    "Activation-only negative cases are excluded from body optimization training.",
    "Negative cases remain useful for readiness and adoption safety review.",
    "Cases connected transitively by explicit split families or normalized shared fixture paths stay in one split.",
    "Split allocation preserves feasible heldout floors before maximizing validation and test visual coverage.",
    "The text-only variant filters the full split without changing train, validation, or test membership.",
    "Deterministic assertions are used by the local evaluator before semantic LLM judging when present.",
    "Visual assertions are checked against rollout artifacts before semantic LLM judging when present.",
    "A companion data-text-only split is always generated; when visual assertion cases exist, that split excludes them for environments without render tooling.",
  ],
};

writeJson(path.join(workDir, "dataset-metadata.json"), quality);

const result = {
  ok: true,
  target_skill: skillName,
  skill_path: path.relative(root, skillPath).replaceAll("\\", "/"),
  work_dir: path.relative(root, workDir).replaceAll("\\", "/"),
  counts: {
    train: splits.train.length,
    val: splits.val.length,
    test: splits.test.length,
    activation_negative: activationNegativeCases.length,
  },
  text_only: textOnly,
  quality,
  warnings,
};

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Prepared SkillOpt split for ${skillName}`);
  console.log(`Work dir: ${result.work_dir}`);
  console.log(
    `Counts: train=${result.counts.train}, val=${result.counts.val}, test=${result.counts.test}, activation_negative=${result.counts.activation_negative}`,
  );

  if (warnings.length) {
    console.log(`Warnings: ${warnings.join("; ")}`);
  }
}
