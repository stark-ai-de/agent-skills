import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { tmpRoot, runGit, writeFixtureFile } from "./smoke-install-fixture-cases.mjs";
import { copyGitCandidateRepository } from "./smoke-install-contract.mjs";

export const publicationRepositoryRoot = path.join(tmpRoot, "publication-source");

fs.mkdirSync(publicationRepositoryRoot, { recursive: true });

runGit(["init", "--quiet"], publicationRepositoryRoot);

writeFixtureFile(publicationRepositoryRoot, "candidate.txt", "candidate publication bytes\n");

writeFixtureFile(publicationRepositoryRoot, "nested/second.txt", "second publication bytes\n");

runGit(["add", "candidate.txt", "nested/second.txt"], publicationRepositoryRoot);

const atomicDestinationRoot = path.join(tmpRoot, "atomic-copy");
const publicationStages = [];
let atomicStagingRoot;
let publicationRenameCount = 0;
const originalRenameSync = fs.renameSync;

try {
  fs.renameSync = (source, destination) => {
    if (destination === atomicDestinationRoot) {
      publicationRenameCount += 1;
      assert.equal(source, atomicStagingRoot);
      assert.equal(path.dirname(source), path.dirname(destination));
      assert.equal(fs.existsSync(destination), false);
      assert.equal(
        fs.readFileSync(path.join(source, "candidate.txt"), "utf-8"),
        "candidate publication bytes\n",
      );
      assert.equal(
        fs.readFileSync(path.join(source, "nested", "second.txt"), "utf-8"),
        "second publication bytes\n",
      );
    }

    return originalRenameSync(source, destination);
  };

  copyGitCandidateRepository(publicationRepositoryRoot, atomicDestinationRoot, {
    testOnlyOnSnapshotEvent({ source, stage, stagingRoot }) {
      if (stage === "before-destination-publication") {
        publicationStages.push(stage);
        atomicStagingRoot = stagingRoot;
        assert.equal(source, atomicDestinationRoot);
        assert.equal(fs.existsSync(atomicDestinationRoot), false);
        assert.equal(
          fs.readFileSync(path.join(stagingRoot, "candidate.txt"), "utf-8"),
          "candidate publication bytes\n",
        );
        assert.equal(
          fs.readFileSync(path.join(stagingRoot, "nested", "second.txt"), "utf-8"),
          "second publication bytes\n",
        );
      }

      if (stage === "after-destination-publication") {
        publicationStages.push(stage);
        assert.equal(source, atomicDestinationRoot);
        assert.equal(fs.existsSync(stagingRoot), false);
        assert.equal(
          fs.readFileSync(path.join(source, "candidate.txt"), "utf-8"),
          "candidate publication bytes\n",
        );
        assert.equal(
          fs.readFileSync(path.join(source, "nested", "second.txt"), "utf-8"),
          "second publication bytes\n",
        );
      }
    },
  });
} finally {
  fs.renameSync = originalRenameSync;
}

assert.equal(publicationRenameCount, 1);

assert.deepEqual(publicationStages, [
  "before-destination-publication",
  "after-destination-publication",
]);

assert.deepEqual(
  fs
    .readdirSync(tmpRoot)
    .filter((name) => name.startsWith(`.${path.basename(atomicDestinationRoot)}-`)),
  [],
);

const nonPrivateParentRoot = path.join(tmpRoot, "non-private-parent");
const nonPrivateDestinationRoot = path.join(nonPrivateParentRoot, "copy");

fs.mkdirSync(nonPrivateParentRoot, { mode: 0o755 });

fs.chmodSync(nonPrivateParentRoot, 0o755);

assert.throws(
  () => copyGitCandidateRepository(publicationRepositoryRoot, nonPrivateDestinationRoot),
  /Clean-copy destination parent must have mode 0700/u,
);

assert.equal(fs.existsSync(nonPrivateDestinationRoot), false);

assert.deepEqual(
  fs.readdirSync(nonPrivateParentRoot).filter((name) => name.startsWith(".copy-")),
  [],
);

const swappedParentRoot = path.join(tmpRoot, "swapped-private-parent");
const parkedSwappedParentRoot = path.join(tmpRoot, "swapped-private-parent-parked");
const swappedParentDestinationRoot = path.join(swappedParentRoot, "copy");

fs.mkdirSync(swappedParentRoot, { mode: 0o700 });

fs.chmodSync(swappedParentRoot, 0o700);

let swappedParentHookCount = 0;
let publicationParentWasSwapped = false;

try {
  assert.throws(
    () =>
      copyGitCandidateRepository(publicationRepositoryRoot, swappedParentDestinationRoot, {
        testOnlyOnSnapshotEvent({ stage }) {
          if (stage !== "before-destination-publication" || swappedParentHookCount > 0) {
            return;
          }

          swappedParentHookCount += 1;
          fs.renameSync(swappedParentRoot, parkedSwappedParentRoot);
          fs.symlinkSync(
            parkedSwappedParentRoot,
            swappedParentRoot,
            process.platform === "win32" ? "junction" : "dir",
          );
          publicationParentWasSwapped = true;
        },
      }),
    /Clean-copy destination parent changed/u,
  );
} finally {
  if (publicationParentWasSwapped) {
    fs.unlinkSync(swappedParentRoot);
    fs.renameSync(parkedSwappedParentRoot, swappedParentRoot);
  }
}

assert.equal(swappedParentHookCount, 1);

assert.equal(fs.existsSync(swappedParentDestinationRoot), false);

for (const entry of fs.readdirSync(swappedParentRoot).filter((name) => name.startsWith(".copy-"))) {
  fs.rmSync(path.join(swappedParentRoot, entry), { force: true, recursive: true });
}

const competitorDestinationRoot = path.join(tmpRoot, "competitor-copy");
const competitorBytes = Buffer.from("competitor survives\n", "utf-8");
let competitorHookCount = 0;
let competitorFileIdentity;

assert.throws(
  () =>
    copyGitCandidateRepository(publicationRepositoryRoot, competitorDestinationRoot, {
      testOnlyOnSnapshotEvent({ stage, stagingRoot }) {
        if (stage !== "before-destination-publication" || competitorHookCount > 0) {
          return;
        }

        competitorHookCount += 1;
        assert.equal(fs.existsSync(competitorDestinationRoot), false);
        assert.equal(
          fs.readFileSync(path.join(stagingRoot, "candidate.txt"), "utf-8"),
          "candidate publication bytes\n",
        );
        assert.equal(
          fs.readFileSync(path.join(stagingRoot, "nested", "second.txt"), "utf-8"),
          "second publication bytes\n",
        );
        fs.mkdirSync(competitorDestinationRoot, { mode: 0o700 });
        const competitorFile = path.join(competitorDestinationRoot, "competitor.txt");
        fs.writeFileSync(competitorFile, competitorBytes);
        competitorFileIdentity = fs.lstatSync(competitorFile, { bigint: true });
      },
    }),
  /Clean-copy destination already exists/u,
);

assert.equal(competitorHookCount, 1);

const survivingCompetitorFile = path.join(competitorDestinationRoot, "competitor.txt");

assert.deepEqual(fs.readFileSync(survivingCompetitorFile), competitorBytes);

const survivingCompetitorIdentity = fs.lstatSync(survivingCompetitorFile, { bigint: true });

assert.deepEqual(
  {
    device: survivingCompetitorIdentity.dev,
    inode: survivingCompetitorIdentity.ino,
    mode: survivingCompetitorIdentity.mode,
    size: survivingCompetitorIdentity.size,
  },
  {
    device: competitorFileIdentity.dev,
    inode: competitorFileIdentity.ino,
    mode: competitorFileIdentity.mode,
    size: competitorFileIdentity.size,
  },
);

assert.deepEqual(fs.readdirSync(competitorDestinationRoot), ["competitor.txt"]);

assert.equal(fs.existsSync(path.join(competitorDestinationRoot, "candidate.txt")), false);

assert.equal(fs.existsSync(path.join(competitorDestinationRoot, "nested")), false);

assert.deepEqual(
  fs
    .readdirSync(tmpRoot)
    .filter((name) => name.startsWith(`.${path.basename(competitorDestinationRoot)}-`)),
  [],
);
