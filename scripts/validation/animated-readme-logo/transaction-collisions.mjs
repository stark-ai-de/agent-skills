import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";

const stageCommitCollision = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "no-clobber");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 1 }],
    [stagedAnimated, { content: "new-animated", inode: 2 }],
  ]);

  const operations = outputFixture.transactionOperations(files, {
    linkSync(from, to) {
      if (to === destinationAnimated) {
        files.set(to, { content: "concurrent-animated", inode: 3 });
        throw Object.assign(new Error("injected collision"), { code: "EEXIST" });
      }

      assert.equal(files.has(to), false);
      files.set(to, files.get(from));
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

const checkCommitCollision = (fixture) => {
  const {
    replaceOutputsAtomically,
    stagedStatic,
    destinationStatic,
    destinationAnimated,
    files,
    stagedAnimated,
  } = fixture;

  outputFixture.assertNoClobberRollback(replaceOutputsAtomically, fixture);
  assert.equal(files.get(destinationStatic).content, "new-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
  assert.equal(files.get(stagedStatic).content, "new-static");
  assert.equal(files.get(stagedAnimated).content, "new-animated");
};

const preservesAPartialCommitTimeCollisionForRecovery = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  } = stageCommitCollision({ temp });

  checkCommitCollision({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  });
};

const stageRollbackCollision = ({ temp }) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, "rollback-race");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 11 }],
    [stagedAnimated, { content: "new-animated", inode: 12 }],
  ]);

  const operations = outputFixture.transactionOperations(files, {
    linkSync(from, to) {
      if (from === stagedAnimated) {
        files.set(destinationStatic, { content: "concurrent-static", inode: 13 });
        files.set(destinationAnimated, { content: "concurrent-animated", inode: 14 });
        throw Object.assign(new Error("injected collision after replacement"), {
          code: "EEXIST",
        });
      }

      if (files.has(to)) {
        throw Object.assign(new Error("destination exists"), { code: "EEXIST" });
      }

      files.set(to, files.get(from));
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

const checkRollbackCollision = ({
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
        outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
        { operations, replace: false },
      ),
    (failure) => failure.code === "OUTPUT_ROLLBACK_INCOMPLETE",
  );
  assert.equal(files.get(destinationStatic).content, "concurrent-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
  assert.equal(files.get(stagedStatic).content, "new-static");
};

const neverDeletesAReplacementThatRacesWithRollback = ({ replaceOutputsAtomically, temp }) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  } = stageRollbackCollision({ temp });

  checkRollbackCollision({
    replaceOutputsAtomically,
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    files,
    operations,
  });
};

export const checkCollisions = (context) => {
  context.check("README logo exporter preserves a partial commit-time collision for recovery", () =>
    preservesAPartialCommitTimeCollisionForRecovery(context),
  );
  context.check("README logo exporter never deletes a replacement that races with rollback", () =>
    neverDeletesAReplacementThatRacesWithRollback(context),
  );
};
