import * as assetObservation from "../lib/release-asset-observation.mjs";
import { releaseStateChangedAt } from "../lib/post-release-evidence.mjs";
import { RELEASE_SUBJECT_FILE } from "../lib/release-subject.mjs";
import { releaseBodySha256 } from "./github-release-local-subjects.mjs";

const asText = (value) => (Object(value) !== value && String(value) === value ? value : null);
const asBoolean = (value) => ([true, false].includes(value) ? value : null);

const bodyDigest = (body) => {
  const text = body === null ? "" : asText(body);

  return text === null ? null : releaseBodySha256(text);
};

export const normalizeObservedRelease = (remote, inspectedAssets, requiredAssetNames) => ({
  id: remote.id,
  tagName: remote.tag_name,
  title: asText(remote.name),
  bodySha256: bodyDigest(remote.body),
  prerelease: asBoolean(remote.prerelease),
  draft: asBoolean(remote.draft),
  immutable: asBoolean(remote.immutable),
  stateChangedAt: releaseStateChangedAt(
    { ...remote, assets: inspectedAssets.records },
    requiredAssetNames,
  ),
  assets: inspectedAssets.required,
  unexpectedAssetNames: inspectedAssets.unexpectedAssetNames,
  metadataAssetAddedAfterPublication: assetObservation.releaseAssetCreatedAfterPublication(
    inspectedAssets.records.find((asset) => asset?.name === RELEASE_SUBJECT_FILE),
    remote.published_at,
  ),
  zipAssetsCreatedBeforePublication: requiredAssetNames
    .filter((name) => name.endsWith(".zip"))
    .every((name) =>
      assetObservation.releaseAssetCreatedBeforePublication(
        inspectedAssets.records.find((asset) => asset?.name === name),
        remote.published_at,
      ),
    ),
});
