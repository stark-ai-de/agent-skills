import { AdmissionController } from "./admission.js";
import { FORMATTER_VERSION, SERVICE_VERSION } from "./build-info.generated.js";
import { reserveFormatting } from "./rate-budget.js";
import type { ReserveFormatting } from "./rate-budget.js";
import { MAX_RESULT_BYTES } from "./limits.js";
import { ReaderContractError } from "./reader-errors.js";
import { parseReaderInput } from "./input-contract.js";
import type { ReaderErrorResult, ReaderToolOutput } from "./reader-errors.js";
import type { ReaderResult } from "./reader-options.js";
import type { Formatter } from "./format.js";

export { FORMATTER_VERSION };

export { SERVICE_VERSION };

const defaultAdmission = new AdmissionController({
  workers: 2,
  maxQueued: 8,
  queueTimeoutMs: 5000,
  executionTimeoutMs: 3000,
  deadlineMs: 8000,
});

interface ToolResult extends Record<string, unknown> {
  content: { type: "text"; text: string }[];
  structuredContent: ReaderToolOutput;
  isError: boolean;
}

const failure = (known: ReaderContractError): ToolResult => {
  const detail: ReaderErrorResult["error"] = { code: known.code, message: known.message };

  if (known.retryAfterMs !== undefined) {
    detail.retryAfterMs = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, known.retryAfterMs));
  }

  return {
    isError: true,
    structuredContent: { schemaVersion: 1, ok: false, error: detail },
    content: [{ type: "text", text: known.message }],
  };
};

const summary = (result: ReaderResult) => {
  if (result.skippedReason) {
    return `Formatting skipped: ${result.skippedReason}.`;
  }

  return result.changed ? "Formatting applied." : "Text is unchanged.";
};

const boundedResult = (response: ToolResult) => {
  if (Buffer.byteLength(JSON.stringify(response)) > MAX_RESULT_BYTES) {
    throw new ReaderContractError("output-too-large", "Formatted result exceeds 2 MiB.");
  }

  return response;
};

export const createToolHandler =
  (
    formatter: Formatter,
    admission = defaultAdmission,
    reserve: ReserveFormatting = reserveFormatting,
  ) =>
  async (
    raw: Parameters<typeof parseReaderInput>[0],
    signal?: AbortSignal,
  ): Promise<ToolResult> => {
    try {
      const { markdown, options } = parseReaderInput(raw);

      const core = await admission.run(async (operationSignal) => {
        operationSignal.throwIfAborted();
        await reserve(operationSignal);
        operationSignal.throwIfAborted();

        return await formatter(markdown, options, operationSignal);
      }, signal);

      if (core.skippedReason && !["disabled", "unsafe-markdown"].includes(core.skippedReason)) {
        throw new ReaderContractError("unavailable", "Formatter contract failed.");
      }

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

      if (core.skippedReason === "disabled" || core.skippedReason === "unsafe-markdown") {
        result.skippedReason = core.skippedReason;
      }

      const response: ToolResult = {
        isError: false,
        structuredContent: result,
        content: [{ type: "text", text: summary(result) }],
      };

      return boundedResult(response);
    } catch (error) {
      return failure(
        error instanceof ReaderContractError
          ? error
          : new ReaderContractError("unavailable", "Reader is temporarily unavailable."),
      );
    }
  };
