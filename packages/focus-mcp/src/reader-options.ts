import type { input, success } from "./schema.js";
import type { z } from "zod/v4";

export interface ReaderOptions {
  enabled: boolean;
  prefixRatio: number;
  minWordLength: number;
}

export type ReaderInput = z.output<typeof input>;

export const DEFAULT_OPTIONS: Readonly<ReaderOptions> = Object.freeze({
  enabled: true,
  prefixRatio: 0.5,
  minWordLength: 3,
});

export type ReaderResult = z.output<typeof success>;

export const resolveOptions = (options: ReaderInput["options"]): ReaderOptions => ({
  enabled: options?.enabled ?? DEFAULT_OPTIONS.enabled,
  prefixRatio: options?.prefixRatio ?? DEFAULT_OPTIONS.prefixRatio,
  minWordLength: options?.minWordLength ?? DEFAULT_OPTIONS.minWordLength,
});
