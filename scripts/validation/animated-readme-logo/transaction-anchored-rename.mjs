import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const prepareBackupRenamePaths = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "rename-swap");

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
  destinationStatic,
  destinationStaticAnchor,
  backupStaticAnchor,
  files,
  renameState,
}) => {
  const operations = outputFixture.transactionOperations(files, {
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
  });

  return { operations };
};

const checkAnchoredBackupRename = ({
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
  outputFixture.assertIncompleteRollback(
    replaceOutputsAtomically,
    [
      outputFixture.anchoredOutput(
        stagedStatic,
        stagedStaticAnchor,
        destinationStatic,
        destinationStaticAnchor,
      ),
      outputFixture.anchoredOutput(
        stagedAnimated,
        stagedAnimatedAnchor,
        destinationAnimated,
        destinationAnimatedAnchor,
      ),
    ],
    { operations, replace: true },
  );
  assert.equal(files.get(backupStaticAnchor).content, "prior-static");
  assert.equal(files.get(foreignStatic).content, "foreign-output");
};

const usesAnchoredPathsWhenAParentSwapsDuringBackupRename = ({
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
    destinationStatic,
    destinationStaticAnchor,
    backupStaticAnchor,
    files,
    renameState,
  });

  checkAnchoredBackupRename({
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
