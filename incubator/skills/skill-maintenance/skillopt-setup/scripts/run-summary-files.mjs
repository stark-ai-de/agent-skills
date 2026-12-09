import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const redact = function redact(text) {
  const home = process.env.HOME ? path.resolve(process.env.HOME) : "";

  return String(text || "")
    .replaceAll(home, "~")
    .replaceAll(/sk-[A-Za-z0-9_-]{20,}/gu, "[redacted-token]")
    .replaceAll(/[A-Za-z0-9+/=._-]{40,}/gu, (token) =>
      /[\\/]/u.test(token) || /^[a-f0-9]{40,64}$/iu.test(token)
        ? token
        : "[redacted-long-token]",
    );
};

export const sha256File = function sha256File(file) {
  if (!fs.existsSync(file)) {
    return "not available";
  }

  const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

  return `sha256:${hash}`;
};

export const readJson = function readJson(file, fallback) {
  if (!fs.existsSync(file)) {
    return fallback;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return fallback;
  }
};

export const readText = function readText(file, fallback = "") {
  return fs.existsSync(file) ? redact(fs.readFileSync(file, "utf-8")) : fallback;
};

export const countItems = function countItems(file) {
  const data = readJson(file, []);

  return Array.isArray(data) ? data.length : 0;
};
