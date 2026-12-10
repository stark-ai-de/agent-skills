import { ok } from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fail, testCheckpoint } from "./backup-cli-support.mjs";
import { isWithin, resolvePhysicalPathWithMissingTail, timestamp } from "./backup-location.mjs";
import { enterBackupRoot, enterDirectory } from "./backup-directory-entry.mjs";
import { sameIdentity } from "./backup-write-verification.mjs";
import {
  assertPathSnapshot,
  capturePathSnapshot,
  readStablePath,
} from "./backup-path-security.mjs";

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

export const assertStorageCustody = function assertStorageCustody(storage, targetRepo) {
  assertPathSnapshot(storage.path, storage.pathSnapshot, "backup root");
  const leafStat = fs.lstatSync(storage.path, { bigint: true });

  if (!sameIdentity(leafStat, storage.stat)) {
    throw new Error(`backup root path no longer names the anchored directory: ${storage.path}`);
  }

  const physicalPath = fs.realpathSync.native(storage.path);

  if (physicalPath !== storage.physicalPath) {
    throw new Error(`backup root physical custody changed: ${storage.path}`);
  }

  const targetBoundary = findGitWorktreeRoot(targetRepo) ?? path.resolve(targetRepo);

  if (isWithin(targetBoundary, physicalPath) || findGitWorktreeRoot(physicalPath)) {
    throw new Error(`backup root moved inside a Git worktree: ${physicalPath}`);
  }

  if (storage.forbiddenPhysicalRoot) {
    const forbidden = resolvePhysicalPathWithMissingTail(
      storage.forbiddenPhysicalRoot,
      "Codex memories root",
    );

    if (isWithin(forbidden, physicalPath)) {
      throw new Error(`backup root moved inside the resolved Codex memories tree: ${physicalPath}`);
    }
  }
};

const captureBackupEntry = (resolved) => {
  const filesystemRoot = path.parse(resolved).root;
  const components = path.relative(filesystemRoot, resolved).split(path.sep).filter(Boolean);
  const originalCwd = process.cwd();
  const originalCwdSnapshot = capturePathSnapshot(originalCwd, "original working directory");
  const originalCwdStat = fs.statSync(originalCwd, { bigint: true });

  return { filesystemRoot, components, originalCwd, originalCwdSnapshot, originalCwdStat };
};

export const ensurePrivateBackupRoot = function ensurePrivateBackupRoot(
  value,
  targetRepo,
  forbiddenPhysicalRoot = null,
) {
  const resolved = path.resolve(value);
  const targetBoundary = findGitWorktreeRoot(targetRepo) ?? path.resolve(targetRepo);
  const containingWorktree = findGitWorktreeRoot(resolved);

  if (isWithin(targetBoundary, resolved) || containingWorktree) {
    fail(`backup root must be outside Git worktrees; rejected ${resolved}`, 1);
  }

  const { filesystemRoot, components, originalCwd, originalCwdSnapshot, originalCwdStat } =
    captureBackupEntry(resolved);

  try {
    enterBackupRoot(filesystemRoot, components);

    const storageStat = fs.statSync(".", { bigint: true });
    fs.accessSync(".", fs.constants.R_OK + fs.constants.W_OK + fs.constants.X_OK);
    const pathSnapshot = capturePathSnapshot(resolved, "backup root");
    const leafStat = fs.lstatSync(resolved, { bigint: true });

    if (!sameIdentity(leafStat, storageStat)) {
      throw new Error(`backup root path identity changed while opening: ${resolved}`);
    }

    const storage = {
      forbiddenPhysicalRoot,
      originalCwd,
      originalCwdSnapshot,
      originalCwdStat,
      path: resolved,
      pathSnapshot,
      physicalPath: fs.realpathSync.native("."),
      stat: storageStat,
    };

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

export const createBackupDirectory = (storage, repo, prefix) => {
  testCheckpoint("before-backup-mkdtemp");
  assertStorageCustody(storage, repo);

  const temporaryPath = fs.mkdtempSync(`./${prefix}.${timestamp()}.`);
  const backupId = path.basename(temporaryPath);
  enterDirectory(backupId, { label: "backup directory" });
  fs.chmodSync(".", 0o700);
  const backupDir = path.join(storage.path, backupId);
  assertStorageCustody(storage, repo);
  const backupPathSnapshot = capturePathSnapshot(backupDir, "backup directory");
  const backupStat = fs.statSync(".", { bigint: true });

  ok(
    sameIdentity(backupStat, fs.lstatSync(backupDir, { bigint: true })),
    `backup directory path identity changed: ${backupDir}`,
  );

  return { id: backupId, path: backupDir, pathSnapshot: backupPathSnapshot, stat: backupStat };
};
