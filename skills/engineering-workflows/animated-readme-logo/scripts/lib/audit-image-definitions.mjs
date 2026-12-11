import { auditFailure } from "./audit-errors.mjs";
import { indexInRanges } from "./audit-ranges.mjs";
import { normalizeReferenceLabel } from "./audit-markdown-inline.mjs";

const MAX_REFERENCE_DEFINITIONS = 4096;

export const newlineOffsets = function newlineOffsets(text) {
  const offsets = [];

  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) {
    offsets.push(index);
  }

  return offsets;
};

export const lineNumberAt = function lineNumberAt(offsets, index) {
  let low = 0;
  let high = offsets.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if (offsets[middle] < index) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low + 1;
};

export const referenceDefinitions = function referenceDefinitions(markdown, excludedRanges) {
  const definitions = new Map();
  let definitionCount = 0;

  const pattern =
    /^[ \t]{0,3}\[(?<label>(?:\\.|[^\\\]\r\n])+)\]:[ \t]*(?:<(?<angleTarget>[^>\r\n]*)>|(?<bareTarget>\S+))(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^\r\n)]*\)))?[ \t]*$/gmu;

  let match;

  while ((match = pattern.exec(markdown))) {
    if (indexInRanges(match.index, excludedRanges)) {
      continue;
    }

    definitionCount += 1;

    if (definitionCount > MAX_REFERENCE_DEFINITIONS) {
      throw auditFailure(
        `README exceeds the ${MAX_REFERENCE_DEFINITIONS} reference-definition limit`,
        "REFERENCE_DEFINITION_LIMIT",
      );
    }

    const label = normalizeReferenceLabel(match[1]);
    const destination = match[2] ?? match[3];

    if (label && destination !== undefined && !definitions.has(label)) {
      definitions.set(label, destination);
    }
  }

  return definitions;
};
