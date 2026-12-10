import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fail } from "node:assert/strict";
import { validateGatewayInvocation } from "./analysis-isolation-assertions.mjs";
import {
  requestJson,
  startAbortProbe,
  validateGatewayOverrides,
  validateGatewayRequestLimits,
} from "./gateway-fixture-http.mjs";
import {
  assertFixtureProcessExited,
  waitForFile,
  waitForProcessExit,
} from "./gateway-fixture-wait.mjs";

const checkHealthAndModels = async (port, authHeaders) => {
  const healthAlias = await requestJson(port, "GET", "/v1/healthz");

  if (healthAlias.status !== 200) {
    fail(
      `gateway smoke /v1/healthz failed: ${healthAlias.status} ${JSON.stringify(healthAlias.body)}`,
    );
  }

  const unauthenticatedModels = await requestJson(port, "GET", "/v1/models");

  if (unauthenticatedModels.status !== 401) {
    fail(`gateway smoke unauthenticated models expected 401, got ${unauthenticatedModels.status}`);
  }

  const models = await requestJson(port, "GET", "/v1/models", {
    payload: null,
    headers: authHeaders,
  });

  if (models.status !== 200 || models.body?.data?.[0]?.id !== "codex") {
    fail(`gateway smoke models failed: ${models.status} ${JSON.stringify(models.body)}`);
  }
};

const checkChat = async (port, authHeaders, workspace) => {
  const chat = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      messages: [{ role: "user", content: "Say SKILLOPT_ENDPOINT_READY." }],
    },
    headers: authHeaders,
  });

  const content = chat.body?.choices?.[0]?.message?.content || "";

  if (chat.status !== 200 || !content.includes("SKILLOPT_ENDPOINT_READY")) {
    fail(`gateway smoke chat failed: ${chat.status} ${JSON.stringify(chat.body)}`);
  }

  const invocation = JSON.parse(fs.readFileSync(path.join(workspace, "invocation.json"), "utf-8"));

  validateGatewayInvocation(invocation, fail);

  await validateGatewayOverrides(port, authHeaders, fail);
};

const checkUsage = async (port, authHeaders) => {
  const splitJsonUsage = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      messages: [{ role: "user", content: "SPLIT_JSON_USAGE" }],
    },
    headers: authHeaders,
  });

  if (splitJsonUsage.body?.usage?.total_tokens !== 12) {
    fail(
      `gateway smoke split JSONL usage expected 12 total tokens, got ${JSON.stringify(splitJsonUsage.body?.usage)}`,
    );
  }
};

const assertSuccessfulTree = (successfulTree) => {
  if (
    successfulTree.status !== 200 ||
    !successfulTree.body?.choices?.[0]?.message?.content?.includes("SUCCESS_TREE_REAPED")
  ) {
    fail(`gateway successful process-tree smoke failed: ${JSON.stringify(successfulTree)}`);
  }
};

const checkSuccessCleanup = async (port, authHeaders, workspace) => {
  const successfulTreeStarted = Date.now();

  const successfulTree = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      messages: [{ role: "user", content: "SPAWN_CHILD_SUCCESS" }],
    },
    headers: authHeaders,
  });

  assertSuccessfulTree(successfulTree);

  if (Date.now() - successfulTreeStarted > 4000) {
    fail("gateway successful process-tree cleanup waited for an inherited helper pipe timeout");
  }

  const successChildPidFile = path.join(workspace, "success-child.pid");
  await assertFixtureProcessExited(
    successChildPidFile,
    "gateway successful request left descendant process",
    fail,
  );

  await validateGatewayRequestLimits(port, authHeaders, fail);
};

const checkCancellation = async (port, authHeaders, workspace) => {
  const timeout = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      metadata: { codex: { timeout_seconds: 1 } },
      messages: [{ role: "user", content: "SPAWN_CHILD_IGNORE_SIGTERM" }],
    },
    headers: authHeaders,
  });

  if (timeout.status !== 504) {
    fail(
      `gateway smoke timeout expected 504, got ${timeout.status} ${JSON.stringify(timeout.body)}`,
    );
  }

  const timeoutChildPidFile = path.join(workspace, "timeout-child.pid");
  await assertFixtureProcessExited(
    timeoutChildPidFile,
    "gateway timeout left descendant process",
    fail,
  );

  const abortRequest = startAbortProbe(port, authHeaders);
  const abortChildPidFile = path.join(workspace, "abort-child.pid");
  await waitForFile(abortChildPidFile);
  abortRequest.destroy();
  const abortChildPid = Number(fs.readFileSync(abortChildPidFile, "utf-8"));

  if (!Number.isInteger(abortChildPid) || !(await waitForProcessExit(abortChildPid))) {
    fail(`gateway client disconnect left descendant process ${abortChildPid} alive`);
  }
};

const checkEndpointProbe = (port, root, skillRoot) => {
  const probeScript = path.join(skillRoot, "scripts/probe-openai-compatible-endpoint.mjs");

  const probe = spawnSync(
    process.execPath,
    [
      probeScript,
      "--base-url",
      `http://127.0.0.1:${port}/v1`,
      "--model",
      "codex",
      "--api-key",
      "smoke-token",
      "--json",
    ],
    { cwd: root, encoding: "utf-8", timeout: 10_000 },
  );

  if (probe.status !== 0) {
    fail(`endpoint probe smoke failed: ${probe.status}\n${probe.stdout}\n${probe.stderr}`);
  }

  if (probe.stdout.includes("SKILLOPT_ENDPOINT_READY")) {
    fail("endpoint probe JSON leaked raw assistant content");
  }

  const probeResult = JSON.parse(probe.stdout);

  if (!probeResult.ok || probeResult.chat?.payload?.assistant_content_present !== true) {
    fail(`endpoint probe smoke returned unexpected JSON: ${probe.stdout}`);
  }
};

export const checkGatewayResponses = async ({ port, authHeaders, workspace, root, skillRoot }) => {
  await checkHealthAndModels(port, authHeaders);
  await checkChat(port, authHeaders, workspace);
  await checkUsage(port, authHeaders);
  await checkSuccessCleanup(port, authHeaders, workspace);
  await checkCancellation(port, authHeaders, workspace);
  checkEndpointProbe(port, root, skillRoot);
};
