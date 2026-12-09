import assert from "node:assert/strict";
import path from "node:path";

const stageChangedBackup = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "backup-race-static", "new.png");
  const stagedAnimated = path.join(temp, "backup-race-animated", "new.gif");
  const destinationStatic = path.join(temp, "backup-race-output", "logo.png");
  const destinationAnimated = path.join(temp, "backup-race-output", "logo.gif");
  const staticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");

  const files = new Map([
    [stagedStatic, { content: "validated-static", inode: 51 }],
    [stagedAnimated, { content: "validated-animated", inode: 52 }],
    [destinationStatic, { content: "prior-static", inode: 53 }],
    [destinationAnimated, { content: "prior-animated", inode: 54 }],
  ]);

  const removed = [];

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    linkSync(from, to) {
      files.set(to, files.get(from));
    },
    renameSync(from, to) {
      files.set(to, files.get(from));
      files.delete(from);

      if (from === destinationStatic) {
        files.get(to).content = "concurrent-backup-write";
      }
    },
    rmSync(file) {
      removed.push(file);
      files.delete(file);
    },
  };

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
  isIncompleteRollback,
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
  assert.throws(
    () =>
      replaceOutputsAtomically(
        [
          { staged: stagedStatic, destination: destinationStatic },
          { staged: stagedAnimated, destination: destinationAnimated },
        ],
        { operations, replace: true },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(staticBackup).content, "concurrent-backup-write");
  assert.equal(files.get(destinationAnimated).content, "prior-animated");
  assert.deepEqual(removed, []);
};

const retainsASameInodeBackupChangedDuringRename = ({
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
    staticBackup,
    files,
    removed,
    operations,
  } = stageChangedBackup({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkChangedBackup({
    isIncompleteRollback,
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
