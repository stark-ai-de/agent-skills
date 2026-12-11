import Ajv2020 from "ajv/dist/2020.js";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { hashBytes } from "./canonical-json.mjs";
import {
  assertNoUntrackedReleaseInputs,
  listTrackedBlobs,
  normalizedGitFileMode,
} from "./git-index.mjs";
import { LISTING_PATH } from "./openai-listing.mjs";
import { comparePosixPaths } from "./projection-tree.mjs";
import { descriptorSchemaPath, developerDescriptorPath } from "./plugin-source-reader.mjs";

const sharedInputs = [
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "packages/skill-metadata-mcp/src",
  "packages/skill-metadata-mcp/rules",
  "packages/skill-metadata-mcp/package.json",
  "packages/skill-metadata-mcp/build.mjs",
  "scripts/lib/metadata-mcp-build.mjs",
  "scripts/lib/ssh-runtime-artifact.mjs",
  "vendor/ssh-manager/runtime",
  "skills",
  "scripts/vendor",
  LISTING_PATH,
  "LICENSE",
  "site/public/logo.png",
  "site/public/logo-dark.png",
  "plugin-sources/stark-ai-developer/assets/chatgpt-composer-icon-light.png",
  "plugin-sources/stark-ai-developer/assets/chatgpt-composer-icon-dark.png",
];

export const sourceTreeInputs = (root) => {
  const descriptor = developerDescriptorPath(root);
  return [
    "plugin-sources/registry.json",
    descriptor,
    descriptorSchemaPath(descriptor),
    ...sharedInputs,
  ];
};

export const SOURCE_TREE_HASH_RECIPE = `For each Git-tracked blob under the registry, selected Developer descriptor and schema, and ${sharedInputs.join(", ")} in bytewise lexicographic path order: relative path, NUL, Git-normalized mode 0644 or 0755, NUL, file SHA-256, NUL; then SHA-256. Untracked and ignored files under those roots are rejected.`;

const fileSha256 = function fileSha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
};

export const sourceTreeEntries = function sourceTreeEntries(root, { gitRoot = root } = {}) {
  const resolvedRoot = path.resolve(root);
  const resolvedGitRoot = path.resolve(gitRoot);
  const inputs = sourceTreeInputs(resolvedRoot);
  assertNoUntrackedReleaseInputs(resolvedGitRoot, inputs);

  return inputs
    .flatMap((relativeRoot) =>
      listTrackedBlobs(resolvedGitRoot, relativeRoot).map((blob) => {
        const absolute = path.join(resolvedRoot, blob.path.split("/").join(path.sep));

        return {
          path: blob.path,
          mode: normalizedGitFileMode(resolvedGitRoot, blob.path) === 0o755 ? "0755" : "0644",
          sha256: fileSha256(absolute),
        };
      }),
    )
    .toSorted((left, right) => comparePosixPaths(left.path, right.path));
};

const hashReleaseInputRecords = function hashReleaseInputRecords(entries) {
  const parts = [];

  for (const entry of entries) {
    const mode = entry.mode === "0755" ? "0755" : "0644";
    parts.push(
      Buffer.from(entry.path, "utf-8"),
      Buffer.from([0]),
      Buffer.from(mode, "utf-8"),
      Buffer.from([0]),
      Buffer.from(entry.sha256, "utf-8"),
      Buffer.from([0]),
    );
  }

  return hashBytes(Buffer.concat(parts));
};

export const sourceTreeSha256 = function sourceTreeSha256(root, options) {
  return hashReleaseInputRecords(sourceTreeEntries(root, options));
};

const sha256Hex = /^[a-f0-9]{64}$/u;

const assertDigest = (digest, fieldPath) => {
  assert.match(digest, sha256Hex, `${fieldPath} must be a SHA-256 hex digest`);
};

const isDigestMap = new Ajv2020().compile({ type: "object" });

const assertDigestField = (value, fieldPath) => {
  if (!isDigestMap(value)) {
    assertDigest(value, fieldPath);

    return;
  }

  for (const [name, digest] of Object.entries(value)) {
    assertDigest(digest, `${fieldPath}.${name}`);
  }
};

const isDigestKey = (key) => key === "sha256" || key.endsWith("Sha256");

export const assertEvidenceHashes = function assertEvidenceHashes(value, fieldPath = "") {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      assertEvidenceHashes(item, `${fieldPath}[${index}]`);
    }

    return;
  }

  if (!isDigestMap(value)) {
    return;
  }

  const prefix = fieldPath && `${fieldPath}.`;

  for (const [key, child] of Object.entries(value)) {
    const childPath = `${prefix}${key}`;

    if (isDigestKey(key)) {
      assertDigestField(child, childPath);

      continue;
    }

    assertEvidenceHashes(child, childPath);
  }
};
