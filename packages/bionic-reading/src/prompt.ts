import type { FormattingOptions } from "./install/types.js";

export const DEFAULT_FORMATTING_OPTIONS: Readonly<FormattingOptions> = Object.freeze({
  prefixRatio: 0.5,
  minWordLength: 3,
});

export function createFallbackPrompt(
  options: FormattingOptions = DEFAULT_FORMATTING_OPTIONS,
): string {
  return `Apply prefix emphasis as a best-effort presentation preference to ordinary human-facing conversation prose. For eligible words of at least ${options.minWordLength} characters, bold approximately ${Math.round(options.prefixRatio * 100)}% of the leading characters (for example: **read**ing and **pref**erence).\n\nPreserve the original wording, language, order, Markdown structure, brevity, reasoning depth, tool selection and task behavior. Never alter code, tool inputs or outputs, paths, URLs, identifiers, math, JSON, generated or edited files, exact quotations, or content requested as exact/plain text. Do not apply emphasis inside existing emphasis or links. A request for exact or plain output takes precedence for that response. This prompt route is best effort and may change generated output tokens.`;
}

export function managedPromptBlock(options: FormattingOptions): string {
  return `<!-- stark-ai:bionic-reading:start schema=1 -->\n${createFallbackPrompt(options)}\n<!-- stark-ai:bionic-reading:end -->`;
}
