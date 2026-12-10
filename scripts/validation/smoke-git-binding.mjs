import fs from "node:fs";
import path from "node:path";
import { gitCommandOutput, sanitizedGitEnvironment } from "./smoke-git-command.mjs";
import { decodeGitReportedPath } from "./smoke-git-paths.mjs";
import { sameFileObservation } from "./smoke-source-identity.mjs";

const inspectGitIndex = function inspectGitIndex(indexPath) {
  const canonicalParent = fs.realpathSync.native(path.dirname(indexPath));
  const canonicalPath = path.join(canonicalParent, path.basename(indexPath));
  let stat;

  try {
    stat = fs.lstatSync(canonicalPath, { bigint: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { canonicalPath, stat: null };
    }

    throw error;
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error("Git reported an index path that is not a regular file.");
  }

  return { canonicalPath, stat };
};

export const captureGitRepositoryBinding = function captureGitRepositoryBinding(
  repositoryRoot,
  environment,
) {
  const topLevel = decodeGitReportedPath(
    gitCommandOutput(
      repositoryRoot,
      environment,
      ["rev-parse", "--path-format=absolute", "--show-toplevel"],
      "Could not resolve the Git worktree",
    ),
    "Git worktree path",
  );

  const canonicalTopLevel = fs.realpathSync.native(topLevel);

  if (canonicalTopLevel !== repositoryRoot) {
    throw new Error("Git resolved a worktree different from the requested repository root.");
  }

  const commonDirectory = decodeGitReportedPath(
    gitCommandOutput(
      repositoryRoot,
      environment,
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      "Could not resolve the Git common directory",
    ),
    "Git common-directory path",
  );

  const canonicalCommonDirectory = fs.realpathSync.native(commonDirectory);
  const commonDirectoryStat = fs.lstatSync(canonicalCommonDirectory, { bigint: true });

  if (!commonDirectoryStat.isDirectory()) {
    throw new Error("Git reported a common-directory path that is not a directory.");
  }

  const indexPath = decodeGitReportedPath(
    gitCommandOutput(
      repositoryRoot,
      environment,
      ["rev-parse", "--path-format=absolute", "--git-path", "index"],
      "Could not resolve the Git index",
    ),
    "Git index path",
  );

  return {
    commonDirectory: {
      canonicalPath: canonicalCommonDirectory,
      stat: commonDirectoryStat,
    },
    index: inspectGitIndex(indexPath),
    worktreeRoot: canonicalTopLevel,
  };
};

const sameCommonDirectory = function sameCommonDirectory(expected, current) {
  return (
    expected.canonicalPath === current.canonicalPath &&
    expected.stat.dev === current.stat.dev &&
    expected.stat.ino === current.stat.ino &&
    expected.stat.mode === current.stat.mode
  );
};

export const assertGitRepositoryBinding = function assertGitRepositoryBinding(expected, current) {
  const commonDirectoryMatches = sameCommonDirectory(
    expected.commonDirectory,
    current.commonDirectory,
  );

  const indexPresenceMatches = Boolean(expected.index.stat) === Boolean(current.index.stat);

  const indexMatches =
    expected.index.canonicalPath === current.index.canonicalPath &&
    indexPresenceMatches &&
    (!expected.index.stat || sameFileObservation(expected.index.stat, current.index.stat));

  if (expected.worktreeRoot !== current.worktreeRoot || !commonDirectoryMatches || !indexMatches) {
    throw new Error("Git repository binding changed while enumerating the candidate set.");
  }
};

export const createGitEnumerationContext = function createGitEnumerationContext(repositoryRoot) {
  const environment = sanitizedGitEnvironment();

  return {
    binding: captureGitRepositoryBinding(repositoryRoot, environment),
    environment,
  };
};
