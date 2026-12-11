import type { ReaderInput, ReaderOptions, ReaderResult } from "../reader-options.js";

export type Caller = (
  args: { markdown: string; options: ReaderOptions },
  signal?: AbortSignal,
) => Promise<ReaderResult>;

export interface ReaderSnapshot {
  original: string | undefined;
  options: ReaderOptions;
  displayMarkdown: string;
  status: string;
  canRecompute: boolean;
  canRetry: boolean;
  canCopyOriginal: boolean;
  canCopyFormatted: boolean;
  loading: boolean;
}

export type ReaderNotification =
  | { kind: "input"; input: ReaderInput }
  | { kind: "result"; result: ReaderResult }
  | { kind: "unavailable" | "invalid" };

export type ReaderEdit =
  | { kind: "enabled"; enabled: boolean }
  | { kind: "ratio"; prefixRatio: number }
  | { kind: "minimum"; minWordLength: number }
  | { kind: "source"; markdown: string }
  | { kind: "reset" };
