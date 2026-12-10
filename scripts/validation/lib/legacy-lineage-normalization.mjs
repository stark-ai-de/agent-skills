import { stripRepeatedLineWrappers } from "./legacy-evidence-wrappers.mjs";
import { decodeCommonMarkCharacterReferences } from "./legacy-markdown-entities.mjs";
import { normalize } from "./legacy-lineage-values.mjs";
import { protectMatchedCodeSpans } from "./legacy-markdown-code-protection.mjs";
import { stripCommonMarkRawHtml } from "./legacy-markdown-inline-html.mjs";
import { renderLinksAndRemoveImages } from "./legacy-markdown-links.mjs";

const stripNestedBlockquotes = function stripNestedBlockquotes(line) {
  let result = line;

  while (/^[ \t]{0,3}>[ \t]?/u.test(result)) {
    result = result.replace(/^[ \t]{0,3}>[ \t]?/u, "");
  }

  return result;
};

const normalizeCommonMarkInlineText = function normalizeCommonMarkInlineText(
  value,
  { processEmphasis, processLinks, removeBackticks },
) {
  const protectedCode = protectMatchedCodeSpans(value);
  let text = stripCommonMarkRawHtml(protectedCode.text);

  for (;;) {
    let next = processLinks ? renderLinksAndRemoveImages(text) : text;

    if (processEmphasis) {
      next = next
        .replaceAll(/\*\*\*(?=\S)(?<content>[^\n]*?\S)\*\*\*/gu, "$<content>")
        .replaceAll(/\*\*(?=\S)(?<content>[^\n]*?\S)\*\*/gu, "$<content>")
        .replaceAll(/\*(?=\S)(?<content>[^\n]*?\S)\*/gu, "$<content>")
        .replaceAll(
          /(?<prefix>^|[^\p{L}\p{N}])___(?=\S)(?<content>[^_\n]*?\S)___(?![\p{L}\p{N}])/gu,
          "$<prefix>$<content>",
        )
        .replaceAll(
          /(?<prefix>^|[^\p{L}\p{N}])__(?=\S)(?<content>[^_\n]*?\S)__(?![\p{L}\p{N}])/gu,
          "$<prefix>$<content>",
        )
        .replaceAll(
          /(?<prefix>^|[^\p{L}\p{N}])_(?=\S)(?<content>[^_\n]*?\S)_(?![\p{L}\p{N}])/gu,
          "$<prefix>$<content>",
        );
    }

    if (next === text) {
      break;
    }

    text = next;
  }

  text = protectedCode.restore(text);

  if (removeBackticks) {
    text = text.replaceAll(/`+/gu, "");
  }

  return text.replaceAll(/\\(?<escaped>[!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/gu, "$<escaped>");
};

const normalizeInputText = function normalizeInputText(value, decodeSerializedWhitespace) {
  let text = String(value).normalize("NFKC").split(/\r?\n/u).map(stripNestedBlockquotes).join("\n");

  if (decodeSerializedWhitespace) {
    text = text.replaceAll(/\\(?:r\\n|n|r|t)/gu, " ");
  }

  return text.replaceAll(/\\(?<escaped>["\\/])/gu, "$<escaped>");
};

export const canonicalEvidenceText = function canonicalEvidenceText(
  value,
  {
    decodeSerializedWhitespace = true,
    preserveUnmatchedBackticks = false,
    processEmphasis = true,
    processLinks = true,
    semantic = false,
  } = {},
) {
  let text = normalizeInputText(value, decodeSerializedWhitespace);

  if (semantic) {
    text = normalizeCommonMarkInlineText(text, {
      processEmphasis,
      processLinks,
      removeBackticks: !preserveUnmatchedBackticks,
    });
  }

  return normalize(text);
};

export const addEvidenceVariants = function addEvidenceVariants(
  forms,
  value,
  decode = decodeCommonMarkCharacterReferences,
) {
  const raw = String(value);

  for (const candidate of new Set([raw, stripRepeatedLineWrappers(raw)])) {
    for (const representation of new Set([candidate, decode(candidate)])) {
      const literal = canonicalEvidenceText(representation);
      const semantic = canonicalEvidenceText(representation, { semantic: true });

      if (literal) {
        forms.add(literal);
      }

      if (semantic) {
        forms.add(semantic);
      }
    }
  }
};
