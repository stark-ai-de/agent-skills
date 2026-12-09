import { backupDestination, describeMemoryBanks } from "./backup-bank-destinations.mjs";
import { buildPlan, revalidatePlanSources } from "./backup-plan.mjs";
import { checkStorageCustody, isWithin } from "./backup-storage-boundary.mjs";
import { enterVerifiedDirectory } from "./backup-enter-directory.mjs";
import { ensurePrivateBackupRoot } from "./backup-private-root.mjs";
import { createPathChecks } from "./backup-path-checks.mjs";
import { createBackupDiscovery } from "./backup-file-discovery.mjs";
import { createPathSnapshotChecks } from "./backup-path-snapshot.mjs";
import { createStableFileReaders } from "./backup-stable-file.mjs";
import { usage, fail, output, testCheckpoint } from "./backup-cli-support.mjs";
import { createBackup } from "./backup-transaction.mjs";
import { toManifestPath } from "./backup-manifest-publication.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { parseArgs } from "./backup-arguments.mjs";
import { defaultBackupRoot, identityHash, timestamp } from "./backup-location.mjs";

const manifestName = "backup-manifest.json";

const forceNoFollowFallback =
  process.env.NODE_ENV === "test" &&
  process.env.AGENT_MEMORY_CURATOR_TEST_FORCE_NO_NOFOLLOW === "1";

const noFollowFlag = forceNoFollowFallback ? undefined : fs.constants.O_NOFOLLOW;
const nonBlockFlag = fs.constants.O_NONBLOCK;

const statIdentity = function statIdentity(stat) {
  return `${stat.dev}:${stat.ino}:${stat.mode & BigInt(fs.constants.S_IFMT)}`;
};

const statVersion = function statVersion(stat) {
  return `${statIdentity(stat)}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
};

const sameIdentity = function sameIdentity(left, right) {
  return statIdentity(left) === statIdentity(right);
};

const { capturePathSnapshot, assertPathSnapshot } = createPathSnapshotChecks(statIdentity);

const secureOpenFlags = function secureOpenFlags(base, label, { nonBlocking = false } = {}) {
  let flags = base;

  if (Number.isInteger(noFollowFlag)) {
    flags |= noFollowFlag;
  }

  if (nonBlocking) {
    if (!Number.isInteger(nonBlockFlag)) {
      throw new TypeError(`${label} cannot be opened safely because O_NONBLOCK is unavailable`);
    }

    flags |= nonBlockFlag;
  }

  return flags;
};

const { openStableRegularFile, readStableDescriptor, readStablePath } = createStableFileReaders({
  capturePathSnapshot,
  assertPathSnapshot,
  secureOpenFlags,
  sameIdentity,
  statVersion,
});

const checkDirectoryAccess = (value) => fs.accessSync(value, fs.constants.R_OK | fs.constants.X_OK);

const {
  inspectPath,
  requireReadableDirectory,
  requireReadableRegularFile,
  requireReadableFileOrDirectory,
  isLegacyRegularFile,
} = createPathChecks({ openStableRegularFile, checkDirectoryAccess });

const { walk, collectProjectFiles } = createBackupDiscovery({
  inspectPath,
  requireReadableDirectory,
  fail,
});

const enterDirectory = (name, options) => enterVerifiedDirectory(name, options, sameIdentity);

const assertStorageCustody = (storage, targetRepo) =>
  checkStorageCustody(storage, targetRepo, { assertPathSnapshot, sameIdentity, readStablePath });

const sha256 = function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
};

const openExclusiveBackup = function openExclusiveBackup(name, label) {
  return fs.openSync(
    name,
    secureOpenFlags(fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_EXCL, label),
    0o600,
  );
};

const {
  backupRoot: requestedBackupRoot,
  backupRootAlias,
  includePaths,
  memoryBanks,
  repo,
} = parseArgs(process.argv.slice(2), { fail, usage: () => usage(manifestName) });

const exactMode = includePaths.length > 0;

requireReadableDirectory(repo, "repo path");

for (const file of includePaths) {
  requireReadableRegularFile(file, "--include");
}

const bankDescriptors = exactMode
  ? []
  : describeMemoryBanks(memoryBanks, { requireReadableFileOrDirectory, walk });

const files = exactMode
  ? includePaths
  : [
      ...collectProjectFiles(repo),
      ...bankDescriptors.flatMap((descriptor) => descriptor.files),
    ].filter((file) => isLegacyRegularFile(file));

if (files.length === 0) {
  fail("No Cursor context files found to back up.", 1);
}

const sourceChecks = {
  openStableRegularFile,
  readStableDescriptor,
  assertPathSnapshot,
  statIdentity,
  statVersion,
  sha256,
};

const plan = buildPlan(
  files,
  (file, index) => backupDestination(file, index, { exactMode, repo, bankDescriptors }),
  { ...sourceChecks, isWithin, fail, toManifestPath },
);

testCheckpoint("after-source-plan");

try {
  revalidatePlanSources(plan, sourceChecks);
} catch (error) {
  fail(`source revalidation failed before backup-root creation: ${error.message}`, 1);
}

const repoIdentityHash = identityHash(repo);

const backupStorage = ensurePrivateBackupRoot(
  requestedBackupRoot ?? defaultBackupRoot(repo, fail),
  repo,
  {
    readStablePath,
    capturePathSnapshot,
    statIdentity,
    enterDirectory,
    sameIdentity,
    assertStorageCustody,
    checkStorageAccess: () =>
      fs.accessSync(".", fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK),
  },
);

const storageLocatorRoot = requestedBackupRoot
  ? path.join("external-root", backupRootAlias)
  : path.join("user-state", "agent-memory-curator-backups", "cursor", repoIdentityHash);

const writerChecks = {
  enterDirectory,
  openExclusiveBackup,
  openStableRegularFile,
  readStableDescriptor,
  sameIdentity,
  statIdentity,
  sha256,
};

const backup = createBackup(
  backupStorage,
  plan,
  {
    prefix: ".cursor-context.backup",
    storageLocatorRoot,
    mode: exactMode ? "exact" : "legacy",
    repo,
  },
  {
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
    manifestName,
  },
);

output(`Backup created at ${backup.backupDir}`);

output(`Backup ID: ${backup.backupId}`);

output(`Backup storage root: ${backupStorage.path}`);

output(`Backup storage locator: ${backup.storageLocator}`);

output("Backup storage policy: outside-git-worktree");

output(`Backup mode: ${exactMode ? "exact" : "legacy"}`);

output(`Files backed up: ${plan.length}`);

output(`Exact includes backed up: ${exactMode ? plan.length : 0}`);

output(`Manifest: ${path.join(backup.backupDir, manifestName)}`);
