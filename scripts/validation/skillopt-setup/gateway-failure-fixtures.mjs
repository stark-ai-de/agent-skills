import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { requestJson } from "./gateway-fixture-http.mjs";
import { waitForGateway } from "./gateway-fixture-wait.mjs";

const withGateway = async ({ root, skillRoot, tempDir, port, token, config }, check) => {
  const gateway = path.join(skillRoot, "scripts/codex-local-openai-chat-gateway.mjs");
  const configPath = path.join(tempDir, "gateway-config.json");
  const workspace = path.join(tempDir, "workspace");

  fs.mkdirSync(workspace, { recursive: true });

  const content = {
    server: { host: "127.0.0.1", port, request_body_limit_bytes: config.bodyLimit },
    codex: config.codex,
    workspaces: { default: { path: workspace, allow_write: false } },
    models: {
      codex: { codex_model: config.model, workspace: "default", sandbox: "read-only" },
    },
  };

  fs.writeFileSync(configPath, `${JSON.stringify(content, null, 2)}${config.suffix}`, "utf-8");

  const child = spawn(process.execPath, [gateway, "--config", configPath], {
    cwd: root,
    env: { ...process.env, CODEX_GATEWAY_API_KEY: token },
    stdio: ["ignore", "ignore", "pipe"],
  });

  let stderr = "";

  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf-8");
  });

  try {
    await waitForGateway(port, child);
    await check({
      child,
      port,
      headers: { authorization: `Bearer ${token}` },
      stderr: () => stderr,
    });
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  }
};

const withTemporaryDirectory = async (prefix, useDirectory) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));

  try {
    await useDirectory(tempDir);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const requestChat = (port, headers, payload) =>
  requestJson(port, "POST", "/v1/chat/completions", {
    payload: { model: "codex", ...payload },
    headers,
  });

const isGenericSpawnFailure = ({ status, body }) =>
  status === 500 && body?.error?.message === "Codex process failed";

const checkSpawnFailure = async (port, headers, missingBinary, tempDir) => {
  const messages = [{ role: "user", content: "hello" }];
  const chat = await requestChat(port, headers, { messages });
  const bodyText = JSON.stringify(chat.body);

  if (!isGenericSpawnFailure(chat)) {
    throw new Error(`gateway spawn failure expected generic 500, got ${chat.status} ${bodyText}`);
  }

  if ([missingBinary, tempDir].some((term) => bodyText.includes(term))) {
    throw new Error("gateway spawn failure leaked a local binary path to the client");
  }

  const streamed = await requestChat(port, headers, { stream: true, messages });
  const streamedBody = JSON.stringify(streamed.body);

  if (!isGenericSpawnFailure(streamed)) {
    throw new Error(
      `gateway streaming spawn failure expected generic 500 before SSE starts, got ${streamed.status} ${streamedBody}`,
    );
  }

  if (["chat.completion.chunk", missingBinary].some((term) => streamedBody.includes(term))) {
    throw new Error("gateway streaming spawn failure leaked SSE success chunks or local paths");
  }
};

export const validateGatewaySpawnFailureRedaction = (root, skillRoot) =>
  withTemporaryDirectory("skillopt-gateway-spawn-", (tempDir) => {
    const missingBinary = path.join(tempDir, "missing-codex-binary");
    const port = 16_100 + Math.floor(Math.random() * 1000);

    const config = {
      bodyLimit: 1024,
      codex: { binary: missingBinary },
      model: "fake-codex",
      suffix: "",
    };

    return withGateway(
      { root, skillRoot, tempDir, port, token: "spawn-token", config },
      ({ headers }) => checkSpawnFailure(port, headers, missingBinary, tempDir),
    );
  });

const checkEarlyExit = async ({ child, port, headers, stderr }) => {
  const response = await requestChat(port, headers, {
    messages: [{ role: "user", content: "x".repeat(190_000) }],
  });

  if (![500, 502].includes(response.status)) {
    throw new Error(`gateway early-exit smoke expected a generic 5xx, got ${response.status}`);
  }

  if (child.exitCode !== null) {
    throw new Error(
      `gateway crashed after a child stdin EPIPE with code ${child.exitCode}: ${stderr()}`,
    );
  }

  const health = await requestJson(port, "GET", "/healthz");

  if (health.status !== 200) {
    throw new Error(`gateway was not healthy after a child stdin EPIPE: ${health.status}`);
  }
};

export const validateGatewayEarlyExitStdinSafety = (root, skillRoot) =>
  withTemporaryDirectory("skillopt-gateway-epipe-", (tempDir) => {
    const fastExit = path.join(tempDir, "fast-exit.mjs");
    fs.writeFileSync(fastExit, "#!/usr/bin/env node\nprocess.exit(0);\n", "utf-8");
    fs.chmodSync(fastExit, 0o755);

    const port = 17_100 + Math.floor(Math.random() * 1000);

    const config = {
      bodyLimit: 512 * 1024,
      codex: { binary: fastExit, default_timeout_seconds: 3, max_timeout_seconds: 3 },
      model: "fast-exit",
      suffix: "\n",
    };

    return withGateway(
      { root, skillRoot, tempDir, port, token: "epipe-token", config },
      checkEarlyExit,
    );
  });
