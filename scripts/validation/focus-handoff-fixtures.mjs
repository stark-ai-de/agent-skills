import assert from "node:assert/strict";
import {
  applyOpenAiReleasePlan,
  buildOpenAiReleasePlan,
} from "../release/reconcile-openai-plugin-issue.mjs";

const repository = "example/plugins";
const tag = "v1.0.0";
const name = "stark-ai-focus";
const version = "0.1.5";
const sha256 = "b".repeat(64);
const assetName = "focus-plugin.zip";
const assetUrl = `https://github.com/${repository}/releases/download/${tag}/${assetName}`;

const context = {
  repository,
  tag,
  releaseSha: "a".repeat(40),
  profileId: "focus",
  listing: {
    plugin: { name, version, displayName: "stark AI Focus" },
    publisher: { legalName: "Example Publisher" },
  },
  release: {
    assets: [{ name: assetName, browser_download_url: assetUrl, digest: `sha256:${sha256}` }],
  },
  subject: {
    schemaVersion: 3,
    optionalPlugins: { focus: { pluginId: name, version } },
    subjects: { focus: { name: assetName, sha256 } },
  },
  issues: [],
};

const plan = buildOpenAiReleasePlan(context);

assert.equal(plan.title, "Release OpenAI Plugin: stark AI Focus");

assert.equal(plan.marker, `<!-- openai-plugin-release:${name}@${version} -->`);

assert.equal(plan.pluginVersion, version);

assert.equal(plan.assetUrl, assetUrl);

assert.ok(plan.body.includes(sha256));

assert.ok(plan.body.includes(assetUrl));

assert.ok(plan.body.includes(`[${assetName}](${assetUrl})`));

assert.ok(
  plan.body.includes(
    `https://github.com/${repository}/blob/${context.releaseSha}/docs/listing/openai/stark-ai-focus.md#first-public-release`,
  ),
);

for (const evidence of [
  "qualified HTTPS endpoint",
  "deployment URL and ID",
  "service version and source revision",
  "formatter version",
  "Reader resource URI and digests",
  "tool-schema",
  "protocol/SDK versions",
  "dated Chat and Work observations",
  "exact ZIP and SHA-256 above",
  "upload, approval and publication separately",
]) {
  assert.ok(plan.body.includes(evidence), `Focus handoff must request ${evidence}`);
}

const adsName = "stark-ai-ads";
const adsAsset = "ads-plugin.zip";
const adsUrl = `https://github.com/${repository}/releases/download/${tag}/${adsAsset}`;

const adsPlan = buildOpenAiReleasePlan({
  ...context,
  profileId: "ads",
  listing: {
    ...context.listing,
    plugin: { name: adsName, version, displayName: "Ads API by stark AI" },
  },
  release: {
    assets: [{ name: adsAsset, browser_download_url: adsUrl, digest: `sha256:${sha256}` }],
  },
  subject: {
    schemaVersion: 3,
    optionalPlugins: { ads: { pluginId: adsName, version } },
    subjects: { ads: { name: adsAsset, sha256 } },
  },
});

assert.ok(adsPlan.body.includes(`[${adsAsset}](${adsUrl})`));

assert.doesNotMatch(adsPlan.body, /Reader resource|stark-ai-focus\.md/u);

assert.throws(
  () => buildOpenAiReleasePlan({ ...context, subject: { schemaVersion: 2, subjects: {} } }),
  /focus was not selected/u,
);

assert.throws(
  () => buildOpenAiReleasePlan({ ...context, release: { assets: [] } }),
  /exactly one focus-plugin.zip/u,
);

assert.throws(
  () =>
    buildOpenAiReleasePlan({
      ...context,
      release: { assets: [{ name: assetName, browser_download_url: assetUrl, digest: "wrong" }] },
    }),
  /digest does not match/u,
);

const issues = [];

const github = (args) => {
  if (args.includes("POST")) {
    const body = args.find((item) => item.startsWith("body=")).slice(5);
    const issue = { number: 1, body, state: "open", user: { type: "Bot" } };

    issues.push(issue);

    return issue;
  }

  return [args.some((item) => item.includes("/actions/")) ? { workflow_runs: [] } : issues];
};

assert.equal(applyOpenAiReleasePlan(context, { jsonRequest: github }).status, "created");

assert.equal(
  applyOpenAiReleasePlan(context, { jsonRequest: github }).reason,
  "issue_already_exists",
);

assert.equal(issues.length, 1);
