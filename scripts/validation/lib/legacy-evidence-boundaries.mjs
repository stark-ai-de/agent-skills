import { stripStructuredStreamWrappers } from "./legacy-evidence-wrappers.mjs";

const separatorBoundaries = (parts, separatorLength) => {
  const boundaries = [];
  let end = parts[0].length;

  for (const part of parts.slice(1)) {
    const start = end;
    end += separatorLength;
    boundaries.push({ start, end });
    end += part.length;
  }

  return boundaries;
};

const countBoundaryCrossings = (parts, separator, fingerprint) => {
  if (parts.length < 2 || !fingerprint) {
    return 0;
  }

  const text = parts.join(separator);
  const boundaries = separatorBoundaries(parts, separator.length);
  let count = 0;
  let offset = text.indexOf(fingerprint);

  while (offset !== -1) {
    const start = offset;
    const end = start + fingerprint.length;

    if (boundaries.some((boundary) => start < boundary.end && end > boundary.start)) {
      count += 1;
    }

    offset = text.indexOf(fingerprint, start + 1);
  }

  return count;
};

const normalizationOptions = [
  { decodeReferences: false, semantic: false },
  { decodeReferences: false, semantic: true },
  { decodeReferences: true, semantic: false },
  { decodeReferences: true, semantic: true },
];

const maximumForStream = (values, fingerprint, normalizePart) => {
  let maximum = 0;

  for (const options of normalizationOptions) {
    const parts = values.map((value) => normalizePart(value, options));
    maximum = Math.max(
      maximum,
      countBoundaryCrossings(parts, " ", fingerprint),
      countBoundaryCrossings(parts, "", fingerprint),
    );
  }

  return maximum;
};

export const structuredBoundaryOccurrenceCount = (streams, fingerprint, normalizePart) => {
  let maximum = 0;

  for (const values of streams.values()) {
    maximum = Math.max(
      maximum,
      maximumForStream(values, fingerprint, normalizePart),
      maximumForStream(stripStructuredStreamWrappers(values), fingerprint, normalizePart),
    );
  }

  return maximum;
};
