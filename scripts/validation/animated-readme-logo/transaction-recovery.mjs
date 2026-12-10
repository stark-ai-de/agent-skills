import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const stagePartialReplacement = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "transaction");

  const staticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const animatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = outputFixture.existingOutputs({
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
  });

  const operations = outputFixture.transactionOperations(files, {
    linkSync(from, to) {
      if (from === stagedAnimated && to === destinationAnimated) {
        throw new Error("injected");
      }

      outputFixture.linkFile(files, from, to);
    },
  });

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
  outputFixture.assertIncompleteRollback(
    replaceOutputsAtomically,
    outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
    { operations },
  );
  assert.equal(files.get(destinationStatic), "new-static");
  assert.equal(files.has(destinationAnimated), false);
  assert.equal(files.get(staticBackup), "old-static");
  assert.equal(files.get(animatedBackup), "old-animated");
  assert.equal(files.get(stagedStatic), "new-static");
  assert.equal(files.get(stagedAnimated), "new-animated");
};

const retainsRecoveryStateAfterAPartialReplacement = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    animatedBackup,
    files,
    operations,
  } = stagePartialReplacement({ temp });

  checkPartialReplacementRecovery({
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

const stageSuccessfulReplacement = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "cleanup");

  const retainedStaticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const retainedAnimatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = outputFixture.existingOutputs({
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
  });

  const removed = [];

  const operations = outputFixture.transactionOperations(files, {}, removed);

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
      outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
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

const retainsSuccessfulReplacementRecoveryLinks = ({ replaceOutputsAtomically, temp }) => {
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
  } = stageSuccessfulReplacement({ temp });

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
