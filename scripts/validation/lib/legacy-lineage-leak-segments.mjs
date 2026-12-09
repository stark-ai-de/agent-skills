import { evidenceForms } from "./legacy-lineage-structured-evidence.mjs";

export const legacySourceSegmentWidth = 96;

export const leakSegments = function leakSegments(value) {
  const width = legacySourceSegmentWidth;
  const segments = [];

  for (const text of evidenceForms(value)) {
    for (let offset = 0; offset + width <= text.length; offset += 1) {
      segments.push(text.slice(offset, offset + width));
    }
  }

  return [...new Set(segments)];
};

export const containsLeakSegment = function containsLeakSegment(value, segments) {
  const width = legacySourceSegmentWidth;

  for (const text of evidenceForms(value)) {
    for (let offset = 0; offset + width <= text.length; offset += 1) {
      if (segments.has(text.slice(offset, offset + width))) {
        return true;
      }
    }
  }

  return false;
};
