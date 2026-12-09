#!/usr/bin/env node
import fs from "node:fs";

import { checkCatalogRelease } from "./release-intent-catalog.mjs";
import { validateBundledPlugin, validateChangedSkills } from "./release-intent-components.mjs";
import { changedFiles, git } from "./release-intent-input.mjs";

const parseArgs = (argv) => {
  const args = { githubOutput: false, headRef: null };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--base-ref") {
      args.baseRef = argv[index + 1];
      index += 1;
    } else if (arg === "--head-ref") {
      args.headRef = argv[index + 1];
      index += 1;
    } else if (arg === "--github-output") {
      args.githubOutput = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return args;
};

const writeGithubOutput = (values) => {
  if (!process.env.GITHUB_OUTPUT) {
    return;
  }

  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
};

const args = parseArgs(process.argv.slice(2));
const errors = [];
const reasons = [];

if (!args.baseRef || /^0+$/u.test(args.baseRef)) {
  errors.push("A non-empty --base-ref is required to detect release impact.");
} else if (git(["rev-parse", "--verify", `${args.baseRef}^{commit}`], true) === null) {
  errors.push(`Base ref is not available locally: ${args.baseRef}`);
}

let classification = { contractKind: "none", releaseVersion: "" };

if (errors.length === 0) {
  const files = changedFiles(args.baseRef, args.headRef);
  const findings = { errors, reasons };
  classification = checkCatalogRelease(files, args, findings);

  if (classification.contractKind === "none") {
    validateChangedSkills(files, args, findings);
    validateBundledPlugin(files, args, findings);

    if (reasons.length > 0) {
      classification.contractKind = "feature";
    }
  }
}

const { contractKind, releaseVersion } = classification;

if (errors.length > 0) {
  console.error("Release impact check failed:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

const output = {
  release_intent: contractKind === "release-pr" ? "true" : "false",
  component_impact: contractKind === "feature" ? "true" : "false",
  contract_kind: contractKind,
  release_version: releaseVersion,
  release_reasons: reasons.join("; "),
};

if (args.githubOutput) {
  writeGithubOutput(output);
}

if (contractKind === "none") {
  console.log("No release impact detected.");
} else {
  console.log(`${contractKind} contract passed: ${output.release_reasons}`);
}
