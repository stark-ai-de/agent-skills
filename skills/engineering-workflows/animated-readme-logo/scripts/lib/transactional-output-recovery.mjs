const retainReplacement = ({
  operations,
  state,
  assertDirectoryBindings,
  regularFileSnapshot,
  sameSnapshot,
  verifyOutputPair,
  recoveryRequired,
}) => {
  const verifyRecoveryBackups = () => {
    for (const item of state) {
      if (!item.backedUp) {
        continue;
      }

      const backupSnapshot = regularFileSnapshot(operations, item.backupPath);

      if (!sameSnapshot(backupSnapshot, item.backupSnapshot)) {
        throw new Error("replacement backup changed before recovery retention");
      }
    }
  };

  // Replacement recovery is intentionally durable. There is no safe verify-then-unlink
  // sequence for a backup whose inode may still be writable through another process's
  // open descriptor, so successful --replace commits retain both staged links and every
  // prior-output backup for deliberate operator cleanup.
  try {
    assertDirectoryBindings(operations, state);

    verifyRecoveryBackups();

    assertDirectoryBindings(operations, state);
    // Backup reads can execute arbitrary filesystem work and therefore come first. The
    // final operation before return is one complete public+staged digest pass, so a write
    // to an early public hard link during a later backup read cannot escape validation.

    for (const item of state) {
      verifyOutputPair(
        item,
        [item.destinationPath, item.stagedPath],
        "replacement output changed before recovery retention",
      );
    }
  } catch {
    throw recoveryRequired(
      "outputs were installed, but replacement recovery content changed; all remaining recovery files were retained",
    );
  }

  return { preserveStageDirectories: true, retainedRecovery: true };
};

const removeStagedLinks = ({
  operations,
  state,
  assertDirectoryBindings,
  verifyOutputPair,
  recoveryRequired,
}) => {
  // Preflight all installed links before deletion. Transactions with backups returned above.
  try {
    assertDirectoryBindings(operations, state);

    for (const item of state) {
      verifyOutputPair(
        item,
        [item.stagedPath, item.destinationPath],
        "installed output content changed before staged-link cleanup",
      );
    }
  } catch {
    throw recoveryRequired(
      "outputs were installed, but recovery content changed before cleanup; all recovery links were retained",
    );
  }

  // Recheck immediately before each removal as well. Any mismatch or filesystem error
  // retains the paths that remain for deliberate manual recovery.
  for (const item of state) {
    try {
      assertDirectoryBindings(operations, state);
      verifyOutputPair(
        item,
        [item.stagedPath, item.destinationPath],
        "installed output content changed during staged-link cleanup",
      );

      operations.rmSync(item.stagedPath, { force: true });
      assertDirectoryBindings(operations, state);
    } catch {
      throw recoveryRequired(
        "outputs were installed, but staged files could not be safely removed; remaining recovery files were retained",
      );
    }
  }
};

const verifyInstalledLinks = ({
  operations,
  state,
  assertDirectoryBindings,
  regularFileSnapshot,
  sameSnapshot,
  recoveryRequired,
}) => {
  // A mutation through a public hard link during cleanup is still a failed commit, even
  // though the inode identity remains unchanged.
  for (const item of state) {
    try {
      assertDirectoryBindings(operations, state);
      const installedSnapshot = regularFileSnapshot(operations, item.destinationPath);

      if (!sameSnapshot(installedSnapshot, item.stagedSnapshot)) {
        throw new Error("installed output content changed during cleanup");
      }
    } catch {
      throw recoveryRequired(
        "outputs were installed, but their validated bytes changed during cleanup; remaining recovery files were retained",
      );
    }
  }
};

export const finalizeOutputs = (transaction, replace) => {
  if (replace && transaction.state.some((item) => item.backedUp)) {
    return retainReplacement(transaction);
  }

  removeStagedLinks(transaction);
  verifyInstalledLinks(transaction);

  return { preserveStageDirectories: false, retainedRecovery: false };
};

export const captureStagedOutputs = ({
  operations,
  state,
  assertDirectoryBindings,
  regularFileSnapshot,
  sameSnapshot,
  directoryChainSnapshot,
  dirname,
}) => {
  for (const item of state) {
    item.stagedDirectoryChain = directoryChainSnapshot(operations, dirname(item.staged));
    item.destinationDirectoryChain = directoryChainSnapshot(operations, dirname(item.destination));
  }

  assertDirectoryBindings(operations, state);

  // Capture every validated source before mutating any destination. Callers may pass
  // the snapshot taken immediately after validation; this closes the validation-to-
  // commit gap as well as protecting the remainder of the transaction.
  for (const item of state) {
    const current = regularFileSnapshot(operations, item.stagedPath);

    if (item.stagedSnapshot && !sameSnapshot(current, item.stagedSnapshot)) {
      throw new Error("staged output changed after validation");
    }

    item.stagedSnapshot = current;
  }
};

export const backupDestinations = ({
  operations,
  state,
  assertDirectoryBindings,
  regularFileSnapshot,
  sameSnapshot,
  replace,
}) => {
  for (const item of state) {
    if (!replace || !operations.existsSync(item.destinationPath)) {
      continue;
    }

    assertDirectoryBindings(operations, state);
    const destinationSnapshot = regularFileSnapshot(operations, item.destinationPath);
    operations.renameSync(item.destinationPath, item.backupPath);
    item.backedUp = true;
    assertDirectoryBindings(operations, state);
    item.backupSnapshot = regularFileSnapshot(operations, item.backupPath);

    if (!sameSnapshot(destinationSnapshot, item.backupSnapshot)) {
      throw new Error("destination content changed while it was being moved to recovery");
    }
  }
};

export const installOutputs = ({
  operations,
  state,
  assertDirectoryBindings,
  regularFileSnapshot,
  sameSnapshot,
  installStagedOutput,
  verifyOutputPair,
}) => {
  for (const item of state) {
    installStagedOutput(item);

    const installedSnapshot = regularFileSnapshot(operations, item.destinationPath);

    if (!sameSnapshot(installedSnapshot, item.stagedSnapshot)) {
      throw new Error("installed output does not match its validated content");
    }
  }

  // Recheck the full installed set after the last link. A writer through an earlier
  // public hard link must not turn unvalidated bytes into a successful transaction.
  for (const item of state) {
    verifyOutputPair(
      item,
      [item.destinationPath, item.stagedPath],
      "output content changed while the output set was being installed",
    );
  }

  assertDirectoryBindings(operations, state);
};

export const outputFailure = ({
  replace,
  state,
  collision,
  recoveryRequired,
  TransactionalOutputError,
}) => {
  if (replace && state.some((item) => item.backedUp || item.installed)) {
    // A path-based check followed by unlink or rename would introduce another TOCTOU
    // window. Once replacement has mutated any destination, retain the complete recovery
    // state rather than touching a path whose ownership and bytes cannot be proved.
    return recoveryRequired(
      "output replacement was interrupted; current destinations, staged files, and backups were retained for manual recovery",
    );
  }

  if (!replace && state.some((item) => item.installed)) {
    // Once a public hard link exists, another process may have modified that inode in place.
    // Retaining every link is the only rollback policy that cannot discard concurrent data.
    return recoveryRequired(
      "output commit was interrupted; partial linked outputs and staged files were retained for manual recovery",
    );
  }

  if (collision) {
    return new TransactionalOutputError(
      "OUTPUT_EXISTS",
      "one or more declared outputs appeared before commit; no existing output was replaced",
      { category: "validation" },
    );
  }

  return new TransactionalOutputError(
    "OUTPUT_REPLACEMENT_FAILED",
    "validated outputs could not replace their destinations",
  );
};
