import assert from "node:assert/strict";
import fs from "node:fs";

import { validateOpenAiListing } from "../../lib/openai-contract.mjs";
import { listingForProfile } from "../../lib/openai-profiles.mjs";
import { openAiManifestFromListing } from "../../lib/openai-projection-manifest.mjs";
import { renderOpenAiSubmissionChecklist } from "../../lib/openai-worksheet.mjs";

export const writeListing = (listingPath, listing) =>
  fs.writeFileSync(listingPath, `${JSON.stringify(listing, null, 2)}\n`);

const checkListing = ({ root, listingPath }, listing) => {
  writeListing(listingPath, listing);

  return validateOpenAiListing(root).errors;
};

const checkOptionalImages = (fixture, original) => {
  const listing = structuredClone(original);
  const { logo, composerIcon } = listing.plugin.assets;
  listing.plugin.assets = { logo, composerIcon };
  assert.deepEqual(checkListing(fixture, listing), []);

  const projected = openAiManifestFromListing(listing);

  for (const field of ["logoDark", "composerIconDark"]) {
    assert.equal(projected.interface[field], undefined);

    for (const source of ["../outside.png", "docs/listing/openai/assets/missing.png"]) {
      listing.plugin.assets = { logo, composerIcon, [field]: source };
      const errors = checkListing(fixture, listing);
      assert.ok(errors.some((error) => error.includes(`listing.plugin.assets.${field}`)));
    }
  }
};

const checkReviewCounts = (fixture, original) => {
  for (const [kind, count] of [
    ["positive", 4],
    ["positive", 6],
    ["negative", 2],
    ["negative", 4],
  ]) {
    const listing = structuredClone(original);
    const cases = listing.mcpSubmission.review.test_cases;
    const [example] = cases[kind];
    cases[kind] = Array.from({ length: count }, () => example);
    const errors = checkListing(fixture, listing);
    assert.ok(errors.some((error) => error.includes(`test_cases.${kind} must contain exactly`)));
  }
};

export const verifyPackagingContracts = (root, listing, listingPath) => {
  const fixture = { root, listingPath };
  checkReviewCounts(fixture, listing);
  checkOptionalImages(fixture, listing);

  const checklist = (profile) =>
    renderOpenAiSubmissionChecklist(listingForProfile(root, listing, profile));

  assert.match(
    checklist("existing-skills-only"),
    /Skills-only plugins do not need MCP review cases/u,
  );
  const remote = checklist("new-remote");
  assert.match(remote, /exactly five positive and three negative/u);

  for (const profile of ["existing-remote", "new-remote"]) {
    const selected = listingForProfile(root, listing, profile);
    assert.ok(checklist(profile).includes(`- MCP endpoint: ${selected.submissionProfile.url}`));
  }

  const desktop = checklist("desktop-local");
  assert.match(desktop, /partner allowlisting.*clean desktop installation/u);
  assert.doesNotMatch(desktop, /Skills-only plugins do not need|initial remote MCP review/u);
};
