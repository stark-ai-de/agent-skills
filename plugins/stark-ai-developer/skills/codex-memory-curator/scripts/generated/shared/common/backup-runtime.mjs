import fs from "node:fs";
import { enterVerifiedDirectory } from "./backup-enter-directory.mjs";
import { statIdentity, statVersion, sameIdentity, sha256 } from "./backup-identity.mjs";
import { secureOpenFlags, openExclusiveBackup } from "./backup-native-flags.mjs";
import { createPathChecks } from "./backup-path-checks.mjs";
import { createPathSnapshotChecks } from "./backup-path-snapshot.mjs";
import { createStableFileReaders } from "./backup-stable-file.mjs";
import { checkStorageCustody } from "./backup-storage-boundary.mjs";
import { ensurePrivateBackupRoot } from "./backup-private-root.mjs";
import { rejectBackupRootWithinMemories } from "./backup-memory-boundary.mjs";
import { buildPlan, revalidatePlanSources } from "./backup-plan.mjs";
import { toManifestPath } from "./backup-manifest-publication.mjs";
import { timestamp } from "./backup-locations.mjs";
import { createBackup } from "./backup-transaction.mjs";
import { isWithin } from "./containment.mjs";
import { fail } from "./backup-cli-support.mjs";

const { capturePathSnapshot, assertPathSnapshot } = createPathSnapshotChecks(statIdentity);

const { openStableRegularFile, readStableDescriptor, readStablePath } = createStableFileReaders({
  capturePathSnapshot,
  assertPathSnapshot,
  secureOpenFlags,
  sameIdentity,
  statVersion,
});

export const sourceAccess = {
  ...createPathChecks({
    openStableRegularFile,
    checkDirectoryAccess: (value) => fs.accessSync(value, fs.constants.R_OK + fs.constants.X_OK),
  }),
  readStablePath,
  openStableRegularFile,
  rejectBackupRootWithinMemories,
};

const enterDirectory = (name, options) => enterVerifiedDirectory(name, options, sameIdentity);

const assertStorageCustody = (storage, repo) =>
  checkStorageCustody(storage, repo, { assertPathSnapshot, sameIdentity, readStablePath });

const sourceChecks = {
  openStableRegularFile,
  readStableDescriptor,
  assertPathSnapshot,
  statIdentity,
  statVersion,
  sha256,
};

const writerChecks = {
  enterDirectory,
  openExclusiveBackup,
  openStableRegularFile,
  readStableDescriptor,
  sameIdentity,
  statIdentity,
  sha256,
};

export const backupPlan = (files, destinationFor) =>
  buildPlan(files, destinationFor, { ...sourceChecks, isWithin, fail, toManifestPath });

export const revalidateBackupPlan = (plan) => revalidatePlanSources(plan, sourceChecks);

export const openBackupStorage = (value, repo, forbiddenPhysicalRoot = null) =>
  ensurePrivateBackupRoot(value, repo, {
    readStablePath,
    capturePathSnapshot,
    statIdentity,
    enterDirectory,
    sameIdentity,
    assertStorageCustody,
    forbiddenPhysicalRoot,
    checkStorageAccess: () =>
      fs.accessSync(".", fs.constants.R_OK + fs.constants.W_OK + fs.constants.X_OK),
  });

export const publishBackup = (storage, plan, details) =>
  createBackup(storage, plan, details, {
    assertStorageCustody,
    timestamp,
    enterDirectory,
    capturePathSnapshot,
    sameIdentity,
    statIdentity,
    assertPathSnapshot,
    sourceChecks,
    writerChecks,
    secureOpenFlags,
    manifestName: "backup-manifest.json",
  });
