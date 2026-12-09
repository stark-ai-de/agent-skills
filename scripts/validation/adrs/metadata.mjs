const allowedStatusValues = new Set([
  "Proposed",
  "Accepted",
  "Superseded",
  "Deprecated",
  "Rejected",
]);

const categories = [
  "governance",
  "agent-lifecycle",
  "repository-architecture",
  "frontend",
  "backend",
  "runtime-platform",
  "security-data",
  "stack-tooling",
  "quality-delivery",
];

const allowedCategoryValues = new Set(categories);

const metadataFields = [
  "ID",
  "Title",
  "Status",
  "Date",
  "Owner",
  "Scope",
  "Category",
  "Tags",
  "Applies when",
  "Adoptable",
  "Variant",
  "Canonical variant",
  "Supersedes",
  "Superseded by",
  "Guide verified",
  "Gist",
];

export const adrMetadataPolicy = {
  allowedStatuses: allowedStatusValues,
  allowedCategories: allowedCategoryValues,
  categories,
  metadataFields,
};

const validateRequiredFields = function validateRequiredFields(
  metadata,
  { allowedStatuses, allowedCategories },
  addError,
) {
  if (!allowedStatuses.has(metadata.Status)) {
    addError(`invalid Status "${metadata.Status}"`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/u.test(metadata.Date ?? "")) {
    addError(`Date must use YYYY-MM-DD`);
  }

  if (!metadata.Owner) {
    addError(`Owner must not be empty`);
  }

  if (metadata.Scope !== "repository") {
    addError(`Scope must be repository`);
  }

  if (!allowedCategories.has(metadata.Category)) {
    addError(`invalid Category "${metadata.Category}"`);
  }
};

const validateTags = function validateTags(metadata, addError) {
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*(?:, [a-z0-9]+(?:-[a-z0-9]+)*)*$/u.test(metadata.Tags ?? "")) {
    const tags = metadata.Tags.split(", ");

    if (new Set(tags).size !== tags.length) {
      addError(`Tags contains duplicates`);
    }
  } else {
    addError(`Tags must be unique lower-kebab values separated by comma-space`);
  }
};

const validateVariantFields = function validateVariantFields(metadata, variantLabel, addError) {
  if (!metadata["Applies when"]) {
    addError(`Applies when must not be empty`);
  }

  if (metadata.Adoptable !== "false") {
    addError(`repository ADRs must use Adoptable: false`);
  }

  if (metadata.Variant !== variantLabel) {
    addError(`Variant must match the filename suffix`);
  }

  if (metadata["Canonical variant"] !== "Long") {
    addError(`Canonical variant must be Long`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/u.test(metadata["Guide verified"] ?? "")) {
    addError(`Guide verified must use YYYY-MM-DD`);
  }

  if (!metadata.Gist) {
    addError(`Gist must not be empty`);
  }
};

export const validateMetadata = function validateMetadata(
  metadata,
  variantLabel,
  policy,
  addError,
) {
  validateRequiredFields(metadata, policy, addError);
  validateTags(metadata, addError);
  validateVariantFields(metadata, variantLabel, addError);
};
