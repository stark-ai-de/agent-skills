import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { buildCodexArgs } from "./gateway-codex-arguments.mjs";
import { completeCodexProcess } from "./gateway-codex-completion.mjs";
import { logCodexSpawnFailure } from "./gateway-codex-diagnostics.mjs";
import { createCodexOutputCollector } from "./gateway-codex-output.mjs";
import { buildSafeEnv } from "./gateway-process-environment.mjs";
import { reapRemainingProcessTree, signalProcessTree } from "./gateway-process-tree.mjs";

const kill = function kill(state) {
  if (state.childClosed || state.terminationRequested) {
    return;
  }

  state.terminationRequested = true;
  signalProcessTree(state.child, "SIGTERM");

  if (!state.killTimer) {
    state.killTimer = setTimeout(() => {
      signalProcessTree(state.child, "SIGKILL");
    }, state.config.codex.kill_grace_seconds * 1000);
    state.killTimer.unref();
  }
};

const startTreeReap = function startTreeReap(state) {
  if (!state.treeReapPromise) {
    state.treeReapPromise = reapRemainingProcessTree(
      state.child,
      state.terminationRequested ? state.config.codex.kill_grace_seconds * 1000 : 0,
      state.terminationRequested,
    );
  }

  return state.treeReapPromise;
};

const cleanup = function cleanup(state, removeTemp) {
  clearTimeout(state.timer);

  if (state.killTimer) {
    clearTimeout(state.killTimer);
  }

  state.signal?.removeEventListener("abort", state.abort);

  if (removeTemp) {
    fs.rmSync(state.tempDir, { recursive: true, force: true });
  }
};

const finishClose = async function finishClose(state, code, signalName) {
  state.childClosed = true;
  state.output.finish();
  await startTreeReap(state);
  cleanup(state, false);

  if (state.settled) {
    return;
  }

  state.settled = true;

  try {
    completeCodexProcess({
      signal: state.signal,
      timedOut: state.timedOut,
      stdinError: state.stdinError,
      code,
      signalName,
      invocation: state.invocation,
      output: state.output.state,
      finalPath: state.finalPath,
      payload: state.payload,
      GatewayError: state.GatewayError,
      resolve: state.resolve,
      reject: state.reject,
    });
  } finally {
    fs.rmSync(state.tempDir, { recursive: true, force: true });
  }
};

const failSpawn = function failSpawn(state, error) {
  logCodexSpawnFailure(state.invocation, error);

  if (!state.settled) {
    state.settled = true;
    state.reject(
      new state.GatewayError(
        500,
        "Codex process failed",
        "codex_process_failed",
        null,
        "server_error",
      ),
    );
  }
};

const handleClose = async function handleClose(state, code, signalName) {
  try {
    await finishClose(state, code, signalName);
  } catch (error) {
    signalProcessTree(state.child, "SIGKILL");

    try {
      cleanup(state, true);
    } catch {
      // Preserve the original process-handling error.
    }

    failSpawn(state, error);
  }
};

const bindProcessEvents = function bindProcessEvents(state) {
  const { child, output } = state;

  child.stdout.on("data", output.appendStdout);
  child.stderr.on("data", output.appendStderr);
  child.stdin.on("error", (error) => {
    state.stdinError = error;
    kill(state);
  });
  child.on("exit", () => {
    // Reap descendants before inherited pipes delay close and hold a limiter slot.
    clearTimeout(state.timer);
    void startTreeReap(state);
  });
  child.on("error", (error) => {
    state.childClosed = true;
    cleanup(state, true);
    failSpawn(state, error);
  });
  child.on("close", (code, signalName) => {
    void handleClose(state, code, signalName);
  });

  try {
    child.stdin.end(state.prompt);
  } catch (error) {
    state.stdinError = error;
    kill(state);
  }
};

export const runCodex = async function runCodex(config, invocation, payload, context) {
  const { prompt, signal, GatewayError } = context;
  const { promise, resolve, reject } = Promise.withResolvers();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-local-openai-gateway-"));
  const finalPath = path.join(tempDir, "final.txt");
  const output = createCodexOutputCollector(config.codex);
  const args = buildCodexArgs(config, invocation, { payload, finalPath, tempDir, GatewayError });

  const child = spawn(config.codex.binary, args, {
    cwd: invocation.cwd,
    detached: true,
    env: buildSafeEnv(),
    stdio: ["pipe", "pipe", "pipe"],
  });

  const state = {
    config,
    invocation,
    payload,
    prompt,
    signal,
    GatewayError,
    resolve,
    reject,
    tempDir,
    finalPath,
    output,
    child,
    settled: false,
    timedOut: false,
    childClosed: false,
    terminationRequested: false,
    stdinError: null,
    killTimer: null,
    treeReapPromise: null,
  };

  state.timer = setTimeout(() => {
    state.timedOut = true;
    kill(state);
  }, invocation.timeoutMs);
  state.abort = () => kill(state);
  signal?.addEventListener("abort", state.abort, { once: true });

  if (signal?.aborted) {
    state.abort();
  }

  bindProcessEvents(state);

  return await promise;
};
