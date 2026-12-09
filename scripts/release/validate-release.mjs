import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { parseSkillText, uniqueSkillFiles } from "./release-skill-metadata.mjs";
import { readGitFile, readTargetFile } from "./release-intent-input.mjs";
import { walk } from "../catalog/catalog-content-validation.mjs";
import {
  compareSemver,
  isVersionIncrease,
  releaseDocumentVersion,
  semverPattern,
} from "./release-intent-versions.mjs";
import { changelogReleaseOrder, splitChangelogSections } from "../lib/release-changelog.mjs";
import {
  automatedReleaseVersionSupported,
  FIRST_AUTOMATED_RELEASE_VERSION,
} from "../lib/release-please-version.mjs";

const parseArgs = function parseArgs(argv) {
  const args = { headRef: null };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--version") {
      args.version = argv[i + 1];
      i += 1;
    } else if (arg === "--base-ref") {
      args.baseRef = argv[i + 1];
      i += 1;
    } else if (arg === "--head-ref") {
      args.headRef = argv[i + 1];
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return args;
};

const git = function git(args, allowFailure = false) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.status !== 0) {
    if (allowFailure) {
      return null;
    }

    throw new Error(result.stderr.trim() || `git ${args.join(" ")} failed`);
  }

  return result.stdout.trimEnd();
};

const readCurrentFile = function readCurrentFile(file) {
  const full = path.join(root, file);

  return fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : null;
};

const changedFiles = function changedFiles(baseRef, headRef) {
  const args = ["diff", "--name-only", "--diff-filter=ACDMRT", baseRef];

  if (headRef) {
    args.push(headRef);
  }

  return git(args)
    .split("\n")
    .map((file) => file.trim())
    .filter(Boolean);
};

const runSkillValidation = function runSkillValidation() {
  const result = spawnSync("pnpm", ["run", "validate:skills"], {
    cwd: root,
    encoding: "utf-8",
    stdio: "pipe",
  });

  if (result.status !== 0) {
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    errors.push("pnpm run validate:skills failed");
  }
};

const runImpactValidation = function runImpactValidation(baseRef, headRef) {
  const commandArgs = [
    path.join(root, "scripts/release/check-release-intent.mjs"),
    "--base-ref",
    baseRef,
  ];

  if (headRef) {
    commandArgs.push("--head-ref", headRef);
  }

  const result = spawnSync(process.execPath, commandArgs, {
    cwd: root,
    encoding: "utf-8",
    stdio: "pipe",
  });

  if (result.status !== 0) {
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    errors.push("release impact contract failed");
  }
};

const validateCurrentPublicSkills = function validateCurrentPublicSkills() {
  const skillFiles = walk(
    path.join(root, "skills"),
    (file) => path.basename(file) === "SKILL.md",
  ).toSorted();

  if (skillFiles.length === 0) {
    errors.push("No public skills found under skills/");

    return;
  }

  for (const file of skillFiles) {
    const rel = path.relative(root, file);
    const props = parseSkillText(fs.readFileSync(file, "utf-8"), rel, errors);

    if (!props) {
      continue;
    }

    if (props.internal) {
      errors.push(`${rel}: public skills must not set metadata.internal: true`);
    }

    if (!props.version) {
      errors.push(`${rel}: public skills must set metadata.version`);
    } else if (!semverPattern.test(props.version)) {
      errors.push(`${rel}: metadata.version must use x.y.z semver`);
    }
  }
};

const validateReleaseDiff = function validateReleaseDiff(baseRef, headRef, releaseVersion) {
  const basePackageVersion = releaseDocumentVersion(
    readGitFile(baseRef, "package.json"),
    "version",
  );

  if (!semverPattern.test(basePackageVersion)) {
    errors.push(
      `Base package.json version is invalid or missing: ${basePackageVersion ?? "(missing)"}`,
    );
  } else if (compareSemver(releaseVersion, basePackageVersion) <= 0) {
    errors.push(
      `package.json version must increase from ${basePackageVersion} to a higher semver; got ${releaseVersion}`,
    );
  }

  const files = changedFiles(baseRef, headRef);

  for (const skillFile of uniqueSkillFiles(files)) {
    const baseText = readGitFile(baseRef, skillFile);
    const currentText = readTargetFile(skillFile, headRef);
    const baseProps = parseSkillText(baseText, skillFile, errors);
    const currentProps = parseSkillText(currentText, skillFile, errors);

    if (![baseProps, currentProps].every(Boolean)) {
      continue;
    }

    if (currentProps.version === baseProps.version) {
      errors.push(
        `${skillFile} changed without increasing metadata.version from ${baseProps.version}`,
      );
    } else if (!isVersionIncrease(baseProps.version, currentProps.version)) {
      errors.push(
        `${skillFile} metadata.version must increase from ${baseProps.version} to a higher semver; got ${currentProps.version}`,
      );
    }
  }
};

const root = process.cwd();
const errors = [];

const args = parseArgs(process.argv.slice(2));

args.version ??= releaseDocumentVersion(readCurrentFile("package.json"), "version");

if (!args.version || !semverPattern.test(args.version)) {
  errors.push(`Version must be x.y.z without leading v: ${args.version ?? "(missing)"}`);
} else if (args.version !== "0.20.1" && !automatedReleaseVersionSupported(args.version)) {
  errors.push(
    `Automated release versions must be ${FIRST_AUTOMATED_RELEASE_VERSION} or newer; got ${args.version}`,
  );
}

if (errors.length === 0) {
  runSkillValidation();
  const currentPackageVersion = releaseDocumentVersion(readCurrentFile("package.json"), "version");

  if (currentPackageVersion !== args.version) {
    errors.push(`package.json version is ${currentPackageVersion}; expected ${args.version}`);
  }

  validateCurrentPublicSkills();

  let checkRelease = !args.baseRef;

  if (args.baseRef) {
    runImpactValidation(args.baseRef, args.headRef);

    const basePackageVersion = releaseDocumentVersion(
      readGitFile(args.baseRef, "package.json"),
      "version",
    );

    checkRelease = basePackageVersion !== currentPackageVersion;
  }

  if (checkRelease) {
    const changelog = readCurrentFile("CHANGELOG.md") ?? "";

    if (!splitChangelogSections(changelog).has(args.version)) {
      errors.push(`CHANGELOG.md is missing a ${args.version} release section`);
    } else if (changelogReleaseOrder(changelog)[0] !== args.version) {
      errors.push(`CHANGELOG.md newest release is not ${args.version}`);
    }

    if (
      releaseDocumentVersion(readCurrentFile(".release-please-manifest.json"), ".") !== args.version
    ) {
      errors.push(`.release-please-manifest.json is not synchronized to ${args.version}`);
    }

    if (args.baseRef) {
      validateReleaseDiff(args.baseRef, args.headRef, args.version);
    }
  }
}

if (errors.length) {
  console.error("Release validation failed:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log(`Release v${args.version} validated.`);
