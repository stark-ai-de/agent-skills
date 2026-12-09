import type { input, success } from "./schema.js";

export interface ReaderOptions {
  enabled: boolean;
  prefixRatio: number;
  minWordLength: number;
}

export type ReaderInput = typeof input._output;

export const DEFAULT_OPTIONS: Readonly<ReaderOptions> = Object.freeze({
  enabled: true,
  prefixRatio: 0.5,
  minWordLength: 3,
});

export type ReaderResult = typeof success._output;

export const resolveOptions = (options: ReaderInput["options"]): ReaderOptions => ({
  enabled: options?.enabled ?? DEFAULT_OPTIONS.enabled,
  prefixRatio: options?.prefixRatio ?? DEFAULT_OPTIONS.prefixRatio,
  minWordLength: options?.minWordLength ?? DEFAULT_OPTIONS.minWordLength,
});
