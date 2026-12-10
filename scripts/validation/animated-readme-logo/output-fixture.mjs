import assert from "node:assert/strict";
import path from "node:path";

const fileSnapshot = (value) => {
  if (value !== null && Object.hasOwn(new Object(value), "content")) {
    return value;
  }

  return { content: value, inode: value };
};

const mappedRegularFileStats = (files, file) => {
  if (!files.has(file)) {
    const error = new Error("missing fake file");
    error.code = "ENOENT";
    throw error;
  }

  const snapshot = fileSnapshot(files.get(file));

  return {
    dev: 1,
    ino: snapshot.inode,
    size: Buffer.byteLength(snapshot.content),
    isFile: () => true,
    isSymbolicLink: () => false,
  };
};

const mappedRegularFileBytes = (files, file) => {
  mappedRegularFileStats(files, file);

  return Buffer.from(fileSnapshot(files.get(file)).content);
};

const outputPaths = (temp, label) => {
  const output = path.join(temp, `${label}-output`);

  return {
    stagedStatic: path.join(temp, `${label}-static`, "new.png"),
    stagedAnimated: path.join(temp, `${label}-animated`, "new.gif"),
    destinationStatic: path.join(output, "logo.png"),
    destinationAnimated: path.join(output, "logo.gif"),
  };
};

const existingOutputs = ({
  stagedStatic,
  stagedAnimated,
  destinationStatic,
  destinationAnimated,
}) =>
  new Map([
    [stagedStatic, "new-static"],
    [stagedAnimated, "new-animated"],
    [destinationStatic, "old-static"],
    [destinationAnimated, "old-animated"],
  ]);

const linkFile = (files, from, to) => {
  assert.equal(files.has(from), true);
  assert.equal(files.has(to), false);
  files.set(to, files.get(from));
};

const transactionOperations = (files, overrides = {}, removed = []) => ({
  existsSync: (file) => files.has(file),
  lstatSync: (file) => mappedRegularFileStats(files, file),
  readFileSync: (file) => mappedRegularFileBytes(files, file),
  renameSync(from, to) {
    assert.equal(files.has(from), true);
    files.set(to, files.get(from));
    files.delete(from);
  },
  linkSync(from, to) {
    linkFile(files, from, to);
  },
  rmSync(file) {
    removed.push(file);
    files.delete(file);
  },
  ...overrides,
});

const assertIncompleteRollback = (replaceOutputs, targets, options) => {
  assert.throws(() => replaceOutputs(targets, options), {
    code: "OUTPUT_ROLLBACK_INCOMPLETE",
    preserveStageDirectories: true,
  });
};

const outputFixture = {
  anchoredOutput(staged, stagedMutationPath, destination, destinationMutationPath) {
    return { staged, stagedMutationPath, destination, destinationMutationPath };
  },
  assertIncompleteRollback,
  assertNoClobberRollback(replaceOutputs, fixture) {
    const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated, operations } =
      fixture;

    assertIncompleteRollback(
      replaceOutputs,
      outputFixture.outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated),
      { operations, replace: false },
    );
  },
  existingOutputs,
  linkFile,
  mappedRegularFileBytes,
  outputPaths,
  outputs(stagedStatic, destinationStatic, stagedAnimated, destinationAnimated) {
    return [
      { staged: stagedStatic, destination: destinationStatic },
      { staged: stagedAnimated, destination: destinationAnimated },
    ];
  },
  transactionOperations,
};

export default outputFixture;
