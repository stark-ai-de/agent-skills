import fs from "node:fs";
import {
  assertCandidateIdentity,
  inspectCandidateSource,
  sameFileObservation,
} from "./smoke-source-identity.mjs";

const snapshotOpenedFile = function snapshotOpenedFile(
  sourceDescriptor,
  expected,
  current,
  { repositoryRoot, testOnlyOnSnapshotEvent, pass, phase },
) {
  const openedSourceStat = fs.fstatSync(sourceDescriptor, { bigint: true });

  if (
    !openedSourceStat.isFile() ||
    !sameFileObservation(current.sourceStat, openedSourceStat) ||
    !sameFileObservation(expected.sourceStat, openedSourceStat)
  ) {
    throw new Error(
      `Clean-copy candidate changed while opening for snapshot: ${expected.candidatePath}`,
    );
  }

  const contents = fs.readFileSync(sourceDescriptor);
  const completedSourceStat = fs.fstatSync(sourceDescriptor, { bigint: true });

  if (
    !sameFileObservation(openedSourceStat, completedSourceStat) ||
    BigInt(contents.byteLength) !== completedSourceStat.size
  ) {
    throw new Error(`Clean-copy candidate changed while reading: ${expected.candidatePath}`);
  }

  testOnlyOnSnapshotEvent?.({
    candidatePath: expected.candidatePath,
    pass,
    phase,
    source: current.source,
    stage: "after-read",
  });
  const completedPath = inspectCandidateSource(repositoryRoot, expected.candidatePath);
  assertCandidateIdentity(expected, completedPath);

  if (!sameFileObservation(expected.sourceStat, completedPath.sourceStat)) {
    throw new Error(`Clean-copy candidate path changed after reading: ${expected.candidatePath}`);
  }

  return {
    candidatePath: expected.candidatePath,
    contents,
    mode: Number(completedSourceStat.mode % 0o1000n),
  };
};

const closeSnapshotDescriptor = function closeSnapshotDescriptor(
  sourceDescriptor,
  candidatePath,
  { snapshotFailed, snapshotFailure },
) {
  let closeFailure;
  let closeFailed = false;

  try {
    fs.closeSync(sourceDescriptor);
  } catch (error) {
    closeFailure = error;
    closeFailed = true;
  }

  if (snapshotFailed && closeFailed) {
    throw new AggregateError(
      [snapshotFailure, closeFailure],
      `Clean-copy candidate snapshot and descriptor close both failed: ${candidatePath}`,
      { cause: snapshotFailure },
    );
  }

  if (snapshotFailed) {
    throw snapshotFailure;
  }

  if (closeFailed) {
    throw closeFailure;
  }
};

const openCandidate = function openCandidate(
  expected,
  current,
  { testOnlyOnSnapshotEvent, pass, phase },
) {
  if (!Number.isInteger(fs.constants.O_NOFOLLOW) || !Number.isInteger(fs.constants.O_NONBLOCK)) {
    throw new TypeError(
      `Clean-copy candidate snapshot requires O_NOFOLLOW and O_NONBLOCK: ${expected.candidatePath}`,
    );
  }

  const openFlags = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;
  testOnlyOnSnapshotEvent?.({
    candidatePath: expected.candidatePath,
    openFlags,
    pass,
    phase,
    source: current.source,
    stage: "before-open",
  });

  return fs.openSync(current.source, openFlags);
};

export const readCandidateSnapshot = function readCandidateSnapshot(
  repositoryRoot,
  expected,
  { testOnlyBeforeCandidateOpen, testOnlyOnSnapshotEvent, pass, phase },
) {
  testOnlyOnSnapshotEvent?.({
    candidatePath: expected.candidatePath,
    pass,
    phase,
    source: expected.source,
    stage: "before-pre-open",
  });

  const current = inspectCandidateSource(repositoryRoot, expected.candidatePath);
  assertCandidateIdentity(expected, current);

  if (!sameFileObservation(expected.sourceStat, current.sourceStat)) {
    throw new Error(
      `Clean-copy candidate changed before opening for snapshot: ${expected.candidatePath}`,
    );
  }

  testOnlyBeforeCandidateOpen?.({
    candidatePath: expected.candidatePath,
    source: current.source,
  });

  const sourceDescriptor = openCandidate(expected, current, {
    testOnlyOnSnapshotEvent,
    pass,
    phase,
  });

  let snapshot;
  let snapshotFailure;
  let snapshotFailed = false;

  try {
    snapshot = snapshotOpenedFile(sourceDescriptor, expected, current, {
      repositoryRoot,
      testOnlyOnSnapshotEvent,
      pass,
      phase,
    });
  } catch (error) {
    snapshotFailure = error;
    snapshotFailed = true;
  }

  closeSnapshotDescriptor(sourceDescriptor, expected.candidatePath, {
    snapshotFailed,
    snapshotFailure,
  });

  return snapshot;
};
