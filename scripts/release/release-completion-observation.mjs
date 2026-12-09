import crypto from "node:crypto";

import { resolveTagCommit } from "../lib/github-release-reconciliation.mjs";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";

const flattenPages = function flattenPages(pages) {
  return (Array.isArray(pages) ? pages : []).flatMap((page) => (Array.isArray(page) ? page : []));
};

const workflowRuns = function workflowRuns(pages) {
  return (Array.isArray(pages) ? pages : []).flatMap((page) =>
    Array.isArray(page?.workflow_runs) ? page.workflow_runs : [],
  );
};

const releaseAsset = function releaseAsset(assets, name) {
  const matches = assets.filter((asset) => asset?.name === name);

  return matches.length === 1 ? matches[0] : null;
};

const collectAssets = (expected, transport, release) => {
  const assetPages = Number.isInteger(release?.id)
    ? transport.getJson(`repos/${expected.repository}/releases/${release.id}/assets?per_page=100`, {
        paginate: true,
      })
    : [];

  const assets = flattenPages(assetPages).map((asset) => ({ ...asset }));

  for (const name of releaseAssetNamesForTag(expected.tag).filter((item) =>
    item.endsWith(".zip"),
  )) {
    const asset = releaseAsset(assets, name);

    if (asset && !/^sha256:[a-f0-9]{64}$/u.test(asset.digest ?? "")) {
      const bytes = transport.getBytes(`repos/${expected.repository}/releases/assets/${asset.id}`);
      asset.observed_sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      asset.size = bytes.length;
    }
  }

  return assets;
};

const collectSubject = (expected, transport, assets) => {
  const asset = releaseAsset(assets, "release-subject.json");

  if (!asset) {
    return null;
  }

  const bytes = transport.getBytes(`repos/${expected.repository}/releases/assets/${asset.id}`);

  try {
    return JSON.parse(bytes.toString("utf-8"));
  } catch (error) {
    throw new Error(`release-subject.json is invalid JSON: ${error.message}`, { cause: error });
  }
};

export const collectReleaseCompletionObservation = (expected, transport) => {
  const release = transport.getJson(`repos/${expected.repository}/releases/latest`);
  const assets = collectAssets(expected, transport, release);
  const subject = collectSubject(expected, transport, assets);

  const tagReference = transport.getJson(
    `repos/${expected.repository}/git/ref/tags/${encodeURIComponent(expected.tag)}`,
  );

  const initialTagObject = tagReference?.object;

  const tag = {
    annotated: initialTagObject?.type === "tag",
    commit: resolveTagCommit(
      initialTagObject,
      (tagObjectSha) =>
        transport.getJson(`repos/${expected.repository}/git/tags/${tagObjectSha}`).object,
    ),
  };

  const evidencePages = transport.getJson(
    `repos/${expected.repository}/actions/workflows/post-release-evidence.yml/runs?event=workflow_dispatch&branch=main&per_page=100`,
    { paginate: true },
  );

  const pullRequest = transport.getJson(
    `repos/${expected.repository}/issues/${expected.releasePullRequest}`,
  );

  const issuePages = transport.getJson(
    `repos/${expected.repository}/issues?state=all&per_page=100`,
    { paginate: true },
  );

  return {
    release: { ...release, assets },
    subject,
    tag,
    evidenceRuns: workflowRuns(evidencePages),
    pullRequest,
    issues: flattenPages(issuePages),
  };
};
