import { memoryCuratorNode } from "./fixture-runtime.mjs";
import { spawn, spawnSync } from "node:child_process";

export const runBackup = (script, args, environment = {}, options = {}) =>
  spawnSync(memoryCuratorNode, [script, ...args], {
    cwd: options.cwd,
    encoding: "utf-8",
    env: { ...process.env, ...environment },
    timeout: options.timeoutMs,
  });

const collectOutput = (child, stderrChanged = () => undefined) => {
  const output = { stdout: "", stderr: "" };

  child.stdout.setEncoding("utf-8");
  child.stderr.setEncoding("utf-8");
  child.stdout.on("data", (chunk) => {
    output.stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output.stderr += chunk;
    stderrChanged(output.stderr);
  });

  return output;
};

export const runBackupConcurrently = (script, args, environment = {}) => {
  const child = spawn(memoryCuratorNode, [script, ...args], {
    env: { ...process.env, ...environment },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const { promise, resolve } = Promise.withResolvers();
  const output = collectOutput(child);

  child.on("error", (error) => {
    resolve({ status: null, stdout: output.stdout, stderr: `${output.stderr}${error.message}` });
  });
  child.on("close", (status) => {
    resolve({ status, ...output });
  });

  return promise;
};

const reachCheckpoint = (child, state, marker, mutate) => (stderr) => {
  if (state.checkpointReached || !stderr.includes(marker)) {
    return;
  }

  state.checkpointReached = true;

  try {
    mutate();
  } catch (error) {
    state.mutationError = error;
  }

  child.stdin.write("c");
  child.stdin.end();
};

export const runBackupAtCheckpoint = (script, args, checkpoint, options) => {
  const child = spawn(memoryCuratorNode, [script, ...args], {
    cwd: options.cwd,
    env: {
      ...process.env,
      ...options.environment,
      AGENT_MEMORY_CURATOR_TEST_CHECKPOINT: checkpoint,
      NODE_ENV: "test",
    },
    stdio: ["pipe", "pipe", "pipe"],
  });

  const { promise, resolve } = Promise.withResolvers();
  const state = { checkpointReached: false, mutationError: null };
  const marker = `TEST_CHECKPOINT:${checkpoint}\n`;

  const timeout = setTimeout(() => {
    state.mutationError ??= new Error(`checkpoint timed out: ${checkpoint}`);
    child.kill("SIGKILL");
  }, options.timeoutMs ?? 10_000);

  const output = collectOutput(child, reachCheckpoint(child, state, marker, options.mutate));

  child.on("error", (error) => {
    state.mutationError ??= error;
  });
  child.on("close", (status) => {
    clearTimeout(timeout);
    resolve({ ...state, status, ...output });
  });

  return promise;
};

export const runBackupWithLowNoFile = (script, args, limit = 32) =>
  spawnSync(
    "sh",
    [
      "-c",
      'ulimit -n "$1" || exit 125; shift; exec "$@"',
      "memory-curator-low-nofile",
      String(limit),
      memoryCuratorNode,
      script,
      ...args,
    ],
    { encoding: "utf-8", env: process.env },
  );
