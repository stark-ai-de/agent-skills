import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const listing = JSON.parse(
  fs.readFileSync(
    path.join(repositoryRoot, "docs/listing/openai/stark-ai-developer.json"),
    "utf-8",
  ),
);

assert.deepEqual(Object.keys(listing.publisher), ["legalName"]);

const releaseSha = "a".repeat(40);
const archiveSha = "b".repeat(64);

const subject = {
  pluginVersion: listing.plugin.version,
  subjects: { openai: { sha256: archiveSha } },
};

const release = {
  tag_name: "v0.25.0",
  html_url: "https://github.com/example/example/releases/tag/v0.25.0",
  assets: [
    {
      name: "openai.zip",
      digest: `sha256:${archiveSha}`,
      browser_download_url:
        "https://github.com/example/example/releases/download/v0.25.0/openai.zip",
    },
  ],
};

const previousRelease = { tag_name: "v0.24.0", draft: false, prerelease: false };
const previousSubject = { pluginVersion: "1.6.0" };

export const releaseIssueFixtures = {
  listing,
  releaseSha,
  archiveSha,
  subject,
  release,
  previousRelease,
  previousSubject,
};
