import path from "node:path";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  tmpRoot,
  assertNoCleanCopyArtifacts,
  writeFixtureFile,
  gitOutput,
} from "./smoke-install-fixture-cases.mjs";
import {
  fingerprintGitCandidateRepository,
  copyGitCandidateRepository,
} from "./smoke-install-contract.mjs";
import {
  repositoryRoot,
  firstFingerprint,
  destinationRoot,
  candidatePaths,
} from "./smoke-install-candidate-cases.mjs";
import { removePrivateFixture } from "./smoke-install-fixture-cleanup.mjs";

const restrictiveUmaskDestinationRoot = path.join(tmpRoot, "restrictive-umask-copy");

const restrictiveUmaskFailureDestinationRoot = path.join(tmpRoot, "restrictive-umask-failure-copy");

const previousUmask = process.umask(0o777);
let restrictiveUmaskFailureHookCount = 0;

try {
  assert.deepEqual(fingerprintGitCandidateRepository(repositoryRoot), firstFingerprint);
  assert.deepEqual(
    copyGitCandidateRepository(repositoryRoot, restrictiveUmaskDestinationRoot),
    firstFingerprint,
  );
  assert.equal(fs.statSync(restrictiveUmaskDestinationRoot).mode % 0o1000, 0o700);
  assert.equal(
    fs.statSync(path.join(restrictiveUmaskDestinationRoot, "skills")).mode % 0o1000,
    0o700,
  );
  assert.equal(
    fs.statSync(path.join(restrictiveUmaskDestinationRoot, "skills", "public-skill")).mode % 0o1000,
    0o700,
  );
  assert.equal(
    fs.statSync(path.join(restrictiveUmaskDestinationRoot, "skills", "public-skill", "SKILL.md"))
      .mode % 0o1000,
    0o644,
  );
  assert.equal(
    fs.readFileSync(
      path.join(restrictiveUmaskDestinationRoot, "skills", "public-skill", "SKILL.md"),
      "utf-8",
    ),
    "name: public-skill\n",
  );
  assert.deepEqual(
    fs
      .readdirSync(tmpRoot)
      .filter((name) => name.startsWith(`.${path.basename(restrictiveUmaskDestinationRoot)}-`)),
    [],
  );
  fs.rmSync(restrictiveUmaskDestinationRoot, { force: true, recursive: true });

  assert.throws(
    () =>
      copyGitCandidateRepository(repositoryRoot, restrictiveUmaskFailureDestinationRoot, {
        testOnlyOnSnapshotEvent({ stage }) {
          if (stage !== "after-destination-publication" || restrictiveUmaskFailureHookCount > 0) {
            return;
          }

          restrictiveUmaskFailureHookCount += 1;
          throw new Error("synthetic restrictive-umask publication failure");
        },
      }),
    /synthetic restrictive-umask publication failure/u,
  );
  assert.equal(restrictiveUmaskFailureHookCount, 1);
  assertNoCleanCopyArtifacts(tmpRoot, restrictiveUmaskFailureDestinationRoot);
} finally {
  process.umask(previousUmask);

  for (const artifactRoot of [
    restrictiveUmaskDestinationRoot,
    restrictiveUmaskFailureDestinationRoot,
    ...fs
      .readdirSync(tmpRoot)
      .filter(
        (name) =>
          name.startsWith(`.${path.basename(restrictiveUmaskDestinationRoot)}-`) ||
          name.startsWith(`.${path.basename(restrictiveUmaskFailureDestinationRoot)}-`),
      )
      .map((name) => path.join(tmpRoot, name)),
  ]) {
    removePrivateFixture(artifactRoot);
  }
}

const copyResult = copyGitCandidateRepository(repositoryRoot, destinationRoot);

assert.deepEqual(copyResult, firstFingerprint);

assert.equal(
  fs.readFileSync(path.join(destinationRoot, "candidate-note.md"), "utf-8"),
  "candidate\n",
);

assert.equal(
  fs.readFileSync(path.join(destinationRoot, "skills", "public-skill", "SKILL.md"), "utf-8"),
  "name: public-skill\n",
);

for (const excluded of [
  ".git",
  ".claude/private.md",
  ".claude/private-link",
  ".pi",
  "docs/specs/do-not-publish/private.md",
  "node_modules/private-package/index.js",
  "build/generated.js",
  "temp/transient.txt",
]) {
  assert.equal(fs.existsSync(path.join(destinationRoot, ...excluded.split("/"))), false, excluded);
}

writeFixtureFile(repositoryRoot, "candidate-note.md", "changed candidate contents\n");

const contentChangedFingerprint = fingerprintGitCandidateRepository(repositoryRoot);

assert.notEqual(contentChangedFingerprint.digest, firstFingerprint.digest);

writeFixtureFile(repositoryRoot, "candidate-note.md", "candidate\n");

fs.chmodSync(path.join(repositoryRoot, "candidate-note.md"), 0o755);

const modeChangedFingerprint = fingerprintGitCandidateRepository(repositoryRoot);

assert.notEqual(modeChangedFingerprint.digest, firstFingerprint.digest);

fs.chmodSync(path.join(repositoryRoot, "candidate-note.md"), 0o644);

fs.renameSync(
  path.join(repositoryRoot, "candidate-note.md"),
  path.join(repositoryRoot, "renamed-note.md"),
);

const pathChangedFingerprint = fingerprintGitCandidateRepository(repositoryRoot);

assert.notEqual(pathChangedFingerprint.digest, firstFingerprint.digest);

fs.renameSync(
  path.join(repositoryRoot, "renamed-note.md"),
  path.join(repositoryRoot, "candidate-note.md"),
);

writeFixtureFile(repositoryRoot, "additional-candidate.txt", "additional\n");

const candidateSetChangedFingerprint = fingerprintGitCandidateRepository(repositoryRoot);

assert.notEqual(candidateSetChangedFingerprint.digest, firstFingerprint.digest);

fs.rmSync(path.join(repositoryRoot, "additional-candidate.txt"));

assert.deepEqual(fingerprintGitCandidateRepository(repositoryRoot), firstFingerprint);

const reverseCreationRepositoryRoot = path.join(tmpRoot, "reverse-creation-source");

fs.mkdirSync(reverseCreationRepositoryRoot, { recursive: true });

gitOutput(["init", "--quiet"], reverseCreationRepositoryRoot);

writeFixtureFile(
  reverseCreationRepositoryRoot,
  "skills/public-skill/SKILL.md",
  "name: public-skill\n",
);

writeFixtureFile(reverseCreationRepositoryRoot, "candidate-note.md", "candidate\n");

writeFixtureFile(
  reverseCreationRepositoryRoot,
  ".gitignore",
  [".claude/", "docs/specs/do-not-publish/*", "node_modules/", "build/", "temp/", ""].join("\n"),
);

for (const candidatePath of candidatePaths.toReversed()) {
  fs.chmodSync(path.join(reverseCreationRepositoryRoot, ...candidatePath.split("/")), 0o644);
}

gitOutput(["add", ".gitignore", "skills/public-skill/SKILL.md"], reverseCreationRepositoryRoot);

assert.deepEqual(
  fingerprintGitCandidateRepository(reverseCreationRepositoryRoot),
  firstFingerprint,
);
