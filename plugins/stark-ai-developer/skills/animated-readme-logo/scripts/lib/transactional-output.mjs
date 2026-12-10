import { backupDestinations, captureStagedOutputs, finalizeOutputs, installOutputs } from "./transactional-output-recovery.mjs";
import { createHash } from "node:crypto";
import {
  existsSync,
  linkSync,
  lstatSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
} from "node:fs";
import nodePath from "node:path";
import { nativeDirectoryChainSnapshot } from "./export-directory-handles.mjs";
import {
  nativeRegularFileSnapshot,
  regularFileStats,
  sameIdentity,
  sameSnapshot,
  statIdentity,
} from "./output-snapshot.mjs";

export class TransactionalOutputError extends Error {
  constructor(code, message, { category = "io", preserveStageDirectories = false } = {}) {
    super(message);
    this.name = "TransactionalOutputError";
    this.code = code;
    this.category = category;
    this.preserveStageDirectories = preserveStageDirectories;
  }
}

const defaultOperations = Object.freeze({
  existsSync,
  linkSync,
  lstatSync,
  readFileSync,
  renameSync,
  rmSync,
  snapshotDirectoryChainSync: nativeDirectoryChainSnapshot,
  snapshotRegularFileSync: nativeRegularFileSnapshot,
});

const regularFileSnapshot = function regularFileSnapshot(operations, file) {
  if (operations.snapshotRegularFileSync !== undefined && operations.snapshotRegularFileSync !== null) {
    return operations.snapshotRegularFileSync(file);
  }

  const before = regularFileStats(operations.lstatSync(file));
  const bytes = operations.readFileSync(file);
  const after = regularFileStats(operations.lstatSync(file));
  const beforeIdentity = statIdentity(before);

  if (
    !sameIdentity(beforeIdentity, statIdentity(after)) ||
    (Number.isFinite(after.size) && bytes.length !== after.size)
  ) {
    throw new Error("regular file changed while its content was being read");
  }

  return {
    ...beforeIdentity,
    size: bytes.length,
    digest: createHash("sha256").update(bytes).digest("hex"),
  };
};

const directoryChainSnapshot = function directoryChainSnapshot(operations, directory) {
  return operations.snapshotDirectoryChainSync?.(directory) ?? null;
};

const sameDirectoryChain = function sameDirectoryChain(left, right) {
  return left === null || right === null
    ? left === right
    : left.length === right.length &&
        left.every(
          (entry, index) =>
            entry.path === right[index].path &&
            entry.dev === right[index].dev &&
            entry.ino === right[index].ino,
        );
};

const assertDirectoryBindings = function assertDirectoryBindings(operations, state) {
  for (const item of state) {
    const currentStaged = directoryChainSnapshot(operations, nodePath.dirname(item.staged));

    const currentDestination = directoryChainSnapshot(
      operations,
      nodePath.dirname(item.destination),
    );

    if (
      !sameDirectoryChain(currentStaged, item.stagedDirectoryChain) ||
      !sameDirectoryChain(currentDestination, item.destinationDirectoryChain)
    ) {
      throw new Error("transactional output directory chain changed during commit");
    }
  }
};

export const removeAnchoredStageDirectory = function removeAnchoredStageDirectory(
  stage,
  fileNames,
  { operations = { rmSync, rmdirSync } } = {},
) {
  for (const fileName of fileNames) {
    operations.rmSync(nodePath.join(stage.anchorPath, fileName), { force: true });
  }
  // rmdir removes only the directory entry itself. If a peer replaced that entry with a
  // symlink, it fails without traversing or recursively deleting the foreign target.

  operations.rmdirSync(stage.entryPath);
};

const recoveryRequired = function recoveryRequired(message) {
  return new TransactionalOutputError("OUTPUT_ROLLBACK_INCOMPLETE", message, {
    preserveStageDirectories: true,
  });
};

const createTransactionState = (replacements) =>
  replacements.map(
    ({ staged, destination, stagedMutationPath, destinationMutationPath, validatedSnapshot }) => {
      const stagedPath = stagedMutationPath ?? staged;
      const destinationPath = destinationMutationPath ?? destination;

      return {
        staged,
        stagedPath,
        destination,
        destinationPath,
        backup: nodePath.join(nodePath.dirname(staged), `backup-${nodePath.basename(destination)}`),
        backupPath: nodePath.join(
          nodePath.dirname(stagedPath),
          `backup-${nodePath.basename(destination)}`,
        ),
        backedUp: false,
        backupSnapshot: null,
        installed: false,
        stagedSnapshot: validatedSnapshot ?? null,
        stagedDirectoryChain: null,
        destinationDirectoryChain: null,
      };
    },
  );

export const replaceOutputsAtomically = function replaceOutputsAtomically(
  replacements,
  { operations = defaultOperations, replace = true } = {},
) {
  const state = createTransactionState(replacements);

  let collision = false;

  const verifyOutputPair = (item, paths, message) => {
    const [first, second] = paths.map((file) => regularFileSnapshot(operations, file));

    if (!sameSnapshot(first, item.stagedSnapshot) || !sameSnapshot(second, item.stagedSnapshot)) {
      throw new Error(message);
    }
  };

  const installStagedOutput = (item) => {
    try {
      assertDirectoryBindings(operations, state);
      const stagedSnapshot = regularFileSnapshot(operations, item.stagedPath);

      if (!sameSnapshot(stagedSnapshot, item.stagedSnapshot)) {
        throw new Error("staged output changed before installation");
      }

      operations.linkSync(item.stagedPath, item.destinationPath);
      item.installed = true;
      assertDirectoryBindings(operations, state);
    } catch (error) {
      collision = error?.code === "EEXIST";
      throw error;
    }
  };

  try {
    const transaction = { operations, state, assertDirectoryBindings, regularFileSnapshot, sameSnapshot };
    captureStagedOutputs({ ...transaction, directoryChainSnapshot, dirname: nodePath.dirname });
    backupDestinations({ ...transaction, replace });
    installOutputs({ ...transaction, installStagedOutput, verifyOutputPair });
  } catch {
    if (replace && state.some((item) => item.backedUp || item.installed)) {
      // A path-based check followed by unlink or rename would introduce another TOCTOU
      // window. Once replacement has mutated any destination, retain the complete recovery
      // state rather than touching a path whose ownership and bytes cannot be proved.
      throw recoveryRequired(
        "output replacement was interrupted; current destinations, staged files, and backups were retained for manual recovery",
      );
    }

    if (!replace && state.some((item) => item.installed)) {
      // Once a public hard link exists, another process may have modified that inode in place.
      // Retaining every link is the only rollback policy that cannot discard concurrent data.
      throw recoveryRequired(
        "output commit was interrupted; partial linked outputs and staged files were retained for manual recovery",
      );
    }

    if (collision) {
      throw new TransactionalOutputError(
        "OUTPUT_EXISTS",
        "one or more declared outputs appeared before commit; no existing output was replaced",
        { category: "validation" },
      );
    }

    throw new TransactionalOutputError(
      "OUTPUT_REPLACEMENT_FAILED",
      "validated outputs could not replace their destinations",
    );
  }

  return finalizeOutputs({ operations, state, assertDirectoryBindings, regularFileSnapshot, sameSnapshot, verifyOutputPair, recoveryRequired }, replace);
};
