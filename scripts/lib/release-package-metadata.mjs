import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import satisfies from "semver/functions/satisfies.js";
import {
  githubRepositorySlug as deriveGithubRepositorySlug,
  publicRepositoryUrl as derivePublicRepositoryUrl,
} from "./listing-identity.mjs";

const moduleRoot = path.resolve(import.meta.dirname, "../..");
const isString = new Ajv2020().compile({ type: "string" });

export const readRepoPackage = function readRepoPackage(root = moduleRoot) {
  return JSON.parse(fs.readFileSync(path.join(path.resolve(root), "package.json"), "utf-8"));
};

export const packageAuthorName = function packageAuthorName(packageJson) {
  const author = packageJson?.author;

  if (isString(author) && author.trim()) {
    return author.trim();
  }

  if (author && isString(author.name) && author.name.trim()) {
    return author.name.trim();
  }
};

export const publicRepositoryUrl = function publicRepositoryUrl(packageJson) {
  return derivePublicRepositoryUrl(packageJson?.repository);
};

export const githubRepositorySlug = function githubRepositorySlug(packageJson) {
  return deriveGithubRepositorySlug(packageJson?.repository);
};

export const engineRangeAdmits = function engineRangeAdmits(range, version) {
  if (!isString(range) || !isString(version)) {
    return false;
  }

  try {
    return satisfies(version, range);
  } catch {
    return false;
  }
};
