import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const openAiDocumentationDriftErrors = function openAiDocumentationDriftErrors({
  publishing,
  firstPublication,
  valuesReview,
}) {
  const errors = [];

  if (/dist\/openai\/stark-ai-developer-\d+\.\d+\.\d+\.zip/iu.test(publishing)) {
    errors.push("publishing.md hard-codes a versioned current OpenAI archive path");
  }

  if (/\bcurrent plugin\s+\d+\.\d+\.\d+\b/iu.test(firstPublication)) {
    errors.push("first-publication notes claim a versioned current plugin");
  }

  if (/\bpublication is pending\b/iu.test(valuesReview)) {
    errors.push("listing values claim that publication is pending");
  }

  if (/^## .*awaiting publication\s*$/imu.test(valuesReview)) {
    errors.push("listing values contain a volatile awaiting-publication section");
  }

  return errors;
};

const documents = {
  publishing: fs.readFileSync(path.join(repositoryRoot, "docs/publishing.md"), "utf-8"),
  firstPublication: fs.readFileSync(
    path.join(repositoryRoot, "docs/listing/openai/stark-ai-developer-first-publication.md"),
    "utf-8",
  ),
  valuesReview: fs.readFileSync(
    path.join(repositoryRoot, "docs/listing/openai/stark-ai-developer-values-review.md"),
    "utf-8",
  ),
};

assert.deepEqual(openAiDocumentationDriftErrors(documents), []);

for (const [field, value, expected] of [
  [
    "publishing",
    "Use dist/openai/stark-ai-developer-9.9.9.zip now.",
    /versioned current OpenAI archive/u,
  ],
  ["firstPublication", "The current plugin 9.9.9 contains skills.", /versioned current plugin/u],
  ["valuesReview", "Status: publication is pending.", /publication is pending/u],
  ["valuesReview", "## Accepted addition awaiting publication", /awaiting-publication/u],
]) {
  const errors = openAiDocumentationDriftErrors({ ...documents, [field]: value });
  assert.match(errors.join("; "), expected);
}

console.log("OpenAI documentation drift fixtures passed.");
