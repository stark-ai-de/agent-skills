import Ajv2020 from "ajv/dist/2020.js";
import fs from "node:fs";
import path from "node:path";

import { canonicalJson } from "./canonical-json.mjs";
import { checkMarketplaceEntry, checkMarketplaceHeader } from "./openai-marketplace-entry.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { pluginArtifactPaths } from "./release-plugin-artifacts.mjs";

export const COMMITTED_MARKETPLACE_PATH = ".agents/plugins/marketplace.json";

const committedMarketplaceLabels = function committedMarketplaceLabels(root) {
  const paths = pluginArtifactPaths(root);

  return {
    name: paths.marketplaceName,
    displayName: paths.marketplaceDisplayName,
  };
};

const validationLabels = (root, expectedName, expectedDisplayName) => {
  let resolvedName = expectedName;
  let resolvedDisplayName = expectedDisplayName;

  if (resolvedName === undefined || resolvedDisplayName === undefined) {
    const labels = committedMarketplaceLabels(root);
    resolvedName ??= labels.name;
    resolvedDisplayName ??= labels.displayName;
  }

  return { resolvedName, resolvedDisplayName };
};

export const validateMarketplaceDocument = function validateMarketplaceDocument({
  root,
  contractRoot = root,
  file,
  expectedSource,
  expectedName,
  expectedDisplayName,
  pluginName,
}) {
  const labels = validationLabels(root, expectedName, expectedDisplayName);
  const errors = [];
  const marketplace = JSON.parse(fs.readFileSync(file, "utf-8"));
  checkMarketplaceHeader(marketplace, labels, errors);

  const entry = marketplace.plugins?.[0];
  const identityName = pluginName ?? pluginIdentity(root).name;

  if (entry) {
    checkMarketplaceEntry(entry, { root, expectedSource, contractRoot, identityName }, errors);
  }

  const serialized = JSON.stringify(marketplace);

  if (/(?:\/home\/(?!<)[^/\s]+\/|\/Users\/(?!<)[^/\s]+\/|ghp_|sk-[A-Za-z0-9])/u.test(serialized)) {
    errors.push("[SEC-001] marketplace contains a private path or token-like value");
  }

  return { marketplace, errors };
};

export const renderMarketplace = function renderMarketplace({
  name,
  displayName,
  pluginName,
  sourcePath,
  category = "Developer Tools",
}) {
  return {
    name,
    interface: { displayName },
    plugins: [
      {
        name: pluginName,
        source: { source: "local", path: sourcePath },
        policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
        category,
      },
    ],
  };
};

const isMarketplaceTarget = new Ajv2020().compile({ type: "string", minLength: 1 });

const committedMarketplaceSourcePath = function committedMarketplaceSourcePath(marketplaceTarget) {
  if (!isMarketplaceTarget(marketplaceTarget)) {
    throw new Error("repository marketplace target is required");
  }

  return marketplaceTarget.startsWith("./") ? marketplaceTarget : `./${marketplaceTarget}`;
};

const renderCommittedMarketplace = function renderCommittedMarketplace(root) {
  const identity = pluginIdentity(root);
  const labels = committedMarketplaceLabels(root);
  const listing = readOpenAiListing(root);

  return renderMarketplace({
    name: labels.name,
    displayName: labels.displayName,
    pluginName: identity.name,
    sourcePath: committedMarketplaceSourcePath(identity.marketplaceTarget),
    category: listing.plugin.category,
  });
};

export const syncCommittedMarketplace = function syncCommittedMarketplace({
  root,
  check = false,
} = {}) {
  const resolvedRoot = path.resolve(root);
  const file = path.join(resolvedRoot, COMMITTED_MARKETPLACE_PATH);
  const expected = canonicalJson(renderCommittedMarketplace(resolvedRoot));
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : null;

  if (existing === expected) {
    return { file, drift: [] };
  }

  if (check) {
    return {
      file,
      drift: [
        existing === null || existing === undefined
          ? `${COMMITTED_MARKETPLACE_PATH} is missing`
          : `${COMMITTED_MARKETPLACE_PATH} differs from release-policy generator output`,
      ],
    };
  }

  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o755 });
  fs.writeFileSync(file, expected, { mode: 0o644 });

  return { file, drift: [] };
};
