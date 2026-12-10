import outputFixture from "./output-fixture.mjs";
import assert from "node:assert/strict";
import path from "node:path";

const prepareSwapPaths = (temp, swappedDirectory) => {
  const { stagedStatic, stagedAnimated, destinationStatic, destinationAnimated } =
    outputFixture.outputPaths(temp, `${swappedDirectory}-swap`);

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

const simulateDirectorySwap = ({ files, stagedStatic, destinationStatic }, swappedDirectory) => {
  let swapped = false;
  const removed = [];

  const operations = outputFixture.transactionOperations(
    files,
    {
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
    },
    removed,
  );

  return { operations, removed };
};

const verifyDirectorySwap = ({ replaceOutputsAtomically }, paths, { operations, removed }) => {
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

  outputFixture.assertIncompleteRollback(
    replaceOutputsAtomically,
    [
      outputFixture.anchoredOutput(
        stagedStatic,
        stagedStaticAnchor,
        destinationStatic,
        destinationStaticAnchor,
      ),
      outputFixture.anchoredOutput(
        stagedAnimated,
        stagedAnimatedAnchor,
        destinationAnimated,
        destinationAnimatedAnchor,
      ),
    ],
    { operations, replace: false },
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
    const swap = simulateDirectorySwap(paths, swappedDirectory);
    verifyDirectorySwap(context, paths, swap);
  }
};

export const checkPathIdentity = (context) => {
  context.check("README logo exporter binds stage and output directory chains during commit", () =>
    bindsStageAndOutputDirectoryChainsDuringCommit(context),
  );
};
