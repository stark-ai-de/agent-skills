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
import { fingerprintGitCandidateRepository } from "./smoke-install-contract.mjs";

const forwardSealRepositoryRoot = path.join(tmpRoot, "forward-seal-source");

fs.mkdirSync(forwardSealRepositoryRoot, { recursive: true });

gitOutput(["init", "--quiet"], forwardSealRepositoryRoot);

writeFixtureFile(forwardSealRepositoryRoot, "a-victim.txt", "forward candidate A\n");

writeFixtureFile(forwardSealRepositoryRoot, "z-trigger.txt", "forward candidate B\n");

gitOutput(["add", "a-victim.txt", "z-trigger.txt"], forwardSealRepositoryRoot);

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
          appendToSameInode(trigger, "mutated after forward A witness\n");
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
  gitOutput(["init", "--quiet"], reverseSealRepositoryRoot);
  writeFixtureFile(reverseSealRepositoryRoot, "a-victim.txt", "reverse candidate A\n");
  writeFixtureFile(reverseSealRepositoryRoot, "z-trigger.txt", "reverse candidate B\n");
  gitOutput(["add", "a-victim.txt", "z-trigger.txt"], reverseSealRepositoryRoot);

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
      appendToSameInode(victim, "mutated after forward A witness\n");
    },
  };

  assertCandidateOperationFails(
    operation,
    { root: reverseSealRepositoryRoot, destination: reverseSealDestinationRoot },
    options,
    /changed before opening for snapshot: a-victim\.txt/u,
  );
  assert.equal(reverseSealHookCount, 1);

  if (operation === "copy") {
    assertNoCleanCopyArtifacts(tmpRoot, reverseSealDestinationRoot);
  }
}
