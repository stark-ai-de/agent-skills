import fs from "node:fs";
import path from "node:path";
import { runBackupAtCheckpoint } from "./backup-fixture-process.mjs";
import { filesBelow, sha256, snapshotTree, treeContainsHash } from "./fixture-tree.mjs";
import { makeFixture, writeFixture } from "./fixture-inputs.mjs";

const checkSourceLeaf = async ({ temp, curator, script, scriptRelative, fail }) => {
  const sourceLeafRaceFixture = makeFixture(temp, curator, "source-leaf-race");

  const sourceLeafRace = writeFixture(
    path.join(sourceLeafRaceFixture.repo, "selected.md"),
    `trusted-source-${curator.runtime}\n`,
  );

  const sourceLeafAttacker = writeFixture(
    path.join(temp, "source-leaf-race", "attacker.md"),
    `attacker-source-${curator.runtime}\n`,
  );

  const sourceLeafRaceResult = await runBackupAtCheckpoint(
    script,
    curator.backupArgs(sourceLeafRaceFixture, ["--include", sourceLeafRace]),
    "after-source-plan",
    {
      mutate: () => {
        fs.renameSync(sourceLeafRace, `${sourceLeafRace}.original`);
        fs.symlinkSync(sourceLeafAttacker, sourceLeafRace);
      },
    },
  );

  if (
    !sourceLeafRaceResult.checkpointReached ||
    sourceLeafRaceResult.mutationError ||
    sourceLeafRaceResult.status === 0 ||
    !sourceLeafRaceResult.stderr.includes("source")
  ) {
    fail(`${scriptRelative}: source leaf replacement after descriptor snapshot must fail closed`);
  }

  if (filesBelow(sourceLeafRaceFixture.backupRoot).length !== 0) {
    fail(`${scriptRelative}: source leaf race must not write backup payload or manifest bytes`);
  }
};

const checkSourceParent = async ({ temp, curator, script, scriptRelative, fail }) => {
  const sourceParentRaceFixture = makeFixture(temp, curator, "source-parent-race");
  const sourceParent = path.join(sourceParentRaceFixture.repo, "selected-parent");

  const sourceParentRace = writeFixture(
    path.join(sourceParent, "selected.md"),
    `trusted-parent-source-${curator.runtime}\n`,
  );

  const displacedSourceParent = `${sourceParent}.original`;
  const attackerSourceParent = path.join(temp, "source-parent-race-attacker", curator.runtime);
  writeFixture(
    path.join(attackerSourceParent, "selected.md"),
    `attacker-parent-source-${curator.runtime}\n`,
  );

  const sourceParentRaceResult = await runBackupAtCheckpoint(
    script,
    curator.backupArgs(sourceParentRaceFixture, ["--include", sourceParentRace]),
    "after-source-plan",
    {
      mutate: () => {
        fs.renameSync(sourceParent, displacedSourceParent);
        fs.symlinkSync(attackerSourceParent, sourceParent, "dir");
      },
    },
  );

  if (
    !sourceParentRaceResult.checkpointReached ||
    sourceParentRaceResult.mutationError ||
    sourceParentRaceResult.status === 0 ||
    !sourceParentRaceResult.stderr.includes("source")
  ) {
    fail(`${scriptRelative}: source parent replacement after snapshot must fail closed`);
  }

  if (filesBelow(sourceParentRaceFixture.backupRoot).length !== 0) {
    fail(`${scriptRelative}: source parent race must not write backup payload or manifest bytes`);
  }
};

const checkStorageRoot = async ({ temp, curator, script, scriptRelative, fail }) => {
  const storageRootRaceFixture = makeFixture(temp, curator, "storage-root-race");

  const storageRootRaceSource = writeFixture(
    path.join(storageRootRaceFixture.repo, "selected.md"),
    `storage-root-source-${curator.runtime}\n`,
  );

  const displacedStorageRoot = `${storageRootRaceFixture.backupRoot}.original`;
  const attackerStorageRoot = path.join(temp, "storage-root-race-attacker", curator.runtime);
  fs.mkdirSync(attackerStorageRoot, { recursive: true });
  const attackerRootBefore = snapshotTree(attackerStorageRoot);

  const storageRootRaceResult = await runBackupAtCheckpoint(
    script,
    curator.backupArgs(storageRootRaceFixture, ["--include", storageRootRaceSource]),
    "before-backup-mkdtemp",
    {
      mutate: () => {
        fs.renameSync(storageRootRaceFixture.backupRoot, displacedStorageRoot);
        fs.symlinkSync(attackerStorageRoot, storageRootRaceFixture.backupRoot, "dir");
      },
    },
  );

  if (
    !storageRootRaceResult.checkpointReached ||
    storageRootRaceResult.mutationError ||
    storageRootRaceResult.status === 0 ||
    !storageRootRaceResult.stderr.includes("backup root")
  ) {
    fail(`${scriptRelative}: backup-root replacement before mkdtemp must fail closed`);
  }

  if (JSON.stringify(snapshotTree(attackerStorageRoot)) !== JSON.stringify(attackerRootBefore)) {
    fail(`${scriptRelative}: backup-root race redirected bytes into the attacker root`);
  }

  if (snapshotTree(displacedStorageRoot).length !== 0) {
    fail(
      `${scriptRelative}: backup-root rejection must not create even an empty temporary directory`,
    );
  }
};

const createStorageParentFixture = (temp, curator) => {
  const fixture = makeFixture(temp, curator, "storage-parent-race");
  fixture.backupRoot = path.join(
    temp,
    "storage-parent-race-custody",
    curator.runtime,
    "safe-backups",
  );

  return fixture;
};

const checkStorageParent = async ({ temp, curator, script, scriptRelative, fail }) => {
  const storageParentRaceFixture = createStorageParentFixture(temp, curator);

  const storageParentRaceSource = writeFixture(
    path.join(storageParentRaceFixture.repo, "selected.md"),
    `storage-parent-source-${curator.runtime}\n`,
  );

  const storageParentRaceHash = sha256(storageParentRaceSource);
  const displacedStorageParent = `${path.dirname(storageParentRaceFixture.backupRoot)}.original`;
  const attackerStorageParent = path.join(temp, "storage-parent-race-attacker", curator.runtime);
  fs.mkdirSync(path.join(attackerStorageParent, "safe-backups"), { recursive: true });
  const attackerParentBefore = snapshotTree(attackerStorageParent);

  const storageParentRaceResult = await runBackupAtCheckpoint(
    script,
    curator.backupArgs(storageParentRaceFixture, ["--include", storageParentRaceSource]),
    "before-destination-write",
    {
      mutate: () => {
        fs.renameSync(path.dirname(storageParentRaceFixture.backupRoot), displacedStorageParent);
        fs.symlinkSync(
          attackerStorageParent,
          path.dirname(storageParentRaceFixture.backupRoot),
          "dir",
        );
      },
    },
  );

  if (
    !storageParentRaceResult.checkpointReached ||
    storageParentRaceResult.mutationError ||
    storageParentRaceResult.status === 0 ||
    !storageParentRaceResult.stderr.includes("backup root")
  ) {
    fail(`${scriptRelative}: backup-root parent replacement before write must fail closed`);
  }

  if (
    JSON.stringify(snapshotTree(attackerStorageParent)) !== JSON.stringify(attackerParentBefore)
  ) {
    fail(`${scriptRelative}: backup-root parent race redirected sensitive bytes`);
  }

  if (
    filesBelow(displacedStorageParent).some(
      (file) => path.basename(file) === "backup-manifest.json",
    ) ||
    treeContainsHash(displacedStorageParent, storageParentRaceHash)
  ) {
    fail(`${scriptRelative}: raced backup must scrub payload and withhold success manifest`);
  }
};

export const checkBackupPathRaces = async (context) => {
  await checkSourceLeaf(context);
  await checkSourceParent(context);
  await checkStorageRoot(context);
  await checkStorageParent(context);
};
