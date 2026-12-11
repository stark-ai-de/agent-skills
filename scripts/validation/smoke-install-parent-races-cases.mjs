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
import {
  fingerprintGitCandidateRepository,
  copyGitCandidateRepository,
} from "./smoke-install-contract.mjs";
import { restoreSwappedDirectory } from "./smoke-install-fixture-cleanup.mjs";

for (const operation of ["fingerprint", "copy"]) {
  const parentSwapRepositoryRoot = path.join(tmpRoot, `parent-swap-${operation}-source`);
  const parentSwapDestinationRoot = path.join(tmpRoot, `parent-swap-${operation}-copy`);
  const parkedParent = path.join(tmpRoot, `parent-swap-${operation}-parked`);
  fs.mkdirSync(parentSwapRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], parentSwapRepositoryRoot);
  writeFixtureFile(parentSwapRepositoryRoot, "nested/victim.txt", "stable victim bytes\n");
  gitOutput(["add", "nested/victim.txt"], parentSwapRepositoryRoot);

  let parentSwapHookCount = 0;
  let parentWasSwapped = false;

  const options = {
    testOnlyBeforeCandidateOpen({ candidatePath, source }) {
      if (candidatePath !== "nested/victim.txt" || parentSwapHookCount > 0) {
        return;
      }

      parentSwapHookCount += 1;
      const before = fs.lstatSync(source, { bigint: true });
      const sourceParent = path.dirname(source);
      fs.renameSync(sourceParent, parkedParent);
      fs.symlinkSync(parkedParent, sourceParent, process.platform === "win32" ? "junction" : "dir");
      parentWasSwapped = true;
      const after = fs.lstatSync(source, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(parentSwapRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(parentSwapRepositoryRoot, parentSwapDestinationRoot, options);

  try {
    assert.throws(invoke, /symbolic link.*nested|path changed after reading.*victim\.txt/iu);
  } finally {
    restoreSwappedDirectory(
      parentWasSwapped,
      parkedParent,
      path.join(parentSwapRepositoryRoot, "nested"),
    );
  }

  assert.equal(parentSwapHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, parentSwapDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const rootChainContainer = path.join(tmpRoot, `root-chain-${operation}-container`);
  const parkedRootChainContainer = path.join(tmpRoot, `root-chain-${operation}-container-parked`);
  const rootChainRepositoryRoot = path.join(rootChainContainer, "repository");
  const rootChainDestinationRoot = path.join(tmpRoot, `root-chain-${operation}-copy`);
  fs.mkdirSync(rootChainRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], rootChainRepositoryRoot);
  writeFixtureFile(rootChainRepositoryRoot, "victim.txt", "root-chain victim\n");
  gitOutput(["add", "victim.txt"], rootChainRepositoryRoot);

  let rootChainHookCount = 0;
  let rootChainWasSwapped = false;

  const options = {
    testOnlyBeforeCandidateOpen({ candidatePath, source }) {
      if (candidatePath !== "victim.txt" || rootChainHookCount > 0) {
        return;
      }

      rootChainHookCount += 1;
      const rootBefore = fs.lstatSync(rootChainRepositoryRoot, { bigint: true });
      const leafBefore = fs.lstatSync(source, { bigint: true });
      fs.renameSync(rootChainContainer, parkedRootChainContainer);
      fs.symlinkSync(
        parkedRootChainContainer,
        rootChainContainer,
        process.platform === "win32" ? "junction" : "dir",
      );
      rootChainWasSwapped = true;
      const rootAfter = fs.lstatSync(rootChainRepositoryRoot, { bigint: true });
      const leafAfter = fs.lstatSync(source, { bigint: true });
      assert.equal(rootAfter.dev, rootBefore.dev);
      assert.equal(rootAfter.ino, rootBefore.ino);
      assert.equal(leafAfter.dev, leafBefore.dev);
      assert.equal(leafAfter.ino, leafBefore.ino);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(rootChainRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(rootChainRepositoryRoot, rootChainDestinationRoot, options);

  try {
    assert.throws(
      invoke,
      /repository root identity chain.*symbolic link|candidate path changed.*victim\.txt/iu,
    );
  } finally {
    restoreSwappedDirectory(rootChainWasSwapped, parkedRootChainContainer, rootChainContainer);
  }

  assert.equal(rootChainHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, rootChainDestinationRoot);
  }
}

for (const operation of ["fingerprint", "copy"]) {
  const crossCandidateRepositoryRoot = path.join(tmpRoot, `cross-candidate-${operation}-source`);
  const crossCandidateDestinationRoot = path.join(tmpRoot, `cross-candidate-${operation}-copy`);
  fs.mkdirSync(crossCandidateRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], crossCandidateRepositoryRoot);
  writeFixtureFile(crossCandidateRepositoryRoot, "a-victim.txt", "candidate A\n");
  writeFixtureFile(crossCandidateRepositoryRoot, "z-trigger.txt", "candidate B\n");
  gitOutput(["add", "a-victim.txt", "z-trigger.txt"], crossCandidateRepositoryRoot);

  let crossCandidateHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ candidatePath, pass, stage }) {
      if (
        stage !== "after-read" ||
        pass !== "forward" ||
        candidatePath !== "z-trigger.txt" ||
        crossCandidateHookCount > 0
      ) {
        return;
      }

      crossCandidateHookCount += 1;
      const victim = path.join(crossCandidateRepositoryRoot, "a-victim.txt");
      appendToSameInode(victim, "mutated while candidate B was read\n");
    },
  };

  assertCandidateOperationFails(
    operation,
    { root: crossCandidateRepositoryRoot, destination: crossCandidateDestinationRoot },
    options,
    /changed.*a-victim\.txt/iu,
  );
  assert.equal(crossCandidateHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, crossCandidateDestinationRoot);
  }
}
