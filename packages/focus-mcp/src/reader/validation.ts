import type { ReaderInput, ReaderResult } from "../reader-options.js";
import { MAX_MARKDOWN_BYTES } from "../limits.js";
import { input, output, success } from "../schema.js";

const encoder = new TextEncoder();

export const parseBridgeInput = (
  payload: Parameters<typeof input.safeParse>[0],
): ReaderInput | undefined => {
  const result = input.safeParse(payload);

  if (!result.success || encoder.encode(result.data.markdown).length > MAX_MARKDOWN_BYTES) {
    return;
  }

  return result.data;
};

export const parseBridgeResult = (
  payload: Parameters<typeof success.safeParse>[0],
): ReaderResult | undefined => {
  const result = success.safeParse(payload);

  return result.data;
};

export const permanentFailure = (payload: Parameters<typeof output.safeParse>[0]): boolean => {
  const result = output.safeParse(payload).data;

  return (
    result?.ok === false &&
    ["invalid-input", "invalid-options", "input-too-large", "output-too-large"].includes(
      result.error.code,
    )
  );
};
