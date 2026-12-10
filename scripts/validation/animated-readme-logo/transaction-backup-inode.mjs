import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const stageChangedBackup = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "backup-race");

  const staticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");

  const files = new Map([
    [stagedStatic, { content: "validated-static", inode: 51 }],
    [stagedAnimated, { content: "validated-animated", inode: 52 }],
    [destinationStatic, { content: "prior-static", inode: 53 }],
    [destinationAnimated, { content: "prior-animated", inode: 54 }],
  ]);

  const removed = [];

  const operations = outputFixture.transactionOperations(
    files,
    {
      renameSync(from, to) {
        files.set(to, files.get(from));
        files.delete(from);

        if (from === destinationStatic) {
          files.get(to).content = "concurrent-backup-write";
        }
      },
    },
    removed,
  );

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    files,
    removed,
    operations,
  };
};

const checkChangedBackup = ({
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  staticBackup,
  files,
  removed,
  operations,
}) => {
  outputFixture.assertIncompleteRollback(
    replaceOutputsAtomically,
    outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
    { operations, replace: true },
  );
  assert.equal(files.get(staticBackup).content, "concurrent-backup-write");
  assert.equal(files.get(destinationAnimated).content, "prior-animated");
  assert.deepEqual(removed, []);
};

const retainsASameInodeBackupChangedDuringRename = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    files,
    removed,
    operations,
  } = stageChangedBackup({ temp });

  checkChangedBackup({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    files,
    removed,
    operations,
  });
};

export const checkBackupInode = (context) => {
  context.check("README logo exporter retains a same-inode backup changed during rename", () =>
    retainsASameInodeBackupChangedDuringRename(context),
  );
};
