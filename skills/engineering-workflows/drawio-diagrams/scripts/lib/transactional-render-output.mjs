import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import nodePath from "node:path";

import { sameFileIdentity } from "./render-artifact-identity.mjs";

import {
  fingerprintArtifact,
  verifyBackupArtifact,
  verifyInstalledArtifact,
  verifyStagedArtifact,
} from "./render-transaction-fingerprint.mjs";

const defaultOperations = Object.freeze({
  closeSync,
  existsSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
});

export class RenderCommitError extends Error {
  constructor(message, { cause, preserveStagingDirectory = false } = {}) {
    super(message, { cause });
    this.name = "RenderCommitError";
    this.preserveStagingDirectory = preserveStagingDirectory;
  }
}

const stagingComponentPaths = function stagingComponentPaths(stagingDir) {
  const absolute = nodePath.resolve(stagingDir);
  const { root } = nodePath.parse(absolute);
  const components = [root];
  let current = root;

  for (const segment of absolute.slice(root.length).split(nodePath.sep).filter(Boolean)) {
    current = nodePath.join(current, segment);
    components.push(current);
  }

  return { absolute, components };
};

const inspectStagingComponent = function inspectStagingComponent(component, operations) {
  let stat;

  try {
    stat = operations.lstatSync(component);
  } catch (error) {
    throw new Error(`render staging path component could not be inspected: ${component}`, {
      cause: error,
    });
  }

  if (stat.isSymbolicLink?.() || !stat.isDirectory?.()) {
    throw new Error(`render staging path component is not a regular directory: ${component}`);
  }

  return { path: component, dev: stat.dev, ino: stat.ino };
};

const directoryIdentity = function directoryIdentity(handle, operations, description) {
  let stat;

  try {
    stat = operations.fstatSync(handle);
  } catch (error) {
    throw new Error(`${description} descriptor could not be inspected`, { cause: error });
  }

  if (!stat.isDirectory?.()) {
    throw new Error(`${description} descriptor is not a directory`);
  }

  return { dev: stat.dev, ino: stat.ino };
};

const descriptorPath = function descriptorPath(handle) {
  return `/proc/self/fd/${handle}`;
};

export const verifyRenderDirectoryBinding = function verifyRenderDirectoryBinding(
  binding,
  { operations = defaultOperations, description = "render directory" } = {},
) {
  if (
    !binding ||
    !Number.isInteger(binding.handle) ||
    binding.descriptorPath !== descriptorPath(binding.handle)
  ) {
    throw new Error(`${description} binding is missing or invalid`);
  }

  const current = directoryIdentity(binding.handle, operations, description);

  if (!sameFileIdentity(binding, current)) {
    throw new Error(`${description} descriptor identity changed`);
  }
};

export const openRenderDirectoryBinding = function openRenderDirectoryBinding(
  directoryPath,
  { operations = defaultOperations, description = "render output parent" } = {},
) {
  if (process.platform !== "linux" || !operations.existsSync("/proc/self/fd")) {
    throw new Error("descriptor-anchored rendering requires Linux /proc/self/fd support");
  }

  const { absolute, components } = stagingComponentPaths(directoryPath);
  const before = components.map((component) => inspectStagingComponent(component, operations));
  let handle;

  try {
    handle = operations.openSync(absolute, constants.O_DIRECTORY | constants.O_NOFOLLOW);
    const identity = directoryIdentity(handle, operations, description);

    for (let index = 0; index < components.length; index += 1) {
      const current = inspectStagingComponent(components[index], operations);

      if (!sameFileIdentity(before[index], current)) {
        throw new Error(`${description} path changed while its descriptor was opened`);
      }
    }

    if (!sameFileIdentity(before.at(-1), identity)) {
      throw new Error(`${description} descriptor does not match its verified path`);
    }

    const binding = Object.freeze({
      handle,
      descriptorPath: descriptorPath(handle),
      lexicalPath: absolute,
      dev: identity.dev,
      ino: identity.ino,
    });

    verifyRenderDirectoryBinding(binding, { operations, description });

    return binding;
  } catch (error) {
    if (Number.isInteger(handle)) {
      operations.closeSync(handle);
    }

    throw error;
  }
};

export const createRenderStagingDirectory = function createRenderStagingDirectory(
  parentBinding,
  prefix = ".drawio-render-",
  { operations = defaultOperations } = {},
) {
  verifyRenderDirectoryBinding(parentBinding, {
    operations,
    description: "render output parent",
  });
  const createdPath = operations.mkdtempSync(nodePath.join(parentBinding.descriptorPath, prefix));
  const directoryName = nodePath.basename(createdPath);

  if (!directoryName.startsWith(prefix) || directoryName === prefix) {
    throw new Error("render staging directory has an unexpected name");
  }

  verifyRenderDirectoryBinding(parentBinding, {
    operations,
    description: "render output parent",
  });

  const directoryFlags = constants.O_DIRECTORY | constants.O_NOFOLLOW;
  let handle;

  try {
    handle = operations.openSync(
      nodePath.join(parentBinding.descriptorPath, directoryName),
      directoryFlags,
    );
    const identity = directoryIdentity(handle, operations, "render staging directory");

    const binding = Object.freeze({
      handle,
      descriptorPath: descriptorPath(handle),
      lexicalPath: nodePath.join(parentBinding.lexicalPath, directoryName),
      directoryName,
      dev: identity.dev,
      ino: identity.ino,
    });

    verifyRenderDirectoryBinding(binding, {
      operations,
      description: "render staging directory",
    });
    verifyRenderDirectoryBinding(parentBinding, {
      operations,
      description: "render output parent",
    });

    return binding;
  } catch (error) {
    if (Number.isInteger(handle)) {
      operations.closeSync(handle);
    }

    throw error;
  }
};

export const verifyRenderStagingIdentity = function verifyRenderStagingIdentity(
  stagingDir,
  expectedIdentity,
  { operations = defaultOperations } = {},
) {
  if (nodePath.resolve(stagingDir) !== expectedIdentity?.descriptorPath) {
    throw new Error("render staging descriptor path does not match its binding");
  }

  verifyRenderDirectoryBinding(expectedIdentity, {
    operations,
    description: "render staging directory",
  });
};

export const removeRenderStagingDirectory = function removeRenderStagingDirectory(
  stagingBinding,
  parentBinding,
  entries,
  { operations = defaultOperations } = {},
) {
  if (!Array.isArray(entries)) {
    throw new TypeError("render staging cleanup entries are required");
  }

  const uniqueEntries = [...new Set(entries)];

  for (const entry of uniqueEntries) {
    if (
      typeof entry !== "string" ||
      !entry ||
      nodePath.basename(entry) !== entry ||
      entry === "."
    ) {
      throw new Error(`unsafe render staging entry name: ${entry}`);
    }
  }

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

    try {
      operations.unlinkSync(nodePath.join(stagingBinding.descriptorPath, entry));
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }
    }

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

  try {
    operations.lstatSync(nodePath.join(parentBinding.descriptorPath, stagingBinding.directoryName));
  } catch (error) {
    if (error?.code === "ENOENT") {
      return;
    }

    throw error;
  }

  throw new Error("render staging directory still exists after descriptor-anchored cleanup");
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
