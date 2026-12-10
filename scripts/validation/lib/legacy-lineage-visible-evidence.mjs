import { addEvidenceVariants } from "./legacy-lineage-normalization.mjs";
import { decodeReferencesOutsideCodeSpans } from "./legacy-markdown-code-references.mjs";

export const visibleMarkerForms = function visibleMarkerForms(value) {
  const forms = new Set();
  addEvidenceVariants(forms, value.toString("utf-8"), decodeReferencesOutsideCodeSpans);

  return [...forms].filter(Boolean);
};

const countOccurrences = function countOccurrences(text, needle) {
  if (!needle) {
    return 0;
  }

  let count = 0;
  let offset = 0;

  while ((offset = text.indexOf(needle, offset)) !== -1) {
    count += 1;
    offset += 1;
  }

  return count;
};

export const fingerprintOccurrenceCountInForms = function fingerprintOccurrenceCountInForms(
  forms,
  fingerprint,
) {
  return Math.max(0, ...forms.map((text) => countOccurrences(text, fingerprint)));
};
