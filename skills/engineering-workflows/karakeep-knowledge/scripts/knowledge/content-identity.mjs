import { isString } from "./input-shape.mjs";
import { createHash } from "node:crypto";

export const hash = (value) =>
  createHash("sha256")
    .update(isString(value) || Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest("hex");

export const identity = (...parts) => hash(["karakeep-knowledge-v1", ...parts]);

export const now = () => new Date().toISOString();
