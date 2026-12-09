import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import {
  tmpRoot,
  writeFixtureFile,
  assertNoCleanCopyArtifacts,
} from "./smoke-install-fixture-cases.mjs";
import { copyGitCandidateRepository } from "./smoke-install-contract.mjs";
import { publicationRepositoryRoot } from "./smoke-install-publication-cases.mjs";

const originalRenameSync = fs.renameSync;

const prePublicationFailureDestinationRoot = path.join(tmpRoot, "pre-publication-failure-copy");
const prePublicationUnrelatedRoot = path.join(tmpRoot, "pre-publication-unrelated");
const prePublicationPrimaryFailure = new Error("synthetic pre-publication primary failure");
const prePublicationCleanupFailure = new Error("synthetic pre-publication cleanup failure");
const originalRmSync = fs.rmSync;
let prePublicationCleanupHookCount = 0;
let prePublicationFailureHookCount = 0;
let observedPrePublicationFailure;

writeFixtureFile(prePublicationUnrelatedRoot, "custody.txt", "unrelated custody survives\n");

try {
  try {
    copyGitCandidateRepository(publicationRepositoryRoot, prePublicationFailureDestinationRoot, {
      testOnlyOnSnapshotEvent({ stage, stagingRoot }) {
        if (stage !== "before-destination-publication" || prePublicationFailureHookCount > 0) {
          return;
        }

        prePublicationFailureHookCount += 1;
        assert.equal(fs.existsSync(prePublicationFailureDestinationRoot), false);
        assert.equal(
          fs.readFileSync(path.join(stagingRoot, "candidate.txt"), "utf-8"),
          "candidate publication bytes\n",
        );
        fs.rmSync = (target, options) => {
          const result = originalRmSync(target, options);

          if (target === stagingRoot && prePublicationCleanupHookCount === 0) {
            prePublicationCleanupHookCount += 1;
            throw prePublicationCleanupFailure;
          }

          return result;
        };

        throw prePublicationPrimaryFailure;
      },
    });
  } catch (error) {
    observedPrePublicationFailure = error;
  }
} finally {
  fs.rmSync = originalRmSync;
}

assert.equal(observedPrePublicationFailure, prePublicationPrimaryFailure);

assert.equal(prePublicationFailureHookCount, 1);

assert.equal(prePublicationCleanupHookCount, 1);

assertNoCleanCopyArtifacts(tmpRoot, prePublicationFailureDestinationRoot);

assert.equal(
  fs.readFileSync(path.join(prePublicationUnrelatedRoot, "custody.txt"), "utf-8"),
  "unrelated custody survives\n",
);

const publicationFailureDestinationRoot = path.join(tmpRoot, "publication-failure-copy");
const publicationPrimaryFailure = new Error("synthetic post-publication failure");
let hiddenPublicationCleanupCount = 0;
let observedPublicationFailure;
let publicationFailureStagingRoot;
let publicationFailureHookCount = 0;
let unpublicationRenameCount = 0;

try {
  fs.renameSync = (source, destination) => {
    if (source === publicationFailureDestinationRoot) {
      unpublicationRenameCount += 1;
      assert.equal(destination, publicationFailureStagingRoot);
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
      const result = originalRenameSync(source, destination);
      assert.equal(fs.existsSync(source), false);
      assert.equal(
        fs.readFileSync(path.join(destination, "candidate.txt"), "utf-8"),
        "candidate publication bytes\n",
      );
      assert.equal(
        fs.readFileSync(path.join(destination, "nested", "second.txt"), "utf-8"),
        "second publication bytes\n",
      );

      return result;
    }

    return originalRenameSync(source, destination);
  };

  fs.rmSync = (target, options) => {
    if (target === publicationFailureStagingRoot) {
      hiddenPublicationCleanupCount += 1;
      assert.equal(fs.existsSync(publicationFailureDestinationRoot), false);
      assert.equal(
        fs.readFileSync(path.join(target, "candidate.txt"), "utf-8"),
        "candidate publication bytes\n",
      );
      assert.equal(
        fs.readFileSync(path.join(target, "nested", "second.txt"), "utf-8"),
        "second publication bytes\n",
      );
    }

    return originalRmSync(target, options);
  };

  try {
    copyGitCandidateRepository(publicationRepositoryRoot, publicationFailureDestinationRoot, {
      testOnlyOnSnapshotEvent({ source, stage, stagingRoot }) {
        if (stage !== "after-destination-publication" || publicationFailureHookCount > 0) {
          return;
        }

        publicationFailureHookCount += 1;
        publicationFailureStagingRoot = stagingRoot;
        assert.equal(source, publicationFailureDestinationRoot);
        assert.equal(fs.existsSync(stagingRoot), false);
        assert.equal(
          fs.readFileSync(path.join(source, "candidate.txt"), "utf-8"),
          "candidate publication bytes\n",
        );
        assert.equal(
          fs.readFileSync(path.join(source, "nested", "second.txt"), "utf-8"),
          "second publication bytes\n",
        );
        throw publicationPrimaryFailure;
      },
    });
  } catch (error) {
    observedPublicationFailure = error;
  }
} finally {
  fs.renameSync = originalRenameSync;
  fs.rmSync = originalRmSync;
}

assert.equal(observedPublicationFailure, publicationPrimaryFailure);

assert.equal(publicationFailureHookCount, 1);

assert.equal(unpublicationRenameCount, 1);

assert.equal(hiddenPublicationCleanupCount, 1);

assertNoCleanCopyArtifacts(tmpRoot, publicationFailureDestinationRoot);
