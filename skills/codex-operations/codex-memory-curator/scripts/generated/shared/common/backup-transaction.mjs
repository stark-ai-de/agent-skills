import fs from "node:fs";
import path from "node:path";
import { fail, testCheckpoint } from "./backup-cli-support.mjs";
import { ascendToBackupRoot, writeBackupPayload } from "./backup-directory-traversal.mjs";
import { publishBackupManifest } from "./backup-manifest-publication.mjs";
import { revalidateSource } from "./backup-plan.mjs";
import { scrubTaskOwnedFiles } from "./backup-scrub.mjs";
import { reconcileBackupTree } from "./backup-tree-reconciliation.mjs";

const restoreOriginalWorkingDirectory = function restoreOriginalWorkingDirectory(
  storage,
  { sameIdentity, assertPathSnapshot },
) {
  process.chdir(storage.originalCwd);

  if (!sameIdentity(fs.statSync(".", { bigint: true }), storage.originalCwdStat)) {
    throw new Error("original working directory identity changed before restoration");
  }

  assertPathSnapshot(
    storage.originalCwd,
    storage.originalCwdSnapshot,
    "original working directory",
  );
};

const anchorBackup = function anchorBackup(
  storage,
  prefix,
  repo,
  { assertStorageCustody, timestamp, enterDirectory, capturePathSnapshot, sameIdentity },
) {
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

  if (!sameIdentity(backupStat, fs.lstatSync(backupDir, { bigint: true }))) {
    throw new Error(`backup directory path identity changed: ${backupDir}`);
  }

  return { id: backupId, path: backupDir, pathSnapshot: backupPathSnapshot, stat: backupStat };
};

const copyPlannedPayloads = function copyPlannedPayloads(
  plan,
  backup,
  { storage, repo, observations },
  checks,
) {
  const { assertStorageCustody, assertPathSnapshot, sourceChecks, writerChecks } = checks;

  for (const entry of plan) {
    assertStorageCustody(storage, repo);
    assertPathSnapshot(backup.path, backup.pathSnapshot, "backup directory");
    revalidateSource(entry, sourceChecks);
    writeBackupPayload(entry, backup, observations, writerChecks);
    revalidateSource(entry, sourceChecks);
    assertStorageCustody(storage, repo);
    assertPathSnapshot(backup.path, backup.pathSnapshot, "backup directory");
  }
};

const finalizeBackup = function finalizeBackup(
  backup,
  { storage, repo, observations },
  details,
  checks,
) {
  const { assertStorageCustody, assertPathSnapshot, writerChecks, manifestName } = checks;
  const { storageLocatorRoot, mode, plan } = details;
  const { directoryObservations, taskOwnedFiles } = observations;

  testCheckpoint("before-pre-manifest-reconciliation");
  reconcileBackupTree(directoryObservations, taskOwnedFiles, writerChecks);
  assertStorageCustody(storage, repo);

  const storageLocator = publishBackupManifest(
    { backupId: backup.id, storageLocatorRoot, mode, plan, manifestName },
    taskOwnedFiles,
    writerChecks,
  );

  testCheckpoint("after-manifest-publication");
  reconcileBackupTree(directoryObservations, taskOwnedFiles, writerChecks);
  assertStorageCustody(storage, repo);
  assertPathSnapshot(backup.path, backup.pathSnapshot, "backup directory");

  return { backupDir: backup.path, backupId: backup.id, storageLocator };
};

const handleBackupFailure = function handleBackupFailure(
  error,
  backup,
  { directoryStack, taskOwnedFiles },
  checks,
) {
  const { sameIdentity, statIdentity, writerChecks, secureOpenFlags } = checks;

  if (!backup) {
    return error;
  }

  try {
    ascendToBackupRoot(directoryStack, backup, { sameIdentity, statIdentity });
    scrubTaskOwnedFiles(taskOwnedFiles, { ...writerChecks, secureOpenFlags });
  } catch (scrubError) {
    return new Error(`${error.message}; anchored scrub failed: ${scrubError.message}`);
  }

  return error;
};

export const createBackup = function createBackup(
  storage,
  plan,
  { prefix, storageLocatorRoot, mode, repo },
  checks,
) {
  let backup;
  let result;
  let failure;

  const observations = {
    directoryObservations: new Map(),
    taskOwnedFiles: new Map(),
    directoryStack: [],
  };

  const custody = { storage, repo, observations };

  try {
    backup = anchorBackup(storage, prefix, repo, checks);
    observations.directoryStack.push({
      identity: checks.statIdentity(backup.stat),
      relativePath: "",
    });
    copyPlannedPayloads(plan, backup, custody, checks);
    result = finalizeBackup(backup, custody, { storageLocatorRoot, mode, plan }, checks);
  } catch (error) {
    failure = handleBackupFailure(error, backup, observations, checks);
  } finally {
    try {
      restoreOriginalWorkingDirectory(storage, checks);
    } catch (restoreError) {
      failure ??= restoreError;
    }
  }

  if (failure) {
    fail(`Could not create complete backup: ${failure.message}`, 1);
  }

  return result;
};
