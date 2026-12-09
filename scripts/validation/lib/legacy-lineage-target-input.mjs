import { readRegularFile } from "./legacy-file-read.mjs";
import { hasExactKeys, isText, normalize } from "./legacy-lineage-values.mjs";
import { headingSectionRecords } from "./legacy-markdown-headings.mjs";
import { canonicalNormalizedRelativePath, resolveInside } from "./legacy-paths.mjs";

const targetKeys = ["path", "heading", "markers"];

const recordTarget = function recordTarget(target, label, context) {
  const { canonicalText, errors, seenTargets } = context;

  if (
    !isText(target.path) ||
    !isText(target.heading) ||
    !Array.isArray(target.markers) ||
    !target.markers.every(isText)
  ) {
    return true;
  }

  const record = JSON.stringify([
    target.path,
    normalize(target.heading),
    [
      ...new Set(target.markers.map((marker) => canonicalText(marker, { semantic: true }))),
    ].toSorted(),
  ]);

  if (seenTargets.has(record)) {
    errors.push(`${label}: duplicate target object is not allowed`);

    return false;
  }

  seenTargets.add(record);

  return true;
};

export const validateTargetInput = function validateTargetInput(target, label, context) {
  if (!hasExactKeys(target, targetKeys)) {
    context.errors.push(`${label}: must use the exact target schema`);

    return false;
  }

  if (!recordTarget(target, label, context)) {
    return false;
  }

  if (!canonicalNormalizedRelativePath(target.path) || !resolveInside(context.root, target.path)) {
    context.errors.push(`${label}: path must be a canonical repository-relative POSIX path`);

    return false;
  }

  return true;
};

export const readTargetSection = function readTargetSection(target, label, context) {
  const { decodeUtf8, errors, readWitnesses, root, testOnlyReadPhaseHook, validationRootStat } =
    context;

  const bytes = readRegularFile(root, target.path, errors, {
    purpose: "active lineage target",
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  if (!bytes) {
    return null;
  }

  const text = decodeUtf8(bytes, `${target.path}: active lineage target`, errors);

  if (text === null) {
    return null;
  }

  if (!isText(target.heading) || !normalize(target.heading)) {
    errors.push(`${label}: heading must be non-empty`);

    return null;
  }

  const sections = headingSectionRecords(text, target.heading);

  if (sections.length !== 1) {
    errors.push(
      `${target.path}: target heading ${JSON.stringify(target.heading)} must exist exactly once`,
    );

    return null;
  }

  if (!Array.isArray(target.markers) || target.markers.length === 0) {
    errors.push(`${label}: markers must be non-empty`);

    return null;
  }

  return sections[0];
};
