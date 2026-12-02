import { AdmissionController } from "./admission.js";
import { FORMATTER_VERSION, SERVICE_VERSION } from "./build-info.generated.js";
import {
  MAX_RESULT_BYTES,
  ReaderContractError,
  parseReaderInput,
  type ReaderErrorResult,
  type ReaderResult,
  type ReaderToolOutput,
} from "./contracts.js";
import type { Formatter } from "./format.js";

export { FORMATTER_VERSION, SERVICE_VERSION };
const defaultAdmission = new AdmissionController({
  workers: 2,
  maxQueued: 8,
  queueTimeoutMs: 5_000,
  executionTimeoutMs: 3_000,
  deadlineMs: 8_000,
});
type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: ReaderToolOutput;
  isError: boolean;
};

const failure = (error: unknown): ToolResult => {
  const known =
    error instanceof ReaderContractError
      ? error
      : new ReaderContractError("unavailable", "Reader is temporarily unavailable.");
  const detail: ReaderErrorResult["error"] = { code: known.code, message: known.message };
  if (known.retryAfterMs !== undefined)
    detail.retryAfterMs = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, known.retryAfterMs));
  return {
    isError: true,
    structuredContent: { schemaVersion: 1, ok: false, error: detail },
    content: [{ type: "text", text: known.message }],
  };
};

export function createToolHandler(formatter: Formatter, admission = defaultAdmission) {
  return async (raw: unknown, signal?: AbortSignal): Promise<ToolResult> => {
    try {
      const { markdown, options } = parseReaderInput(raw);
      const core = await admission.run(() => formatter(markdown, options, signal), signal);
      if (core.skippedReason && !["disabled", "unsafe-markdown"].includes(core.skippedReason))
        throw new ReaderContractError("unavailable", "Formatter contract failed.");
      const result: ReaderResult = {
        schemaVersion: 1,
        ok: true,
        markdown: core.markdown,
        options,
        changed: core.changed,
        inputBytes: Buffer.byteLength(markdown),
        outputBytes: Buffer.byteLength(core.markdown),
        formatterVersion: FORMATTER_VERSION,
        serviceVersion: SERVICE_VERSION,
      };
      if (core.skippedReason === "disabled" || core.skippedReason === "unsafe-markdown")
        result.skippedReason = core.skippedReason;
      if (Buffer.byteLength(JSON.stringify(result)) > MAX_RESULT_BYTES)
        throw new ReaderContractError("output-too-large", "Formatted result exceeds 2 MiB.");
      const state = result.skippedReason
        ? `Formatting skipped: ${result.skippedReason}.`
        : result.changed
          ? "Formatting applied."
          : "Text is unchanged.";
      return {
        isError: false,
        structuredContent: result,
        content: [{ type: "text", text: state }],
      };
    } catch (error) {
      return failure(error);
    }
  };
}
