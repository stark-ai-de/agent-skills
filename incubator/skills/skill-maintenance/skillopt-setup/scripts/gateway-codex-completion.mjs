import { logCodexFailure } from "./gateway-codex-diagnostics.mjs";
import { applyStopSequences, readFinalMessage } from "./gateway-response-text.mjs";

export const completeCodexProcess = function completeCodexProcess(context) {
  const {
    signal,
    timedOut,
    stdinError,
    code,
    signalName,
    invocation,
    output,
    finalPath,
    payload,
    GatewayError,
    resolve,
    reject,
  } = context;

  if (signal?.aborted) {
    reject(new GatewayError(499, "Client disconnected", "client_disconnected"));

    return;
  }

  if (timedOut) {
    reject(new GatewayError(504, "Codex process timed out", "codex_timeout", null, "server_error"));

    return;
  }

  if (stdinError || code !== 0) {
    logCodexFailure(invocation, code, signalName, output.stderr);
    reject(
      new GatewayError(500, "Codex process failed", "codex_process_failed", null, "server_error"),
    );

    return;
  }

  const finalText = readFinalMessage(finalPath, output.fallbackText);

  if (!finalText) {
    reject(
      new GatewayError(
        502,
        "Codex output did not contain a final assistant message",
        "codex_output_unparseable",
        null,
        "server_error",
      ),
    );

    return;
  }

  resolve({ text: applyStopSequences(finalText, payload.stop), usage: output.usage });
};
