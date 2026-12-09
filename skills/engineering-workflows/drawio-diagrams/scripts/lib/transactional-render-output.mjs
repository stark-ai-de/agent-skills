import nodePath from "node:path";
import {
  defaultOperations,
  verifyRenderDirectoryBinding,
  verifyRenderStagingIdentity,
} from "./render-directory-binding.mjs";

import {
  fingerprintArtifact,
  verifyBackupArtifact,
  verifyInstalledArtifact,
  verifyStagedArtifact,
} from "./render-transaction-fingerprint.mjs";

export class RenderCommitError extends Error {
  constructor(message, { cause, preserveStagingDirectory = false } = {}) {
    super(message, { cause });
    this.name = "RenderCommitError";
    this.preserveStagingDirectory = preserveStagingDirectory;
  }
}

const cleanupEntries = (entries) => {
  if (!Array.isArray(entries)) {
    throw new TypeError("render staging cleanup entries are required");
  }

  const uniqueEntries = [...new Set(entries)];

  for (const entry of uniqueEntries) {
    if (
      Object(entry) === entry ||
      String(entry) !== entry ||
      !entry ||
      nodePath.basename(entry) !== entry ||
      entry === "."
    ) {
      throw new Error(`unsafe render staging entry name: ${entry}`);
    }
  }

  return uniqueEntries;
};

const unlinkStagingEntry = (entryPath, operations) => {
  try {
    operations.unlinkSync(entryPath);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }
};

const assertStagingRemoved = (stagingPath, operations) => {
  try {
    operations.lstatSync(stagingPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return;
    }

    throw error;
  }

  throw new Error("render staging directory still exists after descriptor-anchored cleanup");
};

export const removeRenderStagingDirectory = function removeRenderStagingDirectory(
  stagingBinding,
  parentBinding,
  entries,
  { operations = defaultOperations } = {},
) {
  const uniqueEntries = cleanupEntries(entries);

  const verifyBindings = () => {
    verifyRenderDirectoryBinding(parentBinding, {
      operations,
      description: "render output parent",
    });
    verifyRenderDirectoryBinding(stagingBinding, {
      operations,
      description: "render staging directory",
    });
  };

  verifyBindings();

  for (const entry of uniqueEntries) {
    verifyBindings();

    unlinkStagingEntry(nodePath.join(stagingBinding.descriptorPath, entry), operations);

    verifyBindings();
  }

  operations.rmdirSync(nodePath.join(parentBinding.descriptorPath, stagingBinding.directoryName));
  verifyRenderDirectoryBinding(parentBinding, {
    operations,
    description: "render output parent",
  });
  verifyRenderDirectoryBinding(stagingBinding, {
    operations,
    description: "removed render staging directory",
  });

  assertStagingRemoved(
    nodePath.join(parentBinding.descriptorPath, stagingBinding.directoryName),
    operations,
  );
};

const restoreBackups = function restoreBackups(state, operations, verifyStaging) {
  let incomplete = false;

  for (const item of state.toReversed()) {
    if (!item.backedUp) {
      continue;
    }

    if (operations.existsSync(item.destination)) {
      incomplete = true;
      continue;
    }

    try {
      // A hard link makes restoration no-clobber at the commit point. The backup
      // always remains recoverable, including after a successful restoration.
      verifyStaging();
      operations.linkSync(item.backup, item.destination);
      verifyStaging();
    } catch {
      incomplete = true;
    }
  }

  return incomplete;
};

export const verifyCommittedRenderArtifacts = function verifyCommittedRenderArtifacts(
  artifacts,
  { operations = defaultOperations } = {},
) {
  for (const item of artifacts) {
    verifyInstalledArtifact(item, operations);
  }
};

const retainRacedBackup = function retainRacedBackup(item, operations, verifyStaging) {
  item.backupRace = true;

  try {
    // Restore the moved inode without clobbering a path another writer recreated.
    // Keep the backup link in staging either way so cleanup cannot discard it.
    verifyStaging();
    operations.linkSync(item.backup, item.destination);
    verifyStaging();
  } catch {
    // A destination collision is safe: both paths remain available for recovery.
  }
};

export const commitRenderArtifacts = function commitRenderArtifacts(
  artifacts,
  stagingDir,
  { operations = defaultOperations, expectedStagingIdentity } = {},
) {
  const absoluteStagingDir = nodePath.resolve(stagingDir);

  const verifyStaging = () =>
    verifyRenderStagingIdentity(absoluteStagingDir, expectedStagingIdentity, { operations });

  const state = artifacts.map(({ staged, destination, expectedIdentity }, index) => ({
    staged,
    destination,
    expectedIdentity,
    backup: nodePath.join(absoluteStagingDir, `backup-${index}`),
    backupIdentity: undefined,
    backedUp: false,
    backupRace: false,
    installed: false,
  }));

  try {
    verifyStaging();
    // Fail before touching public destinations when an exporter has replaced a
    // validated stage with a symlink or different inode.

    for (const item of state) {
      verifyStaging();
      verifyStagedArtifact(item, operations);
      verifyStaging();
    }

    for (const item of state) {
      verifyStaging();

      if (!operations.existsSync(item.destination)) {
        continue;
      }

      item.backupIdentity = fingerprintArtifact(item.destination, operations, "render destination");
      verifyStaging();
      operations.renameSync(item.destination, item.backup);
      item.backedUp = true;

      try {
        verifyStaging();
        verifyBackupArtifact(item, operations);
        verifyStaging();
      } catch (error) {
        retainRacedBackup(item, operations, verifyStaging);
        throw new Error("render destination content could not be verified after backup", {
          cause: error,
        });
      }
    }

    for (const item of state) {
      // Re-check at the installation boundary because destination backup work
      // gives a concurrent exporter time to replace a previously verified path.
      verifyStaging();
      verifyStagedArtifact(item, operations);
      verifyStaging();
      // Staging lives beside the outputs, so hard links provide atomic no-clobber
      // installation without a cross-device fallback that could overwrite a race.
      operations.linkSync(item.staged, item.destination);
      item.installed = true;
      verifyStaging();
      // The source path can still be swapped after the final lstat and before
      // link(2) resolves it. Never report success unless the public link proves
      // it references the exact regular file that was validated.
      verifyInstalledArtifact(item, operations);
      verifyStaging();
    }

    for (const item of state) {
      if (!item.backedUp) {
        continue;
      }

      verifyStaging();
      verifyBackupArtifact(item, operations);
      verifyStaging();
    }

    // Backup reads can race writes through an already-published hard link, so
    // they must finish before the definitive all-output pass. No filesystem
    // operation may run in this helper after the final public digest completes.
    verifyStaging();

    for (const item of state) {
      verifyInstalledArtifact(item, operations);
    }
  } catch (error) {
    let stagingTrusted = true;

    try {
      verifyStaging();
    } catch {
      stagingTrusted = false;
    }

    const hasInstalledOrRacedOutput = state.some((item) => item.installed || item.backupRace);
    let restoreIncomplete = false;

    if (stagingTrusted && !hasInstalledOrRacedOutput) {
      restoreIncomplete = restoreBackups(state, operations, verifyStaging);
    }

    const preserveStagingDirectory =
      !stagingTrusted ||
      hasInstalledOrRacedOutput ||
      restoreIncomplete ||
      state.some((item) => item.backedUp);

    if (preserveStagingDirectory) {
      throw new RenderCommitError(
        "render output commit was interrupted; partial outputs, staged files, and backups were retained for manual recovery",
        { cause: error, preserveStagingDirectory: true },
      );
    }

    throw new RenderCommitError("validated render outputs could not be committed", {
      cause: error,
    });
  }

  const backupPaths = state.filter((item) => item.backedUp).map((item) => item.backup);

  return Object.freeze({
    preserveStagingDirectory: backupPaths.length > 0,
    recoveryDirectory: backupPaths.length > 0 ? absoluteStagingDir : undefined,
    backupPaths: Object.freeze(backupPaths),
  });
};
