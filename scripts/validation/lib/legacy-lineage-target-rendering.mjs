import { canonicalEvidenceText } from "./legacy-lineage-normalization.mjs";
import { decodeReferencesOutsideCodeSpans } from "./legacy-markdown-code-references.mjs";
import {
  protectFencedCodeBlocks,
  protectMatchedCodeSpans,
} from "./legacy-markdown-code-protection.mjs";
import { stripTargetRawHtmlRegions } from "./legacy-markdown-inline-html.mjs";
import { renderLinksAndRemoveImages } from "./legacy-markdown-links.mjs";
import { stripLinkReferenceDefinitions } from "./legacy-markdown-references.mjs";

const normalizeUnambiguousTargetEmphasis = function normalizeUnambiguousTargetEmphasis(value) {
  let text = value;

  for (;;) {
    const next = text
      .replaceAll(
        /(?<prefix>^|[ \t\n])(?<delimiter>\*{1,3})(?=\S)(?<content>[^\n]*?\S)\k<delimiter>(?=$|[ \t\n.,;:!?)}\]])/gu,
        "$<prefix>$<content>",
      )
      .replaceAll(
        /(?<prefix>^|[ \t\n])(?<delimiter>_{1,3})(?=\S)(?<content>[^_\n]*?\S)\k<delimiter>(?=$|[ \t\n.,;:!?)}\]])/gu,
        "$<prefix>$<content>",
      );

    if (next === text) {
      return text;
    }

    text = next;
  }
};

export const targetMarkerForms = function targetMarkerForms(value, markers) {
  const forms = new Set();
  const raw = value.toString("utf-8");
  const reserved = [raw, ...markers.map(String)];
  let boundaryIndex = 0;
  let excludedBoundary;

  do {
    excludedBoundary = `\0legacy-target-boundary:${boundaryIndex}\0`;
    boundaryIndex += 1;
  } while (reserved.some((candidate) => candidate.includes(excludedBoundary)));

  for (const candidate of [raw]) {
    const protectedFences = protectFencedCodeBlocks(candidate);
    const protectedCode = protectMatchedCodeSpans(protectedFences.text);

    const withoutHiddenBlocks = stripTargetRawHtmlRegions(
      stripLinkReferenceDefinitions(protectedCode.text, excludedBoundary),
      excludedBoundary,
    );

    const visibleLinks = renderLinksAndRemoveImages(withoutHiddenBlocks, {
      excludedBoundary,
    });

    const structural = normalizeUnambiguousTargetEmphasis(visibleLinks);

    const rendered = protectedFences.restore(
      decodeReferencesOutsideCodeSpans(protectedCode.restore(structural), {
        stripMatchedCodeDelimiters: true,
      }),
    );

    const unescaped = rendered.replaceAll(
      /\\(?<escaped>[!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/gu,
      "$<escaped>",
    );

    const literal = canonicalEvidenceText(unescaped, {
      decodeSerializedWhitespace: false,
    });

    if (literal) {
      forms.add(literal);
    }
  }

  return [...forms];
};
