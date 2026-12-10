import fs from "node:fs";
import path from "node:path";
import { fail } from "./backup-cli-support.mjs";
import { findGitWorktreeRoot } from "./backup-storage-boundary.mjs";
import { isWithin } from "./containment.mjs";

const enterBackupRoot = function enterBackupRoot(
  filesystemRoot,
  components,
  { capturePathSnapshot, statIdentity, enterDirectory },
) {
  const filesystemRootSnapshot = capturePathSnapshot(filesystemRoot, "filesystem root");
  process.chdir(filesystemRoot);
  const filesystemRootStat = fs.statSync(".", { bigint: true });

  if (
    !filesystemRootStat.isDirectory() ||
    filesystemRootSnapshot.at(-1)?.identity !== statIdentity(filesystemRootStat)
  ) {
    throw new Error(`filesystem root identity changed while opening: ${filesystemRoot}`);
  }

  for (const component of components) {
    enterDirectory(component, {
      create: true,
      label: "backup root",
    });
  }
};

const observeBackupRoot = function observeBackupRoot(
  resolved,
  originalDirectory,
  { capturePathSnapshot, sameIdentity, checkStorageAccess },
) {
  const storageStat = fs.statSync(".", { bigint: true });
  checkStorageAccess();
  const pathSnapshot = capturePathSnapshot(resolved, "backup root");
  const leafStat = fs.lstatSync(resolved, { bigint: true });

  if (!sameIdentity(leafStat, storageStat)) {
    throw new Error(`backup root path identity changed while opening: ${resolved}`);
  }

  return {
    ...originalDirectory,
    path: resolved,
    pathSnapshot,
    physicalPath: fs.realpathSync.native("."),
    stat: storageStat,
  };
};

export const ensurePrivateBackupRoot = function ensurePrivateBackupRoot(value, targetRepo, checks) {
  const { readStablePath, capturePathSnapshot, assertStorageCustody, forbiddenPhysicalRoot } =
    checks;

  const resolved = path.resolve(value);

  const targetBoundary =
    findGitWorktreeRoot(targetRepo, readStablePath) ?? path.resolve(targetRepo);

  const containingWorktree = findGitWorktreeRoot(resolved, readStablePath);

  if (isWithin(targetBoundary, resolved) || containingWorktree) {
    fail(`backup root must be outside Git worktrees; rejected ${resolved}`, 1);
  }

  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  const originalCwd = process.cwd();
  const originalCwdSnapshot = capturePathSnapshot(originalCwd, "original working directory");
  const originalCwdStat = fs.statSync(originalCwd, { bigint: true });

  try {
    enterBackupRoot(filesystemRoot, components, checks);

    const storage = observeBackupRoot(
      resolved,
      { originalCwd, originalCwdSnapshot, originalCwdStat, forbiddenPhysicalRoot },
      checks,
    );

    assertStorageCustody(storage, targetRepo);

    return storage;
  } catch (error) {
    try {
      process.chdir(originalCwd);
    } catch {
      // The original error remains authoritative.
    }

    fail(`backup root is not writable: ${resolved}: ${error.message}`, 1);
  }
};
