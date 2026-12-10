import fs from "node:fs";
import path from "node:path";

import { runBackup, runBackupAtCheckpoint } from "./backup-fixture-process.mjs";
import { makeFifo, makeFixture, writeFixture } from "./fixture-inputs.mjs";
import { filesBelow } from "./fixture-tree.mjs";

const validateStaticFifo = ({ temp, curator, script, scriptRelative }, fail) => {
  const staticFifoFixture = makeFixture(temp, curator, "static-fifo-source");
  const staticFifoSource = makeFifo(path.join(staticFifoFixture.repo, "selected-static-fifo.md"));

  const staticFifoResult = runBackup(
    script,
    curator.backupArgs(staticFifoFixture, ["--include", staticFifoSource]),
    {},
    { timeoutMs: 2000 },
  );

  if (
    !Number.isInteger(staticFifoResult.status) ||
    staticFifoResult.signal !== null ||
    staticFifoResult.status === 0 ||
    filesBelow(staticFifoFixture.backupRoot).length !== 0
  ) {
    fail(`${scriptRelative}: static FIFO source must fail promptly before backup mutation`);
  }
};

const validateFifoReplacement = async ({ temp, curator, script, scriptRelative }, fail) => {
  const fifoSwapFixture = makeFixture(temp, curator, "regular-to-fifo-source");

  const fifoSwapSource = writeFixture(
    path.join(fifoSwapFixture.repo, "selected.md"),
    `trusted-before-fifo-swap-${curator.runtime}\n`,
  );

  const fifoSwapResult = await runBackupAtCheckpoint(
    script,
    curator.backupArgs(fifoSwapFixture, ["--include", fifoSwapSource]),
    "after-source-plan",
    {
      mutate: () => {
        fs.renameSync(fifoSwapSource, `${fifoSwapSource}.original`);
        makeFifo(fifoSwapSource);
      },
      timeoutMs: 2000,
    },
  );

  if (
    !fifoSwapResult.checkpointReached ||
    fifoSwapResult.mutationError ||
    fifoSwapResult.status === 0 ||
    !fifoSwapResult.stderr.includes("source") ||
    filesBelow(fifoSwapFixture.backupRoot).length !== 0
  ) {
    fail(`${scriptRelative}: regular-to-FIFO source swap must fail promptly before mutation`);
  }
};

export const validateFifoBackups = async (fixture, fail) => {
  validateStaticFifo(fixture, fail);
  await validateFifoReplacement(fixture, fail);
};
