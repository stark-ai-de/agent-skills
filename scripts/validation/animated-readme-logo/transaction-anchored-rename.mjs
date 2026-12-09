import assert from "node:assert/strict";
import path from "node:path";

const prepareBackupRenamePaths = ({ temp }) => {
  const stagedStatic = path.join(temp, "rename-swap-static", "new.png");
  const stagedAnimated = path.join(temp, "rename-swap-animated", "new.gif");
  const destinationStatic = path.join(temp, "rename-swap-output", "logo.png");
  const destinationAnimated = path.join(temp, "rename-swap-output", "logo.gif");
  const stagedStaticAnchor = path.join(temp, "anchor", "rename-static.png");
  const stagedAnimatedAnchor = path.join(temp, "anchor", "rename-animated.gif");
  const destinationStaticAnchor = path.join(temp, "anchor", "rename-destination.png");
  const destinationAnimatedAnchor = path.join(temp, "anchor", "rename-destination.gif");
  const backupStaticAnchor = path.join(temp, "anchor", "backup-logo.png");
  const foreignStatic = path.join(temp, "foreign", "rename-logo.png");

  const files = new Map([
    [stagedStaticAnchor, { content: "validated-static", inode: 71 }],
    [stagedAnimatedAnchor, { content: "validated-animated", inode: 72 }],
    [destinationStaticAnchor, { content: "prior-static", inode: 73 }],
    [destinationAnimatedAnchor, { content: "prior-animated", inode: 74 }],
    [foreignStatic, { content: "foreign-output", inode: 75 }],
  ]);

  const renameState = { swapped: false };

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    stagedStaticAnchor,
    stagedAnimatedAnchor,
    destinationStaticAnchor,
    destinationAnimatedAnchor,
    backupStaticAnchor,
    foreignStatic,
    files,
    renameState,
  };
};

const stageParentRenameRace = ({
  mappedRegularFileStats,
  mappedRegularFileBytes,
  destinationStatic,
  destinationStaticAnchor,
  backupStaticAnchor,
  files,
  renameState,
}) => {
  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    snapshotDirectoryChainSync(directory) {
      if (renameState.swapped && directory === path.dirname(destinationStatic)) {
        throw new Error("output parent was rebound through a symlink");
      }

      return [{ path: directory, dev: 1, ino: directory }];
    },
    renameSync(from, to) {
      assert.equal(from, destinationStaticAnchor);
      assert.equal(to, backupStaticAnchor);
      files.set(to, files.get(from));
      files.delete(from);
      renameState.swapped = true;
    },
    linkSync(from, to) {
      files.set(to, files.get(from));
    },
    rmSync(file) {
      files.delete(file);
    },
  };

  return { operations };
};

const checkAnchoredBackupRename = ({
  isIncompleteRollback,
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  stagedStaticAnchor,
  stagedAnimatedAnchor,
  destinationStaticAnchor,
  destinationAnimatedAnchor,
  backupStaticAnchor,
  foreignStatic,
  files,
  operations,
}) => {
  assert.throws(
    () =>
      replaceOutputsAtomically(
        [
          {
            staged: stagedStatic,
            stagedMutationPath: stagedStaticAnchor,
            destination: destinationStatic,
            destinationMutationPath: destinationStaticAnchor,
          },
          {
            staged: stagedAnimated,
            stagedMutationPath: stagedAnimatedAnchor,
            destination: destinationAnimated,
            destinationMutationPath: destinationAnimatedAnchor,
          },
        ],
        { operations, replace: true },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(backupStaticAnchor).content, "prior-static");
  assert.equal(files.get(foreignStatic).content, "foreign-output");
};

const usesAnchoredPathsWhenAParentSwapsDuringBackupRename = ({
  mappedRegularFileStats,
  mappedRegularFileBytes,
  isIncompleteRollback,
  replaceOutputsAtomically,
  temp,
}) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    stagedStaticAnchor,
    stagedAnimatedAnchor,
    destinationStaticAnchor,
    destinationAnimatedAnchor,
    backupStaticAnchor,
    foreignStatic,
    files,
    renameState,
  } = prepareBackupRenamePaths({ temp });

  const { operations } = stageParentRenameRace({
    mappedRegularFileStats,
    mappedRegularFileBytes,
    destinationStatic,
    destinationStaticAnchor,
    backupStaticAnchor,
    files,
    renameState,
  });

  checkAnchoredBackupRename({
    isIncompleteRollback,
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    stagedStaticAnchor,
    stagedAnimatedAnchor,
    destinationStaticAnchor,
    destinationAnimatedAnchor,
    backupStaticAnchor,
    foreignStatic,
    files,
    operations,
  });
};

export const checkAnchoredRename = (context) => {
  context.check(
    "README logo exporter uses anchored paths when a parent swaps during backup rename",
    () => usesAnchoredPathsWhenAParentSwapsDuringBackupRename(context),
  );
};
