import { isIsoDate } from "../lib/markdown-contract.mjs";

const variantLabels = new Map([
  ["short", "Short"],
  ["long", "Long"],
  ["guide", "Guide"],
]);

export const validateMetadataDates = (rel, metadata, fail) => {
  for (const field of ["Date", "Guide verified"]) {
    if (!isIsoDate(metadata.get(field))) {
      fail(`${rel}: ${field} must be a real ISO date (YYYY-MM-DD)`);
    }
  }
};

const validateMetadataContent = (rel, metadata, fail) => {
  for (const field of ["Applies when", "Gist"]) {
    if (!metadata.get(field)?.trim()) {
      fail(`${rel}: ${field} must be non-empty`);
    }
  }

  const tags = metadata.get("Tags") ?? "";

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*(?:, [a-z0-9]+(?:-[a-z0-9]+)*)*$/u.test(tags)) {
    fail(`${rel}: Tags must be a non-empty, comma-space-separated list of lowercase kebab tags`);
  }
};

export const validateVariantMetadata = (rel, metadata, variant, fail) => {
  if (metadata.get("Variant") !== variantLabels.get(variant)) {
    fail(`${rel}: Variant must match the .${variant}.md filename`);
  }

  if (metadata.get("Canonical variant") !== "Long") {
    fail(`${rel}: Canonical variant must be Long`);
  }

  validateMetadataContent(rel, metadata, fail);
};
