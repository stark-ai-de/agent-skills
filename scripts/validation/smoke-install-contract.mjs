import fs from "node:fs";
import path from "node:path";

import { createGitEnumerationContext } from "./smoke-git-binding.mjs";
import {
  listGitCandidatePathsAtCanonicalRoot,
  prepareGitCandidateSet,
} from "./smoke-candidate-set.mjs";

import {
  capturePrivateDestinationParent,
  assertPrivateDestinationParentStable,
} from "./smoke-destination-identity.mjs";

import { capturePreparedGitCandidateSet } from "./smoke-candidate-fingerprint.mjs";

import {
  cleanupCopyArtifacts,
  publishCandidateTree,
  writeCandidateSnapshot,
} from "./smoke-copy-publication.mjs";

const canonicalRepositoryRoot = function canonicalRepositoryRoot(repositoryRoot) {
  return fs.realpathSync.native(path.resolve(repositoryRoot));
};

export const listGitCandidatePaths = function listGitCandidatePaths(repositoryRoot) {
  const canonicalRoot = canonicalRepositoryRoot(repositoryRoot);

  return listGitCandidatePathsAtCanonicalRoot(
    canonicalRoot,
    createGitEnumerationContext(canonicalRoot),
  );
};

export const fingerprintGitCandidateRepository = function fingerprintGitCandidateRepository(
  repositoryRoot,
  { testOnlyBeforeCandidateOpen = null, testOnlyOnSnapshotEvent = null } = {},
) {
  const canonicalRoot = canonicalRepositoryRoot(repositoryRoot);
  const gitContext = createGitEnumerationContext(canonicalRoot);

  return capturePreparedGitCandidateSet(
    canonicalRoot,
    gitContext,
    prepareGitCandidateSet(canonicalRoot, gitContext),
    { testOnlyBeforeCandidateOpen, testOnlyOnSnapshotEvent },
  );
};

/**
 * The fully sealed staging tree is published at an absent destination with one same-parent rename.
 * Its existing parent must be canonical, symlink-free, owned by the current process user, and mode
 * 0700. The caller must guarantee that no concurrent same-owner process mutates entries inside that
 * parent until this function returns. Under that custody contract, the absence check is no-clobber
 * and consumers observe either no destination or the complete candidate tree. Consumers must not
 * read the destination until this synchronous function returns so a post-publication failure can
 * atomically unpublish the candidate before hidden-tree cleanup.
 */
export const copyGitCandidateRepository = function copyGitCandidateRepository(
  repositoryRoot,
  destinationRoot,
  { testOnlyBeforeCandidateOpen = null, testOnlyOnSnapshotEvent = null } = {},
) {
  const canonicalRoot = canonicalRepositoryRoot(repositoryRoot);
  const gitContext = createGitEnumerationContext(canonicalRoot);
  const candidates = prepareGitCandidateSet(canonicalRoot, gitContext);
  const destinationParent = capturePrivateDestinationParent(destinationRoot);
  const { destinationRoot: canonicalDestination } = destinationParent;

  const stagingRoot = fs.mkdtempSync(
    path.join(destinationParent.parentRoot, `.${path.basename(canonicalDestination)}-`),
  );

  const publication = { identity: null };

  try {
    fs.chmodSync(stagingRoot, 0o700);
    assertPrivateDestinationParentStable(destinationParent);

    const result = capturePreparedGitCandidateSet(canonicalRoot, gitContext, candidates, {
      onCandidate: (snapshot) => writeCandidateSnapshot(stagingRoot, snapshot),
      testOnlyBeforeCandidateOpen,
      testOnlyOnSnapshotEvent,
    });

    publishCandidateTree(stagingRoot, destinationParent, publication, testOnlyOnSnapshotEvent);

    return result;
  } catch (error) {
    try {
      cleanupCopyArtifacts(stagingRoot, destinationParent, publication.identity);
    } catch {
      // Cleanup must not replace the primary capture or publication failure.
    }

    throw error;
  }
};
