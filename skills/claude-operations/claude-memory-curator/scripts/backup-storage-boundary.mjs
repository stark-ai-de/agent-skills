import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";

export const isWithin = function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === "" ||
    (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`))
  );
};

const hasWorktreeMarker = function hasWorktreeMarker(current, readStablePath) {
  try {
    const markerPath = path.join(current, ".git");
    const marker = fs.lstatSync(markerPath);

    if (marker.isSymbolicLink()) {
      return true;
    }

    if (marker.isDirectory()) {
      const head = fs.lstatSync(path.join(markerPath, "HEAD"));

      return head.isFile() || head.isSymbolicLink();
    }

    return marker.isFile() && /^gitdir:\s*\S+/mu.test(readStablePath(markerPath, "Git marker"));
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
      fail(`could not inspect Git worktree boundary at ${current}: ${error.message}`, 1);
    }

    return false;
  }
};

export const findGitWorktreeRoot = function findGitWorktreeRoot(start, readStablePath) {
  let current = path.resolve(start);

  while (true) {
    if (hasWorktreeMarker(current, readStablePath)) {
      return current;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return null;
    }

    current = parent;
  }
};

export const checkStorageCustody = function checkStorageCustody(
  storage,
  targetRepo,
  { assertPathSnapshot, sameIdentity, readStablePath },
) {
  assertPathSnapshot(storage.path, storage.pathSnapshot, "backup root");
  const leafStat = fs.lstatSync(storage.path, { bigint: true });

  if (!sameIdentity(leafStat, storage.stat)) {
    throw new Error(`backup root path no longer names the anchored directory: ${storage.path}`);
  }

  const physicalPath = fs.realpathSync.native(storage.path);

  if (physicalPath !== storage.physicalPath) {
    throw new Error(`backup root physical custody changed: ${storage.path}`);
  }

  const targetBoundary =
    findGitWorktreeRoot(targetRepo, readStablePath) ?? path.resolve(targetRepo);

  if (isWithin(targetBoundary, physicalPath) || findGitWorktreeRoot(physicalPath, readStablePath)) {
    throw new Error(`backup root moved inside a Git worktree: ${physicalPath}`);
  }
};
