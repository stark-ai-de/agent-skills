import os from "node:os";
import path from "node:path";

export const expandHome = function expandHome(value) {
  if (value === "~") {
    return os.homedir();
  }

  if (value.startsWith("~/")) {
    return path.join(os.homedir(), value.slice(2));
  }

  return path.resolve(value);
};

export const sanitizeSegment = function sanitizeSegment(value) {
  return value.replaceAll(/[^a-zA-Z0-9._-]+/gu, "_").slice(0, 120) || "artifact";
};
