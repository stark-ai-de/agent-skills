import fs from "node:fs";

// Keep standalone Node 20 module loading within the same descriptor budget as backups.
// Loading these local owners in sequence prevents concurrent ESM reads from exhausting it.
const { enterVerifiedDirectory } = await import("./backup-enter-directory.mjs");
const { statIdentity, statVersion, sameIdentity, sha256 } = await import("./backup-identity.mjs");
const { secureOpenFlags, openExclusiveBackup } = await import("./backup-native-flags.mjs");
const { createPathChecks } = await import("./backup-path-checks.mjs");
const { createPathSnapshotChecks } = await import("./backup-path-snapshot.mjs");
const { createStableFileReaders } = await import("./backup-stable-file.mjs");
const { checkStorageCustody } = await import("./backup-storage-boundary.mjs");
const { ensurePrivateBackupRoot } = await import("./backup-private-root.mjs");
const { rejectBackupRootWithinMemories } = await import("./backup-memory-boundary.mjs");
const { buildPlan, revalidatePlanSources } = await import("./backup-plan.mjs");
const { toManifestPath } = await import("./backup-manifest-publication.mjs");
const { timestamp } = await import("./backup-locations.mjs");
const { createBackup } = await import("./backup-transaction.mjs");
const { isWithin } = await import("./containment.mjs");
const { fail } = await import("./backup-cli-support.mjs");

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
