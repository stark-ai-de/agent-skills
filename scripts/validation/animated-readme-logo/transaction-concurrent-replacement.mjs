import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const stageConcurrentReplacement = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "incomplete");

  const retainedStaticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const retainedAnimatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 31 }],
    [stagedAnimated, { content: "new-animated", inode: 32 }],
    [destinationStatic, { content: "old-static", inode: 33 }],
    [destinationAnimated, { content: "old-animated", inode: 34 }],
  ]);

  const removed = [];

  const operations = outputFixture.transactionOperations(
    files,
    {
      linkSync(from, to) {
        if (from === stagedAnimated && to === destinationAnimated) {
          files.set(destinationStatic, { content: "concurrent-static", inode: 35 });
          throw new Error("injected after concurrent replacement");
        }

        outputFixture.linkFile(files, from, to);
      },
    },
    removed,
  );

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
      outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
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

const neverDeletesAConcurrentReplacementDuringRecovery = ({ replaceOutputsAtomically, temp }) => {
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
  } = stageConcurrentReplacement({ temp });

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
