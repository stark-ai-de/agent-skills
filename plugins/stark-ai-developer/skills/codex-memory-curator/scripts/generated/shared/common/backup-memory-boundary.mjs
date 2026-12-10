import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";
import { isWithin } from "./containment.mjs";

const resolvePhysicalPathWithMissingTail = function resolvePhysicalPathWithMissingTail(
  value,
  label,
) {
  const resolved = path.resolve(value);
  const missingTail = [];
  let current = resolved;

  while (true) {
    try {
      const real = fs.realpathSync.native(current);

      return path.resolve(real, ...missingTail.toReversed());
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
        throw new Error(`${label} is not physically resolvable: ${current}: ${error.message}`, {
          cause: error,
        });
      }

      const parent = path.dirname(current);

      if (parent === current) {
        throw new Error(`${label} has no resolvable filesystem ancestor: ${resolved}`, {
          cause: error,
        });
      }

      missingTail.push(path.basename(current));
      current = parent;
    }
  }
};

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

export const checkMemoryRootCustody = function checkMemoryRootCustody(forbiddenRoot, physicalPath) {
  if (!forbiddenRoot) {
    return;
  }

  const forbidden = resolvePhysicalPathWithMissingTail(forbiddenRoot, "Codex memories root");

  if (isWithin(forbidden, physicalPath)) {
    throw new Error(`backup root moved inside the resolved Codex memories tree: ${physicalPath}`);
  }
};
