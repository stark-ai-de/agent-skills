import { input, success } from "../schema.js";

const encoder = new TextEncoder();

export const parseBridgeInput = (payload: Parameters<typeof input.safeParse>[0]) => {
  const result = input.safeParse(payload);

  if (!result.success || encoder.encode(result.data.markdown).length > 256 * 1024) {
    return;
  }

  return result.data;
};

export const parseBridgeResult = (payload: Parameters<typeof success.safeParse>[0]) => {
  const result = success.safeParse(payload);

  return result.data;
};
