import assert from "node:assert/strict";

import { zipPayload } from "../lib/published-package-versions.mjs";
import { checkReleaseVersion } from "../lib/release-version-policy.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const archive = ({ mode = 0o644, manifest = "old provenance" } = {}) =>
  encodeZipStoreV1([
    { path: "scripts/run.sh", data: Buffer.from("#!/bin/sh\necho hello\n"), mode },
    { path: "SOURCE-MANIFEST.json", data: Buffer.from(manifest) },
  ]);

export const assertPublishedPackageVersions = () => {
  const previous = { version: "1.0.0", payload: zipPayload(archive()) };

  const candidate = {
    name: "plugin.zip",
    version: "1.0.0",
    payload: zipPayload(archive({ mode: 0o755 })),
  };

  assert.throws(
    () => checkReleaseVersion(candidate, previous),
    /requires a new plugin or package version/u,
    "an executable-mode change must require a package version bump",
  );
  assert.equal(checkReleaseVersion({ ...candidate, version: "1.0.1" }, previous), true);
  assert.equal(
    checkReleaseVersion(
      { ...candidate, payload: zipPayload(archive({ manifest: "new provenance" })) },
      previous,
    ),
    false,
    "provenance-only changes remain reusable at the same package version",
  );
  assert.throws(() => zipPayload(archive().subarray(0, -1)), /ZIP end record/u);
  console.log("Published package version and executable-mode fixtures passed.");
};
