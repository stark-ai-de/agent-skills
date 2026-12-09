const validateTags = function validateTags(metadata, rel, fail) {
  const tags = metadata.get("Tags") ?? "";

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*(?:, [a-z0-9]+(?:-[a-z0-9]+)*)*$/u.test(tags)) {
    fail(`${rel}: Tags must be a non-empty, comma-space-separated list of lowercase kebab tags`);
  }
};

export const validateCommonTripletMetadata = function validateCommonTripletMetadata({
  metadata,
  variant,
  rel,
  fail,
  variantLabels,
}) {
  if (metadata.get("Variant") !== variantLabels.get(variant)) {
    fail(`${rel}: Variant must match the .${variant}.md filename`);
  }

  if (metadata.get("Canonical variant") !== "Long") {
    fail(`${rel}: Canonical variant must be Long`);
  }

  if (!metadata.get("Applies when")?.trim()) {
    fail(`${rel}: Applies when must be non-empty`);
  }

  if (!metadata.get("Gist")?.trim()) {
    fail(`${rel}: Gist must be non-empty`);
  }

  validateTags(metadata, rel, fail);
};

export const validateTripletIdentity = function validateTripletIdentity(context) {
  const { metadata, expectedId, titleMatch, rel, fail } = context;

  if (metadata.get("ID") !== expectedId) {
    fail(`${rel}: ID must be ${expectedId}`);
  }

  if (titleMatch?.[1] !== expectedId) {
    fail(`${rel}: heading ID must be ${expectedId}`);
  }

  if (titleMatch && metadata.get("Title") !== titleMatch[2]) {
    fail(`${rel}: Title metadata must match the H1 title byte-for-byte`);
  }
};

export const validateTripletDatesAndOwner = function validateTripletDatesAndOwner(context) {
  const { metadata, rel, fail, isIsoDate } = context;

  for (const field of ["Date", "Guide verified"]) {
    if (!isIsoDate(metadata.get(field))) {
      fail(`${rel}: ${field} must be a real ISO date (YYYY-MM-DD)`);
    }
  }

  if (metadata.get("Owner") !== "stark-ai-de") {
    fail(`${rel}: Owner must be stark-ai-de`);
  }
};

export const validateTripletConsistency = function validateTripletConsistency(
  records,
  fields,
  label,
  fail,
) {
  const baseline = records.find((record) => record.variant === "long") ?? records[0];

  if (!baseline) {
    return;
  }

  for (const record of records) {
    for (const field of fields) {
      if (record.metadata.get(field) !== baseline.metadata.get(field)) {
        fail(
          `${record.rel}: ${field} metadata drifts from ${baseline.rel}; only Variant may differ within ${label}`,
        );
      }
    }
  }
};
