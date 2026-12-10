import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  tmpRoot,
  gitOutput,
  writeFixtureFile,
  assertNoCleanCopyArtifacts,
} from "./smoke-install-fixture-cases.mjs";
import {
  checkParentSymlink,
  checkLeafSymlink,
  checkDanglingSymlink,
  checkInvalidUtf8,
} from "./smoke-install-path-cases.mjs";
import { spawnSync, spawn } from "node:child_process";
import { copyGitCandidateRepository } from "./smoke-install-contract.mjs";
import { terminateFixtureWriter } from "./smoke-install-fixture-cleanup.mjs";
import { checkExactPublicSkillList } from "./smoke-install-list-cases.mjs";

const pathFixture = { tmpRoot, gitOutput, writeFixtureFile, assertNoCleanCopyArtifacts };

checkParentSymlink(pathFixture);

checkLeafSymlink(pathFixture);

checkDanglingSymlink(pathFixture);

const invalidUtf8FixtureStatus = checkInvalidUtf8(pathFixture);

const fifoCapabilityProbe = path.join(tmpRoot, "fifo-capability-probe");

const hasRequiredOpenFlags =
  Number.isInteger(fs.constants.O_NOFOLLOW) && Number.isInteger(fs.constants.O_NONBLOCK);

let hasMkfifoCapability = false;

if (process.platform !== "win32" && hasRequiredOpenFlags) {
  const probe = spawnSync("mkfifo", [fifoCapabilityProbe], { encoding: "utf-8" });
  hasMkfifoCapability =
    probe.status === 0 &&
    fs.existsSync(fifoCapabilityProbe) &&
    fs.lstatSync(fifoCapabilityProbe).isFIFO();

  if (fs.existsSync(fifoCapabilityProbe)) {
    fs.rmSync(fifoCapabilityProbe);
  }
}

let fifoFixtureStatus = " POSIX FIFO race fixture skipped: required capability unavailable.";

if (process.platform !== "win32" && hasRequiredOpenFlags && hasMkfifoCapability) {
  const fifoRaceRepositoryRoot = path.join(tmpRoot, "fifo-race-source");
  const fifoRaceDestinationRoot = path.join(tmpRoot, "fifo-race-copy");
  const fifoRaceOutsideFile = path.join(tmpRoot, "fifo-race-outside.txt");
  fs.mkdirSync(fifoRaceRepositoryRoot, { recursive: true });
  gitOutput(["init", "--quiet"], fifoRaceRepositoryRoot);
  writeFixtureFile(fifoRaceRepositoryRoot, "a-safe.txt", "safe candidate before FIFO race\n");
  writeFixtureFile(fifoRaceRepositoryRoot, "tracked-fifo.txt", "original regular candidate\n");
  gitOutput(["add", "a-safe.txt", "tracked-fifo.txt"], fifoRaceRepositoryRoot);
  fs.writeFileSync(fifoRaceOutsideFile, "external FIFO bytes must not be copied\n");

  const fifoTarget = path.join(fifoRaceRepositoryRoot, "tracked-fifo.txt");

  const writer = spawn(
    process.execPath,
    [
      "-e",
      'setTimeout(() => { const fs = require("node:fs"); const payload = fs.readFileSync(process.argv[1]); const fd = fs.openSync(process.argv[2], "w"); fs.writeFileSync(fd, payload); fs.closeSync(fd); }, 2000);',
      fifoRaceOutsideFile,
      fifoTarget,
    ],
    { stdio: "ignore" },
  );

  let fifoHookFired = false;
  let fifoOpenFlagsObserved = 0;
  const fifoStartedAt = Date.now();

  try {
    assert.throws(
      () =>
        copyGitCandidateRepository(fifoRaceRepositoryRoot, fifoRaceDestinationRoot, {
          testOnlyBeforeCandidateOpen({ candidatePath, source }) {
            if (fifoHookFired || candidatePath !== "tracked-fifo.txt") {
              return;
            }

            fifoHookFired = true;
            fs.renameSync(source, `${source}.original`);
            const created = spawnSync("mkfifo", [source], { encoding: "utf-8" });
            assert.equal(
              created.status,
              0,
              `mkfifo failed: ${created.stderr || created.error?.message || "unknown error"}`,
            );
            assert.equal(fs.lstatSync(source).isFIFO(), true);
          },
          testOnlyOnSnapshotEvent({ candidatePath, openFlags, stage }) {
            if (stage !== "before-open" || candidatePath !== "tracked-fifo.txt") {
              return;
            }

            fifoOpenFlagsObserved += 1;
            assert.equal(
              openFlags,
              fs.constants.O_RDONLY + fs.constants.O_NOFOLLOW + fs.constants.O_NONBLOCK,
            );
          },
        }),
      /changed while opening for snapshot: tracked-fifo\.txt/u,
    );
  } finally {
    terminateFixtureWriter(writer);
  }

  const fifoElapsedMs = Date.now() - fifoStartedAt;
  assert.equal(fifoHookFired, true);
  assert.equal(fifoOpenFlagsObserved, 1);
  assert.ok(fifoElapsedMs < 1000, `FIFO candidate open did not fail promptly (${fifoElapsedMs}ms)`);
  assert.equal(fs.existsSync(fifoRaceDestinationRoot), false);
  assert.equal(
    fs.readFileSync(fifoRaceOutsideFile, "utf-8"),
    "external FIFO bytes must not be copied\n",
  );
  assert.deepEqual(
    fs
      .readdirSync(tmpRoot)
      .filter((name) => name.startsWith(`.${path.basename(fifoRaceDestinationRoot)}-`)),
    [],
  );
  fifoFixtureStatus = " POSIX FIFO race fixture executed.";
}

checkExactPublicSkillList();

console.log(
  `Smoke-install clean-copy, fingerprint, and exact-list contract tests passed.${fifoFixtureStatus}${invalidUtf8FixtureStatus}`,
);
