import path from "node:path";

const checkIdentity = ({ entry, expectedCase, caseLabel, seenCaseIds }, fail) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(entry.id ?? "") || seenCaseIds.has(entry.id)) {
    fail(`${caseLabel}: case id must be unique kebab-case`);
  }

  seenCaseIds.add(entry.id);

  if (!expectedCase) {
    fail(`${caseLabel}: case id is outside the reviewed behavioral suite`);
  } else if (entry.source_case !== expectedCase.source_case) {
    fail(`${caseLabel}: source_case does not match the reviewed case mapping`);
  }
};

const checkSource = ({ sourcePath, knownSources, seenSourceCases, caseLabel }, fail) => {
  if (!sourcePath || !knownSources.has(sourcePath)) {
    fail(`${caseLabel}: source_case is not a registered scenario case`);
  } else if (seenSourceCases.has(sourcePath)) {
    fail(`${caseLabel}: source_case is duplicated in the captured suite`);
  } else {
    seenSourceCases.add(sourcePath);
  }
};

const checkThread = ({ entry, seenThreadIds, caseLabel }, fail) => {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(entry.thread_id ?? "")) {
    fail(`${caseLabel}: capture thread identifier must be a canonical lowercase UUID`);
  } else if (seenThreadIds.has(entry.thread_id)) {
    fail(`${caseLabel}: capture thread identifier is duplicated`);
  } else {
    seenThreadIds.add(entry.thread_id);
  }
};

const checkPaths = ({ entry, caseLabel, behavioralRoot, validateRepoPath }, fail) => {
  const sourcePath = validateRepoPath(`${caseLabel}:source_case`, entry.source_case);

  const promptPath = validateRepoPath(
    `${caseLabel}:prompt_path`,
    entry.prompt_path,
    `${behavioralRoot}${path.sep}`,
  );

  const outputPath = validateRepoPath(
    `${caseLabel}:output_path`,
    entry.output_path,
    `${behavioralRoot}${path.sep}`,
  );

  const gradingPath = validateRepoPath(
    `${caseLabel}:grading_path`,
    entry.grading_path,
    `${behavioralRoot}${path.sep}`,
  );

  const expectedCaseRoot = path.normalize(path.join(behavioralRoot, entry.id ?? ""));

  for (const [kind, actualPath, expectedName] of [
    ["prompt", promptPath, "prompt.md"],
    ["output", outputPath, "captured-output.md"],
    ["grading", gradingPath, "grading.json"],
  ]) {
    if (actualPath && actualPath !== path.join(expectedCaseRoot, expectedName)) {
      fail(`${caseLabel}: ${kind} artifact must use the canonical per-case layout`);
    }
  }

  return { sourcePath, promptPath, outputPath, gradingPath };
};

const checkUniquePaths = ({ artifactPaths, seenArtifactPaths, caseLabel }, fail) => {
  for (const artifactPath of artifactPaths.filter(Boolean)) {
    if (seenArtifactPaths.has(artifactPath)) {
      fail(`${caseLabel}: behavioral artifact path is reused: ${artifactPath}`);
    } else {
      seenArtifactPaths.add(artifactPath);
    }
  }
};

export const checkHistoricalCasePaths = (context, seen, fail) => {
  const { entry, expectedCase, caseLabel, knownSources } = context;

  checkIdentity({ entry, expectedCase, caseLabel, seenCaseIds: seen.caseIds }, fail);
  const paths = checkPaths(context, fail);
  const { sourcePath, promptPath, outputPath, gradingPath } = paths;

  checkSource({ sourcePath, knownSources, seenSourceCases: seen.sourceCases, caseLabel }, fail);
  checkThread({ entry, seenThreadIds: seen.threadIds, caseLabel }, fail);
  checkUniquePaths(
    {
      artifactPaths: [promptPath, outputPath, gradingPath],
      seenArtifactPaths: seen.artifactPaths,
      caseLabel,
    },
    fail,
  );

  return paths;
};
