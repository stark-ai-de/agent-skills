import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";
import { isWithin, resolvePhysicalPathWithMissingTail } from "./backup-location.mjs";
import { readStablePath } from "./backup-path-security.mjs";

export const rejectBackupRootWithinMemories = function rejectBackupRootWithinMemories(
  backupRoot,
  memoriesRoot,
) {
  try {
    const physicalBackupRoot = resolvePhysicalPathWithMissingTail(backupRoot, "backup root");

    const physicalMemoriesRoot = resolvePhysicalPathWithMissingTail(
      memoriesRoot,
      "Codex memories root",
    );

    if (isWithin(physicalMemoriesRoot, physicalBackupRoot)) {
      fail(
        `backup root must be outside the resolved Codex memories tree; rejected ${path.resolve(backupRoot)}`,
        1,
      );
    }
  } catch (error) {
    fail(error.message, 1);
  }
};

const hasWorktreeMarker = (current) => {
  const markerPath = path.join(current, ".git");
  const marker = fs.lstatSync(markerPath);
  const head = marker.isDirectory() ? fs.lstatSync(path.join(markerPath, "HEAD")) : null;

  return (
    marker.isSymbolicLink() ||
    (head && (head.isFile() || head.isSymbolicLink())) ||
    (marker.isFile() && /^gitdir:\s*\S+/mu.test(readStablePath(markerPath, "Git marker")))
  );
};

export const findGitWorktreeRoot = function findGitWorktreeRoot(start) {
  let current = path.resolve(start);

  while (true) {
    try {
      if (hasWorktreeMarker(current)) {
        return current;
      }
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) {
        fail(`could not inspect Git worktree boundary at ${current}: ${error.message}`, 1);
      }
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return null;
    }

    current = parent;
  }
};
