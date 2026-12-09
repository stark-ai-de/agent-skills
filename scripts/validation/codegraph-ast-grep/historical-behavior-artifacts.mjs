import { hasUnsafeControlCharacter } from "./evidence-assertions.mjs";
import { sha256 } from "./evidence-hashes.mjs";

export const checkArtifactHashes = (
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
) => {
  if (expectedCase) {
    if (sha256(sourceArtifact.bytes) !== expectedCase.source_sha256) {
      fail(`${caseLabel}: reviewed source-case content changed`);
    }

    if (sha256(promptArtifact.bytes) !== expectedCase.prompt_sha256) {
      fail(`${caseLabel}: reviewed capture prompt content changed`);
    }
  }

  const recordedHashes = entry.sha256 ?? {};

  for (const [kind, value, expectedHash] of [
    ["source_case", sourceArtifact.bytes, recordedHashes.source_case],
    ["prompt", promptArtifact.bytes, recordedHashes.prompt],
    ["output", outputArtifact.bytes, recordedHashes.output],
    ["grading", gradingArtifact.bytes, recordedHashes.grading],
  ]) {
    const actualHash = sha256(value);

    if (expectedHash !== actualHash) {
      fail(`${caseLabel}: ${kind} hash ${expectedHash || "<missing>"} != ${actualHash}`);
    }
  }
};

export const checkArtifactContent = (
  { prompt, output, promptPath, outputPath, forbiddenOutput },
  fail,
) => {
  if (prompt.length < 200 || !/^## User prompt$/mu.test(prompt)) {
    fail(`${promptPath}: capture prompt must include fixture context and a User prompt section`);
  }

  if (output.trim().length < 100) {
    fail(`${outputPath}: captured final response is empty or trivial`);
  }

  if (/<!--[\s\S]*?-->/u.test(output) || hasUnsafeControlCharacter(output)) {
    fail(`${outputPath}: captured final response contains hidden comments or control bytes`);
  }

  if (forbiddenOutput?.test(output)) {
    fail(`${outputPath}: captured response contradicts the reviewed approval boundary`);
  }
};

export const readCaptureArtifacts = (
  { sourcePath, promptPath, outputPath, gradingPath, knownSources, readUtf8Artifact },
  fail,
) => {
  const sourceArtifact =
    sourcePath && knownSources.has(sourcePath)
      ? readUtf8Artifact(sourcePath)
      : { bytes: Buffer.alloc(0), text: "" };

  const promptArtifact = readUtf8Artifact(promptPath);
  const outputArtifact = readUtf8Artifact(outputPath);
  const gradingArtifact = readUtf8Artifact(gradingPath);
  const gradingText = gradingArtifact.text;
  let grading;

  try {
    grading = JSON.parse(gradingText);
  } catch (error) {
    fail(`${gradingPath}: invalid JSON (${error.message})`);

    return null;
  }

  return { sourceArtifact, promptArtifact, outputArtifact, gradingArtifact, grading };
};
