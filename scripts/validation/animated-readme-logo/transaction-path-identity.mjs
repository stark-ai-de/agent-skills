import assert from "node:assert/strict";
import path from "node:path";

const prepareSwapPaths = (temp, swappedDirectory) => {
  const stagedStatic = path.join(temp, `${swappedDirectory}-swap-static`, "new.png");
  const stagedAnimated = path.join(temp, `${swappedDirectory}-swap-animated`, "new.gif");
  const destinationStatic = path.join(temp, `${swappedDirectory}-swap-output`, "logo.png");
  const destinationAnimated = path.join(temp, `${swappedDirectory}-swap-output`, "logo.gif");
  const stagedStaticAnchor = path.join(temp, "anchor", `${swappedDirectory}-static.png`);
  const stagedAnimatedAnchor = path.join(temp, "anchor", `${swappedDirectory}-animated.gif`);

  const destinationStaticAnchor = path.join(temp, "anchor", `${swappedDirectory}-destination.png`);

  const destinationAnimatedAnchor = path.join(
    temp,
    "anchor",
    `${swappedDirectory}-destination.gif`,
  );

  const foreignStatic = path.join(temp, "foreign", `${swappedDirectory}-logo.png`);

  const files = new Map([
    [stagedStaticAnchor, { content: "validated-static", inode: 61 }],
    [stagedAnimatedAnchor, { content: "validated-animated", inode: 62 }],
    [foreignStatic, { content: "foreign-output", inode: 63 }],
  ]);

  return {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    stagedStaticAnchor,
    stagedAnimatedAnchor,
    destinationStaticAnchor,
    destinationAnimatedAnchor,
    foreignStatic,
    files,
  };
};

const simulateDirectorySwap = (
  { mappedRegularFileStats, mappedRegularFileBytes },
  { files, stagedStatic, destinationStatic },
  swappedDirectory,
) => {
  let swapped = false;
  const removed = [];

  const operations = {
    existsSync: (file) => files.has(file),
    lstatSync: (file) => mappedRegularFileStats(files, file),
    readFileSync: (file) => mappedRegularFileBytes(files, file),
    snapshotDirectoryChainSync(directory) {
      if (
        swapped &&
        ((swappedDirectory === "stage" && directory === path.dirname(stagedStatic)) ||
          (swappedDirectory === "output" && directory === path.dirname(destinationStatic)))
      ) {
        throw new Error("directory path was rebound through a symlink");
      }

      return [{ path: directory, dev: 1, ino: directory }];
    },
    linkSync(from, to) {
      files.set(to, files.get(from));
      swapped = true;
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

  return { operations, removed };
};

const verifyDirectorySwap = (
  { replaceOutputsAtomically, isIncompleteRollback },
  paths,
  { operations, removed },
) => {
  const {
    stagedStatic,
    stagedAnimated,
    destinationStatic,
    destinationAnimated,
    stagedStaticAnchor,
    stagedAnimatedAnchor,
    destinationStaticAnchor,
    destinationAnimatedAnchor,
    foreignStatic,
    files,
  } = paths;

  assert.throws(
    () =>
      replaceOutputsAtomically(
        [
          {
            staged: stagedStatic,
            stagedMutationPath: stagedStaticAnchor,
            destination: destinationStatic,
            destinationMutationPath: destinationStaticAnchor,
          },
          {
            staged: stagedAnimated,
            stagedMutationPath: stagedAnimatedAnchor,
            destination: destinationAnimated,
            destinationMutationPath: destinationAnimatedAnchor,
          },
        ],
        { operations, replace: false },
      ),
    isIncompleteRollback,
  );
  assert.equal(files.get(destinationStaticAnchor).content, "validated-static");
  assert.equal(files.get(stagedStaticAnchor).content, "validated-static");
  assert.equal(files.has(destinationAnimatedAnchor), false);
  assert.equal(files.get(foreignStatic).content, "foreign-output");
  assert.deepEqual(removed, []);
};

const bindsStageAndOutputDirectoryChainsDuringCommit = (context) => {
  for (const swappedDirectory of ["stage", "output"]) {
    const paths = prepareSwapPaths(context.temp, swappedDirectory);
    const swap = simulateDirectorySwap(context, paths, swappedDirectory);
    verifyDirectorySwap(context, paths, swap);
  }
};

export const checkPathIdentity = (context) => {
  context.check("README logo exporter binds stage and output directory chains during commit", () =>
    bindsStageAndOutputDirectoryChainsDuringCommit(context),
  );
};
