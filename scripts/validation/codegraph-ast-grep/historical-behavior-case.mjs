import {
  checkArtifactContent,
  checkArtifactHashes,
  readCaptureArtifacts,
} from "./historical-behavior-artifacts.mjs";
import { checkHistoricalCasePaths } from "./historical-behavior-paths.mjs";
import { gradeHistoricalBehavior } from "./historical-behavior-grading.mjs";
import { sha256 } from "./evidence-hashes.mjs";

const checkUniqueContent = (
  { promptArtifact, outputArtifact, seenPromptHashes, seenOutputHashes, caseLabel },
  fail,
) => {
  const promptHash = sha256(promptArtifact.bytes);
  const outputHash = sha256(outputArtifact.bytes);

  if (seenPromptHashes.has(promptHash)) {
    fail(`${caseLabel}: prompt content duplicates another captured case`);
  }

  if (seenOutputHashes.has(outputHash)) {
    fail(`${caseLabel}: output content duplicates another captured case`);
  }

  seenPromptHashes.add(promptHash);
  seenOutputHashes.add(outputHash);
};

export const checkHistoricalBehaviorCase = (
  {
    entry,
    expectedCase,
    caseLabel,
    knownSources,
    behavioralRoot,
    validateRepoPath,
    readUtf8Artifact,
    seen,
    seenPromptHashes,
    seenOutputHashes,
    forbiddenOutput,
  },
  fail,
) => {
  const { sourcePath, promptPath, outputPath, gradingPath } = checkHistoricalCasePaths(
    { entry, expectedCase, caseLabel, knownSources, behavioralRoot, validateRepoPath },
    seen,
    fail,
  );

  if (!promptPath || !outputPath || !gradingPath) {
    return null;
  }

  const paths = { sourcePath, promptPath, outputPath, gradingPath };
  const artifacts = readCaptureArtifacts({ ...paths, knownSources, readUtf8Artifact }, fail);

  if (!artifacts) {
    return null;
  }

  const { promptArtifact, outputArtifact, grading } = artifacts;
  const output = outputArtifact.text;
  checkArtifactHashes({ expectedCase, caseLabel, entry, ...artifacts }, fail);

  checkUniqueContent(
    { promptArtifact, outputArtifact, seenPromptHashes, seenOutputHashes, caseLabel },
    fail,
  );

  checkArtifactContent(
    { prompt: promptArtifact.text, output, promptPath, outputPath, forbiddenOutput },
    fail,
  );

  return gradeHistoricalBehavior(
    { grading, gradingPath, entry, expectedCase, caseLabel, output },
    fail,
  );
};
