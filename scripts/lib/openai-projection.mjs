import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { listingForProfile, profilePackageFiles } from "./openai-profiles.mjs";

import {
  checkProfileFiles,
  checkProjectionManifest,
  checkProjectionRoots,
  checkSourceManifest,
  isProjectionDirectory,
} from "./openai-projection-checks.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { openAiManifestFromListing } from "./openai-projection-manifest.mjs";
import { openAiImageFiles, stagedImageErrors } from "./openai-images.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { assertWritableOpenAiTarget } from "./openai-projection-target.mjs";
import { syncGeneratedProjection } from "./plugin-projections.mjs";
import { writeSharedPackageFiles } from "./projection-shared-package.mjs";
import { assertInside } from "./projection-paths.mjs";
import { addTreeErrors } from "./openai-projection-tree.mjs";
import { withTempStage } from "./projection-staging.mjs";

export const OPENAI_EPHEMERAL_PROJECTION_PATH = "ephemeral";

const isText = (value) => Object(value) !== value && String(value) === value;

const resolveAsset = function resolveAsset(root, relativeAsset) {
  if (
    !isText(relativeAsset) ||
    relativeAsset.startsWith("/") ||
    relativeAsset.includes("\\") ||
    relativeAsset
      .split("/")
      .some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`listing asset path is not a safe repository-relative path: ${relativeAsset}`);
  }

  const asset = path.resolve(root, relativeAsset);
  assertInside(root, asset);

  return asset;
};

const prepareOpenAiWrite = function prepareOpenAiWrite(root, listing) {
  return {
    pluginManifest: openAiManifestFromListing(listing),
    assetFiles: openAiImageFiles(listing).map(({ name, source }) => ({
      name,
      source: resolveAsset(root, source),
    })),
  };
};

const writeOpenAiPackage = function writeOpenAiPackage({
  root,
  stage,
  bundle,
  listing,
  gitRoot = root,
}) {
  const { pluginManifest, assetFiles } = prepareOpenAiWrite(root, listing);
  writeSharedPackageFiles({
    root,
    stage,
    bundle,
    kind: "openai",
    manifestFiles: [],
    includePluginManifest: true,
    pluginManifest,
    includeAssets: true,
    assetFiles,
    extraFiles: profilePackageFiles(root, listing.submissionProfile),
    readmeContent:
      listing.submissionProfile?.transport !== "none" && listing.submissionProfile
        ? `# ${listing.plugin.displayName}\n\nGenerated OpenAI ${listing.submissionProfile.profile} candidate. Includes ${bundle.skills.length} unchanged reviewed skills and two metadata validation tools.\n\n${listing.plugin.longDescription}\n\nTransport: ${listing.submissionProfile.transport}. ${listing.submissionProfile.url ?? "Requires Node.js 24; bundled stdio server starts without downloading dependencies."}\n\nOnly share metadata you intend to provide to the validator. This tool does not validate complete ZIPs, establish security or guarantee publication.\n`
        : undefined,
    provenance: listing.submissionProfile ? { openaiProfile: listing.submissionProfile } : {},
    gitRoot,
  });

  return pluginManifest;
};

export const stageOpenAiProjection = function stageOpenAiProjection({
  root = process.cwd(),
  gitRoot,
  profile,
} = {}) {
  const resolvedRoot = path.resolve(root);
  const listing = listingForProfile(resolvedRoot, readOpenAiListing(resolvedRoot), profile);
  const bundle = loadValidatedBundle(resolvedRoot);
  let pluginManifest;

  const stage = withTempStage("openai-adapter-stage-", (stagePath) => {
    pluginManifest = writeOpenAiPackage({
      root: resolvedRoot,
      stage: stagePath,
      bundle,
      listing,
      gitRoot: gitRoot ?? resolvedRoot,
    });
  });

  return {
    root: resolvedRoot,
    stage,
    bundle,
    listing,
    pluginManifest,
  };
};

export const withOpenAiStage = function withOpenAiStage(root, fn, { gitRoot, profile } = {}) {
  const staged = stageOpenAiProjection({ root, gitRoot, profile });

  try {
    return fn(staged);
  } finally {
    fs.rmSync(staged.stage, { recursive: true, force: true });
  }
};

export const validateOpenAiProjection = function validateOpenAiProjection({
  root,
  targetRoot,
  bundle,
  listing,
}) {
  const profileListing = listing?.submissionProfile
    ? listing
    : listingForProfile(root, listing ?? readOpenAiListing(root));

  const errors = [];

  if (!isProjectionDirectory(targetRoot)) {
    return { errors: [`OpenAI adapter is missing or not a directory: ${targetRoot}`] };
  }

  const extra = profilePackageFiles(root, profileListing?.submissionProfile);

  checkProjectionRoots(targetRoot, extra, errors);

  checkProjectionManifest(targetRoot, profileListing, errors);

  checkProfileFiles(targetRoot, extra, errors);

  const assetsRoot = path.join(targetRoot, "assets");

  if (fs.existsSync(assetsRoot)) {
    errors.push(
      ...stagedImageErrors(assetsRoot, prepareOpenAiWrite(root, profileListing).assetFiles),
    );
  }

  if (fs.existsSync(path.join(targetRoot, "skills"))) {
    addTreeErrors(root, targetRoot, bundle, errors);
  }

  checkSourceManifest(targetRoot, profileListing, bundle, errors);

  return { errors: [...new Set(errors)] };
};

export const syncOpenAiProjection = function syncOpenAiProjection({
  root = process.cwd(),
  target,
  check = false,
} = {}) {
  const resolvedRoot = path.resolve(root);
  assertWritableOpenAiTarget(resolvedRoot, target);
  const listing = listingForProfile(resolvedRoot, readOpenAiListing(resolvedRoot));
  const pluginManifest = openAiManifestFromListing(listing);

  const result = syncGeneratedProjection({
    root: resolvedRoot,
    target,
    check,
    writer: ({ root: projectionRoot, stage, bundle }) =>
      writeOpenAiPackage({
        root: projectionRoot,
        stage,
        bundle,
        listing,
      }),
  });

  return { ...result, listing, pluginManifest };
};
