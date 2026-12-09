import path from "node:path";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpRoot } from "./smoke-install-fixture-cases.mjs";
import { copyGitCandidateRepository } from "./smoke-install-contract.mjs";
import { publicationRepositoryRoot } from "./smoke-install-publication-cases.mjs";

const replacedPublicationDestinationRoot = path.join(tmpRoot, "replaced-publication-copy");
const parkedPublicationDestinationRoot = path.join(tmpRoot, "replaced-publication-owned-parked");
const replacementCompetitorBytes = Buffer.from("replacement competitor survives\n", "utf-8");
const replacedPublicationPrimaryFailure = new Error("synthetic replaced-publication failure");
let replacementCompetitorIdentity;
let replacedPublicationHookCount = 0;
let observedReplacedPublicationFailure;

try {
  copyGitCandidateRepository(publicationRepositoryRoot, replacedPublicationDestinationRoot, {
    testOnlyOnSnapshotEvent({ source, stage, stagingRoot }) {
      if (stage !== "after-destination-publication" || replacedPublicationHookCount > 0) {
        return;
      }

      replacedPublicationHookCount += 1;
      assert.equal(source, replacedPublicationDestinationRoot);
      assert.equal(fs.existsSync(stagingRoot), false);
      assert.equal(
        fs.readFileSync(path.join(source, "nested", "second.txt"), "utf-8"),
        "second publication bytes\n",
      );
      fs.renameSync(replacedPublicationDestinationRoot, parkedPublicationDestinationRoot);
      fs.mkdirSync(replacedPublicationDestinationRoot, { mode: 0o700 });
      const competitorFile = path.join(replacedPublicationDestinationRoot, "competitor.txt");
      fs.writeFileSync(competitorFile, replacementCompetitorBytes);
      replacementCompetitorIdentity = fs.lstatSync(competitorFile, { bigint: true });
      throw replacedPublicationPrimaryFailure;
    },
  });
} catch (error) {
  observedReplacedPublicationFailure = error;
}

assert.equal(observedReplacedPublicationFailure, replacedPublicationPrimaryFailure);

assert.equal(replacedPublicationHookCount, 1);

const replacementCompetitorFile = path.join(replacedPublicationDestinationRoot, "competitor.txt");

assert.deepEqual(fs.readFileSync(replacementCompetitorFile), replacementCompetitorBytes);

const survivingReplacementIdentity = fs.lstatSync(replacementCompetitorFile, { bigint: true });

assert.deepEqual(
  {
    device: survivingReplacementIdentity.dev,
    inode: survivingReplacementIdentity.ino,
    mode: survivingReplacementIdentity.mode,
    size: survivingReplacementIdentity.size,
  },
  {
    device: replacementCompetitorIdentity.dev,
    inode: replacementCompetitorIdentity.ino,
    mode: replacementCompetitorIdentity.mode,
    size: replacementCompetitorIdentity.size,
  },
);

assert.deepEqual(fs.readdirSync(replacedPublicationDestinationRoot), ["competitor.txt"]);

assert.equal(
  fs.readFileSync(path.join(parkedPublicationDestinationRoot, "candidate.txt"), "utf-8"),
  "candidate publication bytes\n",
);

assert.equal(
  fs.readFileSync(path.join(parkedPublicationDestinationRoot, "nested", "second.txt"), "utf-8"),
  "second publication bytes\n",
);

assert.deepEqual(
  fs
    .readdirSync(tmpRoot)
    .filter((name) => name.startsWith(`.${path.basename(replacedPublicationDestinationRoot)}-`)),
  [],
);
