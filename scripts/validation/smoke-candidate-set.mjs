import {
  normalizedCandidatePath,
  decodeGitCandidateOutput,
  isExcludedCandidatePath,
} from "./smoke-git-paths.mjs";
import { gitCommandOutput } from "./smoke-git-command.mjs";

import {
  inspectRepositoryRootIdentityChain,
  inspectCandidateSource,
  sameIdentityChain,
  assertCandidateIdentity,
  sameFileObservation,
} from "./smoke-source-identity.mjs";

import { assertGitRepositoryBinding, captureGitRepositoryBinding } from "./smoke-git-binding.mjs";

export const listGitCandidatePathsAtCanonicalRoot = function listGitCandidatePathsAtCanonicalRoot(
  repositoryRoot,
  gitContext,
) {
  assertGitRepositoryBinding(
    gitContext.binding,
    captureGitRepositoryBinding(repositoryRoot, gitContext.environment),
  );

  const output = gitCommandOutput(
    repositoryRoot,
    gitContext.environment,
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    "Could not enumerate the Git candidate set",
  );

  assertGitRepositoryBinding(
    gitContext.binding,
    captureGitRepositoryBinding(repositoryRoot, gitContext.environment),
  );

  const seen = new Set();

  for (const rawPath of decodeGitCandidateOutput(output)) {
    const candidatePath = normalizedCandidatePath(rawPath);

    if (!isExcludedCandidatePath(candidatePath)) {
      seen.add(candidatePath);
    }
  }

  return [...seen].toSorted();
};

export const prepareGitCandidateSet = function prepareGitCandidateSet(repositoryRoot, gitContext) {
  const rootComponents = inspectRepositoryRootIdentityChain(repositoryRoot);
  const listedCandidatePaths = listGitCandidatePathsAtCanonicalRoot(repositoryRoot, gitContext);

  const candidates = listedCandidatePaths
    .map((candidatePath) => inspectCandidateSource(repositoryRoot, candidatePath))
    .filter(Boolean);

  if (!sameIdentityChain(rootComponents, inspectRepositoryRootIdentityChain(repositoryRoot))) {
    throw new Error("Clean-copy repository root identity changed during Git enumeration.");
  }

  return { candidates, listedCandidatePaths, rootComponents };
};

const sameOrderedPaths = function sameOrderedPaths(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
};

const materializedCandidatePaths = function materializedCandidatePaths(prepared) {
  return prepared.candidates.map(({ candidatePath }) => candidatePath);
};

export const assertGitCandidateSetUnchanged = function assertGitCandidateSetUnchanged(
  expected,
  current,
) {
  if (!sameIdentityChain(expected.rootComponents, current.rootComponents)) {
    throw new Error("Clean-copy repository root identity changed during Git-set seal.");
  }

  if (
    !sameOrderedPaths(expected.listedCandidatePaths, current.listedCandidatePaths) ||
    !sameOrderedPaths(materializedCandidatePaths(expected), materializedCandidatePaths(current))
  ) {
    throw new Error("Clean-copy Git candidate set changed while capturing the repository.");
  }

  for (const [index, expectedCandidate] of expected.candidates.entries()) {
    const currentCandidate = current.candidates[index];
    assertCandidateIdentity(expectedCandidate, currentCandidate);

    if (!sameFileObservation(expectedCandidate.sourceStat, currentCandidate.sourceStat)) {
      throw new Error(
        `Clean-copy candidate changed during Git-set seal: ${expectedCandidate.candidatePath}`,
      );
    }
  }
};
