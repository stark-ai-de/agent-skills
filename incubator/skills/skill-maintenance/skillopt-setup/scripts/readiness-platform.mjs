import { createCommandTools } from "./command-tools.mjs";
import path from "node:path";

const redactReference = (word) =>
  /auth|token|credential/u.test(word.toLowerCase()) ? "[redacted-auth-reference]" : word;

export const redactReadinessText = (text, root) =>
  String(text)
    .replaceAll(path.resolve(process.env.HOME || root), "~")
    .replaceAll(/sk-[A-Za-z0-9_-]{20,}/gu, "[redacted-token]")
    .replaceAll(/[A-Za-z0-9_./-]+/gu, redactReference);

export const supportsPython = function supportsPython(version) {
  const match = /Python\s+(?<major>\d+)\.(?<minor>\d+)(?:\.\d+)?/u.exec(version);

  if (!match) {
    return false;
  }

  const major = Number(match.groups.major);
  const minor = Number(match.groups.minor);

  return major > 3 || (major === 3 && minor >= 10);
};

export const createReadinessPlatform = (root, { redactPaths = true } = {}) => {
  const redact = (text) => redactReadinessText(text, root);

  return {
    ...createCommandTools({
      cwd: root,
      passEnv: true,
      includeStatus: true,
      stderr: (text) => redact(text.trim()),
      displayPath: (text) => (redactPaths ? redact(text) : text),
    }),
    redact,
  };
};
