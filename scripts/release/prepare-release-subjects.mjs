#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { RELEASE_SUBJECT_FILE } from "../lib/release-subject.mjs";

import {
  readJson,
  normalizeReport,
  hasCurrentReport,
  legacyReport,
} from "../lib/release-subject-preparation.mjs";

const REPRODUCIBILITY_SCRIPTS = [
  "scripts/release/verify-release-reproducibility.mjs",
  "scripts/verify-release-reproducibility.mjs",
];

const parseArgs = function parseArgs(argv) {
  const value = (name) => {
    const index = argv.indexOf(name);
    const result = index === -1 ? null : (argv[index + 1] ?? null);

    return result && !result.startsWith("--") ? result : null;
  };

  const githubOutput = value("--github-output");

  if (!githubOutput) {
    throw new Error("--github-output is required");
  }

  return {
    evidence: value("--evidence"),
    subjectsDir: value("--subjects-dir"),
    githubOutput: path.resolve(githubOutput),
    reportFile: value("--report-file"),
  };
};

const appendOutput = function appendOutput(filePath, values) {
  const lines = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `${name}=${value}`);

  if (lines.length > 0) {
    fs.appendFileSync(filePath, `${lines.join("\n")}\n`);
  }
};

const printChildOutput = function printChildOutput(result) {
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }

  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
};

const writeReport = function writeReport(filePath, report) {
  if (!filePath) {
    return;
  }

  fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true, mode: 0o755 });
  fs.writeFileSync(path.resolve(filePath), `${JSON.stringify(report, null, 2)}\n`);
};

const writeSubjectFile = function writeSubjectFile(subjectsDir, report) {
  if (!subjectsDir) {
    return;
  }

  for (const legacyName of ["SHA256SUMS", "IDENTITY"]) {
    fs.rmSync(path.join(subjectsDir, legacyName), { force: true });
  }

  fs.mkdirSync(subjectsDir, { recursive: true, mode: 0o755 });
  fs.writeFileSync(
    path.join(subjectsDir, RELEASE_SUBJECT_FILE),
    `${JSON.stringify(report, null, 2)}\n`,
    { mode: 0o644 },
  );
};

const appendSubjectOutputs = function appendSubjectOutputs(githubOutput, report) {
  appendOutput(githubOutput, {
    status: report.status,
    source_sha: report.sourceRevision.commit,
    plugin_version: report.pluginVersion,
    openai_sha: report.subjects.openai.sha256,
    skills_only_sha: report.subjects.openaiSkillsOnly?.sha256,
    portable_sha: report.subjects.portable.sha256,
    openai_bytes: report.subjects.openai.bytes,
    skills_only_bytes: report.subjects.openaiSkillsOnly?.bytes,
    portable_bytes: report.subjects.portable.bytes,
    archive_profile: report.archiveProfile,
  });
};

const reproducibilityScript = function reproducibilityScript(root) {
  const relative = REPRODUCIBILITY_SCRIPTS.find((candidate) =>
    fs.existsSync(path.join(root, candidate)),
  );

  if (!relative) {
    throw new Error(
      `missing verify-release-reproducibility.mjs (tried ${REPRODUCIBILITY_SCRIPTS.join(", ")})`,
    );
  }

  return relative;
};

let temporaryRoot;

try {
  const { evidence, subjectsDir, githubOutput, reportFile } = parseArgs(process.argv.slice(2));
  temporaryRoot = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP ?? "/tmp", "release-subjects-"));
  const childOutput = path.join(temporaryRoot, "github-output");
  const childReport = path.join(temporaryRoot, "report.json");

  const childEvidence = evidence
    ? path.resolve(evidence)
    : path.join(temporaryRoot, "legacy-release-evidence.json");

  const args = [
    reproducibilityScript(process.cwd()),
    "--evidence",
    childEvidence,
    "--github-output",
    childOutput,
    "--report-file",
    childReport,
  ];

  if (subjectsDir) {
    args.push("--subjects-dir", path.resolve(subjectsDir));
  }

  const result = spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    encoding: "utf-8",
  });

  printChildOutput(result);

  const current = readJson(childReport);

  if (hasCurrentReport(current)) {
    const normalized = normalizeReport(current);
    writeSubjectFile(subjectsDir, normalized);
    appendSubjectOutputs(githubOutput, normalized);
    writeReport(reportFile, normalized);
    process.exitCode = result.status ?? 1;
  } else if (result.status === 0) {
    const legacy = legacyReport(readJson(childEvidence));
    const normalized = normalizeReport(legacy);

    if (!normalized || !hasCurrentReport(legacy)) {
      throw new Error("Reproducibility completed without current or legacy subject output");
    }

    writeSubjectFile(subjectsDir, normalized);
    appendSubjectOutputs(githubOutput, normalized);
    writeReport(reportFile, normalized);
    console.log("Translated legacy reproducibility evidence into release-subject outputs.");
  } else {
    appendOutput(githubOutput, { status: "blocked" });
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error(`Release subject preparation failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (temporaryRoot) {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
}
