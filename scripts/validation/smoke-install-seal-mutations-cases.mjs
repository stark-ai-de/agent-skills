import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  tmpRoot,
  runGit,
  writeFixtureFile,
  assertNoCleanCopyArtifacts,
} from "./smoke-install-fixture-cases.mjs";
import {
  listGitCandidatePaths,
  fingerprintGitCandidateRepository,
  copyGitCandidateRepository,
} from "./smoke-install-contract.mjs";

const trackedDeletionRepositoryRoot = path.join(tmpRoot, "tracked-deletion-source");

fs.mkdirSync(trackedDeletionRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], trackedDeletionRepositoryRoot);

writeFixtureFile(trackedDeletionRepositoryRoot, "tracked-deleted.txt", "indexed bytes\n");

runGit(["add", "tracked-deleted.txt"], trackedDeletionRepositoryRoot);

fs.rmSync(path.join(trackedDeletionRepositoryRoot, "tracked-deleted.txt"));

assert.deepEqual(listGitCandidatePaths(trackedDeletionRepositoryRoot), ["tracked-deleted.txt"]);

const stableTrackedDeletion = fingerprintGitCandidateRepository(trackedDeletionRepositoryRoot);

assert.equal(stableTrackedDeletion.fileCount, 0);

assert.deepEqual(stableTrackedDeletion.candidatePaths, []);

for (const [operation, stage] of [
  ["fingerprint", "after-forward-capture"],
  ["copy", "after-reverse-witness"],
]) {
  const trackedDeletionDestinationRoot = path.join(tmpRoot, `tracked-deletion-${operation}-copy`);
  let trackedDeletionHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent(event) {
      if (event.stage !== stage || trackedDeletionHookCount > 0) {
        return;
      }

      trackedDeletionHookCount += 1;
      writeFixtureFile(
        trackedDeletionRepositoryRoot,
        "tracked-deleted.txt",
        "recreated materialized bytes\n",
      );
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(trackedDeletionRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(
            trackedDeletionRepositoryRoot,
            trackedDeletionDestinationRoot,
            options,
          );

  assert.throws(invoke, /Git candidate set changed while capturing the repository/u);
  assert.equal(trackedDeletionHookCount, 1);
  assert.deepEqual(listGitCandidatePaths(trackedDeletionRepositoryRoot), ["tracked-deleted.txt"]);
  fs.rmSync(path.join(trackedDeletionRepositoryRoot, "tracked-deleted.txt"));

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, trackedDeletionDestinationRoot);
  }
}

const initialSetSealRepositoryRoot = path.join(tmpRoot, "initial-set-seal-source");

fs.mkdirSync(initialSetSealRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], initialSetSealRepositoryRoot);

writeFixtureFile(initialSetSealRepositoryRoot, "victim.txt", "set-seal victim\n");

runGit(["add", "victim.txt"], initialSetSealRepositoryRoot);

let initialSetSealHookCount = 0;

assert.throws(
  () =>
    fingerprintGitCandidateRepository(initialSetSealRepositoryRoot, {
      testOnlyOnSnapshotEvent({ stage }) {
        if (stage !== "after-forward-capture" || initialSetSealHookCount > 0) {
          return;
        }

        initialSetSealHookCount += 1;
        writeFixtureFile(initialSetSealRepositoryRoot, "added-candidate.txt", "added\n");
      },
    }),
  /Git candidate set changed while capturing the repository/u,
);

assert.equal(initialSetSealHookCount, 1);

const finalSetSealRepositoryRoot = path.join(tmpRoot, "final-set-seal-source");
const finalSetSealDestinationRoot = path.join(tmpRoot, "final-set-seal-copy");

fs.mkdirSync(finalSetSealRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], finalSetSealRepositoryRoot);

writeFixtureFile(finalSetSealRepositoryRoot, "victim.txt", "final set-seal victim\n");

runGit(["add", "victim.txt"], finalSetSealRepositoryRoot);

let finalSetSealHookCount = 0;

assert.throws(
  () =>
    copyGitCandidateRepository(finalSetSealRepositoryRoot, finalSetSealDestinationRoot, {
      testOnlyOnSnapshotEvent({ stage }) {
        if (stage !== "after-reverse-witness" || finalSetSealHookCount > 0) {
          return;
        }

        finalSetSealHookCount += 1;
        writeFixtureFile(finalSetSealRepositoryRoot, "late-candidate.txt", "late\n");
      },
    }),
  /Git candidate set changed while capturing the repository/u,
);

assert.equal(finalSetSealHookCount, 1);

assertNoCleanCopyArtifacts(tmpRoot, finalSetSealDestinationRoot);

const finalRootContainer = path.join(tmpRoot, "final-root-container");
const parkedFinalRootContainer = path.join(tmpRoot, "final-root-container-parked");
const finalRootRepositoryRoot = path.join(finalRootContainer, "repository");

fs.mkdirSync(finalRootRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], finalRootRepositoryRoot);

writeFixtureFile(finalRootRepositoryRoot, "victim.txt", "final root victim\n");

runGit(["add", "victim.txt"], finalRootRepositoryRoot);

let finalRootHookCount = 0;
let finalRootWasSwapped = false;

try {
  assert.throws(
    () =>
      fingerprintGitCandidateRepository(finalRootRepositoryRoot, {
        testOnlyOnSnapshotEvent({ stage }) {
          if (stage !== "after-reverse-witness" || finalRootHookCount > 0) {
            return;
          }

          finalRootHookCount += 1;
          fs.renameSync(finalRootContainer, parkedFinalRootContainer);
          fs.symlinkSync(
            parkedFinalRootContainer,
            finalRootContainer,
            process.platform === "win32" ? "junction" : "dir",
          );
          finalRootWasSwapped = true;
        },
      }),
    /repository root identity chain.*symbolic link/iu,
  );
} finally {
  if (finalRootWasSwapped) {
    fs.unlinkSync(finalRootContainer);
    fs.renameSync(parkedFinalRootContainer, finalRootContainer);
  }
}

assert.equal(finalRootHookCount, 1);

for (const operation of ["fingerprint", "copy"]) {
  const finalLeafRepositoryRoot = path.join(tmpRoot, `final-leaf-${operation}-source`);
  const finalLeafDestinationRoot = path.join(tmpRoot, `final-leaf-${operation}-copy`);
  fs.mkdirSync(finalLeafRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], finalLeafRepositoryRoot);
  writeFixtureFile(finalLeafRepositoryRoot, "victim.txt", "final leaf victim\n");
  runGit(["add", "victim.txt"], finalLeafRepositoryRoot);
  let finalLeafHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ stage }) {
      if (stage !== "after-reverse-witness" || finalLeafHookCount > 0) {
        return;
      }

      finalLeafHookCount += 1;
      const victim = path.join(finalLeafRepositoryRoot, "victim.txt");
      const before = fs.lstatSync(victim, { bigint: true });
      fs.appendFileSync(victim, "same-inode final-seal mutation\n");
      const after = fs.lstatSync(victim, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
      assert.notEqual(after.size, before.size);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(finalLeafRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(finalLeafRepositoryRoot, finalLeafDestinationRoot, options);

  assert.throws(invoke, /changed during Git-set seal: victim\.txt/u);
  assert.equal(finalLeafHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, finalLeafDestinationRoot);
  }
}
