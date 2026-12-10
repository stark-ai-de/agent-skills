import crypto from "node:crypto";
import { assertGitCandidateSetUnchanged, prepareGitCandidateSet } from "./smoke-candidate-set.mjs";
import { readCandidateSnapshot } from "./smoke-candidate-snapshot.mjs";

const GIT_CANDIDATE_FINGERPRINT_FORMAT = "agent-skills-git-candidate-v1";

const snapshotWitness = function snapshotWitness(snapshot) {
  return {
    candidatePath: snapshot.candidatePath,
    mode: snapshot.mode,
    sha256: crypto.createHash("sha256").update(snapshot.contents).digest("hex"),
    size: snapshot.contents.byteLength,
  };
};

const assertSnapshotWitnessUnchanged = function assertSnapshotWitnessUnchanged(expected, current) {
  const actual = snapshotWitness(current);

  if (
    expected.candidatePath !== actual.candidatePath ||
    expected.mode !== actual.mode ||
    expected.sha256 !== actual.sha256 ||
    expected.size !== actual.size
  ) {
    throw new Error(
      `Clean-copy candidate content changed during final seal: ${expected.candidatePath}`,
    );
  }
};

const sealPreparedGitCandidateSet = function sealPreparedGitCandidateSet(
  repositoryRoot,
  gitContext,
  prepared,
  { witnesses, testOnlyOnSnapshotEvent },
) {
  testOnlyOnSnapshotEvent?.({
    candidatePath: null,
    pass: "forward",
    phase: "seal",
    source: repositoryRoot,
    stage: "after-forward-capture",
  });
  assertGitCandidateSetUnchanged(prepared, prepareGitCandidateSet(repositoryRoot, gitContext));

  for (const [index, expected] of prepared.candidates.entries()) {
    const snapshot = readCandidateSnapshot(repositoryRoot, expected, {
      testOnlyOnSnapshotEvent,
      pass: "forward",
      phase: "seal",
    });

    assertSnapshotWitnessUnchanged(witnesses[index], snapshot);
  }

  for (let index = prepared.candidates.length - 1; index >= 0; index -= 1) {
    const snapshot = readCandidateSnapshot(repositoryRoot, prepared.candidates[index], {
      testOnlyOnSnapshotEvent,
      pass: "reverse",
      phase: "seal",
    });

    assertSnapshotWitnessUnchanged(witnesses[index], snapshot);
  }

  testOnlyOnSnapshotEvent?.({
    candidatePath: null,
    pass: "reverse",
    phase: "seal",
    source: repositoryRoot,
    stage: "after-reverse-witness",
  });
  assertGitCandidateSetUnchanged(prepared, prepareGitCandidateSet(repositoryRoot, gitContext));
};

export const capturePreparedGitCandidateSet = function capturePreparedGitCandidateSet(
  repositoryRoot,
  gitContext,
  prepared,
  { onCandidate, testOnlyBeforeCandidateOpen, testOnlyOnSnapshotEvent },
) {
  const { candidates } = prepared;
  const fingerprint = crypto.createHash("sha256");
  fingerprint.update(
    `${JSON.stringify({
      fileCount: candidates.length,
      format: GIT_CANDIDATE_FINGERPRINT_FORMAT,
    })}\n`,
  );

  const candidatePaths = [];
  const witnesses = [];

  for (const expected of candidates) {
    const snapshot = readCandidateSnapshot(repositoryRoot, expected, {
      testOnlyBeforeCandidateOpen,
      testOnlyOnSnapshotEvent,
      pass: "forward",
      phase: "capture",
    });

    const witness = snapshotWitness(snapshot);
    fingerprint.update(
      `${JSON.stringify({
        mode: witness.mode.toString(8).padStart(4, "0"),
        path: witness.candidatePath,
        sha256: witness.sha256,
        size: witness.size,
      })}\n`,
    );
    onCandidate?.(snapshot);
    candidatePaths.push(snapshot.candidatePath);
    witnesses.push(witness);
  }

  sealPreparedGitCandidateSet(repositoryRoot, gitContext, prepared, {
    witnesses,
    testOnlyOnSnapshotEvent,
  });

  return {
    algorithm: "sha256",
    candidatePaths,
    digest: fingerprint.digest("hex"),
    fileCount: candidatePaths.length,
    format: GIT_CANDIDATE_FINGERPRINT_FORMAT,
  };
};
