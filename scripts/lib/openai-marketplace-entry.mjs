import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { allowedCategories } from "./openai-contract.mjs";
import { assertInside } from "./projection-paths.mjs";

const isString = new Ajv2020().compile({ type: "string" });

const unsafeSourcePath = (sourcePath) =>
  !isString(sourcePath) ||
  !sourcePath.startsWith("./") ||
  sourcePath.includes("\\") ||
  sourcePath.split("/").some((segment) => segment === "..");

const checkSourcePath = (sourcePath, root, expectedSource, errors) => {
  if (unsafeSourcePath(sourcePath)) {
    errors.push("[MKT-001] marketplace source.path must be a safe ./-prefixed relative path");

    return;
  }

  const resolved = path.resolve(root, sourcePath);

  try {
    assertInside(root, resolved);
  } catch {
    errors.push("[MKT-001] marketplace source.path must not contain symlinked components");
  }

  const expected = path.resolve(root, expectedSource);

  if (resolved !== expected) {
    errors.push(`[MKT-001] marketplace source.path must point to ${expectedSource}`);
  }

  const stat = fs.existsSync(resolved) ? fs.lstatSync(resolved) : null;

  if (!stat?.isDirectory()) {
    errors.push("[MKT-001] marketplace source.path must resolve to a plugin directory");
  }
};

const checkCategory = (category, contractRoot, errors) => {
  try {
    if (!allowedCategories(contractRoot).has(category)) {
      errors.push(`[MKT-001] marketplace category is unsupported: ${category}`);
    }
  } catch (error) {
    errors.push(error.message);
  }
};

export const checkMarketplaceEntry = (
  entry,
  { root, expectedSource, contractRoot, identityName },
  errors,
) => {
  if (entry.name !== identityName) {
    errors.push("[REL-001] marketplace plugin name is incorrect");
  }

  const { source: sourceKind, path: sourcePath } = entry.source ?? {};
  const { installation, authentication } = entry.policy ?? {};

  if (sourceKind !== "local") {
    errors.push("[MKT-001] marketplace source must be local");
  }

  checkSourcePath(sourcePath, root, expectedSource, errors);

  if (installation !== "AVAILABLE") {
    errors.push("[MKT-001] marketplace policy.installation must be AVAILABLE");
  }

  if (authentication !== "ON_INSTALL") {
    errors.push("[MKT-001] marketplace policy.authentication must be ON_INSTALL");
  }

  checkCategory(entry.category, contractRoot, errors);
};

export const checkMarketplaceHeader = (
  marketplace,
  { resolvedName, resolvedDisplayName },
  errors,
) => {
  const topLevelKeys = Object.keys(marketplace).toSorted();

  if (JSON.stringify(topLevelKeys) !== JSON.stringify(["interface", "name", "plugins"])) {
    errors.push(
      "[MKT-001] marketplace top-level keys must be exactly name, interface, and plugins",
    );
  }

  if (marketplace.name !== resolvedName) {
    errors.push(`[MKT-001] marketplace name must be ${resolvedName}`);
  }

  if (marketplace.interface?.displayName !== resolvedDisplayName) {
    errors.push("[MKT-001] marketplace display name is incorrect");
  }

  if (!Array.isArray(marketplace.plugins) || marketplace.plugins.length !== 1) {
    errors.push("[MKT-001] marketplace must contain exactly one plugin entry");
  }
};
