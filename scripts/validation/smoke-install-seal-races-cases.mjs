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

const forwardSealRepositoryRoot = path.join(tmpRoot, "forward-seal-source");

fs.mkdirSync(forwardSealRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], forwardSealRepositoryRoot);

writeFixtureFile(forwardSealRepositoryRoot, "a-victim.txt", "forward candidate A\n");

writeFixtureFile(forwardSealRepositoryRoot, "z-trigger.txt", "forward candidate B\n");

runGit(["add", "a-victim.txt", "z-trigger.txt"], forwardSealRepositoryRoot);

const forwardSealOrder = [];
let forwardSealHookCount = 0;

assert.throws(
  () =>
    fingerprintGitCandidateRepository(forwardSealRepositoryRoot, {
      testOnlyOnSnapshotEvent({ candidatePath, pass, phase, stage }) {
        if (phase !== "seal" || pass !== "forward") {
          return;
        }

        if (stage === "before-pre-open") {
          forwardSealOrder.push(candidatePath);
        }

        if (
          stage === "after-read" &&
          candidatePath === "a-victim.txt" &&
          forwardSealHookCount === 0
        ) {
          forwardSealHookCount += 1;
          const trigger = path.join(forwardSealRepositoryRoot, "z-trigger.txt");
          const before = fs.lstatSync(trigger, { bigint: true });
          fs.appendFileSync(trigger, "mutated after forward A witness\n");
          const after = fs.lstatSync(trigger, { bigint: true });
          assert.equal(after.dev, before.dev);
          assert.equal(after.ino, before.ino);
          assert.notEqual(after.size, before.size);
        }
      },
    }),
  /changed before opening for snapshot: z-trigger\.txt/u,
);

assert.equal(forwardSealHookCount, 1);

assert.deepEqual(forwardSealOrder, ["a-victim.txt", "z-trigger.txt"]);

for (const operation of ["fingerprint", "copy"]) {
  const reverseSealRepositoryRoot = path.join(tmpRoot, `reverse-seal-${operation}-source`);
  const reverseSealDestinationRoot = path.join(tmpRoot, `reverse-seal-${operation}-copy`);
  fs.mkdirSync(reverseSealRepositoryRoot, { recursive: true });
  runGit(["init", "--quiet"], reverseSealRepositoryRoot);
  writeFixtureFile(reverseSealRepositoryRoot, "a-victim.txt", "reverse candidate A\n");
  writeFixtureFile(reverseSealRepositoryRoot, "z-trigger.txt", "reverse candidate B\n");
  runGit(["add", "a-victim.txt", "z-trigger.txt"], reverseSealRepositoryRoot);

  let reverseSealHookCount = 0;

  const options = {
    testOnlyOnSnapshotEvent({ candidatePath, pass, phase, stage }) {
      if (
        stage !== "after-read" ||
        phase !== "seal" ||
        pass !== "reverse" ||
        candidatePath !== "z-trigger.txt" ||
        reverseSealHookCount > 0
      ) {
        return;
      }

      reverseSealHookCount += 1;
      const victim = path.join(reverseSealRepositoryRoot, "a-victim.txt");
      const before = fs.lstatSync(victim, { bigint: true });
      fs.appendFileSync(victim, "mutated after forward A witness\n");
      const after = fs.lstatSync(victim, { bigint: true });
      assert.equal(after.dev, before.dev);
      assert.equal(after.ino, before.ino);
      assert.notEqual(after.size, before.size);
    },
  };

  const invoke =
    operation === "fingerprint"
      ? () => fingerprintGitCandidateRepository(reverseSealRepositoryRoot, options)
      : () =>
          copyGitCandidateRepository(
            reverseSealRepositoryRoot,
            reverseSealDestinationRoot,
            options,
          );

  assert.throws(invoke, /changed before opening for snapshot: a-victim\.txt/u);
  assert.equal(reverseSealHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, reverseSealDestinationRoot);
  }
}
