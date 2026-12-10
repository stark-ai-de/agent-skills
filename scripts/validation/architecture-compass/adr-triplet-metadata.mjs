import { validateMetadataDates } from "./triplet-metadata.mjs";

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
  const { metadata, rel, fail } = context;

  validateMetadataDates(rel, metadata, fail);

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
