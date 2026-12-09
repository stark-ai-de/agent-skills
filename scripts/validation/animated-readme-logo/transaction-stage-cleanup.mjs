import assert from "node:assert/strict";
import path from "node:path";

const cleanupNeverTraversesASwappedStageEntry = ({ removeAnchoredStageDirectory, temp }) => {
  const stage = {
    anchorPath: path.join(temp, "anchor", "cleanup-stage"),
    entryPath: path.join(temp, "anchor", "cleanup-parent", "stage-entry"),
  };

  const stagedFile = path.join(stage.anchorPath, "logo.png");
  const foreignFile = path.join(temp, "foreign", "cleanup-logo.png");

  const files = new Map([
    [stagedFile, "validated-static"],
    [foreignFile, "foreign-output"],
  ]);

  let swapped = false;
  const removed = [];
  assert.throws(
    () =>
      removeAnchoredStageDirectory(stage, ["logo.png"], {
        operations: {
          rmSync(file) {
            assert.equal(file, stagedFile);
            files.delete(file);
            removed.push(file);
            swapped = true;
          },
          rmdirSync(file) {
            assert.equal(file, stage.entryPath);
            assert.equal(swapped, true);
            throw Object.assign(new Error("stage entry is now a symlink"), { code: "ENOTDIR" });
          },
        },
      }),
    (failure) => failure.code === "ENOTDIR",
  );
  assert.equal(files.get(foreignFile), "foreign-output");
  assert.deepEqual(removed, [stagedFile]);
};

export const checkStageCleanup = (context) => {
  context.check("README logo exporter cleanup never traverses a swapped stage entry", () =>
    cleanupNeverTraversesASwappedStageEntry(context),
  );
};
