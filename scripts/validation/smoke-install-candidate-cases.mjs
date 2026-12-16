import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { tmpRoot, gitOutput, writeFixtureFile } from "./smoke-install-fixture-cases.mjs";
import {
  listGitCandidatePaths,
  fingerprintGitCandidateRepository,
} from "./smoke-install-contract.mjs";

export const repositoryRoot = path.join(tmpRoot, "source");
export const destinationRoot = path.join(tmpRoot, "copy");

fs.mkdirSync(repositoryRoot, { recursive: true });

gitOutput(["init", "--quiet"], repositoryRoot);

writeFixtureFile(
  repositoryRoot,
  ".gitignore",
  [
    ".claude/",
    "packages/ignored-app/.pi/",
    "docs/specs/do-not-publish/*",
    "node_modules/",
    "build/",
    "temp/",
    "",
  ].join("\n"),
);

writeFixtureFile(repositoryRoot, "skills/public-skill/SKILL.md", "name: public-skill\n");

writeFixtureFile(repositoryRoot, "candidate-note.md", "candidate\n");

writeFixtureFile(repositoryRoot, ".claude/private.md", "private\n");

writeFixtureFile(repositoryRoot, ".pi/mcp.json", "{}\n");

writeFixtureFile(repositoryRoot, ".pi/skills/helper/SKILL.md", "name: helper\n");

for (const project of ["packages/app", "packages/ignored-app"]) {
  writeFixtureFile(repositoryRoot, `${project}/.pi/mcp.json`, "{}\n");
  writeFixtureFile(repositoryRoot, `${project}/.pi/skills/helper/SKILL.md`, "name: helper\n");
}

writeFixtureFile(repositoryRoot, "docs/specs/do-not-publish/private.md", "private spec\n");

writeFixtureFile(repositoryRoot, "node_modules/private-package/index.js", "private package\n");

writeFixtureFile(repositoryRoot, "build/generated.js", "generated\n");

writeFixtureFile(repositoryRoot, "temp/transient.txt", "transient\n");

for (const candidatePath of [".gitignore", "candidate-note.md", "skills/public-skill/SKILL.md"]) {
  fs.chmodSync(path.join(repositoryRoot, ...candidatePath.split("/")), 0o644);
}

gitOutput(
  [
    "add",
    ".gitignore",
    ".pi/mcp.json",
    "packages/app/.pi/mcp.json",
    "skills/public-skill/SKILL.md",
  ],
  repositoryRoot,
);

gitOutput(["add", "--force", "packages/ignored-app/.pi/mcp.json"], repositoryRoot);

const rawGitPaths = gitOutput(
  ["ls-files", "--cached", "--others", "--exclude-standard"],
  repositoryRoot,
).split("\n");

assert.ok(rawGitPaths.includes("packages/app/.pi/mcp.json"));

assert.ok(rawGitPaths.includes("packages/app/.pi/skills/helper/SKILL.md"));

assert.ok(rawGitPaths.includes("packages/ignored-app/.pi/mcp.json"));

assert.equal(rawGitPaths.includes("packages/ignored-app/.pi/skills/helper/SKILL.md"), false);

const outsideSecret = path.join(tmpRoot, "outside-secret");

fs.mkdirSync(outsideSecret);

fs.writeFileSync(path.join(outsideSecret, "secret.txt"), "must not be followed\n");

fs.symlinkSync(
  outsideSecret,
  path.join(repositoryRoot, ".claude", "private-link"),
  process.platform === "win32" ? "junction" : "dir",
);

export const candidatePaths = listGitCandidatePaths(repositoryRoot);

assert.deepEqual(candidatePaths, [
  ".gitignore",
  "candidate-note.md",
  "skills/public-skill/SKILL.md",
]);

const statusBeforeFingerprint = gitOutput(
  ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
  repositoryRoot,
);

const indexBeforeFingerprint = fs.readFileSync(path.join(repositoryRoot, ".git", "index"));
export const firstFingerprint = fingerprintGitCandidateRepository(repositoryRoot);
const repeatedFingerprint = fingerprintGitCandidateRepository(repositoryRoot);

assert.deepEqual(repeatedFingerprint, firstFingerprint);

assert.equal(firstFingerprint.algorithm, "sha256");

assert.match(firstFingerprint.digest, /^[a-f0-9]{64}$/u);

assert.equal(firstFingerprint.fileCount, candidatePaths.length);

assert.deepEqual(firstFingerprint.candidatePaths, candidatePaths);

assert.equal(
  gitOutput(["status", "--porcelain=v1", "-z", "--untracked-files=all"], repositoryRoot),
  statusBeforeFingerprint,
);

assert.deepEqual(
  fs.readFileSync(path.join(repositoryRoot, ".git", "index")),
  indexBeforeFingerprint,
);

for (const statePath of [
  ".pi/mcp.json",
  "packages/app/.pi/mcp.json",
  "packages/app/.pi/skills/helper/SKILL.md",
  "packages/ignored-app/.pi/mcp.json",
  "packages/ignored-app/.pi/skills/helper/SKILL.md",
  "packages/new-app/.pi/sessions/session.jsonl",
]) {
  writeFixtureFile(repositoryRoot, statePath, "changed private Pi state\n");
  assert.deepEqual(fingerprintGitCandidateRepository(repositoryRoot), firstFingerprint);
}

const descriptorFailureRepositoryRoot = path.join(tmpRoot, "descriptor-failure-source");

fs.mkdirSync(descriptorFailureRepositoryRoot, { recursive: true });

gitOutput(["init", "--quiet"], descriptorFailureRepositoryRoot);

writeFixtureFile(descriptorFailureRepositoryRoot, "victim.txt", "descriptor failure bytes\n");

gitOutput(["add", "victim.txt"], descriptorFailureRepositoryRoot);

const originalReadFileSync = fs.readFileSync;
const originalCloseSync = fs.closeSync;
const primaryReadFailure = new Error("synthetic candidate read failure");
const concurrentCloseFailure = new Error("synthetic descriptor close failure");
const readDescriptors = [];
const concurrentlyClosedDescriptors = [];
let combinedDescriptorFailure;

try {
  fs.readFileSync = (target, ...arguments_) => {
    if (Number.isInteger(target)) {
      readDescriptors.push(target);
      throw primaryReadFailure;
    }

    return originalReadFileSync(target, ...arguments_);
  };

  fs.closeSync = (descriptor) => {
    concurrentlyClosedDescriptors.push(descriptor);
    originalCloseSync(descriptor);
    throw concurrentCloseFailure;
  };

  try {
    fingerprintGitCandidateRepository(descriptorFailureRepositoryRoot);
  } catch (error) {
    combinedDescriptorFailure = error;
  }
} finally {
  fs.readFileSync = originalReadFileSync;
  fs.closeSync = originalCloseSync;
}

assert.ok(combinedDescriptorFailure instanceof AggregateError);

assert.equal(
  combinedDescriptorFailure.message,
  "Clean-copy candidate snapshot and descriptor close both failed: victim.txt",
);

assert.deepEqual(combinedDescriptorFailure.errors, [primaryReadFailure, concurrentCloseFailure]);

assert.equal(combinedDescriptorFailure.cause, primaryReadFailure);

assert.equal(readDescriptors.length, 1);

assert.deepEqual(concurrentlyClosedDescriptors, readDescriptors);

assert.throws(() => fs.fstatSync(readDescriptors[0]), { code: "EBADF" });

const closeOnlyFailure = new Error("synthetic close-only failure");
const closeOnlyDescriptors = [];
let observedCloseOnlyFailure;

try {
  fs.closeSync = (descriptor) => {
    closeOnlyDescriptors.push(descriptor);
    originalCloseSync(descriptor);
    throw closeOnlyFailure;
  };

  try {
    fingerprintGitCandidateRepository(descriptorFailureRepositoryRoot);
  } catch (error) {
    observedCloseOnlyFailure = error;
  }
} finally {
  fs.closeSync = originalCloseSync;
}

assert.equal(observedCloseOnlyFailure, closeOnlyFailure);

assert.equal(closeOnlyDescriptors.length, 1);

assert.throws(() => fs.fstatSync(closeOnlyDescriptors[0]), { code: "EBADF" });
