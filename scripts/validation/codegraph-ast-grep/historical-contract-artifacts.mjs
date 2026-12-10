import path from "node:path";
import { expectedCurrentContractCases } from "./expected-capture-cases.mjs";
import { sha256, walk } from "./evidence-hashes.mjs";
import { checkIndependentGrade, checkPublicCapture } from "./historical-contract-checks.mjs";

const checkContractPaths = (
  { entry, expected, caseLabel, currentContractRoot, validateRepoPath },
  fail,
) => {
  if (entry.source_case !== expected.source_case) {
    fail(`${caseLabel}: source_case does not match the reviewed scenario`);
  }

  const expectedPromptPath = `${currentContractRoot}/${entry.id}/prompt.md`;
  const expectedOutputPath = `${currentContractRoot}/${entry.id}/captured-output.md`;
  const expectedGradingPath = `${currentContractRoot}/${entry.id}/grading.json`;

  if (
    entry.prompt_path !== expectedPromptPath ||
    entry.output_path !== expectedOutputPath ||
    entry.grading_path !== expectedGradingPath
  ) {
    fail(`${caseLabel}: artifacts must use the canonical current-contract layout`);
  }

  const sourcePath = validateRepoPath(`${caseLabel}:source_case`, entry.source_case);

  const promptPath = validateRepoPath(
    `${caseLabel}:prompt_path`,
    entry.prompt_path,
    `${currentContractRoot}${path.sep}`,
  );

  const outputPath = validateRepoPath(
    `${caseLabel}:output_path`,
    entry.output_path,
    `${currentContractRoot}${path.sep}`,
  );

  const gradingPath = validateRepoPath(
    `${caseLabel}:grading_path`,
    entry.grading_path,
    `${currentContractRoot}${path.sep}`,
  );

  return { sourcePath, promptPath, outputPath, gradingPath };
};

const checkContractPathReuse = ({ paths, seen, caseLabel }, fail) => {
  for (const [label, value, used] of [
    ["source_case", paths.sourcePath, seen.sources],
    ["prompt_path", paths.promptPath, seen.prompts],
    ["output_path", paths.outputPath, seen.outputs],
    ["grading_path", paths.gradingPath, seen.gradings],
  ]) {
    if (used.has(value)) {
      fail(`${caseLabel}: ${label} is duplicated`);
    }

    used.add(value);
  }
};

const checkHashes = (
  { entry, expected, caseLabel, sourceArtifact, promptArtifact, outputArtifact, gradingArtifact },
  fail,
) => {
  const recorded = entry.sha256 ?? {};

  const hashes = [
    [
      sourceArtifact,
      expected.source_sha256,
      recorded.source_case,
      "source-case hash does not match the reviewed contract",
    ],
    [
      promptArtifact,
      expected.prompt_sha256,
      recorded.prompt,
      "prompt hash does not match the reviewed contract",
    ],
    [
      outputArtifact,
      expected.output_sha256,
      recorded.output,
      "captured-output hash does not match the reviewed capture",
    ],
    [
      gradingArtifact,
      expected.grading_sha256,
      recorded.grading,
      "grading hash does not match the independent review",
    ],
  ];

  for (const [artifact, reviewed, manifestHash, message] of hashes) {
    const actual = sha256(artifact.bytes);

    if (actual !== reviewed || actual !== manifestHash) {
      fail(`${caseLabel}: ${message}`);
    }
  }
};

const checkContractArtifacts = (
  { paths, historicalBaselineRoot, readUtf8Artifact, readJsonArtifact, entry, expected, caseLabel },
  fail,
) => {
  const { sourcePath, promptPath, outputPath, gradingPath } = paths;

  const sourceArtifact = readUtf8Artifact(
    `${historicalBaselineRoot}/cases/${path.basename(sourcePath)}`,
  );

  const promptArtifact = readUtf8Artifact(promptPath);
  const outputArtifact = readUtf8Artifact(outputPath);
  const gradingArtifact = readJsonArtifact(gradingPath);
  checkHashes(
    { entry, expected, caseLabel, sourceArtifact, promptArtifact, outputArtifact, gradingArtifact },
    fail,
  );

  checkPublicCapture(
    {
      promptPath,
      outputPath,
      gradingPath,
      promptArtifact,
      outputArtifact,
      gradingArtifact,
      caseLabel,
    },
    fail,
  );

  return checkIndependentGrade({ entry, expected, gradingArtifact, gradingPath, caseLabel }, fail);
};

export const checkHistoricalContractCase = (
  {
    entry,
    currentContractManifestPath,
    currentContractRoot,
    validateRepoPath,
    seen,
    historicalBaselineRoot,
    readUtf8Artifact,
    readJsonArtifact,
  },
  fail,
) => {
  const caseLabel = `${currentContractManifestPath}:${entry.id || "<missing-id>"}`;
  const expected = expectedCurrentContractCases.get(entry.id);

  if (!expected) {
    fail(`${caseLabel}: case is outside the reviewed v0.3.3 contract`);

    return null;
  }

  const paths = checkContractPaths(
    { entry, expected, caseLabel, currentContractRoot, validateRepoPath },
    fail,
  );

  if (Object.values(paths).some((value) => !value)) {
    return null;
  }

  checkContractPathReuse({ paths, seen, caseLabel }, fail);

  return checkContractArtifacts(
    {
      paths,
      historicalBaselineRoot,
      readUtf8Artifact,
      readJsonArtifact,
      entry,
      expected,
      caseLabel,
    },
    fail,
  );
};

export const checkHistoricalArtifactSet = (
  currentContractRoot,
  currentContractManifestPath,
  { root, fail },
) => {
  const expectedCurrentContractFiles = new Set([
    `${currentContractRoot}/README.md`,
    currentContractManifestPath,
    `${currentContractRoot}/capture-provenance.json`,
    `${currentContractRoot}/grade-provenance.json`,
    ...[...expectedCurrentContractCases.keys()].flatMap((caseId) => [
      `${currentContractRoot}/${caseId}/prompt.md`,
      `${currentContractRoot}/${caseId}/captured-output.md`,
      `${currentContractRoot}/${caseId}/grading.json`,
    ]),
  ]);

  const actualCurrentContractFiles = new Set(
    walk(path.join(root, currentContractRoot)).map((file) =>
      path.relative(root, file).split(path.sep).join("/"),
    ),
  );

  const missingCurrentContractFiles = [...expectedCurrentContractFiles].filter(
    (file) => !actualCurrentContractFiles.has(file),
  );

  const unexpectedCurrentContractFiles = [...actualCurrentContractFiles].filter(
    (file) => !expectedCurrentContractFiles.has(file),
  );

  if (missingCurrentContractFiles.length > 0 || unexpectedCurrentContractFiles.length > 0) {
    fail(
      `${currentContractRoot}: exact captured artifact set mismatch; missing=${missingCurrentContractFiles.join(", ") || "none"}; unexpected=${unexpectedCurrentContractFiles.join(", ") || "none"}`,
    );
  }
};
