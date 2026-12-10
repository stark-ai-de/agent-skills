import type { ReaderOptions } from "./reader-options.js";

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
