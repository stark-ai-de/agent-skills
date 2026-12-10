import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";

const stageSharedInodeWrite = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "in-place-race");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 21 }],
    [stagedAnimated, { content: "new-animated", inode: 22 }],
  ]);

  const operations = outputFixture.transactionOperations(files, {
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
  });

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  };
};

const checkSharedInodeWrite = (fixture) => {
  const { replaceOutputsAtomically, stagedStatic, destinationStatic, destinationAnimated, files } =
    fixture;

  outputFixture.assertNoClobberRollback(replaceOutputsAtomically, fixture);
  assert.equal(files.get(destinationStatic).content, "concurrent-in-place-static");
  assert.equal(files.get(stagedStatic).content, "concurrent-in-place-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
};

const preservesSharedInodeDataChangedDuringCommit = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  } = stageSharedInodeWrite({ temp });

  checkSharedInodeWrite({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  });
};

const stageHardLinkMutation = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "content-race");

  const files = new Map([
    [stagedStatic, { content: "validated-static", inode: 41 }],
    [stagedAnimated, { content: "validated-animated", inode: 42 }],
  ]);

  const removed = [];

  const operations = outputFixture.transactionOperations(
    files,
    {
      linkSync(from, to) {
        files.set(to, files.get(from));

        if (from === stagedAnimated) {
          files.get(destinationStatic).content = "concurrent-public-write";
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
    files,
    removed,
    operations,
  };
};

const checkHardLinkMutation = (fixture) => {
  const {
    replaceOutputsAtomically,
    stagedStatic,
    destinationStatic,
    destinationAnimated,
    files,
    removed,
  } = fixture;

  outputFixture.assertNoClobberRollback(replaceOutputsAtomically, fixture);
  assert.equal(files.get(destinationStatic).content, "concurrent-public-write");
  assert.equal(files.get(stagedStatic).content, "concurrent-public-write");
  assert.equal(files.get(destinationAnimated).content, "validated-animated");
  assert.deepEqual(removed, []);
};

const rejectsValidatedHardLinkBytesChangedDuringInstall = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    removed,
    operations,
  } = stageHardLinkMutation({ temp });

  checkHardLinkMutation({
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
