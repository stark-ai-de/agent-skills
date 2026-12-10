import { redactGatewayOutput as redact } from "./diagnostic-redaction.mjs";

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
