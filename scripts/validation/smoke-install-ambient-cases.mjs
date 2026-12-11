import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { tmpRoot, gitOutput, writeFixtureFile } from "./smoke-install-fixture-cases.mjs";
import {
  fingerprintGitCandidateRepository,
  listGitCandidatePaths,
  copyGitCandidateRepository,
} from "./smoke-install-contract.mjs";
import { restoreEnvironment } from "./smoke-install-fixture-cleanup.mjs";

const ambientSourceRepositoryRoot = path.join(tmpRoot, "ambient-source");
const ambientDecoyRepositoryRoot = path.join(tmpRoot, "ambient-decoy");
const ambientDestinationRoot = path.join(tmpRoot, "ambient-copy");
const ambientHomeRoot = path.join(tmpRoot, "ambient-home");
const ambientXdgRoot = path.join(tmpRoot, "ambient-xdg");
const ambientIgnoreFile = path.join(tmpRoot, "ambient-ignore");
const ambientSystemConfig = path.join(tmpRoot, "ambient-system.gitconfig");

for (const fixtureRoot of [ambientSourceRepositoryRoot, ambientDecoyRepositoryRoot]) {
  fs.mkdirSync(fixtureRoot, { recursive: true });
  gitOutput(["init", "--quiet"], fixtureRoot);
  writeFixtureFile(fixtureRoot, "safe.txt", "shared safe bytes\n");
}

writeFixtureFile(ambientSourceRepositoryRoot, "omitted-secret.txt", "requested repository bytes\n");

writeFixtureFile(ambientSourceRepositoryRoot, "ambient-hidden.txt", "ambient visible bytes\n");

gitOutput(["add", "safe.txt", "omitted-secret.txt"], ambientSourceRepositoryRoot);

gitOutput(["add", "safe.txt"], ambientDecoyRepositoryRoot);

const ambientBaseline = fingerprintGitCandidateRepository(ambientSourceRepositoryRoot);

assert.deepEqual(ambientBaseline.candidatePaths, [
  "ambient-hidden.txt",
  "omitted-secret.txt",
  "safe.txt",
]);

fs.writeFileSync(ambientIgnoreFile, "ambient-hidden.txt\n", "utf-8");

const ambientConfig = `[core]\n\texcludesFile = ${ambientIgnoreFile.split(path.sep).join("/")}\n`;

writeFixtureFile(ambientHomeRoot, ".gitconfig", ambientConfig);

writeFixtureFile(ambientXdgRoot, "git/config", ambientConfig);

fs.writeFileSync(ambientSystemConfig, ambientConfig, "utf-8");

const gitSteeringEnvironment = {
  GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(ambientDecoyRepositoryRoot, ".git", "objects"),
  GIT_CEILING_DIRECTORIES: tmpRoot,
  GIT_COMMON_DIR: path.join(ambientDecoyRepositoryRoot, ".git"),
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "core.worktree",
  GIT_CONFIG_VALUE_0: ambientDecoyRepositoryRoot,
  GIT_CONFIG_GLOBAL: path.join(ambientHomeRoot, ".gitconfig"),
  GIT_CONFIG_NOSYSTEM: "0",
  GIT_CONFIG_SYSTEM: ambientSystemConfig,
  GIT_DIR: path.join(ambientDecoyRepositoryRoot, ".git"),
  GIT_INDEX_FILE: path.join(ambientDecoyRepositoryRoot, ".git", "index"),
  GIT_OBJECT_DIRECTORY: path.join(ambientDecoyRepositoryRoot, ".git", "objects"),
  GIT_WORK_TREE: ambientDecoyRepositoryRoot,
  HOME: ambientHomeRoot,
  XDG_CONFIG_HOME: ambientXdgRoot,
};

const previousGitEnvironment = new Map(
  Object.keys(gitSteeringEnvironment).map((name) => [name, process.env[name]]),
);

try {
  Object.assign(process.env, gitSteeringEnvironment);
  assert.deepEqual(listGitCandidatePaths(ambientSourceRepositoryRoot), [
    "ambient-hidden.txt",
    "omitted-secret.txt",
    "safe.txt",
  ]);
  assert.deepEqual(fingerprintGitCandidateRepository(ambientSourceRepositoryRoot), ambientBaseline);
  assert.deepEqual(
    copyGitCandidateRepository(ambientSourceRepositoryRoot, ambientDestinationRoot),
    ambientBaseline,
  );
  assert.equal(
    fs.readFileSync(path.join(ambientDestinationRoot, "ambient-hidden.txt"), "utf-8"),
    "ambient visible bytes\n",
  );
  assert.equal(
    fs.readFileSync(path.join(ambientDestinationRoot, "omitted-secret.txt"), "utf-8"),
    "requested repository bytes\n",
  );
  assert.equal(
    fs.readFileSync(path.join(ambientDestinationRoot, "safe.txt"), "utf-8"),
    "shared safe bytes\n",
  );
  assert.deepEqual(
    fs
      .readdirSync(tmpRoot)
      .filter((name) => name.startsWith(`.${path.basename(ambientDestinationRoot)}-`)),
    [],
  );
} finally {
  restoreEnvironment(previousGitEnvironment);
}
