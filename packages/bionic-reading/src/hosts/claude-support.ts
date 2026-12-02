import { digest } from "../install/edits.js";

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export const valueDigest = (value: JsonValue | undefined): string => {
  const result = digest(Buffer.from(JSON.stringify({ value })));

  if (!result) {
    throw new Error("Unable to digest Claude setting value");
  }

  return result;
};

export const conflictingStyle = (value: JsonValue | undefined, managedStyle: string) => {
  const selected =
    Object.prototype.toString.call(value) === "[object String]" ? String(value) : null;

  return selected !== null && !new Set(["default", managedStyle]).has(selected);
};
