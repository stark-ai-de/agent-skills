import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { openAiManifestFromListing } from "../lib/openai-projection-manifest.mjs";
import { LISTING_PATH } from "../lib/openai-listing.mjs";
import { listingForProfile } from "../lib/openai-profiles.mjs";
import { renderOpenAiSubmissionChecklist } from "../lib/openai-worksheet.mjs";
import { pluginArtifactPaths } from "../lib/release-plugin-artifacts.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const listing = JSON.parse(fs.readFileSync(path.join(repositoryRoot, LISTING_PATH), "utf-8"));

const checklist = renderOpenAiSubmissionChecklist(listing, {
  repository: "example/example",
  tag: "v1.7.1",
  releaseSha: "a".repeat(40),
  releaseUrl: "https://github.com/example/example/releases/tag/v1.7.1",
  openaiAssetUrl: "https://github.com/example/example/releases/download/v1.7.1/openai.zip",
  openaiSha256: "b".repeat(64),
  firstPublicationUrl:
    "https://github.com/example/example/blob/main/docs/listing/openai/first-publication.md#composer-icon-handoff",
});

const paths = pluginArtifactPaths(repositoryRoot);

assert.match(checklist, /\[Composer icon handoff\]/u);

assert.match(checklist, /Verify both Plugin Info logos/u);

assert.match(checklist, /Confirm the successful exact-tag Post-release Evidence run/u);

assert.doesNotMatch(checklist, /organization ID|Verified identity|submission ID/iu);

const runbook = fs.readFileSync(path.join(repositoryRoot, paths.firstPublication), "utf-8");

assert.match(runbook, /^### Composer icon handoff$/mu);

assert.match(runbook, /interface\.composerIcon/u);

for (const theme of ["light", "dark"]) {
  const icon = `assets/chatgpt-composer-icon-${theme}.png`;
  assert.ok(runbook.includes(`(${icon})`), `${theme} Composer upload must be linked`);
  assert.ok(fs.existsSync(path.join(repositoryRoot, path.dirname(paths.firstPublication), icon)));
}

// Review details must survive packaging under the documented extension namespace.
for (const profile of ["new-remote"]) {
  const selected = listingForProfile(repositoryRoot, listing, profile);
  const manifest = openAiManifestFromListing(selected);
  const submission = manifest.extensions["com.openai"];
  assert.deepEqual(submission, listing.mcpSubmission);
  assert.equal(submission.review.test_cases.positive.length, 5);
  assert.equal(submission.review.test_cases.negative.length, 3);

  for (const test of submission.review.test_cases.positive) {
    for (const field of ["description", "prompt", "tools_triggered", "expected_behavior"]) {
      assert.ok(test[field]?.trim(), `${profile} missing ${field}`);
    }
  }

  assert.equal(submission.review.commerce, false);
  assert.ok(submission.publication.translations["de-DE"].subtitle.length <= 30);
  assert.ok(submission.publication.translations["de-DE"].description.length <= 4000);
  assert.ok(!("review" in manifest.interface));
  assert.ok(!("test_credentials" in submission.review));
  assert.ok(!("reviewer_instructions" in submission.review));
  submission.review.test_cases.positive[0].prompt = "changed copy";
  assert.notEqual(listing.mcpSubmission.review.test_cases.positive[0].prompt, "changed copy");
}

for (const profile of ["existing-remote", "desktop-local"]) {
  const manifest = openAiManifestFromListing(listingForProfile(repositoryRoot, listing, profile));
  assert.equal(
    manifest.extensions,
    undefined,
    `${profile} must not inherit Tools submission metadata`,
  );
}

const skillsOnly = openAiManifestFromListing(
  listingForProfile(repositoryRoot, listing, "existing-skills-only"),
);

assert.equal(skillsOnly.extensions, undefined, "MCP review fields must not leak to skills-only");
// Preserve the exact public media and prevent the animated replay drifting from recorded inputs.

const videoRoot = path.join(repositoryRoot, "docs/listing/openai/review-video");
const videoJson = (name) => JSON.parse(fs.readFileSync(path.join(videoRoot, name), "utf-8"));
const media = videoJson("assets.json");

for (const [name, expected] of Object.entries(media.assets)) {
  const bytes = fs.readFileSync(path.join(videoRoot, "site", name));
  assert.equal(bytes.length, expected.bytes, name);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expected.sha256, name);
}

const expectedReplayResponse = ({ index, row, response, result }) => {
  if (index === 0) {
    return result;
  }

  if (index === 1) {
    return result.tools.map(({ name, annotations }) => ({ name, annotations }));
  }

  return row.id === "N3" ? (response.error ?? result) : (result.structuredContent ?? response);
};

const recorded = videoJson("recorded-mcp-responses.json");
const replay = videoJson("src/evidence.json");

assert.equal(recorded.length, 15);

assert.equal(replay.length, recorded.length);

for (const [index, row] of replay.entries()) {
  const event = recorded[index];
  assert.equal(event.status, 200);
  assert.deepEqual(row.request, index < 2 ? event.request : event.request.params);
  const { response } = event;
  const result = response.result ?? {};

  const expected = expectedReplayResponse({ index, row, response, result });
  assert.deepEqual(row.response, expected, `recorded response ${index}`);
}

const recordedCases = videoJson("recording-cases.json");

const declaredCases = [
  ...listing.mcpSubmission.review.test_cases.positive,
  ...listing.mcpSubmission.review.test_cases.negative,
];

assert.equal(recordedCases.length, declaredCases.length);

for (const [index, scenario] of recordedCases.entries()) {
  assert.equal(scenario.prompt, declaredCases[index].prompt);
  assert.equal(scenario.description, declaredCases[index].description);
}

assert.equal(
  new URL(listing.mcpSubmission.review.demo_recording_url).pathname,
  "/walkthrough-remotion.mp4",
);
