import type { BionicOptions } from "./options.js";

interface OptionValues {
  enabled?: unknown;
  prefixRatio?: unknown;
  minWordLength?: unknown;
}

const isRecord = (value: unknown): value is OptionValues =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const areValidOptions = (options: unknown): options is Readonly<BionicOptions> =>
  isRecord(options) &&
  typeof options.enabled === "boolean" &&
  typeof options.prefixRatio === "number" &&
  options.prefixRatio >= 0.1 &&
  options.prefixRatio <= 0.9 &&
  typeof options.minWordLength === "number" &&
  Number.isSafeInteger(options.minWordLength) &&
  options.minWordLength >= 2;
