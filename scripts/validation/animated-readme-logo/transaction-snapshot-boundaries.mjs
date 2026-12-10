import assert from "node:assert/strict";
import { existsSync, linkSync, lstatSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";

import { nativeRegularFileSnapshot } from "../../../skills/engineering-workflows/animated-readme-logo/scripts/lib/output-snapshot.mjs";

const commitWithOperations = ({ temp, replaceOutputsAtomically }, label, customOperations) => {
  const staged = path.join(temp, `${label}-staged.gif`);
  const destination = path.join(temp, `${label}-public.gif`);
  const expected = Buffer.from("GIF");

  writeFileSync(staged, expected);

  const operations = {
    existsSync,
    linkSync,
    lstatSync,
    readFileSync,
    rmSync,
    ...customOperations,
  };

  const result = replaceOutputsAtomically([{ staged, destination }], {
    operations,
    replace: false,
  });

  assert.deepEqual(result, { preserveStageDirectories: false, retainedRecovery: false });
  assert.equal(existsSync(staged), false);
  assert.deepEqual(readFileSync(destination), expected);
};

export const checkSnapshotBoundaries = (context) => {
  context.check("transaction accepts injected BigInt file statistics", () => {
    commitWithOperations(context, "bigint-statistics", {
      lstatSync: (file) => lstatSync(file, { bigint: true }),
    });
  });

  context.check("transaction honors a callable snapshot hook from another realm", () => {
    const snapshotRegularFileSync = runInNewContext("(file) => snapshot(file)", {
      snapshot: nativeRegularFileSnapshot,
    });

    commitWithOperations(context, "cross-realm-snapshot", {
      snapshotRegularFileSync,
      lstatSync() {
        assert.fail("fallback inspection must not replace the supplied callable snapshot hook");
      },
    });
  });

  context.check("transaction honors a directory snapshot hook from another realm", () => {
    const calls = [];

    const snapshotDirectoryChainSync = runInNewContext(
      "(directory) => { calls.push(directory); return []; }",
      { calls },
    );

    commitWithOperations(context, "cross-realm-directory", { snapshotDirectoryChainSync });

    assert.ok(calls.length > 0, "supplied directory custody hook must be called");
  });
};
