import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";

import type { CatalogSkill } from "./skill-catalog-types";
import {
  githubRepositorySlug,
  listingArtifactPaths,
} from "../../../scripts/lib/listing-identity.mjs";

interface ListingSource {
  pluginId: string;
  displayName: string;
  listingId: string;
  outputs: { portableProjection: string };
}

const listingSourceSchema = {
  type: "object",
  required: ["pluginId", "displayName", "listingId", "outputs"],
  properties: {
    pluginId: { type: "string" },
    displayName: { type: "string" },
    listingId: { type: "string" },
    outputs: {
      type: "object",
      required: ["portableProjection"],
      properties: { portableProjection: { type: "string" } },
    },
  },
} as const;

const ajv = new Ajv2020();
const validateListingSource = ajv.compile<ListingSource>(listingSourceSchema);

const PLUGIN_SOURCE_PATH = "plugins/stark-ai-developer.source.json";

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
  skills: {
    name: string;
    intent: string;
  }[];
}

// Preserve the existing array-only checks for capabilities and starter prompts.
const validateListing = ajv.compile<StarkAiDeveloperListing>({
  type: "object",
  required: ["plugin", "skills"],
  properties: {
    plugin: {
      type: "object",
      required: [
        "name",
        "version",
        "displayName",
        "shortDescription",
        "longDescription",
        "developerName",
        "capabilities",
        "starterPrompts",
        "urls",
      ],
      properties: {
        name: { type: "string" },
        version: { type: "string" },
        displayName: { type: "string" },
        shortDescription: { type: "string" },
        longDescription: { type: "string" },
        developerName: { type: "string" },
        capabilities: { type: "array" },
        starterPrompts: { type: "array" },
        urls: {
          type: "object",
          required: ["website", "chatgptPlugin"],
          properties: {
            website: { type: "string" },
            chatgptPlugin: { type: "string", pattern: "^https://chatgpt\\.com/plugins/" },
          },
        },
      },
    },
    skills: {
      type: "array",
      items: {
        type: "object",
        required: ["name", "intent"],
        properties: { name: { type: "string" }, intent: { type: "string" } },
      },
    },
  },
});

const validatePackage = ajv.compile<{ repository?: unknown }>({ type: "object" });

const findRepoRoot = function findRepoRoot() {
  const cwd = process.cwd();

  if (existsSync(path.join(cwd, "skills")) && existsSync(path.join(cwd, "incubator"))) {
    return cwd;
  }

  return path.resolve(cwd, "..");
};

const requireGithubRepositorySlug = function requireGithubRepositorySlug(packageJson: {
  repository?: unknown;
}): string {
  const slug = githubRepositorySlug(packageJson.repository);

  if (!slug) {
    throw new Error("package.json repository must be a GitHub URL");
  }

  return slug;
};

export const getListingSourcePath = function getListingSourcePath(repoRoot: string): string {
  const source: unknown = JSON.parse(
    readFileSync(path.join(repoRoot, PLUGIN_SOURCE_PATH), "utf-8"),
  );

  if (!validateListingSource(source)) {
    throw new TypeError(`${PLUGIN_SOURCE_PATH} is missing listing identity fields`);
  }

  return listingArtifactPaths(source).listing;
};

export const getStarkAiDeveloperListing =
  function getStarkAiDeveloperListing(): StarkAiDeveloperListing {
    const repoRoot = findRepoRoot();
    const listingRelative = getListingSourcePath(repoRoot);
    const listingPath = path.join(repoRoot, listingRelative);
    const listing: unknown = JSON.parse(readFileSync(listingPath, "utf-8"));

    if (!validateListing(listing)) {
      throw new Error(`${listingRelative} is missing required public copy fields`);
    }

    return listing;
  };

export const resolvePluginCatalogSkills = function resolvePluginCatalogSkills(
  listing: StarkAiDeveloperListing,
  publicSkills: CatalogSkill[],
): CatalogSkill[] {
  const listingRelative = getListingSourcePath(findRepoRoot());

  return listing.skills.map((entry) => {
    const skill = publicSkills.find((item) => item.name === entry.name);

    if (!skill) {
      throw new Error(`${listingRelative}: skill ${entry.name} is missing from the public catalog`);
    }

    return skill;
  });
};

export const pluginMarketplaceSource = function pluginMarketplaceSource(
  repoRoot = findRepoRoot(),
): string {
  const packageJson: unknown = JSON.parse(
    readFileSync(path.join(repoRoot, "package.json"), "utf-8"),
  );

  if (!validatePackage(packageJson)) {
    throw new Error("package.json repository must be a GitHub URL");
  }

  return requireGithubRepositorySlug(packageJson);
};
