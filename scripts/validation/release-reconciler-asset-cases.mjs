import assert from "node:assert/strict";
import { resolveTagCommit } from "../lib/github-release-reconciliation.mjs";
import { classifyReleaseAsset } from "../lib/release-asset-observation.mjs";

const releaseSha = "a".repeat(40);
const expectedAsset = { bytes: 128, sha256: "b".repeat(64) };

const uploadedAsset = {
  id: 1,
  state: "uploaded",
  size: 128,
  digest: `sha256:${expectedAsset.sha256}`,
};

assert.deepEqual(classifyReleaseAsset({ asset: uploadedAsset, expected: expectedAsset }), {
  status: "exact",
});

assert.equal(
  classifyReleaseAsset({
    asset: { ...uploadedAsset, size: 127 },
    expected: expectedAsset,
  }).reason,
  "asset_size_mismatch",
);

assert.equal(
  classifyReleaseAsset({
    asset: { ...uploadedAsset, digest: `sha256:${"c".repeat(64)}` },
    expected: expectedAsset,
  }).reason,
  "asset_digest_mismatch",
);

const noApiDigest = { ...uploadedAsset, digest: null };

assert.equal(
  classifyReleaseAsset({ asset: noApiDigest, expected: expectedAsset }).status,
  "download_required",
);

assert.equal(
  classifyReleaseAsset({
    asset: noApiDigest,
    expected: expectedAsset,
    downloaded: { bytes: 128, sha256: expectedAsset.sha256 },
  }).status,
  "exact",
);

assert.equal(
  classifyReleaseAsset({
    asset: noApiDigest,
    expected: expectedAsset,
    downloaded: { bytes: 128, sha256: "d".repeat(64) },
  }).reason,
  "downloaded_asset_mismatch",
);

assert.equal(
  resolveTagCommit({ type: "commit", sha: releaseSha }, () => null),
  releaseSha,
);

assert.equal(
  resolveTagCommit({ type: "tag", sha: "c".repeat(40) }, (tagObjectSha) => {
    assert.equal(tagObjectSha, "c".repeat(40));

    return { type: "commit", sha: releaseSha };
  }),
  releaseSha,
);
