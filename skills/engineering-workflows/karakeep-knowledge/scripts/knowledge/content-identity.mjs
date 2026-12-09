import { createHash } from "node:crypto";

export const hash = (value) =>
  createHash("sha256")
    .update(
      (Object(value) !== value && String(value) === value) || Buffer.isBuffer(value)
        ? value
        : JSON.stringify(value),
    )
    .digest("hex");

export const identity = (...parts) => hash(["karakeep-knowledge-v1", ...parts]);

export const now = () => new Date().toISOString();
