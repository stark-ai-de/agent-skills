#!/usr/bin/env node

import { readInputs, parseReadme } from "./lib/audit-input.mjs";

import { printReport } from "./lib/audit-report.mjs";

import { inspectAssets } from "./lib/audit-assets.mjs";

import { motionReadinessFindings } from "./lib/audit-motion.mjs";

import { auditFailure, publicErrorMessage } from "./lib/audit-errors.mjs";

const usage = function usage() {
  return [
    "Usage: node audit-readme-logo-assets.mjs --root <repo-root> --readme <relative-path>",
    "",
    "Prints a read-only Markdown report for root-bounded README image/logo assets.",
    "",
    "Exit status: 0 clean; 1 compatibility/readiness findings; 2 unsafe input or path.",
  ].join("\n");
};

const parseArgs = function parseArgs(argv) {
  const args = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--help" || arg === "-h") {
      args.help = true;
      continue;
    }

    if (arg === "--readme") {
      args.readme = argv[i + 1];
      i += 1;
      continue;
    }

    if (arg === "--root") {
      args.root = argv[i + 1];
      i += 1;
      continue;
    }

    throw auditFailure("Unknown command-line option", "UNKNOWN_OPTION");
  }

  return args;
};

const main = function main() {
  let args;

  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(publicErrorMessage(error, "invalid command-line input"));
    console.error(usage());
    process.exit(2);
  }

  if (args.help) {
    console.log(usage());

    return;
  }

  if (!args.root || !args.readme) {
    console.error("Missing required options: --root and --readme");
    console.error(usage());
    process.exit(2);
  }

  const { rootPath, readmeResolution, markdown, readmeDir } = readInputs(args);
  const { blocks, blockNotes, assetRefs } = parseReadme(markdown);

  const { assetRows, assetNotes, assetStates, assetDisplayPaths, unsafeAssetCount } = inspectAssets(
    rootPath,
    readmeDir,
    assetRefs,
  );

  const motionNotes = motionReadinessFindings(blocks, assetStates);

  const findings = [...blockNotes, ...assetNotes, ...motionNotes];
  printReport({
    readmeResolution,
    blocks,
    assetRefs,
    assetRows,
    assetDisplayPaths,
    findings,
    unsafeAssetCount,
  });
};

main();
