const publicationOrder = (asset, publishedAt) => {
  const assetCreatedAt = Date.parse(asset?.created_at ?? "");
  const releasePublishedAt = Date.parse(publishedAt ?? "");

  return assetCreatedAt - releasePublishedAt;
};

export const releaseAssetCreatedAfterPublication = (asset, publishedAt) =>
  publicationOrder(asset, publishedAt) > 0;

export const releaseAssetCreatedBeforePublication = (asset, publishedAt) =>
  publicationOrder(asset, publishedAt) < 0;

const matchesDownloadedAsset = (downloaded, expected) =>
  downloaded.bytes === expected.bytes && downloaded.sha256 === expected.sha256;

const downloadedAssetStatus = (downloaded, expected) => {
  if (!downloaded) {
    return { status: "download_required" };
  }

  return matchesDownloadedAsset(downloaded, expected)
    ? { status: "exact" }
    : { status: "conflict", reason: "downloaded_asset_mismatch" };
};

export const classifyReleaseAsset = ({ asset, expected, downloaded = null }) => {
  if (!asset) {
    return { status: "missing" };
  }

  if (asset.state !== "uploaded") {
    return { status: "conflict", reason: "asset_not_uploaded" };
  }

  if (asset.size !== expected.bytes) {
    return { status: "conflict", reason: "asset_size_mismatch" };
  }

  const digest = /^sha256:(?<hash>[0-9a-f]{64})$/u.exec(asset.digest ?? "");

  if (digest) {
    return digest.groups.hash === expected.sha256
      ? { status: "exact" }
      : { status: "conflict", reason: "asset_digest_mismatch" };
  }

  return downloadedAssetStatus(downloaded, expected);
};

export const releaseSubjectAsset = function releaseSubjectAsset(repository, asset, commandResult) {
  const result = commandResult("gh", [
    "api",
    "-H",
    "Accept: application/octet-stream",
    `repos/${repository}/releases/assets/${asset.id}`,
  ]);

  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error("release-subject.json is not valid JSON");
  }
};
