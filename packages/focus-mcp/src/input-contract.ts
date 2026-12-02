import { input } from "./schema.js";
import { MAX_MARKDOWN_BYTES } from "./limits.js";
import { resolveOptions } from "./reader-options.js";
import { ReaderContractError } from "./reader-errors.js";

export const parseReaderInput = (payload: Parameters<typeof input.safeParse>[0]) => {
  const result = input.safeParse(payload);

  if (!result.success) {
    const [issue] = result.error.issues;
    const code = issue?.path[0] === "options" ? "invalid-options" : "invalid-input";
    const field = code === "invalid-options" ? "options" : "input";
    const message = issue?.code === "unrecognized_keys" ? "Unknown field" : "Invalid value";
    throw new ReaderContractError(code, `${message} in Reader ${field}.`);
  }

  const { markdown, options } = result.data;

  if (Buffer.byteLength(markdown) > MAX_MARKDOWN_BYTES) {
    throw new ReaderContractError(
      "input-too-large",
      "Selected Markdown is too large; the limit is 256 KiB.",
    );
  }

  return { markdown, options: resolveOptions(options) };
};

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
