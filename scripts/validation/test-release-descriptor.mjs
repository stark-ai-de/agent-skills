import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { unzipSync } from "fflate";

import { encodeZipStoreV1, inspectZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { assertNoPathCollisions, assertSafeArchivePath } from "../lib/archive-paths.mjs";
import { hashBytes } from "../lib/canonical-json.mjs";
import { validateContractSnapshots } from "../lib/contract-snapshots.mjs";
import {
  SOURCE_TREE_HASH_RECIPE,
  sourceTreeEntries,
  sourceTreeSha256,
} from "../lib/release-input-digest.mjs";
import { loadReleaseDescriptorFile, pluginIdentity } from "../lib/release-descriptor.mjs";
import { pluginArtifactPaths } from "../lib/release-plugin-artifacts.mjs";
import { PLUGIN_SOURCE_PATH, PLUGIN_SOURCE_SCHEMA_PATH } from "../lib/release-descriptor-paths.mjs";
import { validateToolchainPins } from "../lib/release-toolchain-pins.mjs";
import { engineRangeAdmits } from "../lib/release-package-metadata.mjs";
import { POST_RELEASE_RECEIPT_SCHEMA_PATH } from "../release/post-release-contract.mjs";

const toolchainFixtureErrors = function toolchainFixtureErrors({ nodeRange, bunRange }) {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "release-toolchain-"));

  try {
    fs.mkdirSync(path.join(fixture, "plugins"), { recursive: true, mode: 0o755 });
    fs.copyFileSync(
      path.join(repositoryRoot, PLUGIN_SOURCE_PATH),
      path.join(fixture, PLUGIN_SOURCE_PATH),
    );
    fs.copyFileSync(
      path.join(repositoryRoot, PLUGIN_SOURCE_SCHEMA_PATH),
      path.join(fixture, PLUGIN_SOURCE_SCHEMA_PATH),
    );
    fs.writeFileSync(
      path.join(fixture, "package.json"),
      `${JSON.stringify(
        {
          packageManager: `pnpm@${pluginSource.build.pnpmVersion}`,
          engines: { node: nodeRange, bun: bunRange },
        },
        null,
        2,
      )}\n`,
    );
    fs.writeFileSync(path.join(fixture, ".node-version"), `${pluginSource.build.nodeVersion}\n`);
    fs.writeFileSync(path.join(fixture, ".bun-version"), `${pluginSource.build.bunVersion}\n`);

    return validateToolchainPins(fixture);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
};

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const { release, errors } = loadReleaseDescriptorFile(repositoryRoot);

assert.equal(errors.length, 0, errors.join("\n"));

const pluginSource = JSON.parse(
  fs.readFileSync(path.join(repositoryRoot, PLUGIN_SOURCE_PATH), "utf-8"),
);

assert.equal(engineRangeAdmits("1.4.0", "1.4.0"), true);

assert.equal(engineRangeAdmits(">=1.4.0", "1.4.0"), true);

assert.equal(engineRangeAdmits("^1.3.0 || >=1.4.0", "1.4.0"), true);

assert.equal(engineRangeAdmits("<1.4.0", "1.4.0"), false);

assert.equal(engineRangeAdmits("not a semver range", "1.4.0"), false);

assert.deepEqual(
  toolchainFixtureErrors({
    nodeRange: pluginSource.build.nodeVersion,
    bunRange: `^1.3.0 || >=${pluginSource.build.bunVersion}`,
  }),
  [],
);

assert.deepEqual(
  toolchainFixtureErrors({
    nodeRange: ">=24.0.0 <25",
    bunRange: `>=${pluginSource.build.bunVersion}`,
  }),
  [],
);

assert.match(
  toolchainFixtureErrors({
    nodeRange: `>=${pluginSource.build.nodeVersion}`,
    bunRange: "<1.4.0",
  }).join("\n"),
  /engines\.bun must admit 1\.4\.0/u,
);

assert.match(
  toolchainFixtureErrors({
    nodeRange: "not a semver range",
    bunRange: `>=${pluginSource.build.bunVersion}`,
  }).join("\n"),
  /engines\.node must admit 24\.18\.0/u,
);

assert.equal(release.pluginId, pluginSource.pluginId);

assert.equal(release.version, pluginSource.version);

assert.equal(release.build.archiveProfile, pluginSource.build.archiveProfile);

assert.equal(release.build.bunVersion, pluginSource.build.bunVersion);

assert.equal(release.displayName, pluginSource.displayName);

assert.equal(pluginIdentity(repositoryRoot).displayName, pluginSource.displayName);

assert.equal(pluginIdentity(repositoryRoot).bunVersion, pluginSource.build.bunVersion);

const derivedPaths = pluginArtifactPaths(repositoryRoot);

assert.equal(derivedPaths.portableTarget, pluginSource.outputs.portableProjection);

assert.equal(derivedPaths.listing, `docs/listing/openai/${pluginSource.listingId}.json`);

assert.equal(
  derivedPaths.postReleaseReceiptSchema,
  `skill-evals/${pluginSource.pluginId}/evidence/post-release-receipt.schema.json`,
);

assert.equal(derivedPaths.postReleaseReceiptSchema, POST_RELEASE_RECEIPT_SCHEMA_PATH);

assert.equal(
  fs.existsSync(path.join(repositoryRoot, derivedPaths.listing)),
  true,
  `${derivedPaths.listing} must exist`,
);

const gitAttributes = fs.readFileSync(path.join(repositoryRoot, ".gitattributes"), "utf-8");

assert.match(gitAttributes, /^\* text=auto eol=lf$/mu);

assert.match(gitAttributes, /^\*\.png binary$/mu);

const validateWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/validate.yml"),
  "utf-8",
);

const archiveIdentityJob = validateWorkflow
  .split("archive-identity:")[1]
  ?.split("archive-identity-compare:")[0];

assert.ok(archiveIdentityJob, "Validate workflow must define archive-identity");

const autocrlfIndex = archiveIdentityJob.indexOf("core.autocrlf false");
const eolIndex = archiveIdentityJob.indexOf("core.eol lf");
const checkoutIndex = archiveIdentityJob.indexOf("actions/checkout@");

assert.ok(
  autocrlfIndex !== -1 &&
    eolIndex !== -1 &&
    checkoutIndex !== -1 &&
    autocrlfIndex < checkoutIndex &&
    eolIndex < checkoutIndex,
  "archive-identity must pin Git to LF before checkout",
);

assert.equal(validateToolchainPins(repositoryRoot).length, 0);

assert.equal(validateContractSnapshots(repositoryRoot).length, 0);

assert.throws(() => assertSafeArchivePath("CON"), /Windows/u);

assert.throws(() => assertSafeArchivePath("foo/bar."), /trailing/u);

assert.throws(() => assertSafeArchivePath("a/../b"), /traversal/u);

assert.throws(() => assertSafeArchivePath("cafe\u0301.txt"), /NFC/u);

assert.throws(() => assertSafeArchivePath("foo\u0001bar"), /control character/u);

assert.throws(() => assertNoPathCollisions(["ReadMe.txt", "readme.txt"]), /case-fold/u);

assert.throws(
  () => encodeZipStoreV1([{ path: "AUX.txt", data: Buffer.from("x\n"), mode: 0o644 }]),
  /Windows/u,
);

const first = encodeZipStoreV1([
  { path: "readme.txt", data: Buffer.from("hello\n"), mode: 0o644 },
  { path: "bin/run.sh", data: Buffer.from("#!/bin/sh\n"), mode: 0o755 },
]);

const second = encodeZipStoreV1([
  { path: "bin/run.sh", data: Buffer.from("#!/bin/sh\n"), mode: 0o755 },
  { path: "readme.txt", data: Buffer.from("hello\n"), mode: 0o644 },
]);

assert.equal(Buffer.compare(first, second), 0, "zip-store-v1 output must ignore input order");

const inventory = inspectZipStoreV1(first);

assert.equal(inventory.length, 2);

assert.equal(inventory[0].path, "bin/run.sh");

assert.equal(inventory[0].method, 0);

const extracted = unzipSync(first);

assert.equal(Buffer.from(extracted["readme.txt"]).toString("utf-8"), "hello\n");

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "release-descriptor-"));

try {
  fs.mkdirSync(path.join(fixture, "plugins"), { recursive: true, mode: 0o755 });
  const descriptorPath = path.join(fixture, PLUGIN_SOURCE_PATH);
  fs.copyFileSync(path.join(repositoryRoot, PLUGIN_SOURCE_PATH), descriptorPath);
  fs.copyFileSync(
    path.join(repositoryRoot, PLUGIN_SOURCE_SCHEMA_PATH),
    path.join(fixture, PLUGIN_SOURCE_SCHEMA_PATH),
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  const activeProfile = descriptor.openai?.profiles?.[descriptor.openai.activeProfile];

  if (activeProfile?.version) {
    activeProfile.version = "9.9.9";
  } else {
    descriptor.version = "9.9.9";
  }

  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const drifted = loadReleaseDescriptorFile(fixture);
  assert.ok(
    drifted.errors.some((error) => /openaiArchive/u.test(error)),
    drifted.errors.join("\n"),
  );
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}

const digestEntries = sourceTreeEntries(repositoryRoot);

assert.ok(digestEntries.length > 0, "release-input tree must enumerate tracked files");

assert.ok(
  digestEntries.some((entry) => entry.path === "package.json"),
  "package.json must be included in release-input hashing",
);

assert.match(SOURCE_TREE_HASH_RECIPE, /package\.json/u);

for (const theme of ["light", "dark"]) {
  const image = `docs/listing/openai/assets/chatgpt-composer-icon-${theme}.png`;
  assert.ok(
    digestEntries.some((entry) => entry.path === image),
    `${theme} Composer image must participate in release-input hashing`,
  );
}

assert.ok(
  digestEntries.every((entry) => entry.mode === "0644" || entry.mode === "0755"),
  "release-input modes must be Git-normalized 0644 or 0755",
);

const independentDigest = hashBytes(
  Buffer.concat(
    digestEntries.flatMap((entry) => [
      Buffer.from(entry.path, "utf-8"),
      Buffer.from([0]),
      Buffer.from(entry.mode, "utf-8"),
      Buffer.from([0]),
      Buffer.from(entry.sha256, "utf-8"),
      Buffer.from([0]),
    ]),
  ),
);

assert.equal(
  sourceTreeSha256(repositoryRoot),
  independentDigest,
  "sourceTreeSha256 must match the published NUL-framed recipe",
);

console.log("Release descriptor, snapshots, and zip-store-v1 fixtures passed.");
