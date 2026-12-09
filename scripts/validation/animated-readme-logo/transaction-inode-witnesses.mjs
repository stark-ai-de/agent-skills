import assert from "node:assert/strict";
import path from "node:path";

const stageSharedInodeWrite = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "in-place-race-static", "new.png");
  const stagedAnimated = path.join(temp, "in-place-race-animated", "new.gif");
  const destinationStatic = path.join(temp, "in-place-race-output", "logo.png");
  const destinationAnimated = path.join(temp, "in-place-race-output", "logo.gif");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 21 }],
    [stagedAnimated, { content: "new-animated", inode: 22 }],
  ]);

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    linkSync(from, to) {
      if (from === stagedAnimated) {
        files.get(destinationStatic).content = "concurrent-in-place-static";
        files.set(destinationAnimated, { content: "concurrent-animated", inode: 23 });
        throw Object.assign(new Error("injected collision after in-place write"), {
          code: "EEXIST",
        });
      }

      files.set(to, files.get(from));
    },
    renameSync() {
      throw new Error("no-replace recovery must not rename a shared inode");
    },
    rmSync() {
      throw new Error("no-replace recovery must not unlink a shared inode");
    },
  };

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  };
};

const checkSharedInodeWrite = ({
  isIncompleteRollback,
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  files,
  operations,
}) => {
  assert.throws(
    () =>
      replaceOutputsAtomically(
        [
          { staged: stagedStatic, destination: destinationStatic },
          { staged: stagedAnimated, destination: destinationAnimated },
        ],
        { operations, replace: false },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(destinationStatic).content, "concurrent-in-place-static");
  assert.equal(files.get(stagedStatic).content, "concurrent-in-place-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
};

const preservesSharedInodeDataChangedDuringCommit = ({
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
    files,
    operations,
  } = stageSharedInodeWrite({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkSharedInodeWrite({
    isIncompleteRollback,
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  });
};

const stageHardLinkMutation = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "content-race-static", "new.png");
  const stagedAnimated = path.join(temp, "content-race-animated", "new.gif");
  const destinationStatic = path.join(temp, "content-race-output", "logo.png");
  const destinationAnimated = path.join(temp, "content-race-output", "logo.gif");

  const files = new Map([
    [stagedStatic, { content: "validated-static", inode: 41 }],
    [stagedAnimated, { content: "validated-animated", inode: 42 }],
  ]);

  const removed = [];

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    linkSync(from, to) {
      files.set(to, files.get(from));

      if (from === stagedAnimated) {
        files.get(destinationStatic).content = "concurrent-public-write";
      }
    },
    renameSync(from, to) {
      files.set(to, files.get(from));
      files.delete(from);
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
    files,
    removed,
    operations,
  };
};

const checkHardLinkMutation = ({
  isIncompleteRollback,
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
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
        { operations, replace: false },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(destinationStatic).content, "concurrent-public-write");
  assert.equal(files.get(stagedStatic).content, "concurrent-public-write");
  assert.equal(files.get(destinationAnimated).content, "validated-animated");
  assert.deepEqual(removed, []);
};

const rejectsValidatedHardLinkBytesChangedDuringInstall = ({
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
    files,
    removed,
    operations,
  } = stageHardLinkMutation({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkHardLinkMutation({
    isIncompleteRollback,
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    removed,
    operations,
  });
};

export const checkInodeWitnesses = (context) => {
  context.check("README logo exporter preserves shared-inode data changed during commit", () =>
    preservesSharedInodeDataChangedDuringCommit(context),
  );
  context.check(
    "README logo exporter rejects validated hard-link bytes changed during install",
    () => rejectsValidatedHardLinkBytesChangedDuringInstall(context),
  );
};
