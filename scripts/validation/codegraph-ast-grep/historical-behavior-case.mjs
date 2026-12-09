import { checkArtifactContent, checkArtifactHashes } from "./historical-behavior-artifacts.mjs";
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

  const sourceArtifact =
    sourcePath && knownSources.has(sourcePath)
      ? readUtf8Artifact(sourcePath)
      : { bytes: Buffer.alloc(0), text: "" };

  const promptArtifact = readUtf8Artifact(promptPath);
  const outputArtifact = readUtf8Artifact(outputPath);
  const gradingArtifact = readUtf8Artifact(gradingPath);
  const prompt = promptArtifact.text;
  const output = outputArtifact.text;
  const gradingText = gradingArtifact.text;
  let grading;

  try {
    grading = JSON.parse(gradingText);
  } catch (error) {
    fail(`${gradingPath}: invalid JSON (${error.message})`);

    return null;
  }

  checkArtifactHashes(
    {
      expectedCase,
      caseLabel,
      entry,
      sourceArtifact,
      promptArtifact,
      outputArtifact,
      gradingArtifact,
    },
    fail,
  );

  checkUniqueContent(
    { promptArtifact, outputArtifact, seenPromptHashes, seenOutputHashes, caseLabel },
    fail,
  );

  checkArtifactContent(
    {
      prompt,
      output,
      promptPath,
      outputPath,
      forbiddenOutput,
    },
    fail,
  );

  return gradeHistoricalBehavior(
    { grading, gradingPath, entry, expectedCase, caseLabel, output },
    fail,
  );
};
