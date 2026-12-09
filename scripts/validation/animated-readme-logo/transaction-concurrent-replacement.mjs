import assert from "node:assert/strict";
import path from "node:path";

const stageConcurrentReplacement = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "incomplete-static", "new.png");
  const stagedAnimated = path.join(temp, "incomplete-animated", "new.gif");
  const destinationStatic = path.join(temp, "incomplete-output", "logo.png");
  const destinationAnimated = path.join(temp, "incomplete-output", "logo.gif");
  const retainedStaticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const retainedAnimatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 31 }],
    [stagedAnimated, { content: "new-animated", inode: 32 }],
    [destinationStatic, { content: "old-static", inode: 33 }],
    [destinationAnimated, { content: "old-animated", inode: 34 }],
  ]);

  const removed = [];

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    renameSync(from, to) {
      assert.equal(files.has(from), true);
      files.set(to, files.get(from));
      files.delete(from);
    },
    linkSync(from, to) {
      if (from === stagedAnimated && to === destinationAnimated) {
        files.set(destinationStatic, { content: "concurrent-static", inode: 35 });
        throw new Error("injected after concurrent replacement");
      }

      assert.equal(files.has(from), true);
      assert.equal(files.has(to), false);
      files.set(to, files.get(from));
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
    retainedStaticBackup,
    retainedAnimatedBackup,
    files,
    removed,
    operations,
  };
};

const checkConcurrentReplacementRecovery = ({
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  retainedStaticBackup,
  retainedAnimatedBackup,
  files,
  removed,
  operations,
}) => {
  let failure;

  try {
    replaceOutputsAtomically(
      [
        { staged: stagedStatic, destination: destinationStatic },
        { staged: stagedAnimated, destination: destinationAnimated },
      ],
      { operations },
    );
  } catch (error) {
    failure = error;
  }

  assert.equal(failure?.code, "OUTPUT_ROLLBACK_INCOMPLETE");
  assert.equal(failure?.preserveStageDirectories, true);
  assert.equal(files.get(destinationStatic).content, "concurrent-static");
  assert.equal(files.has(destinationAnimated), false);
  assert.equal(files.get(retainedStaticBackup).content, "old-static");
  assert.equal(files.get(retainedAnimatedBackup).content, "old-animated");
  assert.equal(files.get(stagedStatic).content, "new-static");
  assert.equal(files.get(stagedAnimated).content, "new-animated");
  assert.deepEqual(removed, []);
};

const neverDeletesAConcurrentReplacementDuringRecovery = ({
  mappedRegularFileStats,
  mappedRegularFileBytes,
  replaceOutputsAtomically,
  temp,
}) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    retainedStaticBackup,
    retainedAnimatedBackup,
    files,
    removed,
    operations,
  } = stageConcurrentReplacement({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkConcurrentReplacementRecovery({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    retainedStaticBackup,
    retainedAnimatedBackup,
    files,
    removed,
    operations,
  });
};

export const checkConcurrentReplacement = (context) => {
  context.check("README logo exporter never deletes a concurrent replacement during recovery", () =>
    neverDeletesAConcurrentReplacementDuringRecovery(context),
  );
};
