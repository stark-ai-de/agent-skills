import { redactLocalOutput as redact } from "./diagnostic-redaction.mjs";
import { readJson } from "./file-inputs.mjs";
import crypto from "node:crypto";
import fs from "node:fs";

export const sha256File = function sha256File(file) {
  if (!fs.existsSync(file)) {
    return "not available";
  }

  const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

  return `sha256:${hash}`;
};

export const readText = function readText(file, fallback = "") {
  return fs.existsSync(file) ? redact(fs.readFileSync(file, "utf-8")) : fallback;
};

export const countItems = function countItems(file) {
  const data = readJson(file, []);

  return Array.isArray(data) ? data.length : 0;
};
