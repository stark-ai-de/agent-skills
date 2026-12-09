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
