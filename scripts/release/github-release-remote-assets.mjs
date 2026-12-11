import { classifyReleaseAsset } from "../lib/release-asset-observation.mjs";
import { digestBuffer } from "./github-release-local-subjects.mjs";

const downloadAsset = (repository, assetId, commandResult) => {
  const result = commandResult(
    "gh",
    [
      "api",
      "-H",
      "Accept: application/octet-stream",
      `repos/${repository}/releases/assets/${assetId}`,
    ],
    { binary: true },
  );

  return result.stdout;
};

const classifyRequired = ({ assets, name, expected, repository }, commandResult) => {
  const matches = assets.filter((asset) => asset?.name === name);

  if (matches.length > 1) {
    return { status: "conflict", reason: "duplicate_asset_name" };
  }

  const [asset] = matches;

  if (matches.length === 0) {
    return { status: "missing" };
  }

  const classified = classifyReleaseAsset({ asset, expected });

  if (classified.status !== "download_required") {
    return classified;
  }

  const downloaded = downloadAsset(repository, asset.id, commandResult);

  return classifyReleaseAsset({
    asset,
    expected,
    downloaded: { bytes: downloaded.length, sha256: digestBuffer(downloaded) },
  });
};

export const inspectAssets = (
  { repository, releaseId, expectedSubjects, requiredAssetNames },
  { ghJson, commandResult },
) => {
  const pages = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/releases/${releaseId}/assets?per_page=100`,
  ]);

  const assets = pages.flatMap((page) => (Array.isArray(page) ? page : []));
  const required = {};

  for (const name of requiredAssetNames) {
    required[name] = classifyRequired(
      { assets, name, expected: expectedSubjects[name], repository },
      commandResult,
    );
  }

  const assetNames = new Set(requiredAssetNames);

  const unexpected = assets.flatMap((asset) => {
    const name = asset?.name;

    return Object(name) !== name && String(name) === name && !assetNames.has(name) ? [name] : [];
  });

  return { required, records: assets, unexpectedAssetNames: [...new Set(unexpected)].toSorted() };
};
