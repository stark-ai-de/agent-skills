import { readFileSync } from "node:fs";
import path from "node:path";
import { findRepoRoot } from "./repo-root";

import { isListing, isListingIdentity } from "./listing-validation";
import {
  githubRepositorySlug,
  listingArtifactPaths,
} from "../../../scripts/lib/listing-identity.mjs";

import {
  readPluginSource,
  readPluginSourceFile,
} from "../../../scripts/lib/plugin-source-reader.mjs";

export interface StarkAiDeveloperListing {
  plugin: {
    name: string;
    version: string;
    displayName: string;
    shortDescription: string;
    longDescription: string;
    developerName: string;
    capabilities: string[];
    starterPrompts: string[];
    urls: {
      website: string;
      chatgptPlugin: string;
    };
  };
  skills: Array<{
    name: string;
    intent: string;
  }>;
}

function getListingSourcePath(repoRoot: string): string {
  const selected = readPluginSource(readPluginSourceFile(repoRoot), "stark-ai-developer");
  const source: unknown = selected.source;

  if (!isListingIdentity(source)) {
    throw new Error(`${selected.descriptor} is missing listing identity fields`);
  }

  return listingArtifactPaths(source).listing;
}

export function getStarkAiDeveloperListing(): StarkAiDeveloperListing {
  const repoRoot = findRepoRoot();
  const listingRelative = getListingSourcePath(repoRoot);
  const listingPath = path.join(repoRoot, listingRelative);
  const listing: unknown = JSON.parse(readFileSync(listingPath, "utf8"));

  if (!isListing(listing)) {
    throw new Error(`${listingRelative} is missing required public copy fields`);
  }

  return listing;
}

export function pluginMarketplaceSource(repoRoot = findRepoRoot()): string {
  const packageJson: unknown = JSON.parse(
    readFileSync(path.join(repoRoot, "package.json"), "utf8"),
  );
  const repository =
    typeof packageJson === "object" && packageJson !== null && "repository" in packageJson
      ? packageJson.repository
      : undefined;
  const slug = githubRepositorySlug(repository);

  if (slug === undefined) {
    throw new Error("package.json repository must be a GitHub URL");
  }

  return slug;
}
