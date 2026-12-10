import { allowedDispositions } from "../lib/legacy-lineage-dispositions.mjs";
import { isText } from "../lib/legacy-lineage-values.mjs";

const validateDisposition = function validateDisposition(entry, label, errors) {
  if (!allowedDispositions.has(entry.disposition)) {
    errors.push(`${label}: disposition must be preserved, adapted, or explicitly-rejected`);
  }

  if (!isText(entry.rationale) || entry.rationale.trim().length < 20) {
    errors.push(`${label}: rationale must state the reviewed no-loss disposition`);
  }

  if (entry.disposition === "explicitly-rejected" && !/reject/iu.test(entry.rationale)) {
    errors.push(`${label}: explicitly rejected content must state why it is rejected`);
  }
};

export const validateUnitMetadata = function validateUnitMetadata(
  entry,
  label,
  sourceCodeBlocks,
  errors,
) {
  const expectedKind = sourceCodeBlocks > 0 ? "example" : "guidance";

  if (entry.kind !== expectedKind) {
    errors.push(`${label}: kind must be ${expectedKind} for the locked line range`);
  }

  if (!isText(entry.summary) || entry.summary.trim().length < 8) {
    errors.push(`${label}: summary must be a non-empty reviewed short description`);
  }

  validateDisposition(entry, label, errors);
};
