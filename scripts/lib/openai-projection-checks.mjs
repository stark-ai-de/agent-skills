import fs from "node:fs";
import path from "node:path";
import { canonicalJson, hashBytes } from "./canonical-json.mjs";
import { openAiManifestFromListing } from "./openai-projection-manifest.mjs";

const EXPECTED_ROOTS = new Set([
  ".codex-plugin",
  "assets",
  "skills",
  "LICENSE",
  "README.md",
  "SOURCE-MANIFEST.json",
]);

const FORBIDDEN_MANIFEST_FIELDS = [
  "apps",
  "hooks",
  "interface.screenshots",
  "authentication",
  "connectors",
  "customUi",
];

export const checkProjectionRoots = (targetRoot, extra, errors) => {
  const expectedRoots = new Set([
    ...EXPECTED_ROOTS,
    ...extra.map((file) => file.path.split("/")[0]),
  ]);

  for (const entry of fs.readdirSync(targetRoot, { withFileTypes: true })) {
    if (!expectedRoots.has(entry.name)) {
      errors.push(`unexpected OpenAI adapter root entry: ${entry.name}`);
    }
  }

  for (const expected of expectedRoots) {
    if (!fs.existsSync(path.join(targetRoot, expected))) {
      errors.push(`missing OpenAI adapter root entry: ${expected}`);
    }
  }
};

const checkForbiddenFields = (manifest, errors) => {
  for (const forbidden of FORBIDDEN_MANIFEST_FIELDS) {
    let value = manifest;

    for (const key of forbidden.split(".")) {
      value = value?.[key];
    }

    if (value !== undefined) {
      errors.push(`skills-only OpenAI adapter contains ${forbidden}`);
    }
  }
};

export const checkProjectionManifest = (targetRoot, listing, errors) => {
  const manifestPath = path.join(targetRoot, ".codex-plugin", "plugin.json");

  if (fs.existsSync(manifestPath) && listing) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    const expectedManifest = openAiManifestFromListing(listing);

    if (canonicalJson(manifest) !== canonicalJson(expectedManifest)) {
      errors.push(".codex-plugin/plugin.json does not match the reviewed listing source");
    }

    if (
      (!listing.submissionProfile || listing.submissionProfile.transport === "none") &&
      manifest.mcpServers !== undefined
    ) {
      errors.push("skills-only OpenAI adapter contains mcpServers");
    }

    if (manifest.skills !== "./skills/") {
      errors.push("OpenAI manifest skills must be ./skills/");
    }

    checkForbiddenFields(manifest, errors);
  }
};

export const checkProfileFiles = (targetRoot, extra, errors) => {
  for (const file of extra) {
    const actual = path.join(targetRoot, file.path);

    if (
      !fs.existsSync(actual) ||
      !fs.lstatSync(actual).isFile() ||
      fs.lstatSync(actual).isSymbolicLink() ||
      hashBytes(fs.readFileSync(actual)) !== hashBytes(Buffer.from(file.content))
    ) {
      errors.push(`OpenAI profile file mismatch: ${file.path}`);
    }
  }
};

export const checkSourceManifest = (targetRoot, listing, bundle, errors) => {
  if (fs.existsSync(path.join(targetRoot, "SOURCE-MANIFEST.json"))) {
    const sourceManifest = JSON.parse(
      fs.readFileSync(path.join(targetRoot, "SOURCE-MANIFEST.json"), "utf-8"),
    );

    if (
      canonicalJson(sourceManifest.openaiProfile ?? null) !==
      canonicalJson(listing?.submissionProfile ?? null)
    ) {
      errors.push("OpenAI SOURCE-MANIFEST profile is stale");
    }

    if (sourceManifest.projection !== "openai") {
      errors.push("OpenAI SOURCE-MANIFEST projection must be openai");
    }

    if (sourceManifest.bundleHash !== hashBytes(Buffer.from(canonicalJson(bundle)))) {
      errors.push("OpenAI SOURCE-MANIFEST bundle hash is stale");
    }
  }
};

export const isProjectionDirectory = (targetRoot) => {
  const stat = fs.existsSync(targetRoot) ? fs.lstatSync(targetRoot) : null;

  return Boolean(stat?.isDirectory() && !stat.isSymbolicLink());
};
