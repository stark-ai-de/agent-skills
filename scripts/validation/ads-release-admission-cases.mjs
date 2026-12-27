import assert from "node:assert/strict";
import { publishedAdsUpdateEligible } from "../lib/optional-release-admission.mjs";

const source = {
  name: "stark-ai-ads",
  version: "0.1.4",
  chatgptPlugin: "https://chatgpt.com/plugins/plugin_asdk_app_6b1b3686df2c819187ee2e36b79d1050",
};

const observation = {
  distributionId: source.name,
  kind: "directory",
  host: "chatgpt",
  outcome: "available",
  observedAt: "2026-12-26",
  observedVersion: "0.1.3",
  evidenceRef: source.chatgptPlugin,
};

assert.equal(publishedAdsUpdateEligible(source, [observation]), true);

for (const records of [
  [],
  [{ ...observation, outcome: "unavailable" }],
  [{ ...observation, kind: "service" }],
  [{ ...observation, observedVersion: undefined }],
  [{ ...observation, evidenceRef: "https://example.com" }],
  [observation, { ...observation, outcome: "unavailable" }],
  [observation, { ...observation, observedAt: "2026-12-27", outcome: "unavailable" }],
]) {
  assert.equal(publishedAdsUpdateEligible(source, records), false);
}

for (const version of ["0.1.3", "0.1.2"]) {
  assert.equal(publishedAdsUpdateEligible({ ...source, version }, [observation]), false);
}

assert.equal(
  publishedAdsUpdateEligible({ ...source, name: "stark-ai-focus" }, [observation]),
  false,
);
