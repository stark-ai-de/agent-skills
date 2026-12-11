import { execFileSync } from "node:child_process";
import { pluginMarketplaceSource } from "./plugin-listing";
import { SITE_BUILD } from "./site-build.mjs";

const REPO_NAME = pluginMarketplaceSource();
const REPO_SOURCE_URL = `https://github.com/${REPO_NAME}`;
const REPO_REF = SITE_BUILD.isPreview ? SITE_BUILD.sha : "main";
export const REPO_BLOB_URL = `${REPO_SOURCE_URL}/blob/${REPO_REF}`;
const REPO_TREE_URL = `${REPO_SOURCE_URL}/tree/${REPO_REF}`;

export const repoAssetUrl = (file: string) =>
  `https://raw.githubusercontent.com/${REPO_NAME}/${REPO_REF}/${file}`;

export const evidenceUrl = (ref: string) => {
  if (ref.startsWith("https://")) {
    return ref;
  }

  const revision =
    SITE_BUILD.sha ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).trim();

  return `${REPO_SOURCE_URL}/blob/${revision}/${ref}`;
};

export const repoUrl = function repoUrl(pathname = ""): string {
  const cleanPath = pathname.replace(/^\/+/u, "");

  return cleanPath ? `${REPO_BLOB_URL}/${cleanPath}` : REPO_SOURCE_URL;
};

export const repoTreeUrl = function repoTreeUrl(pathname = ""): string {
  const cleanPath = pathname.replace(/^\/+/u, "");

  return cleanPath ? `${REPO_TREE_URL}/${cleanPath}` : REPO_SOURCE_URL;
};
