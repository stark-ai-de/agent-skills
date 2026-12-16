#!/usr/bin/env node
import { runCliWhenInvoked } from "../lib/cli-entry.mjs";
import { argument } from "../lib/cli-arguments.mjs";

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

// Closed capture set: restored trees do not include release-descriptor.mjs, so
// this path stays literal here instead of being derived at restore time.
export const POST_RELEASE_RECEIPT_SCHEMA_PATH =
  "skill-evals/stark-ai-developer/evidence/post-release-receipt.schema.json";

export const POST_RELEASE_CONTRACT_FILES = Object.freeze([
  "scripts/release/post-release-contract.mjs",
  "scripts/release/resolve-release-tag.mjs",
  "scripts/release/prepare-release-subjects.mjs",
  "scripts/release/compare-release-subjects.mjs",
  "scripts/release/validate-post-release-receipt.mjs",
  "scripts/release/post-release-receipt-invariants.mjs",
  "scripts/release/post-release-archive-invariants.mjs",
  "scripts/release/render-post-release-receipt.mjs",
  "scripts/lib/cli-arguments.mjs",
  "scripts/lib/cli-entry.mjs",
  "scripts/lib/cli-output.mjs",
  "scripts/lib/ajv-errors.mjs",
  "scripts/lib/json-file.mjs",
  "scripts/lib/release-profile-impact.mjs",
  "scripts/lib/release-subject-attestation.mjs",
  "scripts/release/verify-release-subject-attestation.mjs",
  "scripts/lib/release-subject.mjs",
  "scripts/lib/release-validation-runs.mjs",
  "scripts/lib/release-subject-files.mjs",
  "scripts/lib/release-subject-archives.mjs",
  "scripts/lib/release-subject-preparation.mjs",
  "scripts/lib/plugin-source-path.mjs",
  "scripts/lib/plugin-source-reader.mjs",
  "scripts/lib/release-subject-validation.mjs",
  "scripts/lib/release-assets.mjs",
  "scripts/lib/release-published-assets.mjs",
  "scripts/lib/post-release-receipt-renderer.mjs",
  "scripts/lib/post-release-archive-receipt.mjs",
  "scripts/lib/post-release-checks.mjs",
  POST_RELEASE_RECEIPT_SCHEMA_PATH,
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
  ".github/actions/write-run-summary/action.yml",
]);

const parseArgs = function parseArgs(argv) {
  const [mode] = argv;
  const destinationValue = argument(argv, "--destination");

  if (!(mode === "capture" || mode === "restore") || !destinationValue) {
    throw new Error("Usage: post-release-contract.mjs <capture|restore> --destination <directory>");
  }

  return { mode, destination: path.resolve(destinationValue) };
};

const contractRoot = function contractRoot() {
  return path.resolve(import.meta.dirname, "../..");
};

const copyContract = function copyContract(sourceRoot, destinationRoot) {
  fs.mkdirSync(destinationRoot, { recursive: true, mode: 0o755 });

  for (const relative of POST_RELEASE_CONTRACT_FILES) {
    const sourcePath = path.join(sourceRoot, relative);
    const destinationPath = path.join(destinationRoot, relative);
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true, mode: 0o755 });
    fs.copyFileSync(sourcePath, destinationPath);
  }
};

const runCli = function runCli() {
  try {
    const { mode, destination } = parseArgs(process.argv.slice(2));
    copyContract(contractRoot(), destination);
    console.log(
      `${mode === "capture" ? "Captured" : "Restored"} post-release contract: ${destination}`,
    );
  } catch (error) {
    console.error(`Post-release contract operation failed: ${error.message}`);
    process.exitCode = 1;
  }
};

await runCliWhenInvoked(import.meta.url, runCli);
