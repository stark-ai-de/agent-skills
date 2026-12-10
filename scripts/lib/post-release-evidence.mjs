export const POST_RELEASE_EVIDENCE_WORKFLOW = "post-release-evidence.yml";

export const postReleaseEvidenceTitle = function postReleaseEvidenceTitle(tag) {
  if (!/^v\d+\.\d+\.\d+$/u.test(tag ?? "")) {
    throw new Error(`Invalid release tag: ${tag}`);
  }

  return `Post-release Evidence · ${tag}`;
};

const timestamp = function timestamp(value) {
  const parsed = Date.parse(value ?? "");

  return Number.isNaN(parsed) ? null : parsed;
};

export const releaseStateChangedAt = function releaseStateChangedAt(release, requiredAssetNames) {
  if (!release || !Array.isArray(requiredAssetNames)) {
    return null;
  }

  const required = new Set(requiredAssetNames);

  const releaseTimestamps = [release.created_at, release.published_at, release.updated_at]
    .values()
    .map(timestamp)
    .filter((value) => value !== null)
    .toArray();

  if (releaseTimestamps.length === 0) {
    return null;
  }

  const values = [...releaseTimestamps];
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const requiredAssets = assets.filter((asset) => required.has(asset?.name));

  for (const asset of requiredAssets) {
    const assetTimestamps = [asset.created_at, asset.updated_at]
      .values()
      .map(timestamp)
      .filter((value) => value !== null)
      .toArray();

    if (assetTimestamps.length === 0) {
      return null;
    }

    values.push(...assetTimestamps);
  }

  return new Date(Math.max(...values)).toISOString();
};

const isEvidenceDispatch = (run, requireSuccess) =>
  run?.event === "workflow_dispatch" &&
  run.headBranch === "main" &&
  (!requireSuccess || (run.status === "completed" && run.conclusion === "success"));

export const selectPostReleaseEvidenceRun = function selectPostReleaseEvidenceRun(
  runs,
  tag,
  { requireSuccess = false } = {},
) {
  if (!Array.isArray(runs)) {
    return null;
  }

  const title = postReleaseEvidenceTitle(tag);

  return (
    runs
      .filter(
        (run) =>
          run?.displayTitle === title &&
          isEvidenceDispatch(run, requireSuccess) &&
          timestamp(run.createdAt) !== null,
      )
      .toSorted((left, right) => timestamp(right.createdAt) - timestamp(left.createdAt))[0] ?? null
  );
};

export const evidenceRunCoversRelease = function evidenceRunCoversRelease(
  run,
  releaseUpdatedAt,
  { requireSuccess = false } = {},
) {
  const runCreatedAt = timestamp(run?.createdAt);
  const updatedAt = timestamp(releaseUpdatedAt);

  return (
    runCreatedAt !== null &&
    updatedAt !== null &&
    runCreatedAt > updatedAt &&
    isEvidenceDispatch(run, requireSuccess)
  );
};
