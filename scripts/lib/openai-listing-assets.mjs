import fs from "node:fs";
import path from "node:path";
import { assertInside } from "./projection-paths.mjs";

const CHATGPT_PLUGIN_BADGE_PATH = "docs/assets/chatgpt-plugin-badge.svg";
const SAFE_RELATIVE_PATH = /^(?!\/)(?!.*\\)(?!.*(?:^|\/)\.{1,2}(?:\/|$)).+$/u;

const relativePathIsSafe = function relativePathIsSafe(value) {
  return Object(value) !== value && String(value) === value && SAFE_RELATIVE_PATH.test(value);
};

export const validateReadmeListingShield = function validateReadmeListingShield(
  root,
  version,
  errors,
) {
  const badgePath = path.join(root, CHATGPT_PLUGIN_BADGE_PATH);
  let badge;

  try {
    badge = fs.readFileSync(badgePath, "utf-8");
  } catch {
    errors.push(`${CHATGPT_PLUGIN_BADGE_PATH} is missing`);

    return;
  }

  const labels = new Set(
    [...badge.matchAll(/<text\b[^>]*>(?<label>[^<]*)<\/text>/gu)].map(
      (match) => match.groups.label,
    ),
  );

  const accessibleName = `ChatGPT plugin ${version}`;

  if (
    !labels.has("ChatGPT") ||
    !labels.has(version) ||
    !badge.includes(`aria-label="${accessibleName}"`) ||
    !badge.includes(`<title>${accessibleName}</title>`)
  ) {
    errors.push(
      `${CHATGPT_PLUGIN_BADGE_PATH} must show ChatGPT and listing.plugin.version ${version}`,
    );
  }
};

const readAsset = function readAsset(root, relativePath, label, errors) {
  if (!relativePathIsSafe(relativePath)) {
    errors.push(`${label} must be a safe repository-relative path`);

    return;
  }

  const assetPath = path.resolve(root, relativePath);

  try {
    assertInside(root, assetPath);
  } catch {
    errors.push(`${label} escapes the repository root or contains a symlinked component`);

    return;
  }

  let stat;

  try {
    stat = fs.lstatSync(assetPath);
  } catch {
    errors.push(`${label} does not exist: ${relativePath}`);

    return;
  }

  if (!stat.isFile() || stat.isSymbolicLink()) {
    errors.push(`${label} must be a regular file: ${relativePath}`);

    return;
  }

  if (stat.size > 5 * 1024 * 1024) {
    errors.push(`${label} exceeds 5 MiB`);
  }

  return fs.readFileSync(assetPath);
};

export const validatePngAsset = (root, relativePath, label, errors) => {
  const bytes = readAsset(root, relativePath, label, errors);

  if (!bytes) {
    return;
  }

  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  if (!bytes.subarray(0, 8).equals(pngSignature) || bytes.length < 24) {
    errors.push(`${label} must be a PNG`);

    return;
  }

  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);

  if (width !== height || width < 48 || width > 4096) {
    errors.push(`${label} must be square and between 48 and 4096 pixels`);
  }
};
