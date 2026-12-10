import type { JSONSchema } from "zod/v4/core";
import { input, output } from "./schema.js";
import { MAX_MARKDOWN_BYTES } from "./limits.js";
import { resolveOptions } from "./reader-options.js";
import type { ReaderOptions } from "./reader-options.js";
import { ReaderContractError } from "./reader-errors.js";

interface ParsedReaderInput {
  markdown: string;
  options: ReaderOptions;
}

export const parseReaderInput = (
  payload: Parameters<typeof input.safeParse>[0],
): ParsedReaderInput => {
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

// The SDK registrations, bridge parser and public JSON Schemas share one contract.
export const readerInputSchema: JSONSchema.JSONSchema = input.toJSONSchema();

export const readerOutputSchema: JSONSchema.JSONSchema = {
  ...output.toJSONSchema(),
  type: "object",
} as const;
