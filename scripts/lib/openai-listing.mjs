import fs from "node:fs";
import path from "node:path";

import { pluginIdentity } from "./release-descriptor.mjs";
import { pluginArtifactPaths } from "./release-plugin-artifacts.mjs";

export const listingPath = function listingPath(root) {
  return pluginArtifactPaths(root).listing;
};

export const LISTING_PATH = listingPath();

export const readOpenAiListing = function readOpenAiListing(root) {
  const listing = JSON.parse(fs.readFileSync(path.join(root, listingPath(root)), "utf-8"));
  const identity = pluginIdentity(root);

  if (listing.plugin?.name !== identity.name || listing.plugin?.version !== identity.version) {
    throw new Error("listing source plugin identity does not match the release descriptor");
  }

  return listing;
};
