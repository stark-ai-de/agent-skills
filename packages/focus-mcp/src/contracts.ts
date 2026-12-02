export const MAX_MARKDOWN_BYTES = 256 * 1024;
export const MAX_HTTP_BYTES = 2 * 1024 * 1024;
export const MAX_RESULT_BYTES = 2 * 1024 * 1024;
export const READER_RESOURCE_URI = "ui://stark-ai-focus/reader/1.0.0.html";
export const TOOL_SCHEMA_VERSION = 1;

export interface ReaderOptions {
  enabled: boolean;
  prefixRatio: number;
  minWordLength: number;
}
export interface ReaderInput {
  markdown: string;
  options?: Partial<ReaderOptions>;
}
export const DEFAULT_OPTIONS: Readonly<ReaderOptions> = Object.freeze({
  enabled: true,
  prefixRatio: 0.5,
  minWordLength: 3,
});

export interface ReaderResult {
  schemaVersion: 1;
  ok: true;
  markdown: string;
  options: ReaderOptions;
  changed: boolean;
  skippedReason?: "disabled" | "unsafe-markdown";
  inputBytes: number;
  outputBytes: number;
  formatterVersion: string;
  serviceVersion: string;
}
export type ReaderErrorCode =
  | "invalid-input"
  | "invalid-options"
  | "input-too-large"
  | "output-too-large"
  | "busy"
  | "timeout"
  | "unavailable";
export interface ReaderErrorResult {
  schemaVersion: 1;
  ok: false;
  error: { code: ReaderErrorCode; message: string; retryAfterMs?: number };
}
export type ReaderToolOutput = ReaderResult | ReaderErrorResult;

export class ReaderContractError extends Error {
  constructor(
    readonly code: ReaderErrorCode,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message.slice(0, 256));
  }
}

const exactKeys = (value: Record<string, unknown>, keys: readonly string[], label: string) => {
  const unknown = Object.keys(value).filter((key) => !keys.includes(key));
  if (unknown.length)
    throw new ReaderContractError(
      label === "options" ? "invalid-options" : "invalid-input",
      `Unknown ${label} field: ${unknown[0]}`,
    );
};

export function parseReaderInput(value: unknown): { markdown: string; options: ReaderOptions } {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ReaderContractError("invalid-input", "Input must be an object.");
  const input = value as Record<string, unknown>;
  exactKeys(input, ["markdown", "options"], "input");
  if (typeof input.markdown !== "string")
    throw new ReaderContractError("invalid-input", "Markdown must be a string.");
  if (Buffer.byteLength(input.markdown, "utf8") > MAX_MARKDOWN_BYTES)
    throw new ReaderContractError(
      "input-too-large",
      "Selected Markdown is too large; the limit is 256 KiB.",
    );
  if (
    input.options !== undefined &&
    (!input.options || typeof input.options !== "object" || Array.isArray(input.options))
  )
    throw new ReaderContractError("invalid-options", "Options must be an object.");
  const supplied = (input.options ?? {}) as Record<string, unknown>;
  exactKeys(supplied, ["enabled", "prefixRatio", "minWordLength"], "options");
  const options = { ...DEFAULT_OPTIONS, ...supplied } as ReaderOptions;
  if (
    typeof options.enabled !== "boolean" ||
    !Number.isFinite(options.prefixRatio) ||
    options.prefixRatio < 0.1 ||
    options.prefixRatio > 0.9 ||
    !Number.isSafeInteger(options.minWordLength) ||
    options.minWordLength < 2
  ) {
    throw new ReaderContractError("invalid-options", "Options are outside the supported bounds.");
  }
  return { markdown: input.markdown, options };
}

export const readerInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["markdown"],
  properties: {
    markdown: { type: "string", maxLength: MAX_MARKDOWN_BYTES },
    options: {
      type: "object",
      additionalProperties: false,
      properties: {
        enabled: { type: "boolean" },
        prefixRatio: { type: "number", minimum: 0.1, maximum: 0.9 },
        minWordLength: { type: "integer", minimum: 2 },
      },
    },
  },
} as const;

export const readerOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "ok"],
  properties: {
    schemaVersion: { const: 1 },
    ok: { type: "boolean" },
    markdown: { type: "string" },
    options: { type: "object" },
    changed: { type: "boolean" },
    skippedReason: { enum: ["disabled", "unsafe-markdown"] },
    inputBytes: { type: "integer" },
    outputBytes: { type: "integer" },
    formatterVersion: { type: "string" },
    serviceVersion: { type: "string" },
    error: { type: "object" },
  },
} as const;
