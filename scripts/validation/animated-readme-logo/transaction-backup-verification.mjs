import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const createPublicPaths = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "late-backup");

  const staticBackup = path.join(path.dirname(stagedStatic), "backup-logo.png");
  const animatedBackup = path.join(path.dirname(stagedAnimated), "backup-logo.gif");

  const files = new Map([
    [stagedStatic, { content: "validated-static", inode: 81 }],
    [stagedAnimated, { content: "validated-animated", inode: 82 }],
    [destinationStatic, { content: "prior-static", inode: 83 }],
    [destinationAnimated, { content: "prior-animated", inode: 84 }],
  ]);

  const removed = [];

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    animatedBackup,
    files,
    removed,
  };
};

const assertBackupReadRace = ({
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  operations,
}) => {
  outputFixture.assertIncompleteRollback(
    replaceOutputsAtomically,
    outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
    { operations, replace: true },
  );
};

const stageBackupReadRace = ({
  replaceOutputsAtomically,
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
  animatedBackup,
  files,
  removed,
}) => {
  let animatedBackupReads = 0;

  const operations = outputFixture.transactionOperations(
    files,
    {
      readFileSync(file) {
        if (file === animatedBackup) {
          animatedBackupReads += 1;

          if (animatedBackupReads === 2) {
            files.get(destinationStatic).content = "concurrent-public-write";
          }
        }

        return outputFixture.mappedRegularFileBytes(files, file);
      },
    },
    removed,
  );

  assertBackupReadRace({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    operations,
  });

  return animatedBackupReads;
};

const checkBackupReadRace = ({ stagedStatic, staticBackup, animatedBackup, files, removed }) => {
  assert.equal(files.get(stagedStatic).content, "concurrent-public-write");
  assert.equal(files.get(staticBackup).content, "prior-static");
  assert.equal(files.get(animatedBackup).content, "prior-animated");
  assert.deepEqual(removed, []);
};

const rechecksEveryPublicLinkAfterAllBackupReads = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    staticBackup,
    animatedBackup,
    files,
    removed,
  } = createPublicPaths({ temp });

  const animatedBackupReads = stageBackupReadRace({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    animatedBackup,
    files,
    removed,
  });

  assert.equal(animatedBackupReads, 2);
  assert.equal(files.get(destinationStatic).content, "concurrent-public-write");
  checkBackupReadRace({ stagedStatic, staticBackup, animatedBackup, files, removed });
};

export const checkBackupVerification = (context) => {
  context.check("README logo exporter rechecks every public link after all backup reads", () =>
    rechecksEveryPublicLinkAfterAllBackupReads(context),
  );
};
