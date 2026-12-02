import { readFileSync } from "node:fs";
import { transformMarkdown } from "./core/markdown.js";
import type { FormattingOptions } from "./install/target-types.js";

export const DEFAULT_FORMATTING_OPTIONS: Readonly<FormattingOptions> = Object.freeze({
  prefixRatio: 0.5,
  minWordLength: 3,
});

export const createFallbackPrompt = (
  options: FormattingOptions = DEFAULT_FORMATTING_OPTIONS,
): string => {
  const template = readFileSync(
    new URL("../assets/fallback-prompt.md", import.meta.url),
    "utf-8",
  ).trimEnd();

  const render = (word: string) =>
    transformMarkdown(word, { enabled: true, ...options }, { isStreaming: false }).markdown;

  return template
    .replace(/at least \d+ characters/u, `at least ${options.minWordLength} characters`)
    .replace(
      /approximately [\d.]+%/u,
      `approximately ${Number((options.prefixRatio * 100).toFixed(8))}%`,
    )
    .replace(
      /\(for example: [^)]+\)/u,
      `(for example: ${render("reading")} and ${render("preference")})`,
    );
};

export const managedPromptBlock = (options: FormattingOptions): string =>
  `<!-- stark-ai:bionic-reading:start schema=1 -->\n${createFallbackPrompt(options)}\n<!-- stark-ai:bionic-reading:end -->`;
