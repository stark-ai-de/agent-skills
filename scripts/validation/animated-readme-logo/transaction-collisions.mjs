import assert from "node:assert/strict";
import path from "node:path";

const stageCommitCollision = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "no-clobber-static", "new.png");
  const stagedAnimated = path.join(temp, "no-clobber-animated", "new.gif");
  const destinationStatic = path.join(temp, "no-clobber-output", "logo.png");
  const destinationAnimated = path.join(temp, "no-clobber-output", "logo.gif");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 1 }],
    [stagedAnimated, { content: "new-animated", inode: 2 }],
  ]);

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    linkSync(from, to) {
      if (to === destinationAnimated) {
        files.set(to, { content: "concurrent-animated", inode: 3 });
        throw Object.assign(new Error("injected collision"), { code: "EEXIST" });
      }

      assert.equal(files.has(to), false);
      files.set(to, files.get(from));
    },
    rmSync(file) {
      files.delete(file);
    },
    renameSync(from, to) {
      assert.equal(files.has(from), true);
      files.set(to, files.get(from));
      files.delete(from);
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

const checkCommitCollision = ({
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
  assert.equal(files.get(destinationStatic).content, "new-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
  assert.equal(files.get(stagedStatic).content, "new-static");
  assert.equal(files.get(stagedAnimated).content, "new-animated");
};

const preservesAPartialCommitTimeCollisionForRecovery = ({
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
  } = stageCommitCollision({ mappedRegularFileStats, mappedRegularFileBytes, temp });

  checkCommitCollision({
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

const stageRollbackCollision = ({ mappedRegularFileStats, mappedRegularFileBytes, temp }) => {
  const stagedStatic = path.join(temp, "rollback-race-static", "new.png");
  const stagedAnimated = path.join(temp, "rollback-race-animated", "new.gif");
  const destinationStatic = path.join(temp, "rollback-race-output", "logo.png");
  const destinationAnimated = path.join(temp, "rollback-race-output", "logo.gif");

  const files = new Map([
    [stagedStatic, { content: "new-static", inode: 11 }],
    [stagedAnimated, { content: "new-animated", inode: 12 }],
  ]);

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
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
    renameSync(from, to) {
      assert.equal(files.has(from), true);
      files.set(to, files.get(from));
      files.delete(from);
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
        [
          { staged: stagedStatic, destination: destinationStatic },
          { staged: stagedAnimated, destination: destinationAnimated },
        ],
        { operations, replace: false },
      ),
    (failure) => failure.code === "OUTPUT_ROLLBACK_INCOMPLETE",
  );
  assert.equal(files.get(destinationStatic).content, "concurrent-static");
  assert.equal(files.get(destinationAnimated).content, "concurrent-animated");
  assert.equal(files.get(stagedStatic).content, "new-static");
};

const neverDeletesAReplacementThatRacesWithRollback = ({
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
    files,
    operations,
  } = stageRollbackCollision({ mappedRegularFileStats, mappedRegularFileBytes, temp });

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
