import fs from "node:fs";
import path from "node:path";
import { assertNoUntrackedReleaseInputs, listTrackedBlobs } from "./git-index.mjs";

const fromPosix = function fromPosix(relativePath) {
  return path.join(...relativePath.split("/"));
};

const assertSafeTrackedFile = function assertSafeTrackedFile(filePath, relativePath) {
  let stat;

  try {
    stat = fs.lstatSync(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`[REP-001] tracked path is missing from the worktree: ${relativePath}`, {
        cause: error,
      });
    }

    throw error;
  }

  if (stat.isSymbolicLink()) {
    throw new Error(`symlink is not allowed in generated source: ${relativePath}`);
  }

  if (!stat.isFile()) {
    throw new Error(`[REP-001] tracked path is not a regular file: ${relativePath}`);
  }

  return stat;
};

export const listTrackedSourceFiles = function listTrackedSourceFiles(
  gitRoot,
  sourceRoot,
  gitPrefix,
) {
  assertNoUntrackedReleaseInputs(gitRoot, [gitPrefix]);
  const prefix = gitPrefix.split(path.sep).join("/");
  const blobs = listTrackedBlobs(gitRoot, prefix);

  if (blobs.length === 0) {
    throw new Error(`[REP-001] no git-tracked blobs under ${prefix}`);
  }

  return blobs.map((blob) => {
    const relative =
      blob.path === prefix ? path.posix.basename(blob.path) : blob.path.slice(prefix.length + 1);

    if (!relative) {
      throw new Error(`[REP-001] tracked path ${blob.path} is not inside ${prefix}`);
    }

    return {
      relative,
      absolute: path.join(sourceRoot, fromPosix(relative)),
      mode: blob.mode,
      gitPath: blob.path,
    };
  });
};

export const copyTrackedPrefixes = function copyTrackedPrefixes({
  gitRoot,
  sourceRoot,
  targetRoot,
  prefixes,
}) {
  assertNoUntrackedReleaseInputs(gitRoot, prefixes);
  const copied = new Set();

  for (const prefix of prefixes) {
    for (const blob of listTrackedBlobs(gitRoot, prefix)) {
      if (copied.has(blob.path)) {
        continue;
      }

      copied.add(blob.path);
      const source = path.join(sourceRoot, fromPosix(blob.path));
      const target = path.join(targetRoot, fromPosix(blob.path));
      assertSafeTrackedFile(source, blob.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o755 });
      fs.chmodSync(path.dirname(target), 0o755);
      const bytes = fs.readFileSync(source);
      fs.writeFileSync(target, bytes, { mode: blob.mode });
      fs.chmodSync(target, blob.mode);
    }
  }
};
