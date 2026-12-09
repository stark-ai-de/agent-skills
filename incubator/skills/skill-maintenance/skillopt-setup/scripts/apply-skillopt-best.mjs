#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

import { resolveSkillFrom } from "./readiness-file-inputs.mjs";
import { changeStats, formatChangeStats, simpleDiff } from "./promotion-diff.mjs";

import { fail, parseArgs } from "./promotion-arguments.mjs";
import { splitFrontmatter, updateVersion } from "./promotion-frontmatter.mjs";

import { rejectReasons } from "./promotion-candidate-checks.mjs";

const root = process.cwd();

const formatMetric = function formatMetric(value) {
  return value === null || value === undefined ? "not recorded" : String(value);
};

const isJsonContainer = function isJsonContainer(value) {
  return value !== null && value !== undefined &&
    [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(value));
};

const readJson = function readJson(file, fallback = null) {
  if (!fs.existsSync(file)) {
    return fallback;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return fallback;
  }
};

const finiteNumber = function finiteNumber(value) {
  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const testScoreDelta = function testScoreDelta(recordedDelta, baseline, test) {
  return finiteNumber(recordedDelta) ?? (baseline === null || test === null ? null : test - baseline);
};

const candidateRunSummary = function candidateRunSummary(bestPath) {
  const summary = readJson(path.join(path.dirname(bestPath), "summary.json"), null);

  if (!isJsonContainer(summary)) {
    return {
      status: "not_recorded",
      reason: "summary.json not found next to best_skill.md",
    };
  }

  const baselineTestHard = finiteNumber(summary.baseline_test_hard);
  const testHard = finiteNumber(summary.test_hard);
  const testDeltaHard = testScoreDelta(summary.test_delta_hard, baselineTestHard, testHard);

  const regressed =
    (testDeltaHard !== null && testDeltaHard < 0) ||
    (baselineTestHard !== null && testHard !== null && testHard < baselineTestHard);

  return {
    status: regressed ? "regressed" : "checked",
    baseline_test_hard: baselineTestHard,
    test_hard: testHard,
    test_delta_hard: testDeltaHard,
  };
};

const args = parseArgs(process.argv.slice(2));
const skillPath = resolveSkillFrom(root, args.skill);

if (!skillPath) {
  fail(`Could not find skill: ${args.skill}`);
}

const bestPath = path.resolve(root, args.best);

if (!fs.existsSync(bestPath))
  {
    fail(`Missing best skill candidate: ${path.relative(root, bestPath)}`);
  }

const original = fs.readFileSync(skillPath, "utf-8");
const candidate = fs.readFileSync(bestPath, "utf-8");
const originalParts = splitFrontmatter(original);
const candidateParts = splitFrontmatter(candidate);

if (!originalParts.frontmatter) {
  fail("Original SKILL.md has no frontmatter");
}

const candidateBody = candidateParts.body.trimStart();

const rejections = rejectReasons(
  originalParts.body,
  candidateBody,
  candidateParts.frontmatter,
  originalParts.frontmatter,
);

const scoreGate = candidateRunSummary(bestPath);

if (scoreGate.status === "regressed") {
  rejections.push(
    `candidate regresses test hard score (${scoreGate.baseline_test_hard} -> ${scoreGate.test_hard})`,
  );
}

const promoted = path.relative(root, skillPath).replaceAll("\\", "/").startsWith("skills/");

if (promoted && args.approved && !args.version) {
  rejections.push("promoted public skills require --version for approved adoption");
}

let finalFrontmatter = originalParts.frontmatter;

try {
  finalFrontmatter = updateVersion(originalParts.frontmatter, args.version);
} catch (error) {
  rejections.push(error.message);
}

const normalizedBody = candidateBody.endsWith("\n") ? candidateBody : `${candidateBody}\n`;
const nextText = `---\n${finalFrontmatter.trim()}\n---\n\n${normalizedBody}`;
const diff = simpleDiff(original, nextText);
const changes = changeStats(original, nextText);

const report = {
  ok: rejections.length === 0,
  dry_run: args.dryRun || !args.approved,
  approved: args.approved,
  skill_path: path.relative(root, skillPath).replaceAll("\\", "/"),
  candidate_path: path.relative(root, bestPath).replaceAll("\\", "/"),
  promoted,
  preserved_frontmatter: true,
  score_gate: scoreGate,
  rejections,
  changed: original !== nextText,
  changes,
};

if (rejections.length === 0 && args.approved) {
  const timestamp = new Date().toISOString().replaceAll(/[:.]/gu, "-");

  const backupDir = path.join(
    root,
    ".agents/skillopt-work",
    path.basename(path.dirname(skillPath)),
    "backups",
  );

  const backupPath = path.join(backupDir, `${timestamp}-SKILL.md`);
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(backupPath, original, "utf-8");
  fs.writeFileSync(skillPath, nextText, "utf-8");
  report.backup_path = path.relative(root, backupPath).replaceAll("\\", "/");
}

if (args.json) {
  console.log(JSON.stringify({ ...report, diff }, null, 2));
} else if (args.summary) {
  console.log(`SkillOpt adoption preview: ${args.skill}`);
  console.log(`Target: ${report.skill_path}`);
  console.log(`Candidate: ${report.candidate_path}`);
  console.log(`Changed: ${report.changed ? "yes" : "no"}`);
  console.log(`Change amount: ${formatChangeStats(report.changes)}`);

  if (report.score_gate.status !== "not_recorded") {
    console.log(
      `Test hard score: ${formatMetric(report.score_gate.baseline_test_hard)} -> ${formatMetric(report.score_gate.test_hard)} (delta ${formatMetric(report.score_gate.test_delta_hard)})`,
    );
  }

  console.log(`Safety checks: ${report.ok ? "pass" : "review blockers"}`);

  if (rejections.length) {
    console.log("Review blockers:");

    for (const reason of rejections) {
      console.log(`- ${reason}`);
    }
  }

  console.log("No files written.");

  if (report.changed) {
    console.log("For the full diff, rerun this command without --summary.");
  } else {
    console.log("No content differences after preserving frontmatter.");
  }
} else {
  console.log(`Skill: ${report.skill_path}`);
  console.log(`Candidate: ${report.candidate_path}`);
  console.log(`Dry run: ${report.dry_run ? "yes" : "no"}`);
  console.log(`Accepted by safety checks: ${report.ok ? "yes" : "no"}`);
  console.log(`Change amount: ${formatChangeStats(report.changes)}`);

  if (report.score_gate.status !== "not_recorded") {
    console.log(
      `Test hard score: ${formatMetric(report.score_gate.baseline_test_hard)} -> ${formatMetric(report.score_gate.test_hard)} (delta ${formatMetric(report.score_gate.test_delta_hard)})`,
    );
  }

  if (rejections.length) {
    console.log("Rejections:");

    for (const reason of rejections) {
      console.log(`- ${reason}`);
    }
  }

  console.log("");

  if (report.changed) {
    console.log(diff);
  } else {
    console.log("No content differences after preserving frontmatter.");
  }

  if (args.approved && report.ok) {
    console.log("");
    console.log("Wrote updated SKILL.md.");
    console.log(`Backup: ${report.backup_path}`);
    console.log("Next validation: npm run validate");
  } else if (!args.approved) {
    console.log("");
    console.log("No files written. Rerun with --approved after review.");
  }
}

process.exit(rejections.length ? 1 : 0);
