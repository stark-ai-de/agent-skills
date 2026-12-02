import type { BionicOptions } from "./options.js";

const isBoolean = (value: boolean) => value === true || value === false;

export const areValidOptions = (options: Readonly<BionicOptions>): boolean =>
  isBoolean(options.enabled) &&
  Number.isFinite(options.prefixRatio) &&
  options.prefixRatio >= 0.1 &&
  options.prefixRatio <= 0.9 &&
  Number.isSafeInteger(options.minWordLength) &&
  options.minWordLength >= 2;
