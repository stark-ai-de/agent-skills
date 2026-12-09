import { isText } from "./legacy-lineage-values.mjs";

const validateVisibleMarker = function validateVisibleMarker(marker, normalized, state) {
  const { countOccurrences, errors, label, sectionForms, seen, target } = state;

  if (!normalized) {
    errors.push(`${label}: target marker must be non-empty`);

    return false;
  }

  if (seen.has(normalized)) {
    errors.push(`${label}: duplicate target marker ${JSON.stringify(marker)}`);

    return false;
  }

  const count = countOccurrences(sectionForms, normalized);

  if (count === 0) {
    errors.push(
      `${target.path}: target section ${JSON.stringify(target.heading)} is missing marker ${JSON.stringify(marker)}`,
    );

    return false;
  }

  if (count !== 1) {
    errors.push(
      `${target.path}: target marker ${JSON.stringify(marker)} must appear exactly once in the visible target section; found ${count}`,
    );

    return false;
  }

  return true;
};

const authorizeLegacyMarker = function authorizeLegacyMarker(marker, state) {
  const {
    authorized,
    canonicalFingerprint,
    countOccurrences,
    errors,
    fingerprints,
    sectionForms,
    target,
    variants,
  } = state;

  const matches = [...variants(marker)].filter((fingerprint) => fingerprints.has(fingerprint));

  if (matches.length === 0) {
    return true;
  }

  const count = countOccurrences(sectionForms, canonicalFingerprint(marker));

  if (count !== 1) {
    errors.push(
      `${target.path}: explicitly authorized legacy material marker ${JSON.stringify(marker)} must appear exactly once in the visible target section; found ${count}`,
    );

    return false;
  }

  for (const fingerprint of matches) {
    authorized.add(fingerprint);
  }

  return true;
};

export const validateTargetMarkers = function validateTargetMarkers(target, sectionForms, options) {
  const state = { ...options, target, sectionForms, authorized: new Set(), seen: new Set() };
  let markersValid = true;

  for (const marker of target.markers) {
    if (!isText(marker)) {
      markersValid = false;
      state.errors.push(`${state.label}: target marker must be a string`);
      continue;
    }

    const normalized = state.canonicalText(marker, { semantic: true });
    const visible = validateVisibleMarker(marker, normalized, state);
    const authorized = authorizeLegacyMarker(marker, state);
    markersValid = visible && authorized && markersValid;
    state.seen.add(normalized);
  }

  return { markersValid, authorizedMarkers: state.authorized };
};
