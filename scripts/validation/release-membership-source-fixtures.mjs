import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { planReleaseReconciliation } from "../lib/github-release-reconciliation.mjs";
import {
  requiresReleaseSubjectAttestation,
  verifyPublishAttestations,
} from "../lib/release-subject-attestation.mjs";

const withoutMetadata = (command, args) => {
  assert.equal(command, "gh");

  return args[2] === "release-subject.json"
    ? { status: 1, stderr: "No attestations found" }
    : { status: 0 };
};

const assertMetadataRepair = (options, requiresMetadataProof) => {
  const expectedRelease = { title: options.tag, bodySha256: "d".repeat(64), prerelease: false };
  const requiredAssetNames = Object.keys(options.subjectPaths);
  const attestationStatus = verifyPublishAttestations(options, withoutMetadata);

  for (const metadataStatus of ["exact", "missing"]) {
    const release = {
      id: 1,
      tagName: options.tag,
      ...expectedRelease,
      draft: false,
      immutable: false,
      stateChangedAt: "2026-12-09T12:00:00Z",
      unexpectedAssetNames: [],
      metadataAssetAddedAfterPublication: true,
      zipAssetsCreatedBeforePublication: true,
      assets: Object.fromEntries(
        requiredAssetNames.map((name) => [
          name,
          { status: name === "release-subject.json" ? metadataStatus : "exact" },
        ]),
      ),
    };

    const plan = planReleaseReconciliation({
      tag: options.tag,
      releaseSha: options.releaseSha,
      expectedRelease,
      tagCommit: options.releaseSha,
      tagAnnotated: true,
      release,
      requiredAssetNames,
      latestRelease: { id: release.id, tagName: release.tagName },
      attestationStatus,
    });

    const status = metadataStatus === "missing" ? "planned" : "satisfied";
    assert.equal(plan.status, requiresMetadataProof ? "blocked" : status);
    assert.equal(plan.requiresAttestation, false, "published releases cannot gain fresh proof");
    assert.deepEqual(
      plan.operations,
      !requiresMetadataProof && metadataStatus === "missing"
        ? [{ type: "upload_asset", name: "release-subject.json" }]
        : [],
    );
  }
};

const assertPublicationProof = (sourceDirectory, historical, current) => {
  const options = {
    repository: "example/project",
    tag: "v0.32.0",
    sourceDirectory,
    subjectPaths: {
      "openai-tools.zip": "openai-tools.zip",
      "openai-skills-only.zip": "openai-skills-only.zip",
      "portable.zip": "portable.zip",
      "release-subject.json": "release-subject.json",
    },
  };

  assert.equal(
    verifyPublishAttestations({ ...options, releaseSha: historical }, withoutMetadata),
    "valid",
  );
  assert.equal(
    verifyPublishAttestations(
      { ...options, tag: "v0.31.0", releaseSha: "c".repeat(40) },
      withoutMetadata,
    ),
    "valid",
    "historical two-ZIP contracts do not gain metadata or local-history requirements",
  );
  assert.equal(
    verifyPublishAttestations({ ...options, releaseSha: current }, withoutMetadata),
    "missing",
  );
  assert.equal(
    verifyPublishAttestations({ ...options, releaseSha: current }, () => ({ status: 0 })),
    "valid",
  );
  assert.equal(
    verifyPublishAttestations({ ...options, releaseSha: current }, () => ({
      status: 1,
      stderr: "Connection timed out",
    })),
    "error",
  );
  assertMetadataRepair({ ...options, releaseSha: historical }, false);
  assertMetadataRepair({ ...options, releaseSha: current }, true);
};

export const assertSourceCapability = (directory) => {
  const git = (args) =>
    execFileSync("git", args, { cwd: directory, encoding: "utf-8", stdio: "pipe" }).trim();

  git(["init", "--initial-branch=main"]);
  git(["config", "user.name", "Release Fixture"]);
  git(["config", "user.email", "fixture@example.invalid"]);
  fs.writeFileSync(path.join(directory, "README.md"), "historical source\n");
  git(["add", "README.md"]);
  git(["commit", "-m", "historical source"]);
  const historical = git(["rev-parse", "HEAD"]);
  const marker = "scripts/release/optional-plugin-subjects.mjs";
  fs.mkdirSync(path.dirname(path.join(directory, marker)), { recursive: true });
  fs.writeFileSync(path.join(directory, marker), "// optional pipeline\n");
  git(["add", marker]);
  git(["commit", "-m", "optional pipeline"]);
  assert.equal(requiresReleaseSubjectAttestation(historical, directory), false);
  assert.equal(requiresReleaseSubjectAttestation(git(["rev-parse", "HEAD"]), directory), true);
  assert.throws(() => requiresReleaseSubjectAttestation("0".repeat(40), directory));
  assertPublicationProof(directory, historical, git(["rev-parse", "HEAD"]));
};
