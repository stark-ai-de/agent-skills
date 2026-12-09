import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { verifyPackagingContracts, writeListing } from "./lib/openai-packaging-cases.mjs";
import { validateOpenAiListing } from "../lib/openai-contract.mjs";
import { LISTING_PATH } from "../lib/openai-listing.mjs";
import { PLUGIN_SOURCE_PATH, PLUGIN_SOURCE_SCHEMA_PATH } from "../lib/release-descriptor-paths.mjs";

const createFixture = function createFixture() {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skills-openai-contract-"));
  fs.mkdirSync(path.join(fixture, "plugins"), { recursive: true, mode: 0o755 });
  fs.copyFileSync(
    path.join(repositoryRoot, PLUGIN_SOURCE_PATH),
    path.join(fixture, PLUGIN_SOURCE_PATH),
  );
  fs.copyFileSync(
    path.join(repositoryRoot, PLUGIN_SOURCE_SCHEMA_PATH),
    path.join(fixture, PLUGIN_SOURCE_SCHEMA_PATH),
  );
  fs.cpSync(path.join(repositoryRoot, "skills"), path.join(fixture, "skills"), {
    recursive: true,
  });
  fs.cpSync(path.join(repositoryRoot, "scripts/vendor"), path.join(fixture, "scripts/vendor"), {
    recursive: true,
  });
  const listingDir = path.posix.dirname(LISTING_PATH);
  const listingDest = path.join(fixture, listingDir);
  fs.mkdirSync(path.dirname(listingDest), { recursive: true, mode: 0o755 });
  fs.cpSync(path.join(repositoryRoot, listingDir), listingDest, {
    filter: (source) => path.basename(source) !== "node_modules",
    recursive: true,
  });
  fs.cpSync(path.join(repositoryRoot, "site", "public"), path.join(fixture, "site", "public"), {
    recursive: true,
  });
  fs.copyFileSync(path.join(repositoryRoot, "README.md"), path.join(fixture, "README.md"));
  fs.copyFileSync(path.join(repositoryRoot, "package.json"), path.join(fixture, "package.json"));
  fs.mkdirSync(path.join(fixture, "docs/assets"), { recursive: true, mode: 0o755 });
  fs.copyFileSync(
    path.join(repositoryRoot, "docs/assets/chatgpt-plugin-badge.svg"),
    path.join(fixture, "docs/assets/chatgpt-plugin-badge.svg"),
  );

  return fixture;
};

const readListing = function readListing(fixture) {
  const listingPath = path.join(fixture, LISTING_PATH);
  const listing = JSON.parse(fs.readFileSync(listingPath, "utf-8"));

  return { listing, listingPath };
};

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const invalidSubmissionFixture = createFixture();

try {
  const { listing, listingPath } = readListing(invalidSubmissionFixture);
  verifyPackagingContracts(invalidSubmissionFixture, listing, listingPath);
  listing.mcpSubmission.publication.countries = ["ZZ"];
  listing.mcpSubmission.review.test_cases.positive[0].prompt = "";
  writeListing(listingPath, listing);
  const { errors } = validateOpenAiListing(invalidSubmissionFixture);
  assert.ok(errors.some((error) => error.includes("publication.countries")));
  assert.ok(errors.some((error) => error.includes("test_cases.positive")));
} finally {
  fs.rmSync(invalidSubmissionFixture, { recursive: true, force: true });
}

const invalidRegionFixture = createFixture();

try {
  const { listing, listingPath } = readListing(invalidRegionFixture);
  listing.mcpSubmission.publication.countries = ["EU"];
  writeListing(listingPath, listing);
  assert.ok(
    validateOpenAiListing(invalidRegionFixture).errors.some((error) =>
      error.includes("publication.countries"),
    ),
  );
} finally {
  fs.rmSync(invalidRegionFixture, { recursive: true, force: true });
}

const validCountryFixture = createFixture();

try {
  const { listing, listingPath } = readListing(validCountryFixture);
  listing.mcpSubmission.publication.countries = ["US"];
  writeListing(listingPath, listing);
  assert.ok(
    !validateOpenAiListing(validCountryFixture).errors.some((error) =>
      error.includes("publication.countries"),
    ),
  );
} finally {
  fs.rmSync(validCountryFixture, { recursive: true, force: true });
}

const privateUrlFixture = createFixture();

try {
  const { listing, listingPath } = readListing(privateUrlFixture);
  listing.plugin.urls.website = "https://127.0.0.1/example";
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(privateUrlFixture);
  assert.ok(
    result.errors.some((error) => /public HTTPS URL/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(privateUrlFixture, { recursive: true, force: true });
}

const missingAssetFixture = createFixture();

try {
  const { listing, listingPath } = readListing(missingAssetFixture);
  delete listing.plugin.assets.logo;
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(missingAssetFixture);
  assert.ok(
    result.errors.some((error) => /listing\.plugin\.assets\.logo is required/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(missingAssetFixture, { recursive: true, force: true });
}

const leftoverAvailabilityFixture = createFixture();

try {
  const { listing, listingPath } = readListing(leftoverAvailabilityFixture);
  listing.availability = { regions: [], selectionRationale: "stale" };
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(leftoverAvailabilityFixture);
  assert.ok(
    result.errors.some((error) => /listing\.availability is not a portal field/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(leftoverAvailabilityFixture, { recursive: true, force: true });
}

const privatePublisherFixture = createFixture();

try {
  const { listing, listingPath } = readListing(privatePublisherFixture);
  listing.publisher.openaiOrganizationId = "synthetic-account-id";
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(privatePublisherFixture);
  assert.ok(
    result.errors.some((error) => /\[PRV-001\]/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(privatePublisherFixture, { recursive: true, force: true });
}

const verifiedPublisherFixture = createFixture();

try {
  const { listing, listingPath } = readListing(verifiedPublisherFixture);
  listing.publisher.verifiedIdentity = true;
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(verifiedPublisherFixture);
  assert.ok(
    result.errors.some((error) => /\[PRV-001\]/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(verifiedPublisherFixture, { recursive: true, force: true });
}

for (const category of ["Education & Research", "Security"]) {
  const fixture = createFixture();

  try {
    const { listing, listingPath } = readListing(fixture);
    listing.plugin.category = category;
    writeListing(listingPath, listing);
    const result = validateOpenAiListing(fixture);
    assert.equal(
      result.errors.filter((error) => /category is unsupported/u.test(error)).length,
      0,
      `${category} must be accepted:\n${result.errors.join("\n")}`,
    );
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}

for (const category of ["Research", "Education", "Lifestyle"]) {
  const fixture = createFixture();

  try {
    const { listing, listingPath } = readListing(fixture);
    listing.plugin.category = category;
    writeListing(listingPath, listing);
    const result = validateOpenAiListing(fixture);
    assert.ok(
      result.errors.some((error) => /category is unsupported/u.test(error)),
      `${category} must be rejected:\n${result.errors.join("\n")}`,
    );
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}

const staleBadgeFixture = createFixture();

try {
  const badgePath = path.join(staleBadgeFixture, "docs/assets/chatgpt-plugin-badge.svg");
  const { listing } = readListing(staleBadgeFixture);
  const staleVersion = listing.plugin.version === "0.0.0" ? "9.9.9" : "0.0.0";
  fs.writeFileSync(
    badgePath,
    fs.readFileSync(badgePath, "utf-8").replaceAll(listing.plugin.version, staleVersion),
  );
  const result = validateOpenAiListing(staleBadgeFixture);
  assert.ok(
    result.errors.some((error) =>
      error.includes("docs/assets/chatgpt-plugin-badge.svg must show ChatGPT"),
    ),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(staleBadgeFixture, { recursive: true, force: true });
}

const cursorGlyphFixture = createFixture();

try {
  const { listing, listingPath } = readListing(cursorGlyphFixture);
  listing.skills[0].portalGlyph = "cursor";
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(cursorGlyphFixture);
  assert.ok(
    result.errors.some((error) =>
      /portalGlyph must be a reviewed Apps Management glyph/u.test(error),
    ),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(cursorGlyphFixture, { recursive: true, force: true });
}

const duplicateGlyphFixture = createFixture();

try {
  const { listing, listingPath } = readListing(duplicateGlyphFixture);
  listing.skills[0].portalGlyph = "bolt";
  listing.skills[1].portalGlyph = "bolt";
  writeListing(listingPath, listing);
  const result = validateOpenAiListing(duplicateGlyphFixture);
  assert.ok(
    result.errors.some((error) => /portalGlyph values must be unique/u.test(error)),
    result.errors.join("\n"),
  );
} finally {
  fs.rmSync(duplicateGlyphFixture, { recursive: true, force: true });
}

await import("./openai-review-document-cases.mjs");

console.log("OpenAI listing contract fixtures passed.");
