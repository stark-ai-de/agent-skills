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
  fingerprintGitCandidateRepository,
  copyGitCandidateRepository,
} from "./smoke-install-contract.mjs";

for (const operation of ["fingerprint", "copy"]) {
  const sameInodeRepositoryRoot = path.join(tmpRoot, `same-inode-${operation}-source`);
  const sameInodeDestinationRoot = path.join(tmpRoot, `same-inode-${operation}-copy`);
  fs.mkdirSync(sameInodeRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], sameInodeRepositoryRoot);
  writeFixtureFile(sameInodeRepositoryRoot, "victim.txt", "original bytes\n");
  runGit(["add", "victim.txt"], sameInodeRepositoryRoot);

  let sameInodeHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ candidatePath, pass, source, stage }) {
      if (stage !== "before-pre-open" || pass !== "forward" || candidatePath !== "victim.txt") {
        return;
      }

      sameInodeHookCount += 1;
      const before = fs.lstatSync(source, { bigint: true });
      fs.appendFileSync(source, "same-inode mutation\n");
      const after = fs.lstatSync(source, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
      assert.notEqual(after.size, before.size);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(sameInodeRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(sameInodeRepositoryRoot, sameInodeDestinationRoot, options);

  assert.throws(invoke, /changed before opening for snapshot: victim\.txt/u);
  assert.equal(sameInodeHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, sameInodeDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const openRaceRepositoryRoot = path.join(tmpRoot, `open-race-${operation}-source`);
  const openRaceDestinationRoot = path.join(tmpRoot, `open-race-${operation}-copy`);
  fs.mkdirSync(openRaceRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], openRaceRepositoryRoot);
  writeFixtureFile(openRaceRepositoryRoot, "victim.txt", "open-race bytes\n");
  runGit(["add", "victim.txt"], openRaceRepositoryRoot);

  let openRaceHookCount = 0;

  const options = {
    testOnlyBeforeCandidateOpen({ candidatePath, source }) {
      if (candidatePath !== "victim.txt" || openRaceHookCount > 0) {
        return;
      }

      openRaceHookCount += 1;
      const before = fs.lstatSync(source, { bigint: true });
      fs.appendFileSync(source, "same-inode lstat-to-open mutation\n");
      const after = fs.lstatSync(source, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
      assert.notEqual(after.size, before.size);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(openRaceRepositoryRoot, options)
      : () => copyGitCandidateRepository(openRaceRepositoryRoot, openRaceDestinationRoot, options);

  assert.throws(invoke, /changed while opening for snapshot: victim\.txt/u);
  assert.equal(openRaceHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, openRaceDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const postReadRepositoryRoot = path.join(tmpRoot, `post-read-${operation}-source`);
  const postReadDestinationRoot = path.join(tmpRoot, `post-read-${operation}-copy`);
  fs.mkdirSync(postReadRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], postReadRepositoryRoot);
  writeFixtureFile(postReadRepositoryRoot, "victim.txt", "post-read bytes\n");
  runGit(["add", "victim.txt"], postReadRepositoryRoot);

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
      const before = fs.lstatSync(source, { bigint: true });
      fs.appendFileSync(source, "same-inode post-read mutation\n");
      const after = fs.lstatSync(source, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
      assert.notEqual(after.size, before.size);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(postReadRepositoryRoot, options)
      : () => copyGitCandidateRepository(postReadRepositoryRoot, postReadDestinationRoot, options);

  assert.throws(invoke, /path changed after reading: victim\.txt/u);
  assert.equal(postReadHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, postReadDestinationRoot);
  }
}
