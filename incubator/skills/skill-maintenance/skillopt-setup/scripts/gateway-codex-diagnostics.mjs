import path from "node:path";

const redact = function redact(text) {
  const home = process.env.HOME ? path.resolve(process.env.HOME) : "";

  return String(text || "")
    .replaceAll(home, "~")
    .replaceAll(/sk-[A-Za-z0-9_-]{20,}/gu, "[redacted-token]")
    .replaceAll(
      /\b(?:ghp_|github_pat_|xox[baprs]-|AKIA|ASIA)[A-Za-z0-9_/-]{12,}\b/gu,
      "[redacted-token]",
    )
    .replaceAll(/[A-Za-z0-9+/=._-]{48,}/gu, "[redacted-long-token]");
};

export const logCodexFailure = function logCodexFailure(invocation, code, signalName, stderr) {
  console.error(
    JSON.stringify({
      event: "codex_gateway_process_failed",
      model: invocation.alias,
      workspace: invocation.workspaceName,
      code,
      signal: signalName || null,
      stderr: redact(stderr).slice(0, 2000),
    }),
  );
};

export const logCodexSpawnFailure = function logCodexSpawnFailure(invocation, error) {
  console.error(
    JSON.stringify({
      event: "codex_gateway_spawn_failed",
      model: invocation.alias,
      workspace: invocation.workspaceName,
      message: redact(error instanceof Error ? error.message : String(error)).slice(0, 500),
    }),
  );
};

