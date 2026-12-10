import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  tmpRoot,
  gitOutput,
  writeFixtureFile,
  assertNoCleanCopyArtifacts,
} from "./smoke-install-fixture-cases.mjs";
import {
  appendToSameInode,
  assertCandidateOperationFails,
} from "./smoke-install-candidate-assertions.mjs";

for (const operation of ["fingerprint", "copy"]) {
  const sameInodeRepositoryRoot = path.join(tmpRoot, `same-inode-${operation}-source`);
  const sameInodeDestinationRoot = path.join(tmpRoot, `same-inode-${operation}-copy`);
  fs.mkdirSync(sameInodeRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], sameInodeRepositoryRoot);
  writeFixtureFile(sameInodeRepositoryRoot, "victim.txt", "original bytes\n");
  gitOutput(["add", "victim.txt"], sameInodeRepositoryRoot);

  let sameInodeHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ candidatePath, pass, source, stage }) {
      if (stage !== "before-pre-open" || pass !== "forward" || candidatePath !== "victim.txt") {
        return;
      }

      sameInodeHookCount += 1;
      appendToSameInode(source, "same-inode mutation\n");
    },
  };

  assertCandidateOperationFails(
    operation,
    { root: sameInodeRepositoryRoot, destination: sameInodeDestinationRoot },
    options,
    /changed before opening for snapshot: victim\.txt/u,
  );
  assert.equal(sameInodeHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, sameInodeDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const openRaceRepositoryRoot = path.join(tmpRoot, `open-race-${operation}-source`);
  const openRaceDestinationRoot = path.join(tmpRoot, `open-race-${operation}-copy`);
  fs.mkdirSync(openRaceRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], openRaceRepositoryRoot);
  writeFixtureFile(openRaceRepositoryRoot, "victim.txt", "open-race bytes\n");
  gitOutput(["add", "victim.txt"], openRaceRepositoryRoot);

  let openRaceHookCount = 0;

  const options = {
    testOnlyBeforeCandidateOpen({ candidatePath, source }) {
      if (candidatePath !== "victim.txt" || openRaceHookCount > 0) {
        return;
      }

      openRaceHookCount += 1;
      appendToSameInode(source, "same-inode lstat-to-open mutation\n");
    },
  };

  assertCandidateOperationFails(
    operation,
    { root: openRaceRepositoryRoot, destination: openRaceDestinationRoot },
    options,
    /changed while opening for snapshot: victim\.txt/u,
  );
  assert.equal(openRaceHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, openRaceDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const postReadRepositoryRoot = path.join(tmpRoot, `post-read-${operation}-source`);
  const postReadDestinationRoot = path.join(tmpRoot, `post-read-${operation}-copy`);
  fs.mkdirSync(postReadRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], postReadRepositoryRoot);
  writeFixtureFile(postReadRepositoryRoot, "victim.txt", "post-read bytes\n");
  gitOutput(["add", "victim.txt"], postReadRepositoryRoot);

  let postReadHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ candidatePath, pass, phase, source, stage }) {
      if (
        stage !== "after-read" ||
        pass !== "forward" ||
        phase !== "capture" ||
        candidatePath !== "victim.txt" ||
        postReadHookCount > 0
      ) {
        return;
      }

      postReadHookCount += 1;
      appendToSameInode(source, "same-inode post-read mutation\n");
    },
  };

  assertCandidateOperationFails(
    operation,
    { root: postReadRepositoryRoot, destination: postReadDestinationRoot },
    options,
    /path changed after reading: victim\.txt/u,
  );
  assert.equal(postReadHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, postReadDestinationRoot);
  }
}
