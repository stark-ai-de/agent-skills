import type { ReaderInput, ReaderOptions, ReaderResult } from "../contracts.js";

const exact = (value: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
function parseOptions(
  value: unknown,
  partial: boolean,
): Partial<ReaderOptions> | ReaderOptions | undefined {
  if (!object(value) || !exact(value, ["enabled", "prefixRatio", "minWordLength"])) return;
  if ((!partial || value.enabled !== undefined) && typeof value.enabled !== "boolean") return;
  if (
    (!partial || value.prefixRatio !== undefined) &&
    (typeof value.prefixRatio !== "number" ||
      !Number.isFinite(value.prefixRatio) ||
      value.prefixRatio < 0.1 ||
      value.prefixRatio > 0.9)
  )
    return;
  if (
    (!partial || value.minWordLength !== undefined) &&
    (typeof value.minWordLength !== "number" ||
      !Number.isSafeInteger(value.minWordLength) ||
      value.minWordLength < 2)
  )
    return;
  return value as Partial<ReaderOptions> | ReaderOptions;
}

export function parseBridgeInput(value: unknown): ReaderInput | undefined {
  if (
    !object(value) ||
    !exact(value, ["markdown", "options"]) ||
    typeof value.markdown !== "string"
  )
    return;
  if (new TextEncoder().encode(value.markdown).byteLength > 256 * 1024) return;
  const options = value.options === undefined ? undefined : parseOptions(value.options, true);
  if (value.options !== undefined && !options) return;
  return options ? { markdown: value.markdown, options } : { markdown: value.markdown };
}

export function parseBridgeResult(value: unknown): ReaderResult | undefined {
  if (
    !object(value) ||
    value.schemaVersion !== 1 ||
    value.ok !== true ||
    typeof value.markdown !== "string" ||
    typeof value.changed !== "boolean" ||
    typeof value.inputBytes !== "number" ||
    !Number.isSafeInteger(value.inputBytes) ||
    typeof value.outputBytes !== "number" ||
    !Number.isSafeInteger(value.outputBytes) ||
    typeof value.formatterVersion !== "string" ||
    typeof value.serviceVersion !== "string"
  )
    return;
  const options = parseOptions(value.options, false);
  if (!options) return;
  if (
    value.skippedReason !== undefined &&
    value.skippedReason !== "disabled" &&
    value.skippedReason !== "unsafe-markdown"
  )
    return;
  return value as unknown as ReaderResult;
}
