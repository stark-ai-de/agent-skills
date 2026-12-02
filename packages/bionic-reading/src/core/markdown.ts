import type { BionicOptions, RenderContext, TransformResult } from "./options.js";
import { MAX_MARKDOWN_BYTES } from "./options.js";
import { collectSourceEdits, containsAmbiguousText, parser } from "./markdown-ast.js";
import { applyEdits, isStructurallySafe } from "./markdown-safety.js";
import { areValidOptions } from "./validate-options.js";

const unchanged = (
  markdown: string,
  skippedReason: NonNullable<TransformResult["skippedReason"]>,
): TransformResult => ({ markdown, changed: false, skippedReason });

const preflight = (
  markdown: string,
  options: Readonly<BionicOptions>,
  context: Readonly<RenderContext>,
): TransformResult | undefined => {
  if (!areValidOptions(options)) {
    return unchanged(markdown, "invalid-options");
  }

  if (!options.enabled) {
    return unchanged(markdown, "disabled");
  }

  if (context.isStreaming) {
    return unchanged(markdown, "streaming");
  }

  if (Buffer.byteLength(markdown, "utf-8") > MAX_MARKDOWN_BYTES) {
    return unchanged(markdown, "size-limit");
  }

  return /\\\(|\\\)|\\\[|\\\]/u.test(markdown)
    ? unchanged(markdown, "unsafe-markdown")
    : undefined;
};

export const transformMarkdown = (
  markdown: string,
  options: Readonly<BionicOptions>,
  context: Readonly<RenderContext>,
): TransformResult => {
  const skipped = preflight(markdown, options, context);

  if (skipped !== undefined) {
    return skipped;
  }

  try {
    const original = parser.parse(markdown);

    if (containsAmbiguousText(original, markdown)) {
      return unchanged(markdown, "unsafe-markdown");
    }

    const edits = collectSourceEdits(original, markdown, options);

    if (edits.length === 0) {
      return { markdown, changed: false };
    }

    const { candidate, spans } = applyEdits(markdown, edits);
    const reparsed = parser.parse(candidate);

    return isStructurallySafe(original, reparsed, spans)
      ? { markdown: candidate, changed: true }
      : unchanged(markdown, "unsafe-markdown");
  } catch {
    return unchanged(markdown, "unsafe-markdown");
  }
};
