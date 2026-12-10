import path from "node:path";

export const redactHomeToken = (text) => {
  const home = process.env.HOME ? path.resolve(process.env.HOME) : "";

  return String(text || "")
    .replaceAll(home, "~")
    .replaceAll(/sk-[A-Za-z0-9_-]{20,}/gu, "[redacted-token]");
};

export const redactLocalOutput = (text) =>
  redactHomeToken(text).replaceAll(/[A-Za-z0-9+/=._-]{40,}/gu, (token) =>
    /[\\/]/u.test(token) || /^[a-f0-9]{40,64}$/iu.test(token) ? token : "[redacted-long-token]",
  );

export const redactAuthReference = (text) =>
  text.replaceAll(
    /[A-Za-z0-9_./-]*(?:auth|token|credential)[A-Za-z0-9_./-]*/giu,
    "[redacted-auth-reference]",
  );

export const redactGatewayOutput = (text) =>
  redactHomeToken(text)
    .replaceAll(
      /\b(?:ghp_|github_pat_|xox[baprs]-|AKIA|ASIA)[A-Za-z0-9_/-]{12,}\b/gu,
      "[redacted-token]",
    )
    .replaceAll(/[A-Za-z0-9+/=._-]{48,}/gu, "[redacted-long-token]");
