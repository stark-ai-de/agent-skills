import assert from "node:assert/strict";
import path from "node:path";

const stagePartialReplacement = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "transaction-static", "new.png");
  const stagedAnimated = path.join(temp, "transaction-animated", "new.gif");
  const destinationStatic = path.join(temp, "transaction-output", "logo.png");
  const destinationAnimated = path.join(temp, "transaction-output", "logo.gif");
  const staticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const animatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = new Map([
    [stagedStatic, "new-static"],
    [stagedAnimated, "new-animated"],
    [destinationStatic, "old-static"],
    [destinationAnimated, "old-animated"],
  ]);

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
        throw new Error("injected");
      }

      assert.equal(files.has(from), true);
      assert.equal(files.has(to), false);
      files.set(to, files.get(from));
    },
    rmSync(file) {
      files.delete(file);
    },
  };

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    animatedBackup,
    files,
    operations,
  };
};

const checkPartialReplacementRecovery = ({
  isIncompleteRollback,
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  staticBackup,
  animatedBackup,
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
        { operations },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(destinationStatic), "new-static");
  assert.equal(files.has(destinationAnimated), false);
  assert.equal(files.get(staticBackup), "old-static");
  assert.equal(files.get(animatedBackup), "old-animated");
  assert.equal(files.get(stagedStatic), "new-static");
  assert.equal(files.get(stagedAnimated), "new-animated");
};

const retainsRecoveryStateAfterAPartialReplacement = ({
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
    animatedBackup,
    files,
    operations,
  } = stagePartialReplacement({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkPartialReplacementRecovery({
    isIncompleteRollback,
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    animatedBackup,
    files,
    operations,
  });
};

const stageSuccessfulReplacement = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "cleanup-static", "new.png");
  const stagedAnimated = path.join(temp, "cleanup-animated", "new.gif");
  const destinationStatic = path.join(temp, "cleanup-output", "logo.png");
  const destinationAnimated = path.join(temp, "cleanup-output", "logo.gif");
  const retainedStaticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const retainedAnimatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = new Map([
    [stagedStatic, "new-static"],
    [stagedAnimated, "new-animated"],
    [destinationStatic, "old-static"],
    [destinationAnimated, "old-animated"],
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

const checkRetainedRecoveryLinks = ({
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
  assert.deepEqual(
    replaceOutputsAtomically(
      [
        { staged: stagedStatic, destination: destinationStatic },
        { staged: stagedAnimated, destination: destinationAnimated },
      ],
      { operations },
    ),
    { preserveStageDirectories: true, retainedRecovery: true },
  );
  assert.equal(files.get(destinationStatic), "new-static");
  assert.equal(files.get(destinationAnimated), "new-animated");
  assert.equal(files.get(retainedStaticBackup), "old-static");
  assert.equal(files.get(retainedAnimatedBackup), "old-animated");
  assert.equal(files.get(stagedStatic), "new-static");
  assert.equal(files.get(stagedAnimated), "new-animated");
  assert.deepEqual(removed, []);
};

const retainsSuccessfulReplacementRecoveryLinks = ({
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
  } = stageSuccessfulReplacement({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkRetainedRecoveryLinks({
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

export const checkRecovery = (context) => {
  context.check("README logo exporter retains recovery state after a partial replacement", () =>
    retainsRecoveryStateAfterAPartialReplacement(context),
  );
  context.check("README logo exporter retains successful replacement recovery links", () =>
    retainsSuccessfulReplacementRecoveryLinks(context),
  );
};
