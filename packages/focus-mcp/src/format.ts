import { transformMarkdown } from "@stark-ai/bionic-reading";
import type { ReaderOptions } from "./contracts.js";

export interface CoreResult {
  markdown: string;
  changed: boolean;
  skippedReason?: "disabled" | "streaming" | "invalid-options" | "unsafe-markdown" | "size-limit";
}
export type Formatter = (
  markdown: string,
  options: ReaderOptions,
  signal?: AbortSignal,
) => Promise<CoreResult>;

export const formatMarkdown: Formatter = async (markdown, options) =>
  transformMarkdown(markdown, options, { isStreaming: false });
